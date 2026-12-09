'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';

interface SettingsManagerProps {
  initialProfile: {
    full_name: string;
    email: string;
    timezone: string;
    theme: 'dark' | 'light';
  };
  envStatus: {
    database: boolean;
    encryptionKey: boolean;
    geminiKey: boolean;
    openaiKey: boolean;
    cronSecret: boolean;
  };
}

export function SettingsManager({
  initialProfile,
  envStatus,
}: SettingsManagerProps) {
  const { setTheme } = useTheme();
  const [fullName, setFullName] = useState(initialProfile.full_name);
  const [timezone, setTimezone] = useState(initialProfile.timezone);
  const [themePref, setThemePref] = useState<'dark' | 'light'>(initialProfile.theme);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(
    null
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: fullName.trim(), timezone, theme: themePref }),
      });
      if (!res.ok) {
        setFeedback({ type: 'danger', text: 'Não foi possível salvar suas preferências.' });
        return;
      }
      setTheme(themePref);
      setFeedback({ type: 'success', text: 'Preferências gerais atualizadas com sucesso!' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({ type: 'danger', text: 'A nova senha deve ter pelo menos 8 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'danger', text: 'A confirmação de senha não coincide.' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'danger', text: data.error || 'Erro ao alterar senha.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', text: 'Senha alterada com segurança!' });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Configurações</h1>
          <p className="page-subtitle">
            Preferências da conta, fuso horário do agendador, alteração de senha e status das
            variáveis de ambiente.
          </p>
        </div>
      </div>

      {feedback ? (
        <div
          className={`banner ${feedback.type === 'success' ? 'banner-success' : 'banner-danger'}`}
          role="status"
          style={{ marginBottom: 0 }}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} />
          ) : (
            <AlertCircle size={18} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <div className="grid-2">
        <form onSubmit={handleSaveProfile} className="card stack-md">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={17} style={{ color: 'var(--brand)' }} />
            Perfil e Preferências Gerais
          </h2>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="st-email" className="form-label">E-mail</label>
            <input id="st-email" className="form-input" value={initialProfile.email} disabled />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="st-name" className="form-label">Nome completo</label>
            <input
              id="st-name"
              className="form-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="grid-2">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="st-tz" className="form-label">Fuso horário</label>
              <select
                id="st-tz"
                className="form-input"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                <option value="America/Sao_Paulo">Brasília (America/Sao_Paulo)</option>
                <option value="America/Manaus">Manaus (America/Manaus)</option>
                <option value="America/Fortaleza">Fortaleza (America/Fortaleza)</option>
                <option value="America/Cuiaba">Cuiabá (America/Cuiaba)</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="st-theme" className="form-label">Tema padrão</label>
              <select
                id="st-theme"
                className="form-input"
                value={themePref}
                onChange={(e) => setThemePref(e.target.value as 'dark' | 'light')}
              >
                <option value="dark">Modo Escuro</option>
                <option value="light">Modo Claro</option>
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={savingProfile}>
            <Save size={15} />
            <span>{savingProfile ? 'Salvando...' : 'Salvar preferências'}</span>
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="card stack-md">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={17} style={{ color: 'var(--brand)' }} />
            Alterar Senha
          </h2>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="pw-cur" className="form-label">Senha atual</label>
            <input
              id="pw-cur"
              type="password"
              className="form-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="pw-new" className="form-label">Nova senha (mínimo 8 caracteres)</label>
            <input
              id="pw-new"
              type="password"
              className="form-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="pw-conf" className="form-label">Confirmar nova senha</label>
            <input
              id="pw-conf"
              type="password"
              className="form-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={savingPassword}>
            <ShieldCheck size={15} />
            <span>{savingPassword ? 'Atualizando...' : 'Atualizar senha'}</span>
          </button>
        </form>
      </div>

      <section className="card stack-md">
        <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>
          Status de Variáveis de Ambiente e Segurança (Servidor)
        </h2>
        <div className="grid-3">
          {[
            { label: 'Banco PostgreSQL (DATABASE_URL)', ok: envStatus.database },
            { label: 'Criptografia AES-256 (ENCRYPTION_KEY)', ok: envStatus.encryptionKey },
            { label: 'IA Google Gemini (GEMINI_API_KEY)', ok: envStatus.geminiKey },
            { label: 'IA OpenAI (OPENAI_API_KEY)', ok: envStatus.openaiKey },
            { label: 'Segredo Cron 24/7 (CRON_SECRET)', ok: envStatus.cronSecret },
          ].map((item) => (
            <div key={item.label} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.84rem' }}>
              <span>{item.label}</span>
              <span className={`badge ${item.ok ? 'badge-success' : 'badge-neutral'}`}>
                {item.ok ? 'Configurada' : 'Opcional / Pendente'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
