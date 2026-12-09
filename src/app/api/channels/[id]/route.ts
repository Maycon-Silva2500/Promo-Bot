import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  let body: {
    isActive?: boolean;
    scheduleStart?: string;
    scheduleEnd?: string;
    intervalMinutes?: number;
    dailyLimit?: number;
    allowedCategoryIds?: number[];
    allowedPlatformIds?: number[];
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const { rows: existing } = await query<{ id: string; name: string }>(
    'select id, name from public.channels where id = $1 and user_id = $2',
    [id, user.id]
  );

  if (existing.length === 0) {
    return NextResponse.json({ error: 'Canal não encontrado.' }, { status: 404 });
  }

  await query(
    `update public.channels
     set is_active = coalesce($1, is_active),
         schedule_start = coalesce($2::time, schedule_start),
         schedule_end = coalesce($3::time, schedule_end),
         interval_minutes = coalesce($4, interval_minutes),
         daily_limit = coalesce($5, daily_limit),
         allowed_category_ids = coalesce($6::bigint[], allowed_category_ids),
         allowed_platform_ids = coalesce($7::bigint[], allowed_platform_ids)
     where id = $8 and user_id = $9`,
    [
      typeof body.isActive === 'boolean' ? body.isActive : null,
      body.scheduleStart ?? null,
      body.scheduleEnd ?? null,
      body.intervalMinutes != null ? Math.max(1, Number(body.intervalMinutes)) : null,
      body.dailyLimit != null ? Math.max(1, Number(body.dailyLimit)) : null,
      Array.isArray(body.allowedCategoryIds) ? body.allowedCategoryIds.map(Number) : null,
      Array.isArray(body.allowedPlatformIds) ? body.allowedPlatformIds.map(Number) : null,
      id,
      user.id,
    ]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const { rowCount } = await query(
    'delete from public.channels where id = $1 and user_id = $2',
    [id, user.id]
  );

  if (!rowCount) {
    return NextResponse.json({ error: 'Canal não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
