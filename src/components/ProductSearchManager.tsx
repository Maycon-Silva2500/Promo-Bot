'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Filter,
  Link2,
  Plus,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { CategoryItem } from './CategoriesManager';

export interface ProductItem {
  id: string;
  platform_id: number;
  platform_slug: string;
  platform_name: string;
  category_id: number | null;
  category_name: string | null;
  title: string;
  image_url: string | null;
  original_url: string;
  original_price: number | null;
  promo_price: number;
  discount_percent: number;
  rating: number | null;
  sales_count: number | null;
  in_stock: boolean | null;
  affiliate_url: string | null;
}

export interface ConnectedPlatformOption {
  id: number;
  slug: string;
  name: string;
  account_count: number;
}

interface SearchReport {
  platformSlug: string;
  platformName: string;
  accountLabel: string;
  status: 'ok' | 'limited' | 'error';
  foundCount: number;
  message: string;
}

interface InitialFilters {
  selectedCategoryIds: number[];
  selectedPlatformIds: number[];
  minPrice: number | null;
  maxPrice: number | null;
  minDiscount: number;
  minRating: number | null;
  onlyInStock: boolean;
  preferBestsellers: boolean;
  offersPerRun: number;
}

interface ProductSearchManagerProps {
  categories: CategoryItem[];
  platforms: ConnectedPlatformOption[];
  initialProducts: ProductItem[];
  initialFilters: InitialFilters;
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

export function ProductSearchManager({
  categories,
  platforms,
  initialProducts,
  initialFilters,
}: ProductSearchManagerProps) {
  const [products, setProducts] = useState<ProductItem[]>(initialProducts);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>(
    initialFilters.selectedCategoryIds
  );
  const [selectedPlatformIds, setSelectedPlatformIds] = useState<number[]>(
    initialFilters.selectedPlatformIds
  );
  const [keyword, setKeyword] = useState('');
  const [minPrice, setMinPrice] = useState(
    initialFilters.minPrice != null ? String(initialFilters.minPrice) : ''
  );
  const [maxPrice, setMaxPrice] = useState(
    initialFilters.maxPrice != null ? String(initialFilters.maxPrice) : ''
  );
  const [minDiscount, setMinDiscount] = useState(String(initialFilters.minDiscount ?? 15));
  const [minRating, setMinRating] = useState(
    initialFilters.minRating != null ? String(initialFilters.minRating) : ''
  );
  const [limit, setLimit] = useState(String(initialFilters.offersPerRun ?? 10));
  const [onlyInStock, setOnlyInStock] = useState(initialFilters.onlyInStock);
  const [preferBestsellers, setPreferBestsellers] = useState(initialFilters.preferBestsellers);

  const [searching, setSearching] = useState(false);
  const [reports, setReports] = useState<SearchReport[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger' | 'warning'; text: string } | null>(
    null
  );

  // Geracao de link por produto
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal de curadoria semiautomatica
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualOriginalPrice, setManualOriginalPrice] = useState('');
  const [manualPromoPrice, setManualPromoPrice] = useState('');
  const [manualCategoryId, setManualCategoryId] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const toggleId = (list: number[], id: number, setter: (next: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const refreshProducts = async () => {
    const res = await fetch('/api/products');
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products || []);
    }
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setFeedback(null);
    setReports([]);

    try {
      const res = await fetch('/api/products/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryIds: selectedCategoryIds,
          platformIds: selectedPlatformIds,
          keyword: keyword.trim() || undefined,
          minPrice: minPrice ? Number(minPrice) : null,
          maxPrice: maxPrice ? Number(maxPrice) : null,
          minDiscount: minDiscount ? Number(minDiscount) : 0,
          minRating: minRating ? Number(minRating) : null,
          onlyInStock,
          preferBestsellers,
          limit: limit ? Number(limit) : 10,
          savePreferences: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'danger', text: data.error || 'Erro ao executar a busca.' });
        return;
      }

