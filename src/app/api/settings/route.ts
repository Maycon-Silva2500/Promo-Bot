import { NextResponse } from 'next/server';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { query } from '@/lib/db';

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: { fullName?: string; timezone?: string; theme?: 'dark' | 'light' };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const fullName = body.fullName?.trim() || user.full_name;
  const timezone = body.timezone?.trim() || user.timezone;
  const theme = body.theme === 'light' || body.theme === 'dark' ? body.theme : user.theme;

  await query(
    `update public.users
     set full_name = $1, timezone = $2, theme = $3
     where id = $4`,
    [fullName, timezone, theme, user.id]
  );

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'profile_updated', 'user', $2, $3::jsonb)`,
    [user.id, user.id, JSON.stringify({ timezone, theme })]
  );

  return NextResponse.json({ ok: true });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const currentPassword = body.currentPassword || '';
  const newPassword = body.newPassword || '';

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: 'A nova senha deve ter pelo menos 8 caracteres.' },
      { status: 400 }
    );
  }

  const { rows } = await query<{ password_hash: string }>(
    'select password_hash from public.users where id = $1 limit 1',
    [user.id]
  );

  if (!rows[0] || !verifyPassword(currentPassword, rows[0].password_hash)) {
    return NextResponse.json({ error: 'Senha atual incorreta.' }, { status: 401 });
  }

  await query('update public.users set password_hash = $1 where id = $2', [
    hashPassword(newPassword),
    user.id,
  ]);

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id)
     values ($1, 'password_changed', 'user', $2)`,
    [user.id, user.id]
  );

  return NextResponse.json({ ok: true });
}
