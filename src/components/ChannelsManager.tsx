'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import type { ChannelType } from '@/types/database';

export interface ChannelItem {
  id: string;
  name: string;
  channel_type: ChannelType;
  destination_id: string | null;
  has_config: boolean;
  allowed_category_ids: number[];
  allowed_platform_ids: number[];
  schedule_start: string;
  schedule_end: string;
  interval_minutes: number;
  daily_limit: number;
  is_active: boolean;
  last_sent_at: string | null;
  sent_today: number;
  sent_total: number;
}

interface OptionItem {
  id: number;
  name: string;
}

interface ChannelHistoryItem {
  id: string;
  product_title: string;
  promo_price: number;
  affiliate_url: string;
  message_text: string;
  status: string;
  error_message: string | null;
  created_at: string;
}

interface ChannelsManagerProps {
  initialChannels: ChannelItem[];
  categories: OptionItem[];
  platforms: OptionItem[];
}

const CHANNEL_TYPE_META: Record<
  ChannelType,
  { label: string; mode: string; badge: string; note: string }
> = {
  telegram: {
    label: 'Telegram (Bot API Oficial)',
    mode: 'Automático 24/7',
    badge: 'badge-success',
    note: 'Envio 100% automático e gratuito para grupos e canais onde seu Bot (@BotFather) é administrador.',
  },
  whatsapp_manual: {
    label: 'Grupo / Comunidade WhatsApp',
    mode: '1-Clique Autorizado',
    badge: 'badge-warning',
    note: 'Como a Meta não oferece API oficial para envio automático em grupos comuns, o PromoBot prepara as ofertas prontas para compartilhar em 1 clique sem risco de bloqueio.',
  },
  whatsapp_business: {
    label: 'WhatsApp Business Platform',
    mode: 'Cloud API Oficial',
    badge: 'badge-success',
    note: 'Integração oficial Meta Cloud API (suporta envio para contatos/templates autorizados; grupos comuns não são suportados pela API oficial da Meta).',
  },
  webhook: {
    label: 'Webhook Autorizado',
    mode: 'Integração Externa',
    badge: 'badge-neutral',
    note: 'Envia payload JSON para Discord, Make, n8n, Zapier ou outro destino autorizado.',
  },
};

