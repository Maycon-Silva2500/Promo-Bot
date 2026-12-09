import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import {
  detectPlatformFromUrl,
  generateAffiliateLink,
  type SupportedPlatformSlug,
} from '@/lib/links/generator';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const platformId = searchParams.get('platformId');
  const categoryId = searchParams.get('categoryId');

  const conditions = ['pr.user_id = $1'];
  const values: unknown[] = [user.id];

  if (platformId && Number.isInteger(Number(platformId))) {
    values.push(Number(platformId));
    conditions.push(`pr.platform_id = $${values.length}`);
  }

  if (categoryId && Number.isInteger(Number(categoryId))) {
    values.push(Number(categoryId));
    conditions.push(`pr.category_id = $${values.length}`);
  }

  const { rows } = await query(
    `select pr.id, pr.platform_id, p.slug as platform_slug, p.name as platform_name,
            pr.category_id, c.name as category_name,
            pr.external_id, pr.title, pr.image_url, pr.original_url,
            pr.original_price::float8 as original_price,
            pr.promo_price::float8 as promo_price,
            pr.discount_percent::float8 as discount_percent,
            pr.rating::float8 as rating, pr.review_count, pr.sales_count,
            pr.in_stock, pr.last_verified_at, pr.created_at,
            (
              select al.affiliate_url
              from public.affiliate_links al
              where al.product_id = pr.id and al.status = 'valid'
              order by al.created_at desc
              limit 1
            ) as affiliate_url
     from public.products pr
     join public.platforms p on p.id = pr.platform_id
     left join public.categories c on c.id = pr.category_id
     where ${conditions.join(' and ')}
     order by pr.updated_at desc
     limit 80`,
    values
  );

  return NextResponse.json({ products: rows });
}

/**
 * Curadoria semiautomatica: cadastra um produto oficial (ex: Magalu, KaBuM, Amazon)
 * e converte automaticamente o link usando a conta conectada do usuario.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: {
    title?: string;
    originalUrl?: string;
    promoPrice?: number;
    originalPrice?: number | null;
    imageUrl?: string | null;
    categoryId?: number | null;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const title = body.title?.trim() || '';
  const originalUrl = body.originalUrl?.trim() || '';
  const promoPrice = Number(body.promoPrice);
  const originalPrice =
    body.originalPrice != null && Number(body.originalPrice) > promoPrice
      ? Number(body.originalPrice)
      : null;

  if (title.length < 3) {
    return NextResponse.json({ error: 'Informe o nome do produto.' }, { status: 400 });
  }

  if (!Number.isFinite(promoPrice) || promoPrice <= 0) {
    return NextResponse.json({ error: 'Informe um preço promocional válido.' }, { status: 400 });
  }

  const detected = detectPlatformFromUrl(originalUrl);
  if (!detected.validUrl || !detected.platformSlug) {
    return NextResponse.json(
      {
        error:
          'URL inválida ou plataforma não suportada. Use um link oficial da Shopee, Amazon, Mercado Livre, AliExpress, Magalu ou KaBuM.',
      },
      { status: 400 }
    );
  }

  const { rows: platformRows } = await query<{ id: number; slug: SupportedPlatformSlug; name: string }>(
    'select id, slug, name from public.platforms where slug = $1 limit 1',
    [detected.platformSlug]
  );

  const platform = platformRows[0];
  if (!platform) {
    return NextResponse.json({ error: 'Plataforma não encontrada.' }, { status: 404 });
  }

  const discountPercent =
    originalPrice && originalPrice > promoPrice
      ? Number((((originalPrice - promoPrice) / originalPrice) * 100).toFixed(2))
      : 0;

  const externalId =
    'manual-' + crypto.createHash('sha256').update(originalUrl).digest('hex').slice(0, 16);

  const { rows: prodRows } = await query<{ id: string }>(
    `insert into public.products (
       user_id, platform_id, category_id, external_id, title,
       image_url, original_url, original_price, promo_price,
       discount_percent, in_stock, last_verified_at
     )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, now())
     on conflict (user_id, platform_id, external_id)
     do update set
       title = excluded.title,
       category_id = excluded.category_id,
       image_url = excluded.image_url,
       original_price = excluded.original_price,
       promo_price = excluded.promo_price,
       discount_percent = excluded.discount_percent,
       last_verified_at = now()
     returning id`,
    [
      user.id,
      platform.id,
      body.categoryId ? Number(body.categoryId) : null,
      externalId,
      title,
      body.imageUrl?.trim() || null,
      originalUrl,
      originalPrice,
      promoPrice,
      discountPercent,
    ]
  );

  const productId = prodRows[0].id;

  // Tenta gerar link de afiliado automaticamente se o usuario tiver conta ativa dessa plataforma
  let affiliateUrl: string | null = null;
  let linkError: string | null = null;

  const { rows: accRows } = await query<{
    id: string;
    affiliate_id: string;
    encrypted_credentials: string | null;
  }>(
    `select id, affiliate_id, encrypted_credentials
     from public.affiliate_accounts
     where user_id = $1 and platform_id = $2 and status <> 'disconnected'
     order by (status = 'connected') desc, updated_at desc
     limit 1`,
    [user.id, platform.id]
  );

  if (accRows[0]) {
    let creds: Record<string, string> = {};
    if (accRows[0].encrypted_credentials) {
      try {
        creds = JSON.parse(decryptSecret(accRows[0].encrypted_credentials));
      } catch {
        creds = {};
      }
    }
    const gen = await generateAffiliateLink({
      rawUrl: originalUrl,
      platformSlug: platform.slug,
      affiliateId: accRows[0].affiliate_id,
      credentials: creds,
    });
    affiliateUrl = gen.affiliateUrl;
    linkError = gen.errorReason;

    await query(
      `insert into public.affiliate_links (
         user_id, affiliate_account_id, product_id, original_url,
         affiliate_url, status, error_reason
       )
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        user.id,
        accRows[0].id,
        productId,
        gen.normalizedUrl,
        gen.affiliateUrl,
        gen.ok ? 'valid' : 'failed',
        gen.errorReason,
      ]
    );
  }

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'product_curated', 'product', $2, $3::jsonb)`,
    [
      user.id,
      productId,
      JSON.stringify({ title, platform: platform.name, hasAffiliateLink: Boolean(affiliateUrl) }),
    ]
  );

  return NextResponse.json(
    {
      ok: true,
      productId,
      platformName: platform.name,
      affiliateUrl,
      linkError,
    },
    { status: 201 }
  );
}
