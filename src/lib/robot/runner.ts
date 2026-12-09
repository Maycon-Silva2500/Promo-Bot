import {
  generatePromotionalMessages,
  type MessageStyle,
} from '@/lib/ai/messageGenerator';
import {
  dispatchToChannel,
  isWithinScheduleWindow,
} from '@/lib/channels/dispatcher';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import {
  generateAffiliateLink,
  type SupportedPlatformSlug,
} from '@/lib/links/generator';
import { searchPlatformProducts } from '@/lib/products/searchEngine';
import type { ChannelType } from '@/types/database';

export interface RobotRunSummary {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  jobId?: string;
  productsFound: number;
  linksGenerated: number;
  messagesSent: number;
  errorsCount: number;
}

function getCurrentDayOfWeek(timezone: string, now = new Date()): number {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
  }).format(now);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? now.getDay();
}

/**
 * Executa o fluxo completo do PromoBot (11 passos) no servidor para um usuario.
 */
export async function runRobotForUser(
  userId: string,
  options: { forceRun?: boolean } = {}
): Promise<RobotRunSummary> {
  const { rows: cfgRows } = await query<{
    id: string;
    is_active: boolean;
    is_paused: boolean;
    selected_platform_ids: number[];
    selected_category_ids: number[];
    selected_channel_ids: string[];
    min_price: number | null;
    max_price: number | null;
    min_discount: number;
    min_rating: number | null;
    only_in_stock: boolean;
    prefer_bestsellers: boolean;
    offers_per_run: number;
    interval_minutes: number;
    daily_limit: number;
    active_days: number[];
    start_hour: string;
    end_hour: string;
    ai_style: MessageStyle;
    dedup_window_hours: number;
    timezone: string;
  }>(
    `select rc.id, rc.is_active, rc.is_paused,
            rc.selected_platform_ids, rc.selected_category_ids, rc.selected_channel_ids,
            rc.min_price::float8 as min_price, rc.max_price::float8 as max_price,
            rc.min_discount::float8 as min_discount, rc.min_rating::float8 as min_rating,
            rc.only_in_stock, rc.prefer_bestsellers, rc.offers_per_run,
            rc.interval_minutes, rc.daily_limit, rc.active_days,
            to_char(rc.start_hour, 'HH24:MI') as start_hour,
            to_char(rc.end_hour, 'HH24:MI') as end_hour,
            rc.ai_style, rc.dedup_window_hours, u.timezone
     from public.robot_configs rc
     join public.users u on u.id = rc.user_id
     where rc.user_id = $1
     limit 1`,
    [userId]
  );

  const cfg = cfgRows[0];
  if (!cfg) {
    return {
      ok: false,
      reason: 'Configuração do robô não encontrada.',
      productsFound: 0,
      linksGenerated: 0,
      messagesSent: 0,
      errorsCount: 1,
    };
  }

  const timezone = cfg.timezone || 'America/Sao_Paulo';

  // 1. Validacoes de agendamento (quando nao for execucao manual forcada)
  if (!options.forceRun) {
    if (!cfg.is_active || cfg.is_paused) {
      return {
        ok: true,
        skipped: true,
        reason: 'Robô inativo ou pausado.',
        productsFound: 0,
        linksGenerated: 0,
        messagesSent: 0,
        errorsCount: 0,
      };
    }

    const activeDays = (cfg.active_days || []).map(Number);
    const today = getCurrentDayOfWeek(timezone);
    if (activeDays.length > 0 && !activeDays.includes(today)) {
      return {
        ok: true,
        skipped: true,
        reason: 'Fora dos dias da semana configurados.',
        productsFound: 0,
        linksGenerated: 0,
        messagesSent: 0,
        errorsCount: 0,
      };
    }

    if (!isWithinScheduleWindow(cfg.start_hour, cfg.end_hour, timezone)) {
      return {
        ok: true,
        skipped: true,
        reason: `Fora da janela de horário (${cfg.start_hour} às ${cfg.end_hour}).`,
        productsFound: 0,
        linksGenerated: 0,
        messagesSent: 0,
        errorsCount: 0,
      };
    }
  }

  // Verifica limite diario global de publicacoes do usuario
  const { rows: todayCountRows } = await query<{ count: string }>(
    `select count(*)::text as count
     from public.promotions
     where user_id = $1
       and status in ('sent', 'manual_ready')
       and created_at >= date_trunc('day', now())`,
    [userId]
  );
  const sentTodayGlobal = Number(todayCountRows[0]?.count ?? 0);
  if (!options.forceRun && sentTodayGlobal >= cfg.daily_limit) {
    return {
      ok: true,
      skipped: true,
      reason: `Limite diário global atingido (${sentTodayGlobal}/${cfg.daily_limit}).`,
      productsFound: 0,
      linksGenerated: 0,
      messagesSent: 0,
      errorsCount: 0,
    };
  }

  // Abre job de execucao
  const { rows: jobRows } = await query<{ id: string }>(
    `insert into public.automation_jobs (user_id, robot_config_id, status, started_at)
     values ($1, $2, 'running', now())
     returning id`,
    [userId, cfg.id]
  );
  const jobId = jobRows[0].id;

  let productsFound = 0;
  let linksGenerated = 0;
  let messagesSent = 0;
  let errorsCount = 0;
  const errorMessages: string[] = [];

  try {
    const selectedPlatformIds = (cfg.selected_platform_ids || []).map(Number);
    const selectedCategoryIds = (cfg.selected_category_ids || []).map(Number);
    const selectedChannelIds = cfg.selected_channel_ids || [];

    // 2. Verificar plataformas/contas conectadas
    const accountsRes =
      selectedPlatformIds.length > 0
        ? await query<{
            id: string;
            platform_id: number;
            platform_slug: SupportedPlatformSlug;
            platform_name: string;
            account_label: string;
            affiliate_id: string;
            encrypted_credentials: string | null;
          }>(
            `select distinct on (a.platform_id)
                    a.id, a.platform_id::int as platform_id, p.slug as platform_slug,
                    p.name as platform_name, a.account_label, a.affiliate_id, a.encrypted_credentials
             from public.affiliate_accounts a
             join public.platforms p on p.id = a.platform_id
             where a.user_id = $1 and a.status <> 'disconnected' and a.platform_id = any($2::bigint[])
             order by a.platform_id, (a.status = 'connected') desc, a.updated_at desc`,
            [userId, selectedPlatformIds]
          )
        : await query<{
            id: string;
            platform_id: number;
            platform_slug: SupportedPlatformSlug;
            platform_name: string;
            account_label: string;
            affiliate_id: string;
            encrypted_credentials: string | null;
          }>(
            `select distinct on (a.platform_id)
                    a.id, a.platform_id::int as platform_id, p.slug as platform_slug,
                    p.name as platform_name, a.account_label, a.affiliate_id, a.encrypted_credentials
             from public.affiliate_accounts a
             join public.platforms p on p.id = a.platform_id
             where a.user_id = $1 and a.status <> 'disconnected'
             order by a.platform_id, (a.status = 'connected') desc, a.updated_at desc`,
            [userId]
          );

    const accountsByPlatform = new Map(accountsRes.rows.map((a) => [a.platform_id, a]));

    // 3. Buscar canais ativos
    const channelsRes =
      selectedChannelIds.length > 0
        ? await query<{
            id: string;
            name: string;
            channel_type: ChannelType;
            destination_id: string | null;
            encrypted_config: string | null;
            allowed_category_ids: number[];
            allowed_platform_ids: number[];
            schedule_start: string;
            schedule_end: string;
            daily_limit: number;
          }>(
            `select id, name, channel_type, destination_id, encrypted_config,
                    allowed_category_ids, allowed_platform_ids,
                    to_char(schedule_start, 'HH24:MI') as schedule_start,
                    to_char(schedule_end, 'HH24:MI') as schedule_end,
                    daily_limit
             from public.channels
             where user_id = $1 and is_active = true and id = any($2::uuid[])`,
            [userId, selectedChannelIds]
          )
        : await query<{
            id: string;
            name: string;
            channel_type: ChannelType;
            destination_id: string | null;
            encrypted_config: string | null;
            allowed_category_ids: number[];
            allowed_platform_ids: number[];
            schedule_start: string;
            schedule_end: string;
            daily_limit: number;
          }>(
            `select id, name, channel_type, destination_id, encrypted_config,
                    allowed_category_ids, allowed_platform_ids,
                    to_char(schedule_start, 'HH24:MI') as schedule_start,
                    to_char(schedule_end, 'HH24:MI') as schedule_end,
                    daily_limit
             from public.channels
             where user_id = $1 and is_active = true`,
            [userId]
          );

    if (accountsRes.rows.length === 0) {
      throw new Error('Nenhuma conta de afiliado conectada para executar o robô.');
    }

    if (channelsRes.rows.length === 0) {
      throw new Error('Nenhum canal de divulgação ativo encontrado para o robô.');
    }

    // 4. Buscar novos produtos nas APIs oficiais
    const catRows =
      selectedCategoryIds.length > 0
        ? (
            await query<{ id: number; slug: string; name: string }>(
              'select id::int as id, slug, name from public.categories where id = any($1::bigint[])',
              [selectedCategoryIds]
            )
          ).rows
        : [];
    const firstCatId = catRows[0]?.id ?? null;

    for (const acc of accountsRes.rows) {
      let creds: Record<string, string> = {};
      if (acc.encrypted_credentials) {
        try {
          creds = JSON.parse(decryptSecret(acc.encrypted_credentials));
        } catch {
          creds = {};
        }
      }

      const { products } = await searchPlatformProducts({
        platformId: acc.platform_id,
        platformSlug: acc.platform_slug,
        platformName: acc.platform_name,
        accountLabel: acc.account_label,
        affiliateId: acc.affiliate_id,
        credentials: creds,
        filters: {
          categorySlugs: catRows.map((c) => c.slug),
          categoryNames: catRows.map((c) => c.name),
          minPrice: cfg.min_price,
          maxPrice: cfg.max_price,
          minDiscount: cfg.min_discount,
          minRating: cfg.min_rating,
          onlyInStock: cfg.only_in_stock,
          preferBestsellers: cfg.prefer_bestsellers,
          limit: cfg.offers_per_run,
        },
      });

      for (const prod of products) {
        if (!prod.externalId || !prod.originalUrl) continue;
        await query(
          `insert into public.products (
             user_id, platform_id, category_id, external_id, title, description,
             image_url, original_url, original_price, promo_price, discount_percent,
             rating, review_count, sales_count, in_stock, raw_metadata, last_verified_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, now())
           on conflict (user_id, platform_id, external_id)
           do update set
             title = excluded.title,
             original_price = excluded.original_price,
             promo_price = excluded.promo_price,
             discount_percent = excluded.discount_percent,
             in_stock = excluded.in_stock,
             last_verified_at = now()`,
          [
            userId,
            prod.platformId,
            firstCatId,
            prod.externalId,
            prod.title,
            prod.description,
            prod.imageUrl,
            prod.originalUrl,
            prod.originalPrice,
            prod.promoPrice,
            prod.discountPercent,
            prod.rating,
            prod.reviewCount,
            prod.salesCount,
            prod.inStock,
            JSON.stringify(prod.rawMetadata),
          ]
        );
      }
    }

    // 5 & 6. Selecionar produtos candidatos evitando duplicidade na janela dedup_window_hours
    const candidateRes = await query<{
      id: string;
      platform_id: number;
      platform_slug: SupportedPlatformSlug;
      platform_name: string;
      category_id: number | null;
      category_name: string | null;
      title: string;
      image_url: string | null;
      original_url: string;
      original_price: number | null;
      promo_price: number;
      discount_percent: number;
      rating: number | null;
      in_stock: boolean | null;
    }>(
      `select pr.id, pr.platform_id::int as platform_id, p.slug as platform_slug,
              p.name as platform_name, pr.category_id::int as category_id,
              c.name as category_name, pr.title, pr.image_url, pr.original_url,
              pr.original_price::float8 as original_price,
              pr.promo_price::float8 as promo_price,
              pr.discount_percent::float8 as discount_percent,
              pr.rating::float8 as rating, pr.in_stock
       from public.products pr
       join public.platforms p on p.id = pr.platform_id
       left join public.categories c on c.id = pr.category_id
       where pr.user_id = $1
         and pr.promo_price > 0
         and ($2::boolean = false or pr.in_stock is distinct from false)
         and ($3::numeric is null or pr.promo_price >= $3)
         and ($4::numeric is null or pr.promo_price <= $4)
         and pr.discount_percent >= $5
         and not exists (
           select 1 from public.promotions pm
           where pm.user_id = $1
             and (pm.product_id = pr.id or pm.original_url = pr.original_url)
             and pm.status in ('sent', 'manual_ready')
             and pm.created_at >= now() - ($6::int || ' hours')::interval
         )
       order by pr.discount_percent desc, pr.updated_at desc
       limit $7`,
      [
        userId,
        cfg.only_in_stock,
        cfg.min_price,
        cfg.max_price,
        cfg.min_discount,
        cfg.dedup_window_hours,
        cfg.offers_per_run,
      ]
    );

    productsFound = candidateRes.rows.length;

    // Carrega hashes recentes de mensagens para anti-repeticao
    const { rows: hashRows } = await query<{ message_hash: string }>(
      'select message_hash from public.promotions where user_id = $1 order by created_at desc limit 200',
      [userId]
    );
    const existingHashes = new Set(hashRows.map((r) => r.message_hash));

    // 7-10. Para cada candidato: gerar link -> criar mensagem exclusiva -> enviar aos canais compativeis
    for (const prod of candidateRes.rows) {
      const account = accountsByPlatform.get(prod.platform_id);
      if (!account) continue;

      let accCreds: Record<string, string> = {};
      if (account.encrypted_credentials) {
        try {
          accCreds = JSON.parse(decryptSecret(account.encrypted_credentials));
        } catch {
          accCreds = {};
        }
      }

      const linkRes = await generateAffiliateLink({
        rawUrl: prod.original_url,
        platformSlug: prod.platform_slug,
        affiliateId: account.affiliate_id,
        credentials: accCreds,
      });

      const { rows: linkRow } = await query<{ id: string }>(
        `insert into public.affiliate_links (
           user_id, affiliate_account_id, product_id, original_url,
           affiliate_url, status, error_reason
         )
         values ($1, $2, $3, $4, $5, $6, $7)
         returning id`,
        [
          userId,
          account.id,
          prod.id,
          linkRes.normalizedUrl,
          linkRes.affiliateUrl,
          linkRes.ok ? 'valid' : 'failed',
          linkRes.errorReason,
        ]
      );

      if (!linkRes.ok || !linkRes.affiliateUrl) {
        errorsCount += 1;
        errorMessages.push(`Link (${prod.title}): ${linkRes.errorReason}`);
        continue;
      }

      linksGenerated += 1;
      const affiliateLinkId = linkRow[0].id;

      // Gera mensagem exclusiva para o produto
      const msgGen = await generatePromotionalMessages({
        product: {
          title: prod.title,
          platformName: prod.platform_name,
          categoryName: prod.category_name,
          originalPrice: prod.original_price,
          promoPrice: prod.promo_price,
          discountPercent: prod.discount_percent,
          rating: prod.rating,
          affiliateUrl: linkRes.affiliateUrl,
        },
        style: cfg.ai_style,
        variationsCount: 1,
        existingHashes,
      });

      const variation = msgGen.variations[0];
      if (!variation) continue;
      existingHashes.add(variation.hash);

      for (const ch of channelsRes.rows) {
        const chPlats = (ch.allowed_platform_ids || []).map(Number);
        const chCats = (ch.allowed_category_ids || []).map(Number);

        if (chPlats.length > 0 && !chPlats.includes(prod.platform_id)) continue;
        if (chCats.length > 0 && prod.category_id && !chCats.includes(prod.category_id)) continue;
        if (!options.forceRun && !isWithinScheduleWindow(ch.schedule_start, ch.schedule_end, timezone)) {
          continue;
        }

        let chConfig: Record<string, string> = {};
        if (ch.encrypted_config) {
          try {
            chConfig = JSON.parse(decryptSecret(ch.encrypted_config));
          } catch {
            chConfig = {};
          }
        }

        const dispatch = await dispatchToChannel({
          channelType: ch.channel_type,
          destinationId: ch.destination_id,
          config: chConfig,
          messageText: variation.text,
        });

        await query(
          `insert into public.promotions (
             user_id, product_id, affiliate_link_id, channel_id, platform_id, category_id,
             product_title, product_image_url, original_price, promo_price, discount_percent,
             original_url, affiliate_url, message_text, message_hash, style_used,
             status, error_message, sent_at
           )
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
          [
            userId,
            prod.id,
            affiliateLinkId,
            ch.id,
            prod.platform_id,
            prod.category_id,
            prod.title,
            prod.image_url,
            prod.original_price,
            prod.promo_price,
            prod.discount_percent,
            prod.original_url,
            linkRes.affiliateUrl,
            variation.text,
            variation.hash,
            variation.style,
            dispatch.status,
            dispatch.ok ? null : dispatch.message,
            dispatch.status === 'sent' ? new Date().toISOString() : null,
          ]
        );

        if (dispatch.ok) {
          messagesSent += 1;
          await query('update public.channels set last_sent_at = now() where id = $1', [ch.id]);
        } else {
          errorsCount += 1;
          errorMessages.push(`Canal ${ch.name}: ${dispatch.message}`);
        }
      }
    }

    // 11. Finalizar job e agendar proxima execucao
    await query(
      `update public.automation_jobs
       set status = $1,
           products_found = $2,
           links_generated = $3,
           messages_sent = $4,
           errors_count = $5,
           error_log = $6,
           finished_at = now()
       where id = $7`,
      [
        errorsCount > 0 && messagesSent === 0 ? 'failed' : 'completed',
        productsFound,
        linksGenerated,
        messagesSent,
        errorsCount,
        errorMessages.length > 0 ? errorMessages.join(' | ') : null,
        jobId,
      ]
    );

    await query(
      `update public.robot_configs
       set last_run_at = now(),
           next_run_at = now() + ($1::int || ' minutes')::interval
       where id = $2`,
      [cfg.interval_minutes, cfg.id]
    );

    await query(
      `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
       values ($1, 'robot_run_completed', 'automation_job', $2, $3::jsonb)`,
      [
        userId,
        jobId,
        JSON.stringify({ productsFound, linksGenerated, messagesSent, errorsCount }),
      ]
    );

    return {
      ok: true,
      jobId,
      productsFound,
      linksGenerated,
      messagesSent,
      errorsCount,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Erro desconhecido no robô.';
    await query(
      `update public.automation_jobs
       set status = 'failed',
           errors_count = errors_count + 1,
           error_log = $1,
           finished_at = now()
       where id = $2`,
      [reason, jobId]
    );

    return {
      ok: false,
      jobId,
      reason,
      productsFound,
      linksGenerated,
      messagesSent,
      errorsCount: errorsCount + 1,
    };
  }
}
