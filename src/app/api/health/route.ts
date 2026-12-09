import { NextResponse } from 'next/server';
import { isDatabaseConfigured, query } from '@/lib/db';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, database: 'not_configured' },
      { status: 503 }
    );
  }

  try {
    const [{ rows: platformRows }, { rows: catRows }] = await Promise.all([
      query<{ count: string }>('select count(*)::text as count from public.platforms'),
      query<{ count: string }>('select count(*)::text as count from public.categories'),
    ]);

    return NextResponse.json({
      ok: true,
      database: 'connected',
      platforms: Number(platformRows[0]?.count ?? 0),
      categories: Number(catRows[0]?.count ?? 0),
    });
  } catch (err) {
    console.error('[api/health]', err);
    return NextResponse.json(
      { ok: false, database: 'error' },
      { status: 500 }
    );
  }
}
