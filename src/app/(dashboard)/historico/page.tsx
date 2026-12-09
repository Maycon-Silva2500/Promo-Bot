import { redirect } from 'next/navigation';
import {
  PromotionsHistoryManager,
  type PromotionHistoryItem,
} from '@/components/PromotionsHistoryManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function HistoricoPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [promosRes, platsRes, catsRes] = await Promise.all([
    query<PromotionHistoryItem>(
      `select pm.id, pm.product_title, pm.product_image_url,
              pm.original_price::float8 as original_price,
              pm.promo_price::float8 as promo_price,
              pm.discount_percent::float8 as discount_percent,
              pm.original_url, pm.affiliate_url, pm.message_text,
              pm.style_used, pm.status, pm.error_message,
              pm.sent_at, pm.created_at,
              p.name as platform_name,
              c.name as category_name,
              ch.name as channel_name
       from public.promotions pm
       join public.platforms p on p.id = pm.platform_id
       left join public.categories c on c.id = pm.category_id
       left join public.channels ch on ch.id = pm.channel_id
       where pm.user_id = $1
       order by pm.created_at desc
       limit 100`,
      [user.id]
    ),
    query<{ id: number; name: string }>(
      'select id::int as id, name from public.platforms where is_active = true order by sort_order asc'
    ),
    query<{ id: number; name: string }>(
      `select id::int as id, name from public.categories
       where is_system = true or user_id = $1
       order by is_system desc, sort_order asc, name asc`,
      [user.id]
    ),
  ]);

  return (
    <PromotionsHistoryManager
      initialPromotions={promosRes.rows}
      platforms={platsRes.rows}
      categories={catsRes.rows}
    />
  );
}
