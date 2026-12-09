import { redirect } from 'next/navigation';
import {
  AccountsManager,
  type AffiliateAccountItem,
  type PlatformItem,
} from '@/components/AccountsManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function ContasPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [platformsRes, accountsRes] = await Promise.all([
    query<PlatformItem>(
      `select id, slug, name, integration_type, supports_auto_search,
              supports_link_generation, supports_clicks_metrics,
              supports_commission_metrics, docs_url, limitation_note, sort_order
       from public.platforms
       where is_active = true
       order by sort_order asc, id asc`
    ),
    query<AffiliateAccountItem>(
      `select a.id, a.platform_id, p.slug as platform_slug, p.name as platform_name,
              a.account_label, a.affiliate_id, a.status, a.auth_mode,
              (a.encrypted_credentials is not null) as has_credentials,
              a.last_tested_at, a.last_error, a.created_at,
              coalesce(l.links_count, 0)::int as links_count
       from public.affiliate_accounts a
       join public.platforms p on p.id = a.platform_id
       left join (
         select affiliate_account_id, count(*) as links_count
         from public.affiliate_links
         group by affiliate_account_id
       ) l on l.affiliate_account_id = a.id
       where a.user_id = $1
       order by a.created_at desc`,
      [user.id]
    ),
  ]);

  return (
    <AccountsManager
      initialPlatforms={platformsRes.rows}
      initialAccounts={accountsRes.rows}
    />
  );
}