      setReports(data.reports || []);
      await refreshProducts();
      setFeedback({
        type: data.totalFound > 0 ? 'success' : 'warning',
        text:
          data.totalFound > 0
            ? `Busca concluída! ${data.totalFound} oferta(s) compatível(is) salva(s) e filtros atualizados.`
            : 'Busca concluída sem novas ofertas nos filtros atuais. Veja o relatório por plataforma abaixo.',
      });
    } catch {
      setFeedback({ type: 'danger', text: 'Erro de rede ao executar busca de produtos.' });
    } finally {
      setSearching(false);
    }
  };

  const handleGenerateProductLink = async (product: ProductItem) => {
    setConvertingId(product.id);
    setFeedback(null);
    try {
      const res = await fetch('/api/links/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productUrl: product.original_url,
          productId: product.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'danger',
          text: `${product.title}: ${data.errorReason || data.error || 'Falha ao gerar link.'}`,
        });
        return;
      }

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, affiliate_url: data.link.affiliate_url } : p
        )
      );
      setFeedback({
        type: 'success',
        text: `Link de afiliado gerado e associado a "${product.title}".`,
      });
    } finally {
      setConvertingId(null);
    }
  };

  const handleCopyLink = async (product: ProductItem) => {
    if (!product.affiliate_url) return;
    await navigator.clipboard.writeText(product.affiliate_url);
    setCopiedId(product.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveManualOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingManual(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: manualTitle.trim(),
          originalUrl: manualUrl.trim(),
          originalPrice: manualOriginalPrice ? Number(manualOriginalPrice) : null,
          promoPrice: Number(manualPromoPrice),
          categoryId: manualCategoryId ? Number(manualCategoryId) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'danger', text: data.error || 'Não foi possível salvar a oferta.' });
        return;
      }

      await refreshProducts();
      setShowManualModal(false);
      setManualTitle('');
      setManualUrl('');
      setManualOriginalPrice('');
      setManualPromoPrice('');
      setFeedback({
        type: 'success',
        text: data.affiliateUrl
          ? `Oferta (${data.platformName}) cadastrada e link de afiliado gerado automaticamente!`
          : `Oferta (${data.platformName}) cadastrada.${data.linkError ? ` Aviso de link: ${data.linkError}` : ''}`,
      });
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Buscar produtos</h1>
          <p className="page-subtitle">
            Robô inteligente de busca com filtros reais nas APIs conectadas e curadoria
            semiautomática para plataformas sem API pública.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowManualModal(true)}
        >
          <Plus size={16} />
          <span>Adicionar oferta manual</span>
        </button>
      </div>

      {feedback ? (
        <div
          className={`banner ${
            feedback.type === 'success'
              ? 'banner-success'
              : feedback.type === 'warning'
              ? 'banner-warning'
              : 'banner-danger'
          }`}
          role="status"
          style={{ marginBottom: 0 }}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} />
          ) : (
            <AlertCircle
              size={18}
              style={{
                color: feedback.type === 'warning' ? 'var(--warning)' : 'var(--danger)',
                flexShrink: 0,
                marginTop: 2,
              }}
            />
          )}
          <span style={{ flex: 1 }}>{feedback.text}</span>
        </div>
      ) : null}

      {/* Painel de Filtros do Robo de Busca */}
      <form onSubmit={handleRunSearch} className="card stack-md">
        <div className="row-between">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Filter size={17} style={{ color: 'var(--brand)' }} />
            Filtros do Robô de Busca
          </h2>
          <span className="form-help">As preferências são salvas automaticamente para o Meu Robô</span>
        </div>

        <div className="grid-4">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="f-keyword" className="form-label">Palavra-chave (opcional)</label>
            <input
              id="f-keyword"
              type="text"
              className="form-input"
              placeholder="Ex: fone bluetooth, air fryer"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="f-min-price" className="form-label">Preço mínimo (R$)</label>
            <input
              id="f-min-price"
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              placeholder="Ex: 30"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="f-max-price" className="form-label">Preço máximo (R$)</label>
            <input
              id="f-max-price"
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              placeholder="Ex: 500"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="f-min-discount" className="form-label">Desconto mínimo (%)</label>
            <input
              id="f-min-discount"
              type="number"
              min="0"
              max="95"
              className="form-input"
              value={minDiscount}
              onChange={(e) => setMinDiscount(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="f-min-rating" className="form-label">Avaliação mínima (0 a 5)</label>
            <input
              id="f-min-rating"
              type="number"
              min="0"
              max="5"
              step="0.1"
              className="form-input"
              placeholder="Ex: 4.5"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="f-limit" className="form-label">Ofertas por busca</label>
            <input
              id="f-limit"
              type="number"
              min="1"
              max="30"
              className="form-input"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
              />
              <span>Apenas produtos com estoque disponível</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={preferBestsellers}
                onChange={(e) => setPreferBestsellers(e.target.checked)}
              />
              <span>Priorizar mais vendidos (quando disponível)</span>
            </label>
          </div>
        </div>

        <div className="stack-sm">
          <span className="form-label">Plataformas prioritárias (contas ativas):</span>
          <div className="actions-row">
            {platforms.length === 0 ? (
              <span className="form-help">
                Nenhuma conta ativa conectada. Conecte uma conta em &quot;Minhas contas&quot;.
              </span>
            ) : (
              platforms.map((p) => {
                const active = selectedPlatformIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => toggleId(selectedPlatformIds, p.id, setSelectedPlatformIds)}
                  >
                    {p.name}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="stack-sm">
          <span className="form-label">Categorias selecionadas ({selectedCategoryIds.length}):</span>
          <div className="actions-row">
            {categories.map((cat) => {
              const active = selectedCategoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => toggleId(selectedCategoryIds, cat.id, setSelectedCategoryIds)}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="row-between" style={{ paddingTop: 4 }}>
          <span className="form-help">
            Se nenhuma plataforma for marcada, o robô consulta todas as contas ativas.
          </span>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={searching || platforms.length === 0}
          >
            <Search size={16} />
            <span>{searching ? 'Buscando ofertas...' : 'Buscar ofertas agora'}</span>
          </button>
        </div>
      </form>

      {/* Relatorio transparente por plataforma */}
      {reports.length > 0 ? (
        <section className="card stack-sm">
          <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Relatório da busca por plataforma</h2>
          {reports.map((rep) => (
            <div
              key={`${rep.platformSlug}-${rep.accountLabel}`}
              className="row-between"
              style={{
                padding: '8px 0',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: '0.84rem',
              }}
            >
              <div>
                <strong>{rep.platformName}</strong> ({rep.accountLabel}):{' '}
                <span style={{ color: 'var(--text-secondary)' }}>{rep.message}</span>
              </div>
              <span
                className={`badge ${
                  rep.status === 'ok'
                    ? 'badge-success'
                    : rep.status === 'limited'
                    ? 'badge-warning'
                    : 'badge-danger'
                }`}
              >
                {rep.status === 'ok'
                  ? `${rep.foundCount} encontrada(s)`
                  : rep.status === 'limited'
                  ? 'Semiautomático'
                  : 'Erro'}
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {/* Grade de Produtos Encontrados / Curados */}
      <section className="stack-md">
        <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
          Produtos encontrados ({products.length})
        </h2>

        {products.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
            <ShoppingBag size={28} style={{ color: 'var(--brand)', margin: '0 auto 10px' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Nenhum produto salvo ainda</h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 6 }}>
              Execute uma busca automática acima ou clique em &quot;Adicionar oferta manual&quot;
              para cadastrar produtos de lojas sem API pública.
            </p>
          </div>
        ) : (
          <div className="grid-3">
            {products.map((prod) => (
              <article key={prod.id} className="card stack-md" style={{ justifyContent: 'space-between' }}>
                <div className="stack-sm">
                  <div className="row-between">
                    <span className="badge badge-neutral">{prod.platform_name}</span>
                    {prod.discount_percent > 0 ? (
                      <span className="badge badge-success">
                        -{Math.round(prod.discount_percent)}% OFF
                      </span>
                    ) : null}
                  </div>

                  <h3 style={{ fontSize: '0.94rem', fontWeight: 700, lineHeight: 1.35 }}>
                    {prod.title}
                  </h3>

                  <div>
                    {prod.original_price && prod.original_price > prod.promo_price ? (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                        {formatBRL(prod.original_price)}
                      </div>
                    ) : null}
                    <div
                      style={{
                        fontSize: '1.25rem',
                        fontWeight: 700,
                        color: 'var(--brand-text)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatBRL(prod.promo_price)}
                    </div>
                  </div>

                  <div className="platform-capabilities">
                    {prod.category_name ? (
                      <span className="capability-pill">{prod.category_name}</span>
                    ) : null}
                    {prod.sales_count != null ? (
                      <span className="capability-pill">{prod.sales_count} vendas</span>
                    ) : null}
                    {prod.rating != null ? (
                      <span className="capability-pill">★ {prod.rating}</span>
                    ) : null}
                    {prod.in_stock === true ? (
                      <span className="capability-pill">Em estoque</span>
                    ) : null}
                  </div>
                </div>

                <div className="actions-row">
                  {prod.affiliate_url ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleCopyLink(prod)}
                    >
                      {copiedId === prod.id ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedId === prod.id ? 'Link copiado!' : 'Copiar link afiliado'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleGenerateProductLink(prod)}
                      disabled={convertingId === prod.id}
                    >
                      <Link2 size={14} />
                      <span>{convertingId === prod.id ? 'Gerando...' : 'Gerar link afiliado'}</span>
                    </button>
                  )}

                  <a
                    href={prod.affiliate_url || prod.original_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} />
                    <span>Ver</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Modal: Curadoria Semiautomatica */}
      {showManualModal ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="manual-offer-title">
          <div className="modal-panel">
            <div className="modal-header">
              <div>
                <h2 id="manual-offer-title" className="modal-title">
                  Adicionar oferta (Curadoria Semiautomática)
                </h2>
                <p className="form-help" style={{ marginTop: 4 }}>
                  Ideal para Magalu, KaBuM, Amazon ou ofertas especiais. O link de afiliado será
                  convertido automaticamente usando sua conta conectada.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowManualModal(false)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveManualOffer}>
              <div className="form-group">
                <label htmlFor="m-title" className="form-label">Nome real do produto</label>
                <input
                  id="m-title"
                  type="text"
                  className="form-input"
                  placeholder="Ex: Fone Bluetooth JBL Tune 520BT"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="m-url" className="form-label">URL oficial do produto</label>
                <input
                  id="m-url"
                  type="url"
                  className="form-input"
                  placeholder="https://www.amazon.com.br/dp/..."
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  required
                />
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label htmlFor="m-orig-price" className="form-label">Preço original (opcional)</label>
                  <input
                    id="m-orig-price"
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input"
                    placeholder="299.90"
                    value={manualOriginalPrice}
                    onChange={(e) => setManualOriginalPrice(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="m-promo-price" className="form-label">Preço promocional (R$)</label>
                  <input
                    id="m-promo-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="form-input"
                    placeholder="189.90"
                    value={manualPromoPrice}
                    onChange={(e) => setManualPromoPrice(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="m-cat" className="form-label">Categoria</label>
                <select
                  id="m-cat"
                  className="form-input"
                  value={manualCategoryId}
                  onChange={(e) => setManualCategoryId(e.target.value)}
                >
                  <option value="">Selecione uma categoria</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="row-between" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowManualModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingManual}>
                  <Plus size={16} />
                  <span>{savingManual ? 'Salvando...' : 'Salvar e gerar link'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
