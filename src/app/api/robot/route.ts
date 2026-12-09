import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const [cfgRes, jobsRes] = await Promise.all([
    query(
      `select id, is_active, is_paused,
              selected_platform_ids, selected_category_ids, selected_channel_ids,
              min_price::float8 as min_price, max_price::float8 as max_price,
              min_discount::float8 as min_discount, min_rating::float8 as min_rating,
              only_in_stock, prefer_bestsellers, offers_per_run, interval_minutes,
              daily_limit, active_days,
              to_char(start_hour, 'HH24:MI') as start_hour,
              to_char(end_hour, 'HH24:MI') as end_hour,
              ai_style, ai_variations_count, dedup_window_hours,
              last_run_at, next_run_at
       from public.robot_configs
       where user_id = $1
       limit 1`,
      [user.id]
    ),
    query(
      `select id, status, products_found, links_generated, messages_sent,
              errors_count, error_log, started_at, finished_at, created_at
       from public.automation_jobs
       where user_id = $1
       order by created_at desc
       limit 15`,
      [user.id]
    ),
  ]);

  const cfg = cfgRes.rows[0];
  return NextResponse.json({
    config: cfg
      ? {
          ...cfg,
          selected_platform_ids: (cfg.selected_platform_ids || []).map(Number),
          selected_category_ids: (cfg.selected_category_ids || []).map(Number),
          active_days: (cfg.active_days || []).map(Number),
        }
      : null,
    jobs: jobsRes.rows,
  });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: {
    isActive?: boolean;
    isPaused?: boolean;
    selectedPlatformIds?: number[];
    selectedCategoryIds?: number[];
    selectedChannelIds?: string[];
    offersPerRun?: number;
    intervalMinutes?: number;
    dailyLimit?: number;
    activeDays?: number[];
    startHour?: string;
    endHour?: string;
    aiStyle?: string;
    dedupWindowHours?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  await query(
    `update public.robot_configs
     set is_active = coalesce($1, is_active),
         is_paused = coalesce($2, is_paused),
         selected_platform_ids = coalesce($3::bigint[], selected_platform_ids),
         selected_category_ids = coalesce($4::bigint[], selected_category_ids),
         selected_channel_ids = coalesce($5::uuid[], selected_channel_ids),
         offers_per_run = coalesce($6, offers_per_run),
         interval_minutes = coalesce($7, interval_minutes),
         daily_limit = coalesce($8, daily_limit),
         active_days = coalesce($9::int[], active_days),
         start_hour = coalesce($10::time, start_hour),
         end_hour = coalesce($11::time, end_hour),
         ai_style = coalesce($12, ai_style),
         dedup_window_hours = coalesce($13, dedup_window_hours),
         next_run_at = case
           when coalesce($1, is_active) = true and coalesce($2, is_paused) = false
           then coalesce(next_run_at, now())
           else next_run_at
         end
     where user_id = $14`,
    [
      typeof body.isActive === 'boolean' ? body.isActive : null,
      typeof body.isPaused === 'boolean' ? body.isPaused : null,
      Array.isArray(body.selectedPlatformIds) ? body.selectedPlatformIds.map(Number) : null,
      Array.isArray(body.selectedCategoryIds) ? body.selectedCategoryIds.map(Number) : null,
      Array.isArray(body.selectedChannelIds) ? body.selectedChannelIds : null,
      body.offersPerRun != null ? Math.max(1, Math.min(50, Number(body.offersPerRun))) : null,
      body.intervalMinutes != null ? Math.max(5, Number(body.intervalMinutes)) : null,
      body.dailyLimit != null ? Math.max(1, Number(body.dailyLimit)) : null,
      Array.isArray(body.activeDays) ? body.activeDays.map(Number) : null,
      body.startHour ?? null,
      body.endHour ?? null,
      body.aiStyle ?? null,
      body.dedupWindowHours != null ? Math.max(1, Number(body.dedupWindowHours)) : null,
      user.id,
    ]
  );

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'robot_config_updated', 'robot_config', $2, $3::jsonb)`,
    [
      user.id,
      user.id,
      JSON.stringify({ isActive: body.isActive, isPaused: body.isPaused }),
    ]
  );

  return NextResponse.json({ ok: true });
}
