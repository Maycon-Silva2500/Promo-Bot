import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const catId = Number(id);
  if (!Number.isInteger(catId) || catId <= 0) {
    return NextResponse.json({ error: 'Categoria inválida.' }, { status: 400 });
  }

  const { rowCount } = await query(
    'delete from public.categories where id = $1 and user_id = $2 and is_system = false',
    [catId, user.id]
  );

  if (!rowCount) {
    return NextResponse.json(
      { error: 'Categoria não encontrada ou é uma categoria padrão do sistema.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
