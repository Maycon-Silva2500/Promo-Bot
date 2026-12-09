import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import type { SupportedPlatformSlug } from '@/lib/links/generator';
import {
  searchPlatformProducts,
  type PlatformSearchReport,
  type SearchFilters,
} from '@/lib/products/searchEngine';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: {
    categoryIds?: number[];
    platformIds?: number[];
    keyword?: string;
    minPrice?: number | null;
    maxPrice?: number | null;
    minDiscount?: number;
    minRating?: number | null;
    onlyInStock?: boolean;
    preferBestsellers?: boolean;
    limit?: number;
    savePreferences?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const categoryIds = Array.isArray(body.categoryIds)
    ? body.categoryIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const platformIds = Array.isArray(body.platformIds)
    ? body.platformIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  const minPrice = body.minPrice != null && body.minPrice !== 0 ? Number(body.minPrice) : null;
  const maxPrice = body.maxPrice != null && body.maxPrice !== 0 ? Number(body.maxPrice) : null;
  const minDiscount = Math.max(0, Number(body.minDiscount ?? 0));
  const minRating = body.minRating != null ? Number(body.minRating) : null;
  const onlyInStock = body.onlyInStock !== false;
  const preferBestsellers = body.preferBestsellers !== false;
  const limit = Math.max(1, Math.min(Number(body.limit ?? 10), 30));

  if (body.savePreferences !== false) {
    await query(
      `update public.robot_configs
       set selected_category_ids = $1::bigint[],
           selected_platform_ids = $2::bigint[],
           min_price = $3,
           max_price = $4,
           min_discount = $5,
           min_rating = $6,
           only_in_stock = $7,
           prefer_bestsellers = $8,
           offers_per_run = $9
       where user_id = $10`,
      [
        categoryIds,
        platformIds,
        minPrice,
        maxPrice,
        minDiscount,
        minRating,
        onlyInStock,
        preferBestsellers,
        limit,
        user.id,
      ]
    );
  }

  // Busca contas ativas do usuario (filtradas pelas plataformas prioritarias se selecionadas)
  const accountsQuery =
    platformIds.length > 0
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
                  a.id, a.platform_id, p.slug as platform_slug, p.name as platform_name,
                  a.account_label, a.affiliate_id, a.encrypted_credentials
           from public.affiliate_accounts a
           join public.platforms p on p.id = a.platform_id
           where a.user_id = $1 and a.status <> 'disconnected' and a.platform_id = any($2::bigint[])
           order by a.platform_id, (a.status = 'connected') desc, a.updated_at desc`,
          [user.id, platformIds]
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
                  a.id, a.platform_id, p.slug as platform_slug, p.name as platform_name,
                  a.account_label, a.affiliate_id, a.encrypted_credentials
           from public.affiliate_accounts a
           join public.platforms p on p.id = a.platform_id
           where a.user_id = $1 and a.status <> 'disconnected'
           order by a.platform_id, (a.status = 'connected') desc, a.updated_at desc`,
          [user.id]
        );

  if (accountsQuery.rows.length === 0) {
    return NextResponse.json(
      {
        error:
          'Nenhuma conta de afiliado ativa encontrada para busca. Conecte ao menos uma conta em "Minhas contas".',
      },
      { status: 422 }
    );
  }

  // Carrega nomes/slugs das categorias selecionadas
  const catRows =
    categoryIds.length > 0
      ? (
          await query<{ id: number; slug: string; name: string }>(
            'select id, slug, name from public.categories where id = any($1::bigint[])',
            [categoryIds]
          )
        ).rows
      : [];

  const filters: SearchFilters = {
    categorySlugs: catRows.map((c) => c.slug),
    categoryNames: catRows.map((c) => c.name),
    keyword: body.keyword?.trim() || undefined,
    minPrice,
    maxPrice,
    minDiscount,
    minRating,
    onlyInStock,
    preferBestsellers,
    limit,
  };

  const reports: PlatformSearchReport[] = [];
  let totalSaved = 0;
  const firstCategoryId = catRows[0]?.id ?? null;

  for (const acc of accountsQuery.rows) {
    let creds: Record<string, string> = {};
    if (acc.encrypted_credentials) {
      try {
        creds = JSON.parse(decryptSecret(acc.encrypted_credentials));
      } catch {
        creds = {};
      }
    }

    const { products, report } = await searchPlatformProducts({
      platformId: acc.platform_id,
      platformSlug: acc.platform_slug,
      platformName: acc.platform_name,
      accountLabel: acc.account_label,
      affiliateId: acc.affiliate_id,
      credentials: creds,
      filters,
    });

    reports.push(report);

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
           image_url = excluded.image_url,
           original_price = excluded.original_price,
           promo_price = excluded.promo_price,
           discount_percent = excluded.discount_percent,
           rating = excluded.rating,
           sales_count = excluded.sales_count,
           in_stock = excluded.in_stock,
           last_verified_at = now()`,
        [
          user.id,
          prod.platformId,
          firstCategoryId,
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
      totalSaved += 1;
    }
  }

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'product_search_run', 'robot', $2, $3::jsonb)`,
    [
      user.id,
      user.id,
      JSON.stringify({ totalSaved, platformsChecked: reports.length }),
    ]
  );

  return NextResponse.json({
    ok: true,
    totalFound: totalSaved,
    reports,
  });
}
