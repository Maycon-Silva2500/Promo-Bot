import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getCurrentUser, hashToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { query } from '@/lib/db';

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const cookieStore = await cookies();
  const currentRaw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentHash = currentRaw ? hashToken(currentRaw) : '';

  const { rowCount } = await query(
    'delete from public.sessions where user_id = $1 and token_hash <> $2',
    [user.id, currentHash]
  );

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'other_sessions_revoked', 'session', $2, $3::jsonb)`,
    [user.id, user.id, JSON.stringify({ revokedCount: rowCount ?? 0 })]
  );

  return NextResponse.json({ ok: true, revokedCount: rowCount ?? 0 });
}
