'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  MESSAGE_STYLES,
  type GeneratedMessageVariation,
  type MessageStyle,
} from '@/lib/ai/messageGenerator';

export interface SavedProductOption {
  id: string;
  title: string;
  platform_name: string;
  category_name: string | null;
  original_price: number | null;
  promo_price: number;
  discount_percent: number;
  rating: number | null;
  original_url: string;
  affiliate_url: string | null;
}

interface MessageGeneratorManagerProps {
  products: SavedProductOption[];
  initialStyle: MessageStyle;
  initialVariationsCount: number;
  hasExternalAi: boolean;
}

const PROVIDER_LABELS: Record<string, string> = {
  gemini: 'IA Google Gemini',
  openai: 'IA OpenAI',
  engine_local: 'Motor Criativo Anti-Repetição',
};

export function MessageGeneratorManager({
  products,
  initialStyle,
  initialVariationsCount,
  hasExternalAi,
}: MessageGeneratorManagerProps) {
  const [selectedProductId, setSelectedProductId] = useState('');
  const [title, setTitle] = useState('');
  const [platformName, setPlatformName] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [promoPrice, setPromoPrice] = useState('');
  const [affiliateUrl, setAffiliateUrl] = useState('');
  const [style, setStyle] = useState<MessageStyle>(initialStyle);
  const [variationsCount, setVariationsCount] = useState(initialVariationsCount);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerUsed, setProviderUsed] = useState<string | null>(null);
  const [variations, setVariations] = useState<GeneratedMessageVariation[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    const found = products.find((p) => p.id === id);
    if (!found) return;
    setTitle(found.title);
    setPlatformName(found.platform_name);
    setOriginalPrice(found.original_price != null ? String(found.original_price) : '');
    setPromoPrice(String(found.promo_price));
    setAffiliateUrl(found.affiliate_url || found.original_url);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setCopiedIdx(null);

    try {
      const res = await fetch('/api/messages/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProductId || undefined,
          title: title.trim(),
          platformName: platformName.trim() || undefined,
          originalPrice: originalPrice ? Number(originalPrice) : null,
          promoPrice: Number(promoPrice),
          affiliateUrl: affiliateUrl.trim(),
          style,
          variationsCount,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível gerar as mensagens.');
        return;
      }

      setProviderUsed(data.providerUsed);
      setVariations(data.variations || []);
    } catch {
      setError('Erro de conexão com o servidor ao gerar mensagens.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, index: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(index);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Gerador de mensagens com IA</h1>
          <p className="page-subtitle">
            Produza textos promocionais criativos, naturais e inéditos respeitando 100% os dados
            reais do produto.
          </p>
        </div>
        <span className={`badge ${hasExternalAi ? 'badge-success' : 'badge-neutral'}`}>
          <Sparkles size={14} />
          {hasExternalAi ? 'IA Externa Ativa' : 'Motor Criativo Local (IA pronta para chave)'}
        </span>
      </div>

      <form onSubmit={handleGenerate} className="card stack-md">
        {products.length > 0 ? (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="msg-product-select" className="form-label">
              Preencher a partir de um produto salvo (opcional)
            </label>
            <select
              id="msg-product-select"
              className="form-input"
              value={selectedProductId}
              onChange={(e) => handleSelectProduct(e.target.value)}
            >
              <option value="">Preencher dados manualmente</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.platform_name} — {p.title} (R$ {p.promo_price.toFixed(2)})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid-2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="msg-title" className="form-label">
              Nome real do produto
            </label>
            <input
              id="msg-title"
              type="text"
              className="form-input"
              placeholder="Ex: Fone Bluetooth JBL Tune 520BT"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="msg-platform" className="form-label">
              Loja / Plataforma (opcional)
            </label>
            <input
              id="msg-platform"
              type="text"
              className="form-input"
              placeholder="Ex: Amazon Associados, Shopee"
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="msg-orig-price" className="form-label">
              Preço original real (opcional)
            </label>
            <input
              id="msg-orig-price"
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              placeholder="Deixe vazio se não houver"
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="msg-promo-price" className="form-label">
              Preço promocional real (R$)
            </label>
            <input
              id="msg-promo-price"
              type="number"
              min="0.01"
              step="0.01"
              className="form-input"
              placeholder="Ex: 69.90"
              value={promoPrice}
              onChange={(e) => setPromoPrice(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="msg-count" className="form-label">
              Quantidade de variações
            </label>
            <select
              id="msg-count"
              className="form-input"
              value={variationsCount}
              onChange={(e) => setVariationsCount(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'variação' : 'variações'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="msg-affiliate-url" className="form-label">
            Link de afiliado oficial
          </label>
          <input
            id="msg-affiliate-url"
            type="url"
            className="form-input"
            placeholder="https://www.amazon.com.br/dp/...?tag=sua-tag"
            value={affiliateUrl}
            onChange={(e) => setAffiliateUrl(e.target.value)}
            required
          />
        </div>

        <div className="stack-sm">
          <span className="form-label">Estilo de comunicação:</span>
          <div className="actions-row">
            {MESSAGE_STYLES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${style === item.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setStyle(item.id)}
                title={item.description}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="row-between" style={{ paddingTop: 4 }}>
          <span className="form-help" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={15} style={{ color: 'var(--brand)' }} />
            Regras de veracidade ativas: nunca inventa preços, descontos, avaliações ou estoque.
          </span>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <RefreshCw size={16} />
            <span>{loading ? 'Gerando variações...' : 'Gerar mensagens variadas'}</span>
          </button>
        </div>
      </form>

      {error ? (
        <div className="banner banner-danger" role="alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={18} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      ) : null}

      {variations.length > 0 ? (
        <section className="stack-md">
          <div className="row-between">
            <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
              Variações geradas ({variations.length})
            </h2>
            {providerUsed ? (
              <span className="badge badge-success">
                {PROVIDER_LABELS[providerUsed] || providerUsed}
              </span>
            ) : null}
          </div>

          <div className="grid-2">
            {variations.map((v, idx) => (
              <article key={v.hash} className="card stack-md" style={{ justifyContent: 'space-between' }}>
                <div className="stack-sm">
                  <div className="row-between">
                    <span className="badge badge-neutral">Variação #{idx + 1}</span>
                    <span className="badge badge-success">Texto inédito</span>
                  </div>

                  <pre
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'inherit',
                      fontSize: '0.88rem',
                      lineHeight: 1.55,
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 10,
                      padding: 14,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {v.text}
                  </pre>
                </div>

                <div className="actions-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleCopy(v.text, idx)}
                  >
                    {copiedIdx === idx ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedIdx === idx ? 'Copiado!' : 'Copiar texto'}</span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(v.text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <MessageCircle size={14} />
                    <span>Compartilhar no WhatsApp</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
