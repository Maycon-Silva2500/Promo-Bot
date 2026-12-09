import { NextResponse } from 'next/server';
import {
  generatePromotionalMessages,
  MESSAGE_STYLES,
  type MessageStyle,
} from '@/lib/ai/messageGenerator';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

const VALID_STYLES = new Set<string>(MESSAGE_STYLES.map((s) => s.id));

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: {
    productId?: string;
    title?: string;
    platformName?: string;
    categoryName?: string;
    originalPrice?: number | null;
    promoPrice?: number;
    discountPercent?: number | null;
    rating?: number | null;
    affiliateUrl?: string;
    style?: string;
    variationsCount?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const style: MessageStyle =
    body.style && VALID_STYLES.has(body.style)
      ? (body.style as MessageStyle)
      : 'achadinho';
  const variationsCount = Math.max(1, Math.min(Number(body.variationsCount ?? 3), 5));

  let productData = {
    title: body.title?.trim() || '',
    platformName: body.platformName?.trim() || null,
    categoryName: body.categoryName?.trim() || null,
    originalPrice:
      body.originalPrice != null && Number(body.originalPrice) > 0
        ? Number(body.originalPrice)
        : null,
    promoPrice: Number(body.promoPrice ?? 0),
    discountPercent:
      body.discountPercent != null ? Number(body.discountPercent) : null,
    rating: body.rating != null ? Number(body.rating) : null,
    affiliateUrl: body.affiliateUrl?.trim() || '',
  };

  if (body.productId) {
    const { rows } = await query<{
      title: string;
      platform_name: string;
      category_name: string | null;
      original_price: number | null;
      promo_price: number;
      discount_percent: number;
      rating: number | null;
      original_url: string;
      affiliate_url: string | null;
    }>(
      `select pr.title, p.name as platform_name, c.name as category_name,
              pr.original_price::float8 as original_price,
              pr.promo_price::float8 as promo_price,
              pr.discount_percent::float8 as discount_percent,
              pr.rating::float8 as rating,
              pr.original_url,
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
       where pr.id = $1 and pr.user_id = $2
       limit 1`,
      [body.productId, user.id]
    );

    const found = rows[0];
    if (!found) {
      return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 });
    }

    productData = {
      title: found.title,
      platformName: found.platform_name,
      categoryName: found.category_name,
      originalPrice: found.original_price,
      promoPrice: found.promo_price,
      discountPercent: found.discount_percent,
      rating: found.rating,
      affiliateUrl: body.affiliateUrl?.trim() || found.affiliate_url || found.original_url,
    };
  }

  if (productData.title.length < 3) {
    return NextResponse.json({ error: 'Informe o nome do produto.' }, { status: 400 });
  }

  if (!Number.isFinite(productData.promoPrice) || productData.promoPrice <= 0) {
    return NextResponse.json({ error: 'Informe o preço promocional real do produto.' }, { status: 400 });
  }

  if (!productData.affiliateUrl) {
    return NextResponse.json({ error: 'Informe o link de afiliado do produto.' }, { status: 400 });
  }

  // Busca hashes recentes do usuario para evitar repeticoes
  const { rows: hashRows } = await query<{ message_hash: string }>(
    `select message_hash
     from public.promotions
     where user_id = $1
     order by created_at desc
     limit 200`,
    [user.id]
  );

  const existingHashes = new Set(hashRows.map((r) => r.message_hash));

  const generated = await generatePromotionalMessages({
    product: productData,
    style,
    variationsCount,
    existingHashes,
  });

  // Atualiza estilo padrao no robot_configs
  await query(
    `update public.robot_configs
     set ai_style = $1,
         ai_variations_count = $2
     where user_id = $3`,
    [style, variationsCount, user.id]
  );

  return NextResponse.json({
    ok: true,
    providerUsed: generated.providerUsed,
    variations: generated.variations,
  });
}
