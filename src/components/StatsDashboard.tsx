'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Link2,
  MousePointerClick,
  Send,
  ShoppingBag,
  Wallet,
} from 'lucide-react';

export interface StatsPayload {
  period: string;
  totals: {
    products_total: number;
    links_total: number;
    promotions_published: number;
    messages_sent: number;
    send_errors: number;
    clicks_total: number | null;
    commissions_total: number | null;
  };
  series: { label: string; sent: number; failed: number }[];
  byPlatform: { name: string; total: number }[];
  byCategory: { name: string; total: number }[];
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

export function StatsDashboard({ initialData }: { initialData: StatsPayload }) {
  const [data, setData] = useState<StatsPayload>(initialData);
  const [loading, setLoading] = useState(false);

  const switchPeriod = async (nextPeriod: 'daily' | 'weekly' | 'monthly') => {
    setLoading(true);
    try {
      const res = await fetch(`/api/stats?period=${nextPeriod}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  };

  const maxBar = Math.max(
    1,
    ...data.series.map((s) => s.sent + s.failed)
  );
  const maxPlat = Math.max(1, ...data.byPlatform.map((p) => p.total));
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.total));

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Estatísticas</h1>
          <p className="page-subtitle">
            Desempenho real consolidado do banco de dados. Cliques e comissões só são exibidos
            quando fornecidos oficialmente pelas plataformas.
          </p>
        </div>

        <div className="actions-row">
          {(
            [
              { id: 'daily', label: 'Diário (7d)' },
              { id: 'weekly', label: 'Semanal (4s)' },
              { id: 'monthly', label: 'Mensal (6m)' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn btn-sm ${data.period === p.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => switchPeriod(p.id)}
              disabled={loading}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs Principais */}
      <section className="grid-4">
        <article className="card">
          <div className="kpi-label">
            <span>Produtos encontrados</span>
            <ShoppingBag size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{data.totals.products_total}</div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Links de afiliados válidos</span>
            <Link2 size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{data.totals.links_total}</div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Promoções publicadas</span>
            <Send size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value">{data.totals.promotions_published}</div>
          <div className="kpi-meta">{data.totals.messages_sent} envios automáticos</div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Envios com erro</span>
            <AlertTriangle size={16} style={{ color: 'var(--danger)' }} />
          </div>
          <div className="kpi-value">{data.totals.send_errors}</div>
        </article>
      </section>

      <section className="grid-2">
        <article className="card">
          <div className="kpi-label">
            <span>Cliques nos links</span>
            <MousePointerClick size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.35rem' }}>
            {data.totals.clicks_total != null ? data.totals.clicks_total : 'Não disponível'}
          </div>
          <div className="kpi-meta">
            Exibido apenas quando a plataforma fornece métrica de cliques via API.
          </div>
        </article>

        <article className="card">
          <div className="kpi-label">
            <span>Comissões recebidas</span>
            <Wallet size={16} style={{ color: 'var(--brand)' }} />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.35rem' }}>
            {data.totals.commissions_total != null
              ? formatBRL(data.totals.commissions_total)
              : 'Não disponível'}
          </div>
          <div className="kpi-meta">
            Nunca estimamos ou inventamos valores de vendas ou comissões.
          </div>
        </article>
      </section>

      {/* Grafico Temporal */}
      <section className="card stack-md">
        <div className="row-between">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={17} style={{ color: 'var(--brand)' }} />
            Desempenho no período ({data.period === 'daily' ? 'Diário' : data.period === 'weekly' ? 'Semanal' : 'Mensal'})
          </h2>
          <span className="form-help">Verde: publicadas • Vermelho: erros</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${data.series.length}, minmax(0, 1fr))`,
            gap: 12,
            alignItems: 'end',
            height: 180,
            paddingTop: 12,
          }}
        >
          {data.series.map((point) => {
            const sentPct = Math.round((point.sent / maxBar) * 100);
            const failPct = Math.round((point.failed / maxBar) * 100);
            return (
              <div
                key={point.label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  height: '100%',
                  justifyContent: 'flex-end',
                  gap: 6,
                }}
              >
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                  {point.sent + point.failed}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: 44,
                    height: 120,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    background: 'var(--bg-surface-elevated)',
                    borderRadius: 8,
                    overflow: 'hidden',
                  }}
                >
                  {point.failed > 0 ? (
                    <div style={{ height: `${Math.max(failPct, 6)}%`, background: 'var(--danger)' }} />
                  ) : null}
                  {point.sent > 0 ? (
                    <div style={{ height: `${Math.max(sentPct, 8)}%`, background: 'var(--brand)' }} />
                  ) : null}
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {point.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Breakdown por Plataforma e Categoria */}
      <section className="grid-2">
        <article className="card stack-md">
          <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Divulgações por plataforma</h2>
          {data.byPlatform.length === 0 ? (
            <p className="form-help">Sem dados de divulgação registrados ainda.</p>
          ) : (
            <div className="stack-sm">
              {data.byPlatform.map((item) => (
                <div key={item.name} className="stack-sm" style={{ gap: 4 }}>
                  <div className="row-between" style={{ fontSize: '0.84rem' }}>
                    <span>{item.name}</span>
                    <strong>{item.total}</strong>
                  </div>
                  <div style={{ height: 8, borderRadius: 99, background: 'var(--bg-surface-elevated)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.round((item.total / maxPlat) * 100)}%`,
                        height: '100%',
                        background: 'var(--brand)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="card stack-md">
          <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Divulgações por categoria</h2>
          {data.byCategory.length === 0 ? (
            <p className="form-help">Sem dados de divulgação registrados ainda.</p>
          ) : (
            <div className="stack-sm">
              {data.byCategory.map((item) => (
                <div key={item.name} className="stack-sm" style={{ gap: 4 }}>
                  <div className="row-between" style={{ fontSize: '0.84rem' }}>
                    <span>{item.name}</span>
                    <strong>{item.total}</strong>
                  </div>
                  <div style={{ height: 8, borderRadius: 99, background: 'var(--bg-surface-elevated)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.round((item.total / maxCat) * 100)}%`,
                        height: '100%',
                        background: 'var(--brand)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
