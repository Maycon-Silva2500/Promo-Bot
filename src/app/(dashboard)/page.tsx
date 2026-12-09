import Link from 'next/link';
import {
  Activity,
  Bot,
  Link2,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { isDatabaseConfigured, query } from '@/lib/db';

interface PlatformSummaryRow {
  id: number;
  name: string;
  integration_type: string;
  connected_accounts: number;
  total_accounts: number;
}

interface ActivityLogRow {
  id: number;
  action: string;
  entity_type: string;
  details: Record<string, unknown>;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  user_registered: 'Conta criada no PromoBot',
  user_login: 'Login realizado',
  account_connected: 'Conta de afiliado adicionada',
  account_updated: 'Conta de afiliado atualizada',
  account_tested: 'Teste de conexão executado',
  account_disconnected: 'Conta de afiliado desconectada',
  account_deleted: 'Conta de afiliado removida',
  oauth_connected: 'Autorização OAuth 2.0 concluída',
  link_generated: 'Link de afiliado gerado',
  link_generation_failed: 'Falha ao gerar link de afiliado',
  product_curated: 'Oferta adicionada por curadoria',
  product_search_run: 'Busca automática de ofertas executada',
};

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default async function DashboardPage() {
  const databaseConfigured = isDatabaseConfigured();
  const user = databaseConfigured ? await getCurrentUser() : null;

  let connectedAccounts = 0;
  let totalAccounts = 0;
  let linksCount = 0;
  let productsCount = 0;
  let promotionsCount = 0;
  let robotActive = false;
  let platformSummary: PlatformSummaryRow[] = [];
  let recentLogs: ActivityLogRow[] = [];

  if (databaseConfigured && user) {
    const [accRes, linksRes, prodRes, promoRes, robotRes, summaryRes, logsRes] =
      await Promise.all([
        query<{ connected: string; total: string }>(
          `select
             count(*) filter (where status = 'connected')::text as connected,
             count(*)::text as total
           from public.affiliate_accounts
           where user_id = $1`,
          [user.id]
        ),
        query<{ count: string }>(
          'select count(*)::text as count from public.affiliate_links where user_id = $1',
          [user.id]
        ),
        query<{ count: string }>(
          'select count(*)::text as count from public.products where user_id = $1',
          [user.id]
        ),
        query<{ count: string }>(
          'select count(*)::text as count from public.promotions where user_id = $1 and status = $2',
          [user.id, 'sent']
        ),
        query<{ is_active: boolean }>(
          'select is_active from public.robot_configs where user_id = $1 limit 1',
          [user.id]
        ),
        query<PlatformSummaryRow>(
          `select p.id, p.name, p.integration_type,
                  count(a.id) filter (where a.status = 'connected')::int as connected_accounts,
                  count(a.id)::int as total_accounts
           from public.platforms p
           left join public.affiliate_accounts a
             on a.platform_id = p.id and a.user_id = $1
           where p.is_active = true
           group by p.id, p.name, p.integration_type, p.sort_order
           order by p.sort_order asc`,
          [user.id]
        ),
        query<ActivityLogRow>(
          `select id, action, entity_type, details, created_at
           from public.activity_logs
           where user_id = $1
           order by created_at desc
           limit 8`,
          [user.id]
        ),
      ]);

    connectedAccounts = Number(accRes.rows[0]?.connected ?? 0);
    totalAccounts = Number(accRes.rows[0]?.total ?? 0);
    linksCount = Number(linksRes.rows[0]?.count ?? 0);
    productsCount = Number(prodRes.rows[0]?.count ?? 0);
    promotionsCount = Number(promoRes.rows[0]?.count ?? 0);
    robotActive = Boolean(robotRes.rows[0]?.is_active);
    platformSummary = summaryRes.rows;
    recentLogs = logsRes.rows;
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user?.full_name ? `Olá, ${user.full_name.split(' ')[0]}` : 'Painel Principal'}
          </h1>
          <p className="page-subtitle">
            Central de monitoramento em tempo real das suas contas de afiliados e automações.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/contas" className="btn btn-primary">
            <Plus size={16} />
            Conectar conta
          </Link>
          <Link href="/robo" className="btn btn-secondary">
            <Bot size={16} />
            Meu Robô
          </Link>
        </div>
      </div>

      <section className="grid-4" aria-label="Indicadores principais">
        <article className="card">
          <div className="kpi-label">
            <span>Contas conectadas</span>
            <Link2 size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{connectedAccounts}</div>
          <div className="kpi-meta">{totalAccounts} cadastradas no total</div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Links de afiliados</span>
            <Sparkles size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{linksCount}</div>
          <div className="kpi-meta">Conversão automática com seu ID de afiliado</div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Produtos encontrados</span>
            <ShoppingBag size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{productsCount}</div>
          <div className="kpi-meta">Monitorados pelo robô e curadoria</div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Promoções enviadas</span>
            <Send size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{promotionsCount}</div>
          <div className="kpi-meta">
            Robô: {robotActive ? 'Ativo' : 'Inativo'}
          </div>
        </article>
      </section>

      <section className="grid-2">
        <article className="card stack-md">
          <div className="row-between">
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Status por Plataforma
            </h2>
            <Link href="/contas" style={{ fontSize: '0.82rem', color: 'var(--brand-text)', fontWeight: 600 }}>
              Gerenciar contas →
            </Link>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Plataforma</th>
                  <th>Contas</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {platformSummary.map((row) => (
                  <tr key={row.id}>
                    <td style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{row.name}</td>
                    <td>{row.total_accounts}</td>
                    <td>
                      {row.connected_accounts > 0 ? (
                        <span className="badge badge-success">
                          {row.connected_accounts} conectada{row.connected_accounts > 1 ? 's' : ''}
                        </span>
                      ) : row.total_accounts > 0 ? (
                        <span className="badge badge-warning">Pendente</span>
                      ) : (
                        <span className="badge badge-neutral">Não conectada</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="card stack-md">
          <div className="row-between">
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Atividades Recentes
            </h2>
            <Activity size={16} style={{ color: 'var(--brand)' }} />
          </div>

          {recentLogs.length === 0 ? (
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              Nenhuma atividade registrada ainda.
            </p>
          ) : (
            <ul className="checklist">
              {recentLogs.map((log) => {
                const detailLabel =
                  typeof log.details?.account_label === 'string'
                    ? ` — ${log.details.account_label}`
                    : '';
                return (
                  <li key={log.id} className="row-between" style={{ width: '100%' }}>
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {ACTION_LABELS[log.action] || log.action}
                      </strong>
                      {detailLabel}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {formatDate(log.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>
    </div>
  );
}
