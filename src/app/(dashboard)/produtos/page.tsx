import { redirect } from 'next/navigation';
import type { CategoryItem } from '@/components/CategoriesManager';
import {
  ProductSearchManager,
  type ConnectedPlatformOption,
  type ProductItem,
} from '@/components/ProductSearchManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function ProdutosPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [catsRes, platsRes, prodsRes, cfgRes] = await Promise.all([
    query<CategoryItem>(
      `select id::int as id, slug, name, icon, is_system, user_id
       from public.categories
       where is_system = true or user_id = $1
       order by is_system desc, sort_order asc, name asc`,
      [user.id]
    ),
    query<ConnectedPlatformOption>(
      `select p.id::int as id, p.slug, p.name, count(a.id)::int as account_count
       from public.platforms p
       join public.affiliate_accounts a on a.platform_id = p.id
       where a.user_id = $1 and a.status <> 'disconnected'
       group by p.id, p.slug, p.name, p.sort_order
       order by p.sort_order asc`,
      [user.id]
    ),
    query<ProductItem>(
      `select pr.id, pr.platform_id::int as platform_id, p.slug as platform_slug,
              p.name as platform_name, pr.category_id::int as category_id,
              c.name as category_name, pr.title, pr.image_url, pr.original_url,
              pr.original_price::float8 as original_price,
              pr.promo_price::float8 as promo_price,
              pr.discount_percent::float8 as discount_percent,
              pr.rating::float8 as rating, pr.sales_count, pr.in_stock,
              (
                select al.affiliate_url
                from public.affiliate_links al
                where al.product_id = pr.id and al.status = 'valid'
                order by al.created_at desc
                limit 1
              ) as affiliate_url
       from public.products pr
       join public.platforms p on p.id = pr.platform_id
       left join public.categories c on c.id = pr.category_id
       where pr.user_id = $1
       order by pr.updated_at desc
       limit 80`,
      [user.id]
    ),
    query<{
      selected_category_ids: number[];
      selected_platform_ids: number[];
      min_price: number | null;
      max_price: number | null;
      min_discount: number;
      min_rating: number | null;
      only_in_stock: boolean;
      prefer_bestsellers: boolean;
      offers_per_run: number;
    }>(
      `select selected_category_ids, selected_platform_ids,
              min_price::float8 as min_price, max_price::float8 as max_price,
              min_discount::float8 as min_discount, min_rating::float8 as min_rating,
              only_in_stock, prefer_bestsellers, offers_per_run
       from public.robot_configs
       where user_id = $1
       limit 1`,
      [user.id]
    ),
  ]);

  const cfg = cfgRes.rows[0];

  return (
    <ProductSearchManager
      categories={catsRes.rows}
      platforms={platsRes.rows}
      initialProducts={prodsRes.rows}
      initialFilters={{
        selectedCategoryIds: (cfg?.selected_category_ids ?? []).map(Number),
        selectedPlatformIds: (cfg?.selected_platform_ids ?? []).map(Number),
        minPrice: cfg?.min_price ?? null,
        maxPrice: cfg?.max_price ?? null,
        minDiscount: cfg?.min_discount ?? 15,
        minRating: cfg?.min_rating ?? null,
        onlyInStock: cfg?.only_in_stock ?? true,
        preferBestsellers: cfg?.prefer_bestsellers ?? true,
        offersPerRun: cfg?.offers_per_run ?? 10,
      }}
    />
  );
}
