import { NextResponse } from 'next/server';
import { createSession, verifyPassword } from '@/lib/auth';
import { isDatabaseConfigured, query } from '@/lib/db';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Banco de dados não configurado. Defina DATABASE_URL em .env.local.' },
      { status: 503 }
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() || '';
  const password = body.password || '';

  if (!email || !password) {
    return NextResponse.json({ error: 'Informe e-mail e senha.' }, { status: 400 });
  }

  const { rows } = await query<{
    id: string;
    email: string;
    full_name: string;
    password_hash: string;
  }>(
    'select id, email, full_name, password_hash from public.users where email = $1 limit 1',
    [email]
  );

  const user = rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json(
      { error: 'E-mail ou senha inválidos. Verifique seus dados e tente novamente.' },
      { status: 401 }
    );
  }

  await createSession(user.id, request.headers.get('user-agent'));
  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id)
     values ($1, 'user_login', 'user', $2)`,
    [user.id, user.id]
  );

  return NextResponse.json({
    user: { id: user.id, email: user.email, full_name: user.full_name },
  });
}
