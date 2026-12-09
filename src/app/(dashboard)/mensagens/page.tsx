import { redirect } from 'next/navigation';
import {
  MessageGeneratorManager,
  type SavedProductOption,
} from '@/components/MessageGeneratorManager';
import type { MessageStyle } from '@/lib/ai/messageGenerator';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function MensagensPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [prodsRes, cfgRes] = await Promise.all([
    query<SavedProductOption>(
      `select pr.id, pr.title, p.name as platform_name, c.name as category_name,
              pr.original_price::float8 as original_price,
              pr.promo_price::float8 as promo_price,
              pr.discount_percent::float8 as discount_percent,
              pr.rating::float8 as rating,
              pr.original_url,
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
       limit 50`,
      [user.id]
    ),
    query<{ ai_style: MessageStyle; ai_variations_count: number }>(
      'select ai_style, ai_variations_count from public.robot_configs where user_id = $1 limit 1',
      [user.id]
    ),
  ]);

  const hasExternalAi = Boolean(
    process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim()
  );

  return (
    <MessageGeneratorManager
      products={prodsRes.rows}
      initialStyle={cfgRes.rows[0]?.ai_style ?? 'achadinho'}
      initialVariationsCount={cfgRes.rows[0]?.ai_variations_count ?? 3}
      hasExternalAi={hasExternalAi}
    />
  );
}
