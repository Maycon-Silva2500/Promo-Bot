'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Power,
  Save,
  Zap,
} from 'lucide-react';
import { MESSAGE_STYLES } from '@/lib/ai/messageGenerator';

export interface RobotConfigView {
  is_active: boolean;
  is_paused: boolean;
  selected_platform_ids: number[];
  selected_category_ids: number[];
  selected_channel_ids: string[];
  offers_per_run: number;
  interval_minutes: number;
  daily_limit: number;
  active_days: number[];
  start_hour: string;
  end_hour: string;
  ai_style: string;
  dedup_window_hours: number;
  last_run_at: string | null;
  next_run_at: string | null;
}

export interface AutomationJobItem {
  id: string;
  status: string;
  products_found: number;
  links_generated: number;
  messages_sent: number;
  errors_count: number;
  error_log: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

interface OptionNum {
  id: number;
  name: string;
}

interface OptionStr {
  id: string;
  name: string;
  channel_type: string;
}

interface RobotManagerProps {
  initialConfig: RobotConfigView;
  initialJobs: AutomationJobItem[];
  platforms: OptionNum[];
  categories: OptionNum[];
  channels: OptionStr[];
}

const WEEKDAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

function formatDate(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function RobotManager({
  initialConfig,
  initialJobs,
  platforms,
  categories,
  channels,
}: RobotManagerProps) {
  const [config, setConfig] = useState<RobotConfigView>(initialConfig);
  const [jobs, setJobs] = useState<AutomationJobItem[]>(initialJobs);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );

  const toggleNum = (list: number[], id: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const toggleStr = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const refreshState = async () => {
    const res = await fetch('/api/robot');
    if (res.ok) {
      const data = await res.json();
      if (data.config) setConfig(data.config);
      setJobs(data.jobs || []);
    }
  };

  const saveConfig = async (override?: Partial<RobotConfigView>, successText?: string) => {
    const next = { ...config, ...override };
    setConfig(next);
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/robot', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive: next.is_active,
          isPaused: next.is_paused,
          selectedPlatformIds: next.selected_platform_ids,
          selectedCategoryIds: next.selected_category_ids,
          selectedChannelIds: next.selected_channel_ids,
          offersPerRun: next.offers_per_run,
          intervalMinutes: next.interval_minutes,
          dailyLimit: next.daily_limit,
          activeDays: next.active_days,
          startHour: next.start_hour,
          endHour: next.end_hour,
          aiStyle: next.ai_style,
          dedupWindowHours: next.dedup_window_hours,
        }),
      });

      if (!res.ok) {
        setFeedback({ type: 'danger', text: 'Erro ao salvar configurações do robô.' });
        return;
      }

      await refreshState();
      setFeedback({
        type: 'success',
        text: successText || 'Configurações do Meu Robô salvas com sucesso!',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRunNow = async () => {
    setRunning(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/robot/run', { method: 'POST' });
      const data = await res.json();
      await refreshState();

      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'danger',
          text: data.reason || data.error || 'Falha ao executar ciclo do robô.',
        });
        return;
      }

      setFeedback({
        type: data.messagesSent > 0 ? 'success' : 'warning',
        text: `Ciclo concluído: ${data.productsFound} produto(s) analisado(s), ${data.linksGenerated} link(s) gerado(s), ${data.messagesSent} promoção(ões) processada(s) e ${data.errorsCount} erro(s).`,
      });
    } finally {
      setRunning(false);
    }
  };

  const statusLabel = !config.is_active
    ? 'Desligado'
    : config.is_paused
    ? 'Pausado'
    : 'Ativo 24/7';

  const statusBadgeClass = !config.is_active
    ? 'badge-neutral'
    : config.is_paused
    ? 'badge-warning'
    : 'badge-success';

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Meu Robô</h1>
          <p className="page-subtitle">
            Central de automação 24/7 no servidor — busca ofertas, gera links, cria textos inéditos
            e publica nos canais autorizados mesmo com o navegador fechado.
          </p>
        </div>

        <div className="actions-row">
          <span className={`badge ${statusBadgeClass}`} style={{ padding: '7px 14px', fontSize: '0.82rem' }}>
            <Bot size={15} />
            {statusLabel}
          </span>

          <button
            type="button"
            className={`btn btn-sm ${config.is_active ? 'btn-danger' : 'btn-primary'}`}
            onClick={() =>
              saveConfig(
                { is_active: !config.is_active, is_paused: false },
                !config.is_active ? 'Robô ligado! Agendamento 24/7 ativado.' : 'Robô desligado.'
              )
            }
            disabled={saving}
          >
            <Power size={15} />
            <span>{config.is_active ? 'Desligar robô' : 'Ligar robô'}</span>
          </button>

          {config.is_active ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                saveConfig(
                  { is_paused: !config.is_paused },
                  !config.is_paused ? 'Automação pausada.' : 'Automação retomada!'
                )
              }
              disabled={saving}
            >
              {config.is_paused ? <Play size={15} /> : <Pause size={15} />}
              <span>{config.is_paused ? 'Retomar' : 'Pausar'}</span>
            </button>
          ) : null}

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleRunNow}
            disabled={running}
          >
            <Zap size={15} />
            <span>{running ? 'Executando...' : 'Executar ciclo agora'}</span>
          </button>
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
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Configuracoes de Agendamento e Limites */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveConfig();
        }}
        className="card stack-md"
      >
        <div className="row-between">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={17} style={{ color: 'var(--brand)' }} />
            Agendamento, Limites e Anti-Duplicidade
          </h2>
          <span className="form-help">
            Última execução: {formatDate(config.last_run_at)} • Próxima: {formatDate(config.next_run_at)}
          </span>
        </div>

        <div className="grid-4">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-offers" className="form-label">Ofertas por ciclo</label>
            <input
              id="rb-offers"
              type="number"
              min="1"
              max="50"
              className="form-input"
              value={config.offers_per_run}
              onChange={(e) => setConfig({ ...config, offers_per_run: Number(e.target.value) })}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-interval" className="form-label">Intervalo (minutos)</label>
            <input
              id="rb-interval"
              type="number"
              min="5"
              className="form-input"
              value={config.interval_minutes}
              onChange={(e) => setConfig({ ...config, interval_minutes: Number(e.target.value) })}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-daily" className="form-label">Limite diário</label>
            <input
              id="rb-daily"
              type="number"
              min="1"
              className="form-input"
              value={config.daily_limit}
              onChange={(e) => setConfig({ ...config, daily_limit: Number(e.target.value) })}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-dedup" className="form-label">Anti-duplicidade (horas)</label>
            <input
              id="rb-dedup"
              type="number"
              min="1"
              className="form-input"
              value={config.dedup_window_hours}
              onChange={(e) => setConfig({ ...config, dedup_window_hours: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-start" className="form-label">Horário inicial</label>
            <input
              id="rb-start"
              type="time"
              className="form-input"
              value={config.start_hour}
              onChange={(e) => setConfig({ ...config, start_hour: e.target.value })}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-end" className="form-label">Horário final</label>
            <input
              id="rb-end"
              type="time"
              className="form-input"
              value={config.end_hour}
              onChange={(e) => setConfig({ ...config, end_hour: e.target.value })}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="rb-style" className="form-label">Estilo de IA padrão</label>
            <select
              id="rb-style"
              className="form-input"
              value={config.ai_style}
              onChange={(e) => setConfig({ ...config, ai_style: e.target.value })}
            >
              {MESSAGE_STYLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="stack-sm">
          <span className="form-label">Dias da semana ativos:</span>
          <div className="actions-row">
            {WEEKDAYS.map((d) => {
              const active = config.active_days.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() =>
                    setConfig({ ...config, active_days: toggleNum(config.active_days, d.id) })
                  }
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="stack-sm">
          <span className="form-label">Plataformas (vazio = todas conectadas):</span>
          <div className="actions-row">
            {platforms.map((p) => {
              const active = config.selected_platform_ids.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() =>
                    setConfig({
                      ...config,
                      selected_platform_ids: toggleNum(config.selected_platform_ids, p.id),
                    })
                  }
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="stack-sm">
          <span className="form-label">Canais de divulgação (vazio = todos ativos):</span>
          <div className="actions-row">
            {channels.length === 0 ? (
              <span className="form-help">Cadastre canais em &quot;Canais de divulgação&quot;.</span>
            ) : (
              channels.map((c) => {
                const active = config.selected_channel_ids.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() =>
                      setConfig({
                        ...config,
                        selected_channel_ids: toggleStr(config.selected_channel_ids, c.id),
                      })
                    }
                  >
                    {c.name}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="stack-sm">
          <span className="form-label">Categorias (vazio = todas):</span>
          <div className="actions-row">
            {categories.map((c) => {
              const active = config.selected_category_ids.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() =>
                    setConfig({
                      ...config,
                      selected_category_ids: toggleNum(config.selected_category_ids, c.id),
                    })
                  }
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="row-between" style={{ paddingTop: 6 }}>
          <span className="form-help">
            Cron 24/7 configurado em <code>vercel.json</code> (<code>/api/cron/run-robot</code> a
            cada 15 min).
          </span>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={15} />
            <span>{saving ? 'Salvando...' : 'Salvar configurações'}</span>
          </button>
        </div>
      </form>

      {/* Historico de Execucoes */}
      <section className="card stack-md">
        <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>
          Últimas execuções do robô ({jobs.length})
        </h2>

        {jobs.length === 0 ? (
          <p className="form-help">
            Nenhuma execução registrada ainda. Clique em &quot;Executar ciclo agora&quot; para
            testar o fluxo completo.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Início</th>
                  <th>Status</th>
                  <th>Produtos</th>
                  <th>Links</th>
                  <th>Promoções</th>
                  <th>Erros</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>{formatDate(job.started_at || job.created_at)}</td>
                    <td>
                      <span
                        className={`badge ${
                          job.status === 'completed'
                            ? 'badge-success'
                            : job.status === 'failed'
                            ? 'badge-danger'
                            : 'badge-warning'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td>{job.products_found}</td>
                    <td>{job.links_generated}</td>
                    <td>{job.messages_sent}</td>
                    <td title={job.error_log || undefined}>{job.errors_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
