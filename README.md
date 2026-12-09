# PromoBot — Plataforma Inteligente de Automação de Afiliados

Desenvolvido por Maycon Silva.

## Stack Tecnológica

- **Front-end & Back-end:** Next.js 16 (App Router) + React 19 + TypeScript
- **Estilização:** Vanilla CSS com Design System próprio (Verde, Preto e Branco; Modo Escuro e Claro)
- **PWA:** `public/manifest.json` + Service Worker (`public/sw.js`)
- **Banco de Dados:** PostgreSQL 17 padrão via `DATABASE_URL` (compatível com **Neon gratuito**, Aiven, Supabase ou Docker local)
- **Autenticação & Segurança:** Hash de senhas `scrypt` + sessões em banco com cookies `HttpOnly` + criptografia **AES-256-GCM** (`src/lib/crypto.ts`) para credenciais de APIs de afiliados

## Configuração Local ou em Produção (Neon)

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie o arquivo de variáveis de ambiente:
   ```bash
   cp .env.example .env.local
   ```
3. Preencha `DATABASE_URL` (ex: string de conexão gratuita do [Neon](https://neon.tech) ou PostgreSQL local) e gere uma `ENCRYPTION_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Aplique as migrations no banco de dados:
   ```bash
   npm run db:migrate
   ```
5. Inicie o servidor:
   ```bash
   npm run dev
   ```
