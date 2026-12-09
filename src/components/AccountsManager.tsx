'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  History,
  KeyRound,
  Link2,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import { PLATFORM_SPECS } from '@/lib/platforms/registry';
import { LinkGeneratorPanel } from './LinkGeneratorPanel';

export interface PlatformItem {
  id: number;
  slug: string;
  name: string;
  integration_type: 'oauth' | 'api_key' | 'semi_automatic';
  supports_auto_search: boolean;
  supports_link_generation: boolean;
  supports_clicks_metrics: boolean;
  supports_commission_metrics: boolean;
  docs_url: string | null;
  limitation_note: string | null;
  sort_order: number;
}

export interface AffiliateAccountItem {
  id: string;
  platform_id: number;
  platform_slug: string;
  platform_name: string;
  account_label: string;
  affiliate_id: string;
  status: 'connected' | 'disconnected' | 'error' | 'pending_approval';
  auth_mode: 'oauth' | 'api_key' | 'semi_automatic';
  has_credentials: boolean;
  last_tested_at: string | null;
  last_error: string | null;
  links_count: number;
  created_at: string;
}

interface LinkHistoryItem {
  id: string;
  original_url: string;
  affiliate_url: string | null;
  status: 'valid' | 'failed' | 'expired';
  error_reason: string | null;
  clicks_count: number | null;
  created_at: string;
}

interface AccountsManagerProps {
  initialPlatforms: PlatformItem[];
  initialAccounts: AffiliateAccountItem[];
}

const INTEGRATION_LABELS: Record<PlatformItem['integration_type'], string> = {
  oauth: 'OAuth 2.0 Oficial',
  api_key: 'API Oficial (Chaves)',
  semi_automatic: 'Semiautomático',
};

const STATUS_META: Record<
  AffiliateAccountItem['status'],
  { label: string; badgeClass: string }
