'use client';

import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Filter,
  History,
  Link2,
  MessageCircle,
} from 'lucide-react';

export interface PromotionHistoryItem {
  id: string;
  product_title: string;
  product_image_url: string | null;
  original_price: number | null;
  promo_price: number;
  discount_percent: number;
  original_url: string;
  affiliate_url: string;
  message_text: string;
  style_used: string;
  status: string;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  platform_name: string;
  category_name: string | null;
  channel_name: string | null;
}

interface OptionItem {
  id: number;
  name: string;
}

interface PromotionsHistoryManagerProps {
  initialPromotions: PromotionHistoryItem[];
  platforms: OptionItem[];
  categories: OptionItem[];
}

const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  sent: { label: 'Enviada', cls: 'badge-success' },
  manual_ready: { label: 'Pronta (1 clique)', cls: 'badge-warning' },
  failed: { label: 'Erro no envio', cls: 'badge-danger' },
  pending: { label: 'Pendente', cls: 'badge-neutral' },
  cancelled_price_changed: { label: 'Cancelada (preço mudou)', cls: 'badge-neutral' },
  cancelled_out_of_stock: { label: 'Cancelada (sem estoque)', cls: 'badge-neutral' },
};

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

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

export function PromotionsHistoryManager({
  initialPromotions,
  platforms,
  categories,
}: PromotionsHistoryManagerProps) {
  const [promotions, setPromotions] = useState<PromotionHistoryItem[]>(initialPromotions);
  const [platformId, setPlatformId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (platformId) params.set('platformId', platformId);
      if (categoryId) params.set('categoryId', categoryId);
      if (status) params.set('status', status);
      if (from) params.set('from', from);
      if (to) params.set('to', to);

      const res = await fetch(`/api/promotions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPromotions(data.promotions || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Histórico de promoções</h1>
          <p className="page-subtitle">
            Consulte todas as ofertas processadas pelo PromoBot, filtre por período e copie o texto
            ou link de afiliado em 1 clique.
          </p>
        </div>
        <span className="badge badge-neutral">{promotions.length} registro(s)</span>
      </div>

      <form onSubmit={handleFilter} className="card stack-md">
        <div className="grid-4">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="h-plat" className="form-label">Plataforma</label>
            <select
              id="h-plat"
              className="form-input"
              value={platformId}
              onChange={(e) => setPlatformId(e.target.value)}
            >
              <option value="">Todas</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="h-cat" className="form-label">Categoria</label>
            <select
              id="h-cat"
              className="form-input"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Todas</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="h-status" className="form-label">Status</label>
            <select
              id="h-status"
              className="form-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="sent">Enviada</option>
              <option value="manual_ready">Pronta (1 clique)</option>
              <option value="failed">Erro no envio</option>
            </select>
          </div>

          <div className="grid-2" style={{ gap: 8 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="h-from" className="form-label">De</label>
              <input
                id="h-from"
                type="date"
                className="form-input"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="h-to" className="form-label">Até</label>
              <input
                id="h-to"
                type="date"
                className="form-input"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="row-between">
          <span className="form-help">Mostrando até os 100 registros mais recentes.</span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            <Filter size={14} />
            <span>{loading ? 'Filtrando...' : 'Aplicar filtros'}</span>
          </button>
        </div>
      </form>

      {promotions.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <History size={28} style={{ color: 'var(--brand)', margin: '0 auto 10px' }} />
          <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Nenhuma promoção encontrada</h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 6 }}>
            Execute um ciclo em &quot;Meu Robô&quot; ou ajuste os filtros acima.
          </p>
        </div>
      ) : (
        <div className="stack-md">
          {promotions.map((item) => {
            const st = STATUS_LABELS[item.status] || { label: item.status, cls: 'badge-neutral' };
            return (
              <article key={item.id} className="card stack-md">
                <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                      <span className="badge badge-neutral">{item.platform_name}</span>
                      {item.category_name ? (
                        <span className="badge badge-neutral">{item.category_name}</span>
                      ) : null}
                      {item.channel_name ? (
                        <span className="badge badge-neutral">Canal: {item.channel_name}</span>
                      ) : null}
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                    </div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>{item.product_title}</h3>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    {item.original_price && item.original_price > item.promo_price ? (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                        {formatBRL(item.original_price)}
                      </div>
                    ) : null}
                    <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--brand-text)' }}>
                      {formatBRL(item.promo_price)}
                      {item.discount_percent > 0 ? ` (-${Math.round(item.discount_percent)}%)` : ''}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {formatDate(item.sent_at || item.created_at)}
                    </div>
                  </div>
                </div>

                <pre
                  style={{
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: '0.84rem',
                    lineHeight: 1.5,
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  {item.message_text}
                </pre>

                {item.error_message ? (
                  <div className="form-help" style={{ color: 'var(--danger)' }}>
                    Erro registrado: {item.error_message}
                  </div>
                ) : null}

                <div className="actions-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleCopy(item.message_text, `msg-${item.id}`)}
                  >
                    {copiedKey === `msg-${item.id}` ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedKey === `msg-${item.id}` ? 'Texto copiado!' : 'Copiar texto'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleCopy(item.affiliate_url, `url-${item.id}`)}
                  >
                    {copiedKey === `url-${item.id}` ? <Check size={14} /> : <Link2 size={14} />}
                    <span>
                      {copiedKey === `url-${item.id}` ? 'Link copiado!' : 'Copiar link afiliado'}
                    </span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(item.message_text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <MessageCircle size={14} />
                    <span>WhatsApp 1 clique</span>
                  </a>

                  <a
                    href={item.original_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    <ExternalLink size={14} />
                    <span>Original</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
