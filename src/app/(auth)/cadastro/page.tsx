'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, Bot, UserPlus } from 'lucide-react';

export default function CadastroPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('A senha deve ter pelo menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('As senhas digitadas não coincidem.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Não foi possível criar a conta.');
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
              Criar conta no PromoBot
            </h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Configure suas contas de afiliados e automatize suas ofertas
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
            <label htmlFor="signup-name" className="form-label">
              Nome completo
            </label>
            <input
              id="signup-name"
              type="text"
              className="form-input"
              placeholder="Maycon Silva"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoComplete="name"
            />
          </div>

          <div className="form-group">
            <label htmlFor="signup-email" className="form-label">
              E-mail
            </label>
            <input
              id="signup-email"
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
            <label htmlFor="signup-password" className="form-label">
              Senha (mínimo 8 caracteres)
            </label>
            <input
              id="signup-password"
              type="password"
              className="form-input"
              placeholder="Crie uma senha forte"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              minLength={8}
            />
          </div>

          <div className="form-group">
            <label htmlFor="signup-confirm" className="form-label">
              Confirmar senha
            </label>
            <input
              id="signup-confirm"
              type="password"
              className="form-input"
              placeholder="Repita a senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              minLength={8}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 6 }}
            disabled={loading}
          >
            <UserPlus size={16} />
            <span>{loading ? 'Criando conta...' : 'Criar conta'}</span>
          </button>
        </form>

        <div style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Já possui conta?{' '}
          <Link href="/login" style={{ color: 'var(--brand-text)', fontWeight: 600 }}>
            Fazer login
          </Link>
        </div>
      </div>

      <p style={{ marginTop: 20, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        Desenvolvido por Maycon Silva.
      </p>
    </div>
  );
}
