'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, Bot, LogIn } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Não foi possível entrar. Tente novamente.');
        return;
      }

      router.push('/');
      router.refresh();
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
              Entrar no PromoBot
            </h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Acesse sua central de automação de afiliados
            </p>
          </div>
        </div>

        {error ? (
          <div className="banner banner-danger" role="alert" style={{ marginBottom: 0 }}>
            <AlertCircle size={18} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="login-email" className="form-label">
              E-mail
            </label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <div className="row-between">
              <label htmlFor="login-password" className="form-label">
                Senha
              </label>
              <Link
                href="/recuperar-senha"
                style={{ fontSize: '0.78rem', color: 'var(--brand-text)', fontWeight: 500 }}
              >
                Esqueci minha senha
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              className="form-input"
              placeholder="Sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              minLength={8}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 6 }}
            disabled={loading}
          >
            <LogIn size={16} />
            <span>{loading ? 'Entrando...' : 'Entrar'}</span>
          </button>
        </form>

        <div style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Ainda não tem conta?{' '}
          <Link href="/cadastro" style={{ color: 'var(--brand-text)', fontWeight: 600 }}>
            Criar conta gratuita
          </Link>
        </div>
      </div>

      <p style={{ marginTop: 20, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        Desenvolvido por Maycon Silva.{' '}
        <Link href="/sobre" style={{ color: 'var(--brand-text)', fontWeight: 500 }}>
          Sobre o PromoBot
        </Link>
      </p>
    </div>
  );
}
