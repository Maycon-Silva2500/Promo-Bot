import { redirect } from 'next/navigation';
import { CategoriesManager, type CategoryItem } from '@/components/CategoriesManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function CategoriasPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [catsRes, configRes] = await Promise.all([
    query<CategoryItem>(
      `select id::int as id, slug, name, icon, is_system, user_id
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

  const selectedIds = (configRes.rows[0]?.selected_category_ids ?? []).map(Number);

  return (
    <CategoriesManager
      initialCategories={catsRes.rows}
      initialSelectedIds={selectedIds}
    />
  );
}
