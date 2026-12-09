import { redirect } from 'next/navigation';
import { StatsDashboard, type StatsPayload } from '@/components/StatsDashboard';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function EstatisticasPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [totalsRes, seriesRes, byPlatformRes, byCategoryRes] = await Promise.all([
    query<StatsPayload['totals']>(
      `select
         (select count(*)::int from public.products where user_id = $1) as products_total,
         (select count(*)::int from public.affiliate_links where user_id = $1 and status = 'valid') as links_total,
         (select count(*)::int from public.promotions where user_id = $1 and status in ('sent', 'manual_ready')) as promotions_published,
         (select count(*)::int from public.promotions where user_id = $1 and status = 'sent') as messages_sent,
         (select count(*)::int from public.promotions where user_id = $1 and status = 'failed') as send_errors,
         (select sum(clicks_count)::int from public.promotions where user_id = $1 and clicks_count is not null) as clicks_total,
         (select sum(commission_amount)::float8 from public.promotions where user_id = $1 and commission_amount is not null) as commissions_total`,
      [user.id]
    ),
    query<{ label: string; sent: number; failed: number }>(
      `select to_char(gs, 'DD/MM') as label,
              count(pm.id) filter (where pm.status in ('sent', 'manual_ready'))::int as sent,
              count(pm.id) filter (where pm.status = 'failed')::int as failed
       from generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') gs
       left join public.promotions pm
         on pm.user_id = $1 and date_trunc('day', pm.created_at) = gs
       group by gs
       order by gs asc`,
      [user.id]
    ),
    query<{ name: string; total: number }>(
      `select p.name, count(pm.id)::int as total
       from public.promotions pm
       join public.platforms p on p.id = pm.platform_id
       where pm.user_id = $1 and pm.status in ('sent', 'manual_ready')
       group by p.name
       order by total desc`,
      [user.id]
    ),
    query<{ name: string; total: number }>(
      `select coalesce(c.name, 'Sem categoria') as name, count(pm.id)::int as total
       from public.promotions pm
       left join public.categories c on c.id = pm.category_id
       where pm.user_id = $1 and pm.status in ('sent', 'manual_ready')
       group by coalesce(c.name, 'Sem categoria')
       order by total desc`,
      [user.id]
    ),
  ]);

  const initialData: StatsPayload = {
    period: 'daily',
    totals: totalsRes.rows[0] ?? {
      products_total: 0,
      links_total: 0,
      promotions_published: 0,
      messages_sent: 0,
      send_errors: 0,
      clicks_total: null,
      commissions_total: null,
    },
    series: seriesRes.rows,
    byPlatform: byPlatformRes.rows,
    byCategory: byCategoryRes.rows,
  };

  return <StatsDashboard initialData={initialData} />;
}
