import { redirect } from 'next/navigation';
import { ChannelsManager, type ChannelItem } from '@/components/ChannelsManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function CanaisPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [channelsRes, catsRes, platsRes] = await Promise.all([
    query<ChannelItem>(
      `select c.id, c.name, c.channel_type, c.destination_id,
              (c.encrypted_config is not null) as has_config,
              c.allowed_category_ids, c.allowed_platform_ids,
              to_char(c.schedule_start, 'HH24:MI') as schedule_start,
              to_char(c.schedule_end, 'HH24:MI') as schedule_end,
              c.interval_minutes, c.daily_limit, c.is_active,
              c.last_sent_at,
              coalesce(s.sent_today, 0)::int as sent_today,
              coalesce(s.sent_total, 0)::int as sent_total
       from public.channels c
       left join (
         select channel_id,
                count(*) filter (where status in ('sent', 'manual_ready') and created_at >= date_trunc('day', now())) as sent_today,
                count(*) filter (where status in ('sent', 'manual_ready')) as sent_total
         from public.promotions
         where user_id = $1
         group by channel_id
       ) s on s.channel_id = c.id
       where c.user_id = $1
       order by c.created_at desc`,
      [user.id]
    ),
    query<{ id: number; name: string }>(
      `select id::int as id, name
       from public.categories
       where is_system = true or user_id = $1
       order by is_system desc, sort_order asc, name asc`,
      [user.id]
    ),
    query<{ id: number; name: string }>(
      'select id::int as id, name from public.platforms where is_active = true order by sort_order asc'
    ),
  ]);

  const channels = channelsRes.rows.map((r) => ({
    ...r,
    allowed_category_ids: (r.allowed_category_ids || []).map(Number),
    allowed_platform_ids: (r.allowed_platform_ids || []).map(Number),
  }));

  return (
    <ChannelsManager
      initialChannels={channels}
      categories={catsRes.rows}
      platforms={platsRes.rows}
    />
  );
}
