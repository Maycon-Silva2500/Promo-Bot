import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';

const OAUTH_STATE_COOKIE = 'promobot_ml_oauth_state';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const { searchParams, origin } = new URL(request.url);
  const accountId = searchParams.get('accountId');
  if (!accountId) {
    return NextResponse.redirect(`${origin}/contas?oauth_error=conta_nao_informada`);
  }

  const { rows } = await query<{
    id: string;
    encrypted_credentials: string | null;
    platform_slug: string;
  }>(
    `select a.id, a.encrypted_credentials, p.slug as platform_slug
     from public.affiliate_accounts a
     join public.platforms p on p.id = a.platform_id
     where a.id = $1 and a.user_id = $2`,
    [accountId, user.id]
  );

  const account = rows[0];
  if (!account || account.platform_slug !== 'mercadolivre' || !account.encrypted_credentials) {
    return NextResponse.redirect(`${origin}/contas?oauth_error=credenciais_ml_ausentes`);
  }

  let creds: Record<string, string> = {};
  try {
    creds = JSON.parse(decryptSecret(account.encrypted_credentials));
  } catch {
    return NextResponse.redirect(`${origin}/contas?oauth_error=erro_leitura_credenciais`);
  }

  if (!creds.client_id || !creds.client_secret) {
    return NextResponse.redirect(`${origin}/contas?oauth_error=client_id_ou_secret_ausente`);
  }

  const stateNonce = crypto.randomBytes(24).toString('hex');
  const statePayload = JSON.stringify({ nonce: stateNonce, accountId: account.id });

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/$/, '');
  const redirectUri = `${appUrl}/api/oauth/mercadolivre/callback`;

  const cookieStore = await cookies();
  cookieStore.set(OAUTH_STATE_COOKIE, statePayload, {
    httpOnly: true,
    sameSite: 'lax',
    secure: appUrl.startsWith('https://'),
    path: '/',
    maxAge: 600,
  });

  const authUrl = new URL('https://auth.mercadolivre.com.br/authorization');
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', creds.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('state', stateNonce);

  return NextResponse.redirect(authUrl.toString());
}
