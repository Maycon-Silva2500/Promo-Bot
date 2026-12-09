'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AlertCircle, ArrowLeft, Bot, CheckCircle2, Mail } from 'lucide-react';

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Não foi possível processar a solicitação.');
        return;
      }

      setSuccess(data.message);
      setEmail('');
    } catch {
      setError('Erro de conexão com o servidor. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card stack-md">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <span className="brand-icon" style={{ width: 44, height: 44, borderRadius: 12 }}>
            <Bot size={24} />
          </span>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ fontFamily: 'var(--font-jakarta), sans-serif', fontSize: '1.4rem', fontWeight: 700 }}>
              Recuperar senha
            </h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Informe seu e-mail para solicitar a redefinição
            </p>
          </div>
        </div>

        {error ? (
          <div className="banner banner-danger" role="alert" style={{ marginBottom: 0 }}>
            <AlertCircle size={18} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        ) : null}

        {success ? (
          <div className="banner banner-success" role="status" style={{ marginBottom: 0 }}>
            <CheckCircle2 size={18} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} />
            <span>{success}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="reset-email" className="form-label">
              E-mail cadastrado
            </label>
            <input
              id="reset-email"
              type="email"
              className="form-input"
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 6 }}
            disabled={loading}
          >
            <Mail size={16} />
            <span>{loading ? 'Enviando...' : 'Solicitar recuperação'}</span>
          </button>
        </form>

        <div style={{ textAlign: 'center' }}>
          <Link
            href="/login"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.85rem',
              color: 'var(--brand-text)',
              fontWeight: 600,
            }}
          >
            <ArrowLeft size={15} />
            Voltar para o login
          </Link>
        </div>
      </div>

      <p style={{ marginTop: 20, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        Desenvolvido por Maycon Silva.
      </p>
    </div>
  );
}
