import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';

const VALID_TYPES = new Set(['telegram', 'whatsapp_business', 'whatsapp_manual', 'webhook']);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { rows } = await query(
    `select c.id, c.name, c.channel_type, c.destination_id,
            (c.encrypted_config is not null) as has_config,
            c.allowed_category_ids, c.allowed_platform_ids,
            to_char(c.schedule_start, 'HH24:MI') as schedule_start,
            to_char(c.schedule_end, 'HH24:MI') as schedule_end,
            c.interval_minutes, c.daily_limit, c.is_active,
            c.last_sent_at, c.created_at,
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
  );

  return NextResponse.json({
    channels: rows.map((r) => ({
      ...r,
      allowed_category_ids: (r.allowed_category_ids || []).map(Number),
      allowed_platform_ids: (r.allowed_platform_ids || []).map(Number),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: {
    name?: string;
    channelType?: string;
    destinationId?: string;
    config?: Record<string, string>;
    allowedCategoryIds?: number[];
    allowedPlatformIds?: number[];
    scheduleStart?: string;
    scheduleEnd?: string;
    intervalMinutes?: number;
    dailyLimit?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const name = body.name?.trim() || '';
  const channelType = body.channelType || '';
  const destinationId = body.destinationId?.trim() || null;

  if (name.length < 2) {
    return NextResponse.json({ error: 'Informe um nome para identificar o canal ou grupo.' }, { status: 400 });
  }

  if (!VALID_TYPES.has(channelType)) {
    return NextResponse.json({ error: 'Tipo de canal inválido.' }, { status: 400 });
  }

  const cleanConfig: Record<string, string> = {};
  if (body.config && typeof body.config === 'object') {
    for (const [k, v] of Object.entries(body.config)) {
      const trimmed = String(v ?? '').trim();
      if (trimmed) cleanConfig[k] = trimmed;
    }
  }

  if (channelType === 'telegram' && (!cleanConfig.bot_token || !destinationId)) {
    return NextResponse.json(
      { error: 'Para Telegram, informe o Bot Token e o Chat ID (ou @canal).' },
      { status: 400 }
    );
  }

  if (
    channelType === 'whatsapp_business' &&
    (!cleanConfig.access_token || !cleanConfig.phone_number_id || !destinationId)
  ) {
    return NextResponse.json(
      { error: 'Para WhatsApp Business Cloud API, informe Access Token, Phone Number ID e destino.' },
      { status: 400 }
    );
  }

  if (channelType === 'webhook' && (!destinationId || !/^https?:\/\//i.test(destinationId))) {
    return NextResponse.json({ error: 'Informe uma URL de Webhook válida.' }, { status: 400 });
  }

  const encryptedConfig =
    Object.keys(cleanConfig).length > 0 ? encryptSecret(JSON.stringify(cleanConfig)) : null;

  const allowedCategoryIds = Array.isArray(body.allowedCategoryIds)
    ? body.allowedCategoryIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const allowedPlatformIds = Array.isArray(body.allowedPlatformIds)
    ? body.allowedPlatformIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  const scheduleStart = body.scheduleStart || '08:00';
  const scheduleEnd = body.scheduleEnd || '22:00';
  const intervalMinutes = Math.max(1, Number(body.intervalMinutes ?? 15));
  const dailyLimit = Math.max(1, Number(body.dailyLimit ?? 30));

  const { rows } = await query<{ id: string }>(
    `insert into public.channels (
       user_id, name, channel_type, destination_id, encrypted_config,
       allowed_category_ids, allowed_platform_ids,
       schedule_start, schedule_end, interval_minutes, daily_limit, is_active
     )
     values ($1, $2, $3, $4, $5, $6::bigint[], $7::bigint[], $8::time, $9::time, $10, $11, true)
     returning id`,
    [
      user.id,
      name,
      channelType,
      destinationId,
      encryptedConfig,
      allowedCategoryIds,
      allowedPlatformIds,
      scheduleStart,
      scheduleEnd,
      intervalMinutes,
      dailyLimit,
    ]
  );

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'channel_created', 'channel', $2, $3::jsonb)`,
    [user.id, rows[0].id, JSON.stringify({ name, channelType })]
  );

  return NextResponse.json({ ok: true, id: rows[0].id }, { status: 201 });
}
