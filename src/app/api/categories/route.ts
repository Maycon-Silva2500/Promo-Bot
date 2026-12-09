import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const [catsRes, configRes] = await Promise.all([
    query(
      `select id::int as id, slug, name, icon, is_system, user_id, sort_order
       from public.categories
       where is_system = true or user_id = $1
       order by is_system desc, sort_order asc, name asc`,
      [user.id]
    ),
    query<{ selected_category_ids: number[] }>(
      'select selected_category_ids from public.robot_configs where user_id = $1 limit 1',
      [user.id]
    ),
  ]);

  return NextResponse.json({
    categories: catsRes.rows,
    selectedCategoryIds: (configRes.rows[0]?.selected_category_ids ?? []).map(Number),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: { name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const name = body.name?.trim() || '';
  if (name.length < 2) {
    return NextResponse.json(
      { error: 'Informe um nome válido para a categoria.' },
      { status: 400 }
    );
  }

  const slug = slugify(name);
  if (!slug) {
    return NextResponse.json({ error: 'Nome de categoria inválido.' }, { status: 400 });
  }

  try {
    const { rows } = await query(
      `insert into public.categories (slug, name, icon, is_system, user_id, sort_order)
       values ($1, $2, 'tag', false, $3, 100)
       returning id::int as id, slug, name, icon, is_system, user_id, sort_order`,
      [slug, name, user.id]
    );

    return NextResponse.json({ category: rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Já existe uma categoria personalizada com esse nome.' },
      { status: 409 }
    );
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let body: { selectedCategoryIds?: number[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const ids = Array.isArray(body.selectedCategoryIds)
    ? body.selectedCategoryIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  await query(
    `update public.robot_configs
     set selected_category_ids = $1::bigint[]
     where user_id = $2`,
    [ids, user.id]
  );

  return NextResponse.json({ ok: true, selectedCategoryIds: ids });
}
