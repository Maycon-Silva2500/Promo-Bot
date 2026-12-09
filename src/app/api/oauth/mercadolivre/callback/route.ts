import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret, encryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';

const OAUTH_STATE_COOKIE = 'promobot_ml_oauth_state';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  const { searchParams, origin } = new URL(request.url);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/$/, '');

  if (!user) {
    return NextResponse.redirect(`${appUrl}/login`);
  }

  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const cookieStore = await cookies();
  const rawState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE);

  if (!code || !state || !rawState) {
    return NextResponse.redirect(`${appUrl}/contas?oauth_error=estado_invalido`);
  }

  let parsedState: { nonce: string; accountId: string };
  try {
    parsedState = JSON.parse(rawState);
  } catch {
    return NextResponse.redirect(`${appUrl}/contas?oauth_error=estado_corrompido`);
  }

  if (parsedState.nonce !== state) {
    return NextResponse.redirect(`${appUrl}/contas?oauth_error=csrf_mismatch`);
  }

  const { rows } = await query<{
    id: string;
    account_label: string;
    encrypted_credentials: string | null;
  }>(
    `select id, account_label, encrypted_credentials
     from public.affiliate_accounts
     where id = $1 and user_id = $2`,
    [parsedState.accountId, user.id]
  );

  const account = rows[0];
  if (!account || !account.encrypted_credentials) {
    return NextResponse.redirect(`${appUrl}/contas?oauth_error=conta_nao_encontrada`);
  }

  let creds: Record<string, string> = {};
  try {
    creds = JSON.parse(decryptSecret(account.encrypted_credentials));
  } catch {
    return NextResponse.redirect(`${appUrl}/contas?oauth_error=erro_credenciais`);
  }

  const redirectUri = `${appUrl}/api/oauth/mercadolivre/callback`;

  try {
    const tokenRes = await fetch('https://api.mercadolibre.com/oauth/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: creds.client_id || '',
        client_secret: creds.client_secret || '',
        code,
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData?.access_token) {
      await query(
        `update public.affiliate_accounts
         set status = 'error',
             last_error = $1,
             last_tested_at = now()
         where id = $2 and user_id = $3`,
        [
          `OAuth Mercado Livre falhou: ${tokenData?.message || `HTTP ${tokenRes.status}`}`,
          account.id,
          user.id,
        ]
      );
      return NextResponse.redirect(`${appUrl}/contas?oauth_error=troca_token_falhou`);
    }

    const updatedCreds = {
      ...creds,
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || creds.refresh_token || '',
    };

    await query(
      `update public.affiliate_accounts
       set encrypted_credentials = $1,
           status = 'connected',
           last_error = null,
           last_tested_at = now()
       where id = $2 and user_id = $3`,
      [encryptSecret(JSON.stringify(updatedCreds)), account.id, user.id]
    );

    await query(
      `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
       values ($1, 'oauth_connected', 'affiliate_account', $2, $3::jsonb)`,
      [
        user.id,
        account.id,
        JSON.stringify({ platform: 'Mercado Livre Afiliados', account_label: account.account_label }),
      ]
    );

    return NextResponse.redirect(`${appUrl}/contas?oauth=success`);
  } catch {
    return NextResponse.redirect(`${appUrl}/contas?oauth_error=erro_rede_ml`);
  }
}
