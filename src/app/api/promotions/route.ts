import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const platformId = searchParams.get('platformId');
  const categoryId = searchParams.get('categoryId');
  const status = searchParams.get('status');
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  const conditions = ['pm.user_id = $1'];
  const values: unknown[] = [user.id];

  if (platformId && Number.isInteger(Number(platformId))) {
    values.push(Number(platformId));
    conditions.push(`pm.platform_id = $${values.length}`);
  }
  if (categoryId && Number.isInteger(Number(categoryId))) {
    values.push(Number(categoryId));
    conditions.push(`pm.category_id = $${values.length}`);
  }
  if (status) {
    values.push(status);
    conditions.push(`pm.status = $${values.length}`);
  }
  if (from) {
    values.push(from);
    conditions.push(`pm.created_at >= $${values.length}::date`);
  }
  if (to) {
    values.push(to);
    conditions.push(`pm.created_at < ($${values.length}::date + interval '1 day')`);
  }

  const { rows } = await query(
    `select pm.id, pm.product_title, pm.product_image_url,
            pm.original_price::float8 as original_price,
            pm.promo_price::float8 as promo_price,
            pm.discount_percent::float8 as discount_percent,
            pm.original_url, pm.affiliate_url, pm.message_text,
            pm.style_used, pm.status, pm.error_message,
            pm.clicks_count, pm.commission_amount::float8 as commission_amount,
            pm.sent_at, pm.created_at,
            p.name as platform_name,
            c.name as category_name,
            ch.name as channel_name
     from public.promotions pm
     join public.platforms p on p.id = pm.platform_id
     left join public.categories c on c.id = pm.category_id
     left join public.channels ch on ch.id = pm.channel_id
     where ${conditions.join(' and ')}
     order by pm.created_at desc
     limit 100`,
    values
  );

  return NextResponse.json({ promotions: rows });
}
