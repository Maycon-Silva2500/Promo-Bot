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
  const { rows: owner } = await query(
    'select id from public.channels where id = $1 and user_id = $2',
    [id, user.id]
  );

  if (owner.length === 0) {
    return NextResponse.json({ error: 'Canal não encontrado.' }, { status: 404 });
  }

  const { rows } = await query(
    `select id, product_title, promo_price::float8 as promo_price,
            affiliate_url, message_text, status, error_message, sent_at, created_at
     from public.promotions
     where channel_id = $1 and user_id = $2
     order by created_at desc
     limit 50`,
    [id, user.id]
  );

  return NextResponse.json({ history: rows });
}
