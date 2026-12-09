import { NextResponse } from 'next/server';
import { createSession, hashPassword } from '@/lib/auth';
import { getPool, isDatabaseConfigured } from '@/lib/db';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Banco de dados não configurado. Defina DATABASE_URL em .env.local.' },
      { status: 503 }
    );
  }

  let body: { fullName?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 });
  }

  const fullName = body.fullName?.trim() || '';
  const email = body.email?.trim().toLowerCase() || '';
  const password = body.password || '';

  if (fullName.length < 2) {
    return NextResponse.json({ error: 'Informe seu nome completo.' }, { status: 400 });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 });
  }

  if (password.length < 8) {
    return NextResponse.json(
      { error: 'A senha deve ter pelo menos 8 caracteres.' },
      { status: 400 }
    );
  }

  const client = await getPool().connect();
  try {
    await client.query('begin');

    const existing = await client.query('select id from public.users where email = $1', [email]);
    if (existing.rows.length > 0) {
      await client.query('rollback');
      return NextResponse.json(
        { error: 'Já existe uma conta cadastrada com este e-mail.' },
        { status: 409 }
      );
    }

    const countRes = await client.query<{ count: string }>(
      'select count(*)::text as count from public.users'
    );
    const isFirstUser = Number(countRes.rows[0]?.count ?? 0) === 0;
    const role = isFirstUser ? 'admin' : 'user';

    const passwordHash = hashPassword(password);
    const { rows } = await client.query<{ id: string; email: string; full_name: string }>(
      `insert into public.users (email, password_hash, full_name, role)
       values ($1, $2, $3, $4)
       returning id, email, full_name`,
      [email, passwordHash, fullName, role]
    );

    const user = rows[0];

    await client.query('insert into public.robot_configs (user_id) values ($1)', [user.id]);
    await client.query(
      `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
       values ($1, 'user_registered', 'user', $2, $3::jsonb)`,
      [user.id, user.id, JSON.stringify({ email: user.email })]
    );

    await client.query('commit');

    await createSession(user.id, request.headers.get('user-agent'));

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    await client.query('rollback');
    console.error('[auth/register]', err);
    return NextResponse.json(
      { error: 'Não foi possível criar a conta. Tente novamente.' },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