> = {
  connected: { label: 'Conectada', badgeClass: 'badge-success' },
  pending_approval: { label: 'Pendente de teste', badgeClass: 'badge-warning' },
  error: { label: 'Erro de conexão', badgeClass: 'badge-danger' },
  disconnected: { label: 'Desconectada', badgeClass: 'badge-neutral' },
};

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Nunca testada';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AccountsManager({
  initialPlatforms,
  initialAccounts,
}: AccountsManagerProps) {
  const [platforms] = useState<PlatformItem[]>(initialPlatforms);
  const [accounts, setAccounts] = useState<AffiliateAccountItem[]>(initialAccounts);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger' | 'warning'; text: string } | null>(null);

  // Modal de conectar / editar conta
  const [modalPlatform, setModalPlatform] = useState<PlatformItem | null>(null);
  const [editingAccount, setEditingAccount] = useState<AffiliateAccountItem | null>(null);
  const [accountLabel, setAccountLabel] = useState('');
  const [affiliateId, setAffiliateId] = useState('');
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Teste de conexao por conta
  const [testingId, setTestingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal de historico de links
  const [historyAccount, setHistoryAccount] = useState<AffiliateAccountItem | null>(null);
  const [historyLinks, setHistoryLinks] = useState<LinkHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const refreshAccounts = async () => {
    const res = await fetch('/api/accounts');
    if (res.ok) {
      const data = await res.json();
      setAccounts(data.accounts || []);
    }
  };

  const openConnectModal = (platform: PlatformItem) => {
    setEditingAccount(null);
    setModalPlatform(platform);
    setAccountLabel(`${platform.name} Principal`);
    setAffiliateId('');
    const spec = PLATFORM_SPECS[platform.slug];
    const defaults: Record<string, string> = {};
    if (spec) {
      for (const f of spec.fields) {
        defaults[f.key] = f.type === 'select' && f.options?.[0] ? f.options[0].value : '';
      }
    }
    setCredentials(defaults);
    setModalError(null);
  };

  const openEditModal = (account: AffiliateAccountItem) => {
    const platform = platforms.find((p) => p.id === account.platform_id) || null;
    if (!platform) return;
    setEditingAccount(account);
    setModalPlatform(platform);
    setAccountLabel(account.account_label);
    setAffiliateId(account.affiliate_id);
    const spec = PLATFORM_SPECS[platform.slug];
    const defaults: Record<string, string> = {};
    if (spec) {
      for (const f of spec.fields) {
        defaults[f.key] = f.type === 'select' && f.options?.[0] ? f.options[0].value : '';
      }
    }
    setCredentials(defaults);
    setModalError(null);
  };

  const closeModal = () => {
    setModalPlatform(null);
    setEditingAccount(null);
    setModalError(null);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPlatform) return;
    setSaving(true);
    setModalError(null);

    try {
      const url = editingAccount ? `/api/accounts/${editingAccount.id}` : '/api/accounts';
      const method = editingAccount ? 'PATCH' : 'POST';

      const payload = editingAccount
        ? { accountLabel, affiliateId, credentials }
        : { platformId: modalPlatform.id, accountLabel, affiliateId, credentials };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Não foi possível salvar a conta.');
        return;
      }

      await refreshAccounts();
      setFeedback({
        type: 'success',
        text: editingAccount
          ? `Conta "${accountLabel}" atualizada com sucesso.`
          : `Conta "${accountLabel}" salva! Clique em "Testar conexão" para validar com a plataforma.`,
      });
      closeModal();
    } catch {
      setModalError('Erro de comunicação com o servidor.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (account: AffiliateAccountItem) => {
    setTestingId(account.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/accounts/${account.id}/test`, { method: 'POST' });
      const data = await res.json();
      await refreshAccounts();

      if (data.ok) {
        setFeedback({ type: 'success', text: `${account.account_label}: ${data.message}` });
      } else {
        setFeedback({
          type: 'danger',
          text: `${account.account_label}: ${data.message || data.error || 'Falha no teste de conexão.'}`,
        });
      }
    } catch {
      setFeedback({ type: 'danger', text: 'Erro de rede ao testar a conexão.' });
    } finally {
      setTestingId(null);
    }
  };

  const handleDisconnectOrDelete = async (
    account: AffiliateAccountItem,
    mode: 'disconnect' | 'delete'
  ) => {
    setBusyId(account.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/accounts/${account.id}?mode=${mode}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFeedback({ type: 'danger', text: data.error || 'Erro ao atualizar conta.' });
        return;
      }
      await refreshAccounts();
      setFeedback({
        type: 'warning',
        text:
          mode === 'disconnect'
            ? `Conta "${account.account_label}" desconectada e credenciais removidas.`
            : `Conta "${account.account_label}" excluída permanentemente.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const openHistoryModal = async (account: AffiliateAccountItem) => {
    setHistoryAccount(account);
    setHistoryLinks([]);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/accounts/${account.id}/links`);
      if (res.ok) {
        const data = await res.json();
        setHistoryLinks(data.links || []);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  const connectedCount = accounts.filter((a) => a.status === 'connected').length;
  const spec = modalPlatform ? PLATFORM_SPECS[modalPlatform.slug] : null;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Minhas contas de afiliados</h1>
          <p className="page-subtitle">
            Conecte múltiplas contas por API oficial, OAuth 2.0 ou integração semiautomática. Suas
            chaves são armazenadas criptografadas (AES-256-GCM).
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="badge badge-success">
            <ShieldCheck size={14} />
            {connectedCount} {connectedCount === 1 ? 'conta conectada' : 'contas conectadas'}
          </span>
        </div>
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
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      <LinkGeneratorPanel accounts={accounts} onLinkGenerated={refreshAccounts} />

      {/* Secao 1: Contas cadastradas pelo usuario */}
      <section className="stack-md">
        <div className="row-between">
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
            Contas configuradas ({accounts.length})
          </h2>
        </div>

        {accounts.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
            <Link2 size={28} style={{ color: 'var(--brand)', margin: '0 auto 10px' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>
              Nenhuma conta de afiliado conectada ainda
            </h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 6 }}>
              Escolha uma das plataformas abaixo para conectar sua primeira conta usando credenciais
              oficiais ou modo semiautomático.
            </p>
          </div>
        ) : (
          <div className="grid-2">
            {accounts.map((acc) => {
              const statusMeta = STATUS_META[acc.status];
              return (
                <article key={acc.id} className="card stack-md">
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--brand-text)', fontWeight: 600 }}>
                        {acc.platform_name}
                      </div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 2 }}>
                        {acc.account_label}
                      </h3>
                    </div>
                    <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                  </div>

                  <div className="stack-sm" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    <div className="row-between">
                      <span>Identificador de afiliado:</span>
                      <code style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                        {acc.affiliate_id}
                      </code>
                    </div>
                    <div className="row-between">
                      <span>Credenciais API / OAuth:</span>
                      <span>
                        {acc.has_credentials ? 'Criptografadas (AES-256)' : 'Não configuradas'}
                      </span>
                    </div>
                    <div className="row-between">
                      <span>Último teste:</span>
                      <span>{formatDateTime(acc.last_tested_at)}</span>
                    </div>
                    <div className="row-between">
                      <span>Links gerados:</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{acc.links_count}</strong>
                    </div>
                  </div>

                  {acc.last_error ? (
                    <div
                      className="banner banner-danger"
                      style={{ marginBottom: 0, padding: '10px 12px', fontSize: '0.8rem' }}
                    >
                      <AlertCircle size={15} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
                      <span>{acc.last_error}</span>
                    </div>
                  ) : null}

                  <div className="actions-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleTestConnection(acc)}
                      disabled={testingId === acc.id || busyId === acc.id}
                    >
                      <RefreshCw size={14} />
                      <span>{testingId === acc.id ? 'Testando...' : 'Testar conexão'}</span>
                    </button>

                    {acc.platform_slug === 'mercadolivre' && acc.has_credentials ? (
                      <a
                        href={`/api/oauth/mercadolivre/start?accountId=${encodeURIComponent(acc.id)}`}
                        className="btn btn-secondary btn-sm"
                      >
                        <ExternalLink size={14} />
                        <span>Autorizar OAuth 2.0</span>
                      </a>
                    ) : null}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditModal(acc)}
                      disabled={busyId === acc.id}
                    >
                      <KeyRound size={14} />
                      <span>Configurar</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openHistoryModal(acc)}
                    >
                      <History size={14} />
                      <span>Histórico ({acc.links_count})</span>
                    </button>

                    {acc.status !== 'disconnected' ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleDisconnectOrDelete(acc, 'disconnect')}
                        disabled={busyId === acc.id}
                      >
                        <Unplug size={14} />
                        <span>Desconectar</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDisconnectOrDelete(acc, 'delete')}
                      disabled={busyId === acc.id}
                      title="Excluir conta"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Secao 2: Catalogo de Plataformas Disponiveis */}
      <section className="stack-md">
        <div>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
            Plataformas disponíveis ({platforms.length})
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Você pode conectar várias contas de plataformas diferentes ou múltiplas contas da mesma
            plataforma.
          </p>
        </div>

        <div className="grid-3">
          {platforms.map((platform) => {
            const countForPlatform = accounts.filter((a) => a.platform_id === platform.id).length;
            return (
              <article key={platform.id} className="card card-interactive platform-card">
                <div className="stack-sm">
                  <div className="row-between">
                    <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>{platform.name}</h3>
                    <span
                      className={`badge ${
                        platform.integration_type === 'semi_automatic'
                          ? 'badge-warning'
                          : 'badge-success'
                      }`}
                    >
                      {INTEGRATION_LABELS[platform.integration_type]}
                    </span>
                  </div>

                  <div className="platform-capabilities">
                    <span className="capability-pill">
                      {platform.supports_auto_search ? 'Busca automática' : 'Curadoria manual'}
                    </span>
                    <span className="capability-pill">
                      {platform.supports_link_generation ? 'Geração de links' : 'Link manual'}
                    </span>
                    {platform.supports_commission_metrics ? (
                      <span className="capability-pill">Comissões via API</span>
                    ) : null}
                  </div>

                  {platform.limitation_note ? (
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {platform.limitation_note}
                    </p>
                  ) : null}
                </div>

                <div className="row-between" style={{ paddingTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openConnectModal(platform)}
                  >
                    <Plus size={15} />
                    <span>
                      {countForPlatform > 0
                        ? `Adicionar outra (${countForPlatform})`
                        : 'Conectar conta'}
                    </span>
                  </button>

                  {platform.docs_url ? (
                    <a
                      href={platform.docs_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-ghost btn-sm"
                      title="Portal oficial da plataforma"
                    >
                      <span>Portal</span>
                      <ExternalLink size={13} />
                    </a>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Modal: Conectar / Configurar Conta */}
      {modalPlatform ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-account-title">
          <div className="modal-panel">
            <div className="modal-header">
              <div>
                <h2 id="modal-account-title" className="modal-title">
                  {editingAccount ? `Configurar ${modalPlatform.name}` : `Conectar ${modalPlatform.name}`}
                </h2>
                <p className="form-help" style={{ marginTop: 4 }}>
                  Integração autorizada ({INTEGRATION_LABELS[modalPlatform.integration_type]}). Nunca
                  solicitamos sua senha pessoal de login.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={closeModal}
                aria-label="Fechar modal"
              >
                <X size={18} />
              </button>
            </div>

            {modalPlatform.limitation_note ? (
              <div className="banner banner-warning" style={{ fontSize: '0.8rem', padding: '10px 12px' }}>
                <PlugZap size={16} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} />
                <span>{modalPlatform.limitation_note}</span>
              </div>
            ) : null}

            {modalError ? (
              <div className="banner banner-danger" role="alert" style={{ fontSize: '0.82rem', padding: '10px 12px' }}>
                <AlertCircle size={16} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
                <span>{modalError}</span>
              </div>
            ) : null}

            <form onSubmit={handleSaveAccount}>
              <div className="form-group">
                <label htmlFor="acc-label" className="form-label">
                  Identificação da conta
                </label>
                <input
                  id="acc-label"
                  type="text"
                  className="form-input"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder={`Ex: ${modalPlatform.name} - Loja Principal`}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="acc-affiliate-id" className="form-label">
                  {spec?.affiliateIdLabel || 'Identificador de afiliado'}
                </label>
                <input
                  id="acc-affiliate-id"
                  type="text"
                  className="form-input"
                  value={affiliateId}
                  onChange={(e) => setAffiliateId(e.target.value)}
                  placeholder={spec?.affiliateIdPlaceholder || 'Seu ID de afiliado'}
                  required
                />
                {spec?.affiliateIdHelp ? (
                  <span className="form-help">{spec.affiliateIdHelp}</span>
                ) : null}
              </div>

              {spec?.fields.map((field) => (
                <div key={field.key} className="form-group">
                  <label htmlFor={`cred-${field.key}`} className="form-label">
                    {field.label}
                    {editingAccount && field.secret ? ' (deixe em branco para manter a atual)' : ''}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      id={`cred-${field.key}`}
                      className="form-input"
                      value={credentials[field.key] ?? ''}
                      onChange={(e) =>
                        setCredentials((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      required={field.required && !editingAccount}
                    >
                      {field.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`cred-${field.key}`}
                      type={field.type}
                      className="form-input"
                      value={credentials[field.key] ?? ''}
                      onChange={(e) =>
                        setCredentials((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      required={field.required && !editingAccount}
                      autoComplete="off"
                    />
                  )}
                  {field.helpText ? <span className="form-help">{field.helpText}</span> : null}
                </div>
              ))}

              <div className="row-between" style={{ marginTop: 20 }}>
                <button type="button" className="btn btn-secondary" onClick={closeModal}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <ShieldCheck size={16} />
                  <span>{saving ? 'Salvando...' : editingAccount ? 'Salvar alterações' : 'Salvar e conectar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal: Historico de Links Gerados por Conta */}
      {historyAccount ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-history-title">
          <div className="modal-panel" style={{ maxWidth: 720 }}>
            <div className="modal-header">
              <div>
                <h2 id="modal-history-title" className="modal-title">
                  Histórico de links — {historyAccount.account_label}
                </h2>
                <p className="form-help" style={{ marginTop: 4 }}>
                  {historyAccount.platform_name} • ID: {historyAccount.affiliate_id}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setHistoryAccount(null)}
                aria-label="Fechar histórico"
              >
                <X size={18} />
              </button>
            </div>

            {loadingHistory ? (
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', padding: '20px 0' }}>
                Carregando histórico de links...
              </p>
            ) : historyLinks.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--text-secondary)' }}>
                <History size={26} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Nenhum link gerado nesta conta ainda
                </p>
                <p style={{ fontSize: '0.82rem', marginTop: 4 }}>
                  Assim que o gerador de links (Etapa 3) converter produtos usando esta conta, todos
                  os registros aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Link de Afiliado</th>
                      <th>Status</th>
                      <th>Cliques</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyLinks.map((item) => (
                      <tr key={item.id}>
                        <td>{formatDateTime(item.created_at)}</td>
                        <td style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.affiliate_url ? (
                            <a
                              href={item.affiliate_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--brand-text)' }}
                            >
                              {item.affiliate_url}
                            </a>
                          ) : (
                            <span>{item.error_reason || 'Falha na conversão'}</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              item.status === 'valid' ? 'badge-success' : 'badge-danger'
                            }`}
                          >
                            {item.status === 'valid' ? 'Válido' : 'Erro'}
                          </span>
                        </td>
                        <td>{item.clicks_count ?? 'Não disponível'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
