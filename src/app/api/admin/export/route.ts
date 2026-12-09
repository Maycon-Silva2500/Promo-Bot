import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

function csvCell(val: unknown): string {
  const str = val == null ? '' : String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') === 'csv' ? 'csv' : 'json';

  if (format === 'csv') {
    const { rows } = await query<{
      created_at: string;
      platform_name: string;
      category_name: string | null;
      channel_name: string | null;
      product_title: string;
      original_price: number | null;
      promo_price: number;
      discount_percent: number;
      affiliate_url: string;
      status: string;
    }>(
      `select pm.created_at, p.name as platform_name, c.name as category_name,
              ch.name as channel_name, pm.product_title,
              pm.original_price::float8 as original_price,
              pm.promo_price::float8 as promo_price,
              pm.discount_percent::float8 as discount_percent,
              pm.affiliate_url, pm.status
       from public.promotions pm
       join public.platforms p on p.id = pm.platform_id
       left join public.categories c on c.id = pm.category_id
       left join public.channels ch on ch.id = pm.channel_id
       where pm.user_id = $1
       order by pm.created_at desc`,
      [user.id]
    );

    const header = [
      'Data',
      'Plataforma',
      'Categoria',
      'Canal',
      'Produto',
      'Preco Original',
      'Preco Promocional',
      'Desconto (%)',
      'Link Afiliado',
      'Status',
    ];
    const lines = [
      header.map(csvCell).join(','),
      ...rows.map((r) =>
        [
          r.created_at,
          r.platform_name,
          r.category_name ?? '',
          r.channel_name ?? '',
          r.product_title,
          r.original_price ?? '',
          r.promo_price,
          r.discount_percent,
          r.affiliate_url,
          r.status,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];

    return new NextResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="promobot-promocoes.csv"',
      },
    });
  }

  // Backup JSON completo (nunca exporta password_hash, encrypted_credentials ou encrypted_config)
  const [accounts, channels, categories, products, links, promotions, robotConfig] =
    await Promise.all([
      query(
        `select id, platform_id, account_label, affiliate_id, status, auth_mode, created_at
         from public.affiliate_accounts where user_id = $1`,
        [user.id]
      ),
      query(
        `select id, name, channel_type, destination_id, schedule_start, schedule_end,
                interval_minutes, daily_limit, is_active, created_at
         from public.channels where user_id = $1`,
        [user.id]
      ),
      query('select id, slug, name from public.categories where user_id = $1', [user.id]),
      query(
        `select id, platform_id, category_id, title, original_url,
                original_price::float8 as original_price, promo_price::float8 as promo_price,
                discount_percent::float8 as discount_percent, created_at
         from public.products where user_id = $1`,
        [user.id]
      ),
      query(
        `select id, affiliate_account_id, original_url, affiliate_url, status, created_at
         from public.affiliate_links where user_id = $1`,
        [user.id]
      ),
      query(
        `select id, product_title, promo_price::float8 as promo_price, affiliate_url,
                message_text, status, created_at
         from public.promotions where user_id = $1`,
        [user.id]
      ),
      query('select * from public.robot_configs where user_id = $1 limit 1', [user.id]),
    ]);

  const backup = {
    exportedAt: new Date().toISOString(),
    app: 'PromoBot',
    user: { id: user.id, email: user.email, full_name: user.full_name, timezone: user.timezone },
    robotConfig: robotConfig.rows[0] ?? null,
    accounts: accounts.rows,
    channels: channels.rows,
    customCategories: categories.rows,
    products: products.rows,
    affiliateLinks: links.rows,
    promotions: promotions.rows,
  };

  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="promobot-backup.json"',
    },
  });
}
