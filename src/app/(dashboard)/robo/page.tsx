import { redirect } from 'next/navigation';
import {
  RobotManager,
  type AutomationJobItem,
  type RobotConfigView,
} from '@/components/RobotManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function RoboPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [cfgRes, jobsRes, platsRes, catsRes, chansRes] = await Promise.all([
    query<RobotConfigView>(
      `select is_active, is_paused,
              selected_platform_ids, selected_category_ids, selected_channel_ids,
              offers_per_run, interval_minutes, daily_limit, active_days,
              to_char(start_hour, 'HH24:MI') as start_hour,
              to_char(end_hour, 'HH24:MI') as end_hour,
              ai_style, dedup_window_hours, last_run_at, next_run_at
       from public.robot_configs
       where user_id = $1
       limit 1`,
      [user.id]
    ),
    query<AutomationJobItem>(
      `select id, status, products_found, links_generated, messages_sent,
              errors_count, error_log, started_at, finished_at, created_at
       from public.automation_jobs
       where user_id = $1
       order by created_at desc
       limit 15`,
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
    query<{ id: string; name: string; channel_type: string }>(
      'select id, name, channel_type from public.channels where user_id = $1 order by created_at desc',
      [user.id]
    ),
  ]);

  const raw = cfgRes.rows[0];
  const initialConfig: RobotConfigView = raw
    ? {
        ...raw,
        selected_platform_ids: (raw.selected_platform_ids || []).map(Number),
        selected_category_ids: (raw.selected_category_ids || []).map(Number),
        selected_channel_ids: raw.selected_channel_ids || [],
        active_days: (raw.active_days || []).map(Number),
      }
    : {
        is_active: false,
        is_paused: false,
        selected_platform_ids: [],
        selected_category_ids: [],
        selected_channel_ids: [],
        offers_per_run: 5,
        interval_minutes: 30,
        daily_limit: 40,
        active_days: [1, 2, 3, 4, 5, 6, 0],
        start_hour: '08:00',
        end_hour: '22:00',
        ai_style: 'achadinho',
        dedup_window_hours: 72,
        last_run_at: null,
        next_run_at: null,
      };

  return (
    <RobotManager
      initialConfig={initialConfig}
      initialJobs={jobsRes.rows}
      platforms={platsRes.rows}
      categories={catsRes.rows}
      channels={chansRes.rows}
    />
  );
}
