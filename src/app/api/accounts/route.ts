import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';
import { PLATFORM_SPECS } from '@/lib/platforms/registry';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const [platformsRes, accountsRes] = await Promise.all([
    query(
      `select id, slug, name, integration_type, supports_auto_search,
              supports_link_generation, supports_clicks_metrics,
              supports_commission_metrics, docs_url, limitation_note, sort_order
       from public.platforms
       where is_active = true
       order by sort_order asc, id asc`
    ),
    query(
      `select a.id, a.platform_id, p.slug as platform_slug, p.name as platform_name,
              a.account_label, a.affiliate_id, a.status, a.auth_mode,
              (a.encrypted_credentials is not null) as has_credentials,
              a.last_tested_at, a.last_error, a.created_at, a.updated_at,
              coalesce(l.links_count, 0)::int as links_count
       from public.affiliate_accounts a
       join public.platforms p on p.id = a.platform_id
       left join (
         select affiliate_account_id, count(*) as links_count
         from public.affiliate_links
         group by affiliate_account_id
       ) l on l.affiliate_account_id = a.id
       where a.user_id = $1
       order by a.created_at desc`,
      [user.id]
    ),
  ]);

  return NextResponse.json({
    platforms: platformsRes.rows,
    accounts: accountsRes.rows,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: {
    platformId?: number;
    accountLabel?: string;
    affiliateId?: string;
    credentials?: Record<string, string>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const platformId = Number(body.platformId);
  const accountLabel = body.accountLabel?.trim() || '';
  const affiliateId = body.affiliateId?.trim() || '';
  const rawCredentials = body.credentials && typeof body.credentials === 'object' ? body.credentials : {};

  if (!Number.isInteger(platformId) || platformId <= 0) {
    return NextResponse.json({ error: 'Plataforma inválida.' }, { status: 400 });
  }

  if (accountLabel.length < 2) {
    return NextResponse.json(
      { error: 'Informe um nome de identificação para a conta (ex: Minha Shopee Principal).' },
      { status: 400 }
    );
  }

  if (affiliateId.length < 2) {
    return NextResponse.json({ error: 'Informe o identificador de afiliado.' }, { status: 400 });
  }

  const { rows: platformRows } = await query<{
    id: number;
    slug: string;
    name: string;
    integration_type: string;
  }>('select id, slug, name, integration_type from public.platforms where id = $1 and is_active = true', [
    platformId,
  ]);

  const platform = platformRows[0];
  if (!platform) {
    return NextResponse.json({ error: 'Plataforma não encontrada.' }, { status: 404 });
  }

  const spec = PLATFORM_SPECS[platform.slug];
  const cleanCredentials: Record<string, string> = {};

  if (spec) {
    for (const field of spec.fields) {
      const value = String(rawCredentials[field.key] ?? '').trim();
      if (field.required && !value) {
        return NextResponse.json(
          { error: `O campo obrigatório "${field.label}" não foi preenchido.` },
          { status: 400 }
        );
      }
      if (value) {
        cleanCredentials[field.key] = value;
      }
    }
  }

  const encryptedCredentials =
    Object.keys(cleanCredentials).length > 0
      ? encryptSecret(JSON.stringify(cleanCredentials))
      : null;

  const initialStatus =
    platform.integration_type === 'semi_automatic' ? 'connected' : 'pending_approval';

  const { rows } = await query<{
    id: string;
    platform_id: number;
    account_label: string;
    affiliate_id: string;
    status: string;
    auth_mode: string;
    created_at: string;
  }>(
    `insert into public.affiliate_accounts (
       user_id, platform_id, account_label, affiliate_id,
       status, auth_mode, encrypted_credentials
     )
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id, platform_id, account_label, affiliate_id, status, auth_mode, created_at`,
    [
      user.id,
      platform.id,
      accountLabel,
      affiliateId,
      initialStatus,
      platform.integration_type,
      encryptedCredentials,
    ]
  );

  const created = rows[0];

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'account_connected', 'affiliate_account', $2, $3::jsonb)`,
    [
      user.id,
      created.id,
      JSON.stringify({ platform: platform.name, account_label: accountLabel }),
    ]
  );

  return NextResponse.json(
    {
      account: {
        ...created,
        platform_slug: platform.slug,
        platform_name: platform.name,
        has_credentials: Boolean(encryptedCredentials),
        last_tested_at: null,
        last_error: null,
        links_count: 0,
      },
    },
    { status: 201 }
  );
}
