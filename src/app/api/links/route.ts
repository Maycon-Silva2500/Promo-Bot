import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const accountId = searchParams.get('accountId');

  const conditions = ['l.user_id = $1'];
  const values: unknown[] = [user.id];

  if (status === 'valid' || status === 'failed' || status === 'expired') {
    values.push(status);
    conditions.push(`l.status = $${values.length}`);
  }

  if (accountId) {
    values.push(accountId);
    conditions.push(`l.affiliate_account_id = $${values.length}`);
  }

  const { rows } = await query(
    `select l.id, l.original_url, l.affiliate_url, l.status, l.error_reason,
            l.clicks_count, l.created_at,
            a.id as account_id, a.account_label, a.affiliate_id,
            p.name as platform_name, p.slug as platform_slug
     from public.affiliate_links l
     join public.affiliate_accounts a on a.id = l.affiliate_account_id
     join public.platforms p on p.id = a.platform_id
     where ${conditions.join(' and ')}
     order by l.created_at desc
     limit 100`,
    values
  );

  return NextResponse.json({ links: rows });
}
