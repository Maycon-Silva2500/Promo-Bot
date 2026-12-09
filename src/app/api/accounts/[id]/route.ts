import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { decryptSecret, encryptSecret } from '@/lib/crypto';
import { query } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const { rows: existingRows } = await query<{
    id: string;
    account_label: string;
    affiliate_id: string;
    encrypted_credentials: string | null;
    platform_name: string;
  }>(
    `select a.id, a.account_label, a.affiliate_id, a.encrypted_credentials, p.name as platform_name
     from public.affiliate_accounts a
     join public.platforms p on p.id = a.platform_id
     where a.id = $1 and a.user_id = $2`,
    [id, user.id]
  );

  const existing = existingRows[0];
  if (!existing) {
    return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });
  }

  let body: {
    accountLabel?: string;
    affiliateId?: string;
    credentials?: Record<string, string>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const accountLabel = body.accountLabel?.trim() || existing.account_label;
  const affiliateId = body.affiliateId?.trim() || existing.affiliate_id;

  let nextEncrypted = existing.encrypted_credentials;
  if (body.credentials && typeof body.credentials === 'object') {
    let merged: Record<string, string> = {};
    if (existing.encrypted_credentials) {
      try {
        merged = JSON.parse(decryptSecret(existing.encrypted_credentials));
      } catch {
        merged = {};
      }
    }
    for (const [key, val] of Object.entries(body.credentials)) {
      const trimmed = String(val ?? '').trim();
      if (trimmed) {
        merged[key] = trimmed;
      }
    }
    nextEncrypted = Object.keys(merged).length > 0 ? encryptSecret(JSON.stringify(merged)) : null;
  }

  const { rows } = await query(
    `update public.affiliate_accounts
     set account_label = $1,
         affiliate_id = $2,
         encrypted_credentials = $3,
         status = case when status = 'disconnected' then 'pending_approval' else status end,
         last_error = null
     where id = $4 and user_id = $5
     returning id, platform_id, account_label, affiliate_id, status, auth_mode,
               (encrypted_credentials is not null) as has_credentials,
               last_tested_at, last_error, updated_at`,
    [accountLabel, affiliateId, nextEncrypted, id, user.id]
  );

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'account_updated', 'affiliate_account', $2, $3::jsonb)`,
    [
      user.id,
      id,
      JSON.stringify({ platform: existing.platform_name, account_label: accountLabel }),
    ]
  );

  return NextResponse.json({ account: rows[0] });
}

export async function DELETE(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('mode') === 'delete' ? 'delete' : 'disconnect';

  const { rows: existingRows } = await query<{
    id: string;
    account_label: string;
    platform_name: string;
  }>(
    `select a.id, a.account_label, p.name as platform_name
     from public.affiliate_accounts a
     join public.platforms p on p.id = a.platform_id
     where a.id = $1 and a.user_id = $2`,
    [id, user.id]
  );

  const existing = existingRows[0];
  if (!existing) {
    return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });
  }

  if (mode === 'disconnect') {
    await query(
      `update public.affiliate_accounts
       set status = 'disconnected',
           encrypted_credentials = null,
           last_error = null
       where id = $1 and user_id = $2`,
      [id, user.id]
    );

    await query(
      `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
       values ($1, 'account_disconnected', 'affiliate_account', $2, $3::jsonb)`,
      [
        user.id,
        id,
        JSON.stringify({ platform: existing.platform_name, account_label: existing.account_label }),
      ]
    );

    return NextResponse.json({ ok: true, mode: 'disconnect' });
  }

  await query('delete from public.affiliate_accounts where id = $1 and user_id = $2', [
    id,
    user.id,
  ]);

  await query(
    `insert into public.activity_logs (user_id, action, entity_type, entity_id, details)
     values ($1, 'account_deleted', 'affiliate_account', $2, $3::jsonb)`,
    [
      user.id,
      id,
      JSON.stringify({ platform: existing.platform_name, account_label: existing.account_label }),
    ]
  );

  return NextResponse.json({ ok: true, mode: 'delete' });
}
