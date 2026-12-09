import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Bot,
  CheckCircle2,
  Link2,
  Lock,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Sobre o PromoBot',
  description:
    'Conheça o PromoBot — plataforma web para curadoria de ofertas, verificação de preços e gestão de links de afiliados com integrações oficiais via API e OAuth 2.0.',
};

const FEATURES = [
  {
    icon: Link2,
    title: 'Integrações Oficiais via API e OAuth 2.0',
    description:
      'Conexão segura com APIs oficiais de programas de afiliados (incluindo Mercado Livre via OAuth 2.0, Shopee, Amazon e AliExpress) para consulta de catálogo público e geração de links autorizados, sem scraping.',
  },
  {
    icon: Search,
    title: 'Curadoria e Verificação de Ofertas',
    description:
      'Filtros por categoria, faixa de preço, percentual mínimo de desconto, avaliação e disponibilidade em estoque para selecionar apenas promoções válidas.',
  },
  {
    icon: Sparkles,
    title: 'Mensagens Personalizadas para Divulgação',
    description:
      'Geração de textos claros e variados com informações reais do produto (título, preço anterior, preço promocional, desconto e link de afiliado).',
  },
  {
    icon: Send,
    title: 'Envio Controlado para Canais Próprios',
    description:
      'Publicação agendada em canais próprios no Telegram, WhatsApp Business ou Webhooks, com janela de horário, intervalo mínimo, limite diário e proteção contra duplicidade.',
  },
  {
    icon: Lock,
    title: 'Segurança de Credenciais (AES-256-GCM)',
    description:
      'Tokens OAuth e chaves de API são armazenados criptografados com AES-256-GCM no banco de dados, com autenticação por sessões HttpOnly e controle de acesso por usuário.',
  },
  {
    icon: ShieldCheck,
    title: 'Conformidade e Boas Práticas',
    description:
      'Respeito estrito aos limites de requisições das APIs oficiais, sem modificação de anúncios ou dados de terceiros e com histórico completo de auditoria.',
  },
];

export default function SobrePage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        background: 'var(--bg-base)',
        color: 'var(--text-primary)',
        padding: '32px 20px 64px',
      }}
    >
      <div
        className="stack-lg"
        style={{
          maxWidth: 980,
          margin: '0 auto',
        }}
      >
        <header
          className="row-between"
          style={{
            flexWrap: 'wrap',
            gap: 16,
            paddingBottom: 20,
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              className="brand-icon"
              style={{ width: 40, height: 40, borderRadius: 10 }}
              aria-hidden="true"
            >
              <Bot size={22} />
            </span>
            <div>
              <strong
                style={{
                  fontFamily: 'var(--font-jakarta), sans-serif',
                  fontSize: '1.15rem',
                  display: 'block',
                }}
              >
                PromoBot
              </strong>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Plataforma de Automação e Curadoria de Afiliados
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link href="/login" className="btn btn-secondary">
              Entrar
            </Link>
            <Link href="/cadastro" className="btn btn-primary">
              Criar conta
            </Link>
          </div>
        </header>

        <section
          className="card stack-md"
          style={{
            padding: '32px 28px',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              width: 'fit-content',
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: '0.78rem',
              fontWeight: 600,
              background: 'var(--brand-soft)',
              color: 'var(--brand-text)',
            }}
          >
            <CheckCircle2 size={14} />
            Aplicação Web &amp; PWA Oficial
          </span>

          <h1
            style={{
              fontFamily: 'var(--font-jakarta), sans-serif',
              fontSize: 'clamp(1.6rem, 3vw, 2.25rem)',
              fontWeight: 700,
              lineHeight: 1.2,
              maxWidth: 760,
            }}
          >
            Central inteligente para curadoria de ofertas e gestão de links de afiliados
          </h1>

          <p
            style={{
              fontSize: '0.98rem',
              lineHeight: 1.65,
              color: 'var(--text-secondary)',
              maxWidth: 740,
            }}
          >
            O <strong>PromoBot</strong> é uma aplicação web desenvolvida para afiliados
            organizarem suas contas oficiais, consultarem ofertas reais via APIs autorizadas
            (incluindo autenticação <strong>OAuth 2.0</strong> do Mercado Livre), verificarem
            preços e disponibilidade e compartilharem promoções com transparência em seus
            próprios canais de divulgação.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 4 }}>
            <Link href="/login" className="btn btn-primary">
              Acessar painel
            </Link>
            <Link href="/cadastro" className="btn btn-secondary">
              Criar conta gratuita
            </Link>
          </div>
        </section>

        <section className="stack-md">
          <div>
            <h2
              style={{
                fontFamily: 'var(--font-jakarta), sans-serif',
                fontSize: '1.25rem',
                fontWeight: 700,
              }}
            >
              Principais funcionalidades
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Fluxo completo de ponta a ponta com foco em segurança, conformidade e eficiência.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
              gap: 16,
            }}
          >
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="card stack-sm">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 9,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'var(--brand-soft)',
                        color: 'var(--brand-text)',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={18} />
                    </span>
                    <h3
                      style={{
                        fontFamily: 'var(--font-jakarta), sans-serif',
                        fontSize: '0.98rem',
                        fontWeight: 600,
                      }}
                    >
                      {feature.title}
                    </h3>
                  </div>
                  <p
                    style={{
                      fontSize: '0.86rem',
                      lineHeight: 1.55,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="card stack-sm">
          <h2
            style={{
              fontFamily: 'var(--font-jakarta), sans-serif',
              fontSize: '1.1rem',
              fontWeight: 700,
            }}
          >
            Como funciona a integração com o Mercado Livre (OAuth 2.0)
          </h2>
          <ol
            style={{
              paddingLeft: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: '0.88rem',
              lineHeight: 1.6,
              color: 'var(--text-secondary)',
            }}
          >
            <li>
              O usuário conecta sua conta no painel do PromoBot e autoriza o acesso via tela
              oficial de OAuth 2.0 do Mercado Livre.
            </li>
            <li>
              O token autorizado é armazenado criptografado com AES-256-GCM e utilizado apenas
              para consultas de leitura do catálogo público de produtos e ofertas (MLB).
            </li>
            <li>
              As ofertas selecionadas são formatadas com a tag de afiliado do próprio usuário e
              enviadas somente para os canais configurados por ele.
            </li>
          </ol>
        </section>

        <footer
          className="row-between"
          style={{
            flexWrap: 'wrap',
            gap: 12,
            paddingTop: 16,
            borderTop: '1px solid var(--border-subtle)',
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>PromoBot — Desenvolvido por Maycon Silva.</span>
          <div style={{ display: 'flex', gap: 16 }}>
            <Link href="/login" style={{ color: 'var(--brand-text)' }}>
              Entrar
            </Link>
            <Link href="/cadastro" style={{ color: 'var(--brand-text)' }}>
              Cadastro
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
