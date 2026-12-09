import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { runRobotForUser } from '@/lib/robot/runner';

async function handleCron(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get('authorization') || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }
  }

  const { rows } = await query<{ user_id: string }>(
    `select user_id
     from public.robot_configs
     where is_active = true
       and is_paused = false
       and (next_run_at is null or next_run_at <= now())
     limit 20`
  );

  const results = [];
  for (const row of rows) {
    const summary = await runRobotForUser(row.user_id, { forceRun: false });
    results.push({ userId: row.user_id, ...summary });
  }

  return NextResponse.json({
    ok: true,
    processedUsers: results.length,
    results,
  });
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
