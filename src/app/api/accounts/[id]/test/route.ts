import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import { testPlatformConnection } from '@/lib/platforms/registry';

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
    affiliate_id: string;
    account_label: string;
    encrypted_credentials: string | null;
    platform_slug: string;
    platform_name: string;
  }>(
    `select a.id, a.affiliate_id, a.account_label, a.encrypted_credentials,
            p.slug as platform_slug, p.name as platform_name
     from public.affiliate_accounts a
     join public.platforms p on p.id = a.platform_id
     where a.id = $1 and a.user_id = $2`,
    [id, user.id]
  );

  const account = rows[0];
  if (!account) {
    return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });
  }

  let credentials: Record<string, string> = {};
  if (account.encrypted_credentials) {
    try {
      credentials = JSON.parse(decryptSecret(account.encrypted_credentials));
    } catch {
      return NextResponse.json(
        { error: 'Não foi possível descriptografar as credenciais salvas. Reconecte a conta.' },
        { status: 500 }
      );
    }
  }

  const result = await testPlatformConnection(
    account.platform_slug,
    account.affiliate_id,
    credentials
  );

  await query(
    `update public.affiliate_accounts
     set status = $1,
         last_tested_at = now(),
         last_error = $2
     where id = $3 and user_id = $4`,
    [result.status, result.ok ? null : result.message, account.id, user.id]
  );

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'account_tested', 'affiliate_account', $2, $3::jsonb)`,
    [
      user.id,
      account.id,
      JSON.stringify({
        platform: account.platform_name,
        account_label: account.account_label,
        ok: result.ok,
        status: result.status,
      }),
    ]
  );

  return NextResponse.json({
    ok: result.ok,
    status: result.status,
    message: result.message,
    testedAt: new Date().toISOString(),
  });
}
