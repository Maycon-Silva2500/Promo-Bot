import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { dispatchToChannel } from '@/lib/channels/dispatcher';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import type { ChannelType } from '@/types/database';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const { rows } = await query<{
    id: string;
    name: string;
    channel_type: ChannelType;
    destination_id: string | null;
    encrypted_config: string | null;
  }>(
    `select id, name, channel_type, destination_id, encrypted_config
     from public.channels
     where id = $1 and user_id = $2`,
    [id, user.id]
  );

  const channel = rows[0];
  if (!channel) {
    return NextResponse.json({ error: 'Canal não encontrado.' }, { status: 404 });
  }

  let config: Record<string, string> = {};
  if (channel.encrypted_config) {
    try {
      config = JSON.parse(decryptSecret(channel.encrypted_config));
    } catch {
      return NextResponse.json(
        { error: 'Não foi possível descriptografar a configuração deste canal.' },
        { status: 500 }
      );
    }
  }

  const testMessage = `✅ Teste de conexão PromoBot\nCanal: ${channel.name}\nIntegração autorizada verificada com sucesso!`;
  const result = await dispatchToChannel({
    channelType: channel.channel_type,
    destinationId: channel.destination_id,
    config,
    messageText: testMessage,
  });

  if (result.ok && result.status === 'sent') {
    await query('update public.channels set last_sent_at = now() where id = $1', [channel.id]);
  }

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'channel_tested', 'channel', $2, $3::jsonb)`,
    [user.id, channel.id, JSON.stringify({ name: channel.name, ok: result.ok, status: result.status })]
  );

  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}
