import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const { rows: ownerCheck } = await query(
    'select id from public.affiliate_accounts where id = $1 and user_id = $2',
    [id, user.id]
  );

  if (ownerCheck.length === 0) {
    return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });
  }

  const { rows: links } = await query(
    `select id, original_url, affiliate_url, status, error_reason, clicks_count, created_at
     from public.affiliate_links
     where affiliate_account_id = $1 and user_id = $2
     order by created_at desc
     limit 50`,
    [id, user.id]
  );

  return NextResponse.json({ links });
}