export function ChannelsManager({
  initialChannels,
  categories,
  platforms,
}: ChannelsManagerProps) {
  const [channels, setChannels] = useState<ChannelItem[]>(initialChannels);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'danger';
    text: string;
    shareUrl?: string;
  } | null>(null);

  // Modal de criacao
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [channelType, setChannelType] = useState<ChannelType>('telegram');
  const [destinationId, setDestinationId] = useState('');
  const [botToken, setBotToken] = useState('');
  const [waAccessToken, setWaAccessToken] = useState('');
  const [waPhoneNumberId, setWaPhoneNumberId] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [allowedCategoryIds, setAllowedCategoryIds] = useState<number[]>([]);
  const [allowedPlatformIds, setAllowedPlatformIds] = useState<number[]>([]);
  const [scheduleStart, setScheduleStart] = useState('08:00');
  const [scheduleEnd, setScheduleEnd] = useState('22:00');
  const [intervalMinutes, setIntervalMinutes] = useState('15');
  const [dailyLimit, setDailyLimit] = useState('30');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal de historico por canal
  const [historyChannel, setHistoryChannel] = useState<ChannelItem | null>(null);
  const [historyItems, setHistoryItems] = useState<ChannelHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const toggleId = (list: number[], id: number, setter: (next: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const refreshChannels = async () => {
    const res = await fetch('/api/channels');
    if (res.ok) {
      const data = await res.json();
      setChannels(data.channels || []);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);

    const config: Record<string, string> = {};
    if (channelType === 'telegram' && botToken.trim()) {
      config.bot_token = botToken.trim();
    }
    if (channelType === 'whatsapp_business') {
      if (waAccessToken.trim()) config.access_token = waAccessToken.trim();
      if (waPhoneNumberId.trim()) config.phone_number_id = waPhoneNumberId.trim();
    }
    if (channelType === 'webhook' && webhookSecret.trim()) {
      config.secret_header = webhookSecret.trim();
    }

    try {
      const res = await fetch('/api/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          channelType,
          destinationId: destinationId.trim() || undefined,
          config,
          allowedCategoryIds,
          allowedPlatformIds,
          scheduleStart,
          scheduleEnd,
          intervalMinutes: Number(intervalMinutes),
          dailyLimit: Number(dailyLimit),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || 'Não foi possível criar o canal.');
        return;
      }

      await refreshChannels();
      setShowModal(false);
      setName('');
      setDestinationId('');
      setBotToken('');
      setWaAccessToken('');
      setWaPhoneNumberId('');
      setWebhookSecret('');
      setAllowedCategoryIds([]);
      setAllowedPlatformIds([]);
      setFeedback({ type: 'success', text: `Canal "${name.trim()}" cadastrado com sucesso!` });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ch: ChannelItem) => {
    setBusyId(ch.id);
    try {
      const res = await fetch(`/api/channels/${ch.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !ch.is_active }),
      });
      if (res.ok) {
        await refreshChannels();
        setFeedback({
          type: 'success',
          text: `Canal "${ch.name}" ${!ch.is_active ? 'ativado' : 'pausado'}.`,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleTestChannel = async (ch: ChannelItem) => {
    setTestingId(ch.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/channels/${ch.id}/test`, { method: 'POST' });
      const data = await res.json();
      await refreshChannels();
      setFeedback({
        type: data.ok ? 'success' : 'danger',
        text: `${ch.name}: ${data.message || data.error || 'Erro ao testar envio.'}`,
        shareUrl: data.shareUrl,
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (ch: ChannelItem) => {
    setBusyId(ch.id);
    try {
      const res = await fetch(`/api/channels/${ch.id}`, { method: 'DELETE' });
      if (res.ok) {
        await refreshChannels();
        setFeedback({ type: 'warning', text: `Canal "${ch.name}" removido.` });
      }
    } finally {
      setBusyId(null);
    }
  };

  const openHistory = async (ch: ChannelItem) => {
    setHistoryChannel(ch);
    setHistoryItems([]);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/channels/${ch.id}/history`);
      if (res.ok) {
        const data = await res.json();
        setHistoryItems(data.history || []);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Canais de divulgação</h1>
          <p className="page-subtitle">
            Configure grupos e canais de Telegram, WhatsApp Business Platform, grupos/comunidades de
            WhatsApp (1 clique) e Webhooks autorizados.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} />
          <span>Adicionar canal</span>
        </button>
      </div>

      <div className="banner banner-warning" style={{ marginBottom: 0 }}>
        <MessageCircle size={18} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Política oficial de segurança:</strong> o PromoBot utiliza apenas APIs
          autorizadas (Telegram Bot API e Meta WhatsApp Business Cloud API). Para grupos comuns de
          WhatsApp — onde a Meta não oferece envio automático oficial — disponibilizamos o fluxo
          assistido em 1 clique para evitar bloqueios ou banimentos de número.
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
          <div style={{ flex: 1 }}>
            <div>{feedback.text}</div>
            {feedback.shareUrl ? (
              <a
                href={feedback.shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 8 }}
              >
                <ExternalLink size={14} />
                <span>Abrir no WhatsApp em 1 clique</span>
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {channels.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <Send size={28} style={{ color: 'var(--brand)', margin: '0 auto 10px' }} />
          <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Nenhum canal cadastrado ainda</h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 6 }}>
            Clique em &quot;Adicionar canal&quot; para conectar seu grupo/canal do Telegram ou
            cadastrar seus grupos de WhatsApp.
          </p>
        </div>
      ) : (
        <div className="grid-2">
          {channels.map((ch) => {
            const meta = CHANNEL_TYPE_META[ch.channel_type];
            return (
              <article key={ch.id} className="card stack-md">
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--brand-text)', fontWeight: 600 }}>
                      {meta.label}
                    </div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 2 }}>{ch.name}</h3>
                  </div>
                  <span className={`badge ${ch.is_active ? 'badge-success' : 'badge-neutral'}`}>
                    {ch.is_active ? 'Ativo' : 'Pausado'}
                  </span>
                </div>

                <div className="stack-sm" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {ch.destination_id ? (
                    <div className="row-between">
                      <span>Destino:</span>
                      <code style={{ color: 'var(--text-primary)' }}>{ch.destination_id}</code>
                    </div>
                  ) : null}
                  <div className="row-between">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Clock size={14} /> Janela de envio:
                    </span>
                    <span>
                      {ch.schedule_start} às {ch.schedule_end} (a cada {ch.interval_minutes} min)
                    </span>
                  </div>
                  <div className="row-between">
                    <span>Limite diário:</span>
                    <strong>
                      {ch.sent_today} / {ch.daily_limit} hoje
                    </strong>
                  </div>
                  <div className="row-between">
                    <span>Filtros configurados:</span>
                    <span>
                      {ch.allowed_category_ids.length || 'Todas'} cat. •{' '}
                      {ch.allowed_platform_ids.length || 'Todas'} plat.
                    </span>
                  </div>
                </div>

                <div className="actions-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleTestChannel(ch)}
                    disabled={testingId === ch.id || busyId === ch.id}
                  >
                    <Send size={14} />
                    <span>{testingId === ch.id ? 'Testando...' : 'Testar envio'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleToggleActive(ch)}
                    disabled={busyId === ch.id}
                  >
                    {ch.is_active ? <Pause size={14} /> : <Play size={14} />}
                    <span>{ch.is_active ? 'Pausar' : 'Ativar'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openHistory(ch)}
                  >
                    <History size={14} />
                    <span>Histórico ({ch.sent_total})</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDelete(ch)}
                    disabled={busyId === ch.id}
                    title="Excluir canal"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Adicionar Canal */}
      {showModal ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-channel-title">
          <div className="modal-panel" style={{ maxWidth: 600 }}>
            <div className="modal-header">
              <div>
                <h2 id="modal-channel-title" className="modal-title">
                  Cadastrar canal de divulgação
                </h2>
                <p className="form-help" style={{ marginTop: 4 }}>
                  Defina o destino autorizado, horários, limites e quais categorias/plataformas serão
                  enviadas.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowModal(false)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            {modalError ? (
              <div className="banner banner-danger" role="alert" style={{ padding: '10px 12px', fontSize: '0.82rem' }}>
                <AlertCircle size={16} style={{ color: 'var(--danger)', flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            ) : null}

            <form onSubmit={handleCreateChannel} className="stack-md">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="ch-type" className="form-label">Tipo de canal</label>
                <select
                  id="ch-type"
                  className="form-input"
                  value={channelType}
                  onChange={(e) => setChannelType(e.target.value as ChannelType)}
                >
                  <option value="telegram">Telegram — Bot API Oficial (Automático 24/7)</option>
                  <option value="whatsapp_manual">Grupo / Comunidade WhatsApp (1 Clique Autorizado)</option>
                  <option value="whatsapp_business">WhatsApp Business Platform (Meta Cloud API)</option>
                  <option value="webhook">Webhook Autorizado (Discord / Make / n8n)</option>
                </select>
                <span className="form-help">{CHANNEL_TYPE_META[channelType].note}</span>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="ch-name" className="form-label">Nome do grupo ou canal</label>
                <input
                  id="ch-name"
                  type="text"
                  className="form-input"
                  placeholder="Ex: Ofertas Tech Telegram / Achadinhos WhatsApp #1"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              {channelType === 'telegram' ? (
                <div className="grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="ch-tg-token" className="form-label">Bot Token (@BotFather)</label>
                    <input
                      id="ch-tg-token"
                      type="password"
                      className="form-input"
                      placeholder="123456:ABC-DEF..."
                      value={botToken}
                      onChange={(e) => setBotToken(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="ch-tg-chat" className="form-label">Chat ID ou @canal</label>
                    <input
                      id="ch-tg-chat"
                      type="text"
                      className="form-input"
                      placeholder="@meu_canal ou -1001234567890"
                      value={destinationId}
                      onChange={(e) => setDestinationId(e.target.value)}
                      required
                    />
                  </div>
                </div>
              ) : null}

              {channelType === 'whatsapp_business' ? (
                <div className="stack-sm">
                  <div className="grid-2">
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label htmlFor="ch-wa-phone" className="form-label">Phone Number ID (Meta)</label>
                      <input
                        id="ch-wa-phone"
                        type="text"
                        className="form-input"
                        placeholder="Ex: 109876543210"
                        value={waPhoneNumberId}
                        onChange={(e) => setWaPhoneNumberId(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label htmlFor="ch-wa-dest" className="form-label">Número destino (com DDI)</label>
                      <input
                        id="ch-wa-dest"
                        type="text"
                        className="form-input"
                        placeholder="5511999999999"
                        value={destinationId}
                        onChange={(e) => setDestinationId(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="ch-wa-token" className="form-label">Access Token Permanente (Meta)</label>
                    <input
                      id="ch-wa-token"
                      type="password"
                      className="form-input"
                      placeholder="EAAG..."
                      value={waAccessToken}
                      onChange={(e) => setWaAccessToken(e.target.value)}
                      required
                    />
                  </div>
                </div>
              ) : null}

              {channelType === 'webhook' ? (
                <div className="grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="ch-wh-url" className="form-label">URL do Webhook</label>
                    <input
                      id="ch-wh-url"
                      type="url"
                      className="form-input"
                      placeholder="https://..."
                      value={destinationId}
                      onChange={(e) => setDestinationId(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="ch-wh-secret" className="form-label">Segredo X-PromoBot-Secret (opcional)</label>
                    <input
                      id="ch-wh-secret"
                      type="password"
                      className="form-input"
                      value={webhookSecret}
                      onChange={(e) => setWebhookSecret(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid-4">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="ch-start" className="form-label">Início</label>
                  <input
                    id="ch-start"
                    type="time"
                    className="form-input"
                    value={scheduleStart}
                    onChange={(e) => setScheduleStart(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="ch-end" className="form-label">Fim</label>
                  <input
                    id="ch-end"
                    type="time"
                    className="form-input"
                    value={scheduleEnd}
                    onChange={(e) => setScheduleEnd(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="ch-interval" className="form-label">Intervalo (min)</label>
                  <input
                    id="ch-interval"
                    type="number"
                    min="1"
                    className="form-input"
                    value={intervalMinutes}
                    onChange={(e) => setIntervalMinutes(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="ch-limit" className="form-label">Limite/dia</label>
                  <input
                    id="ch-limit"
                    type="number"
                    min="1"
                    className="form-input"
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(e.target.value)}
                  />
                </div>
              </div>

              <div className="stack-sm">
                <span className="form-label">Plataformas permitidas (vazio = todas):</span>
                <div className="actions-row">
                  {platforms.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`btn btn-sm ${
                        allowedPlatformIds.includes(p.id) ? 'btn-primary' : 'btn-secondary'
                      }`}
                      onClick={() => toggleId(allowedPlatformIds, p.id, setAllowedPlatformIds)}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="stack-sm">
                <span className="form-label">Categorias permitidas (vazio = todas):</span>
                <div className="actions-row">
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`btn btn-sm ${
                        allowedCategoryIds.includes(c.id) ? 'btn-primary' : 'btn-secondary'
                      }`}
                      onClick={() => toggleId(allowedCategoryIds, c.id, setAllowedCategoryIds)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row-between" style={{ paddingTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Webhook size={15} />
                  <span>{saving ? 'Salvando...' : 'Salvar canal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal: Historico por Canal */}
      {historyChannel ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ch-hist-title">
          <div className="modal-panel" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <div>
                <h2 id="ch-hist-title" className="modal-title">
                  Histórico — {historyChannel.name}
                </h2>
                <p className="form-help" style={{ marginTop: 4 }}>
                  Últimas promoções processadas para este canal
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setHistoryChannel(null)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            {loadingHistory ? (
              <p className="form-help">Carregando histórico...</p>
            ) : historyItems.length === 0 ? (
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', padding: '20px 0' }}>
                Nenhuma promoção enviada para este canal ainda.
              </p>
            ) : (
              <div className="stack-sm">
                {historyItems.map((item) => (
                  <div
                    key={item.id}
                    className="card"
                    style={{ padding: 12, background: 'var(--bg-canvas)' }}
                  >
                    <div className="row-between">
                      <strong style={{ fontSize: '0.88rem' }}>{item.product_title}</strong>
                      <span
                        className={`badge ${
                          item.status === 'sent'
                            ? 'badge-success'
                            : item.status === 'manual_ready'
                            ? 'badge-warning'
                            : 'badge-danger'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    {item.status === 'manual_ready' ? (
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(item.message_text)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                        style={{ marginTop: 8 }}
                      >
                        <ExternalLink size={13} />
                        <span>Compartilhar em 1 clique</span>
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
