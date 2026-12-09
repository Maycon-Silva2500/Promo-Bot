import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import {
  detectPlatformFromUrl,
  generateAffiliateLink,
  type SupportedPlatformSlug,
} from '@/lib/links/generator';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: { productUrl?: string; accountId?: string; productId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const productUrl = body.productUrl?.trim() || '';
  if (!productUrl) {
    return NextResponse.json({ error: 'Informe a URL oficial do produto.' }, { status: 400 });
  }

  const detected = detectPlatformFromUrl(productUrl);
  if (!detected.validUrl) {
    return NextResponse.json(
      { error: 'URL inválida. Informe um link completo começando com https://' },
      { status: 400 }
    );
  }

  if (!detected.platformSlug && !body.accountId) {
    return NextResponse.json(
      {
        error:
          'Plataforma não reconhecida pela URL. Suportamos Shopee, Amazon, Mercado Livre, AliExpress, Magalu e KaBuM.',
      },
      { status: 400 }
    );
  }

  // Busca a conta especifica ou a conta conectada mais recente da plataforma detectada
  const accountQuery = body.accountId
    ? await query<{
        id: string;
        account_label: string;
        affiliate_id: string;
        status: string;
        encrypted_credentials: string | null;
        platform_slug: SupportedPlatformSlug;
        platform_name: string;
      }>(
        `select a.id, a.account_label, a.affiliate_id, a.status, a.encrypted_credentials,
                p.slug as platform_slug, p.name as platform_name
         from public.affiliate_accounts a
         join public.platforms p on p.id = a.platform_id
         where a.id = $1 and a.user_id = $2
         limit 1`,
        [body.accountId, user.id]
      )
    : await query<{
        id: string;
        account_label: string;
        affiliate_id: string;
        status: string;
        encrypted_credentials: string | null;
        platform_slug: SupportedPlatformSlug;
        platform_name: string;
      }>(
        `select a.id, a.account_label, a.affiliate_id, a.status, a.encrypted_credentials,
                p.slug as platform_slug, p.name as platform_name
         from public.affiliate_accounts a
         join public.platforms p on p.id = a.platform_id
         where a.user_id = $1 and p.slug = $2 and a.status <> 'disconnected'
         order by (a.status = 'connected') desc, a.updated_at desc
         limit 1`,
        [user.id, detected.platformSlug]
      );

  const account = accountQuery.rows[0];
  if (!account) {
    return NextResponse.json(
      {
        error: `Você ainda não possui uma conta ativa para "${detected.platformSlug}". Conecte uma conta em "Minhas contas" antes de gerar o link.`,
      },
      { status: 422 }
    );
  }

  if (account.status === 'disconnected') {
    return NextResponse.json(
      { error: `A conta "${account.account_label}" está desconectada. Reconecte antes de gerar links.` },
      { status: 422 }
    );
  }

  let credentials: Record<string, string> = {};
  if (account.encrypted_credentials) {
    try {
      credentials = JSON.parse(decryptSecret(account.encrypted_credentials));
    } catch {
      return NextResponse.json(
        { error: 'Não foi possível ler as credenciais criptografadas desta conta.' },
        { status: 500 }
      );
    }
  }

  const result = await generateAffiliateLink({
    rawUrl: productUrl,
    platformSlug: account.platform_slug,
    affiliateId: account.affiliate_id,
    credentials,
  });

  // Sempre registra no historico (tanto sucesso quanto erro com motivo)
  const { rows: inserted } = await query<{
    id: string;
    original_url: string;
    affiliate_url: string | null;
    status: string;
    error_reason: string | null;
    created_at: string;
  }>(
    `insert into public.affiliate_links (
       user_id, affiliate_account_id, product_id, original_url,
       affiliate_url, status, error_reason
     )
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id, original_url, affiliate_url, status, error_reason, created_at`,
    [
      user.id,
      account.id,
      body.productId ?? null,
      result.normalizedUrl,
      result.affiliateUrl,
      result.ok ? 'valid' : 'failed',
      result.errorReason,
    ]
  );

  const savedLink = inserted[0];

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, $2, 'affiliate_link', $3, $4::jsonb)`,
    [
      user.id,
      result.ok ? 'link_generated' : 'link_generation_failed',
      savedLink.id,
      JSON.stringify({
        platform: account.platform_name,
        account_label: account.account_label,
        method: result.method,
        error: result.errorReason,
      }),
    ]
  );

  return NextResponse.json(
    {
      ok: result.ok,
      link: {
        ...savedLink,
        platform_name: account.platform_name,
        platform_slug: account.platform_slug,
        account_label: account.account_label,
        method: result.method,
      },
      errorReason: result.errorReason,
    },
    { status: result.ok ? 201 : 422 }
  );
}
