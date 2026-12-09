'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Sparkles,
} from 'lucide-react';
import type { AffiliateAccountItem } from './AccountsManager';

interface GeneratedLinkResult {
  id: string;
  original_url: string;
  affiliate_url: string | null;
  status: string;
  error_reason: string | null;
  platform_name: string;
  account_label: string;
  method: string;
}

interface LinkGeneratorPanelProps {
  accounts: AffiliateAccountItem[];
  onLinkGenerated?: () => void;
}

export function LinkGeneratorPanel({
  accounts,
  onLinkGenerated,
}: LinkGeneratorPanelProps) {
  const [productUrl, setProductUrl] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedLinkResult | null>(null);
  const [copied, setCopied] = useState(false);

  const activeAccounts = accounts.filter((a) => a.status !== 'disconnected');

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    setCopied(false);

    try {
      const res = await fetch('/api/links/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productUrl: productUrl.trim(),
          accountId: selectedAccountId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.errorReason || data.error || 'Não foi possível gerar o link de afiliado.');
        if (data.link) {
          setResult(data.link);
        }
        onLinkGenerated?.();
        return;
      }

      setResult(data.link);
      onLinkGenerated?.();
    } catch {
      setError('Erro de conexão com o servidor ao gerar o link.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.affiliate_url) return;
    await navigator.clipboard.writeText(result.affiliate_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="card stack-md">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} style={{ color: 'var(--brand)' }} />
            Gerador Automático de Links de Afiliado
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Cole a URL oficial de qualquer produto (Shopee, Amazon, Mercado Livre, AliExpress,
            Magalu ou KaBuM). O sistema identifica a plataforma, gera o link com sua conta conectada,
            valida e salva no histórico.
          </p>
        </div>
      </div>

      <form onSubmit={handleGenerate} className="stack-md">
        <div className="grid-2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="gen-product-url" className="form-label">
              URL oficial do produto
            </label>
            <input
              id="gen-product-url"
              type="url"
              className="form-input"
              placeholder="https://www.amazon.com.br/dp/B0..."
              value={productUrl}
              onChange={(e) => setProductUrl(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="gen-account-select" className="form-label">
              Conta de afiliado (opcional — detecção automática)
            </label>
            <select
              id="gen-account-select"
              className="form-input"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
            >
              <option value="">Detectar automaticamente pela URL</option>
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.platform_name} — {acc.account_label} ({acc.affiliate_id})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="row-between">
          <span className="form-help">
            {activeAccounts.length === 0
              ? 'Conecte ao menos uma conta abaixo para converter links.'
              : `${activeAccounts.length} conta(s) ativa(s) pronta(s) para conversão.`}
          </span>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || activeAccounts.length === 0}
          >
            <Link2 size={16} />
            <span>{loading ? 'Convertendo...' : 'Gerar link de afiliado'}</span>
          </button>
        </div>
      </form>

      {error ? (
        <div className="banner banner-danger" role="alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={18} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Não foi possível converter este link:</strong> {error}
          </div>
        </div>
      ) : null}

      {result?.affiliate_url ? (
        <div className="banner banner-success" role="status" style={{ marginBottom: 0, flexDirection: 'column', gap: 10 }}>
          <div className="row-between" style={{ width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} />
              <strong>
                Link gerado e validado ({result.platform_name} — {result.account_label})
              </strong>
            </div>
            <span className="badge badge-success">{result.method}</span>
          </div>

          <div
            style={{
              width: '100%',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              readOnly
              value={result.affiliate_url}
              className="form-input"
              style={{ flex: 1, minWidth: 220, fontSize: '0.82rem' }}
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copiado!' : 'Copiar link'}</span>
            </button>
            <a
              href={result.affiliate_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={14} />
              <span>Abrir</span>
            </a>
          </div>
        </div>
      ) : null}
    </section>
  );
}
