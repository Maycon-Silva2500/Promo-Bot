import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { hashToken } from '@/lib/auth';
import { isDatabaseConfigured, query } from '@/lib/db';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Banco de dados não configurado.' },
      { status: 503 }
    );
  }

  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() || '';
  if (!email) {
    return NextResponse.json({ error: 'Informe seu e-mail.' }, { status: 400 });
  }

  const { rows } = await query<{ id: string }>(
    'select id from public.users where email = $1 limit 1',
    [email]
  );

  if (rows[0]) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await query(
      `insert into public.password_reset_tokens (user_id, token_hash, expires_at)
       values ($1, $2, $3)`,
      [rows[0].id, hashToken(rawToken), expiresAt.toISOString()]
    );
  }

  return NextResponse.json({
    message:
      'Se o e-mail estiver cadastrado, um token seguro de recuperação foi gerado. Para envio automático por e-mail em produção, configure um provedor SMTP/Resend na Etapa 9.',
  });
}
