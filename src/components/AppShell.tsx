'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  BarChart3,
  Bot,
  FolderKanban,
  History,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Moon,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  section: 'operacao' | 'automacao' | 'sistema';
  stage?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, section: 'operacao' },
  { href: '/contas', label: 'Minhas contas', icon: Link2, section: 'operacao' },
  { href: '/produtos', label: 'Buscar produtos', icon: Search, section: 'operacao' },
  { href: '/categorias', label: 'Categorias', icon: FolderKanban, section: 'operacao' },
  { href: '/mensagens', label: 'Gerador de mensagens', icon: Sparkles, section: 'automacao' },
  { href: '/robo', label: 'Meu Robô', icon: Bot, section: 'automacao' },
  { href: '/canais', label: 'Canais de divulgação', icon: Send, section: 'automacao' },
  { href: '/historico', label: 'Histórico de promoções', icon: History, section: 'automacao' },
  { href: '/estatisticas', label: 'Estatísticas', icon: BarChart3, section: 'sistema' },
  { href: '/configuracoes', label: 'Configurações', icon: Settings, section: 'sistema' },
  { href: '/admin', label: 'Administração', icon: Shield, section: 'sistema' },
];

interface AppShellProps {
  children: React.ReactNode;
  userEmail: string | null;
  userName: string | null;
  databaseConnected: boolean;
}

export function AppShell({
  children,
  userEmail,
  userName,
  databaseConnected,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const renderSection = (section: NavItem['section'], title: string) => (
    <>
      <div className="nav-section-label">{title}</div>
      {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-item${isActive ? ' active' : ''}`}
            onClick={() => setSidebarOpen(false)}
          >
            <Icon size={18} />
            <span>{item.label}</span>
            {item.stage ? <span className="nav-badge">{item.stage}</span> : null}
          </Link>
        );
      })}
    </>
  );

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay${sidebarOpen ? ' open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`} aria-label="Menu principal">
        <div className="sidebar-header">
          <Link href="/" className="brand-mark" onClick={() => setSidebarOpen(false)}>
            <span className="brand-icon" aria-hidden="true">
              <Bot size={20} />
            </span>
            <span>PromoBot</span>
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-icon mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {renderSection('operacao', 'Operação')}
          {renderSection('automacao', 'Automação')}
          {renderSection('sistema', 'Análise e Sistema')}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontSize: '0.8rem' }}>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              {userName || (userEmail ? userEmail.split('@')[0] : 'Visitante Local')}
            </div>
            <div
              style={{
                fontSize: '0.74rem',
                color: 'var(--text-muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {userEmail || 'Supabase pendente'}
            </div>
          </div>

          {userEmail ? (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut size={15} />
              <span>{signingOut ? 'Saindo...' : 'Sair da conta'}</span>
            </button>
          ) : (
            <Link href="/login" className="btn btn-primary" style={{ width: '100%' }}>
              Entrar na conta
            </Link>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu size={18} />
            </button>
            <span className={`badge ${databaseConnected ? 'badge-success' : 'badge-warning'}`}>
              {databaseConnected ? 'PostgreSQL conectado' : 'Banco de dados pendente'}
            </span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>

        <footer className="app-footer">
          <span>PromoBot — Plataforma Inteligente de Automação de Afiliados</span>
          <span>Desenvolvido por Maycon Silva.</span>
        </footer>
      </div>
    </div>
  );
}
