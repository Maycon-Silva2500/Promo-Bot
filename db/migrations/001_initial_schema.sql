-- =============================================================================
-- PromoBot - Schema Inicial Padrao PostgreSQL 17 (Compativel com Neon, Aiven,
--            Supabase e PostgreSQL local)
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Helper: trigger updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Usuarios e Autenticacao Segura (scrypt + sessoes no banco)
-- -----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  full_name text not null default '',
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_users_updated_at on public.users;
create trigger set_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_id_idx on public.sessions (user_id);
create index if not exists sessions_expires_at_idx on public.sessions (expires_at);

create table if not exists public.password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_tokens_user_id_idx on public.password_reset_tokens (user_id);

-- -----------------------------------------------------------------------------
-- 2. Catalogo de Plataformas de Afiliados
-- -----------------------------------------------------------------------------
create table if not exists public.platforms (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  integration_type text not null check (integration_type in ('oauth', 'api_key', 'semi_automatic')),
  supports_auto_search boolean not null default false,
  supports_link_generation boolean not null default false,
  supports_clicks_metrics boolean not null default false,
  supports_commission_metrics boolean not null default false,
  docs_url text,
  limitation_note text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.platforms (
  slug, name, integration_type,
  supports_auto_search, supports_link_generation,
  supports_clicks_metrics, supports_commission_metrics,
  docs_url, limitation_note, sort_order
) values
  (
    'shopee', 'Shopee Afiliados', 'api_key',
    true, true, false, true,
    'https://affiliate.shopee.com.br/',
    'Requer AppId e Secret aprovados na Open API de Afiliados Shopee (GraphQL).',
    1
  ),
  (
    'amazon', 'Amazon Associados', 'api_key',
    true, true, false, false,
    'https://webservices.amazon.com.br/paapi5/documentation/',
    'Requer credenciais da Creators API / PA-API 5.0 (Access Key, Secret Key e Partner Tag). Metricas de cliques e comissoes sao consultadas no portal Amazon Associados.',
    2
  ),
  (
    'mercadolivre', 'Mercado Livre Afiliados', 'oauth',
    true, true, false, false,
    'https://developers.mercadolivre.com.br/',
    'Autenticacao via OAuth 2.0 oficial do Mercado Livre. A conversao de links de afiliado utiliza o identificador/tag autorizado ou fluxo semiautomatico conforme disponibilidade da API.',
    3
  ),
  (
    'aliexpress', 'AliExpress Portals', 'api_key',
    true, true, true, true,
    'https://portals.aliexpress.com/',
    'Requer App Key, App Secret e Tracking ID da AliExpress Affiliate Open Platform.',
    4
  ),
  (
    'magalu', 'Magalu', 'semi_automatic',
    false, true, false, false,
    'https://www.magazinevoce.com.br/',
    'O programa Parceiro Magalu nao disponibiliza API publica aberta para busca automatica. Suporta geracao de link via loja Parceiro Magalu e curadoria semiautomatica.',
    5
  ),
  (
    'kabum', 'KaBuM', 'semi_automatic',
    false, true, false, false,
    'https://www.kabum.com.br/',
    'Afiliacao geralmente operada via redes parceiras (ex: Awin / Lomadee). Suporta geracao de deeplink autorizado com Publisher ID configurado.',
    6
  )
on conflict (slug) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Contas de Afiliados Conectadas pelo Usuario
-- -----------------------------------------------------------------------------
create table if not exists public.affiliate_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  platform_id bigint not null references public.platforms(id) on delete restrict,
  account_label text not null,
  affiliate_id text not null,
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'error', 'pending_approval')),
  auth_mode text not null default 'api_key' check (auth_mode in ('oauth', 'api_key', 'semi_automatic')),
  encrypted_credentials text,
  metadata jsonb not null default '{}'::jsonb,
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists affiliate_accounts_user_id_idx on public.affiliate_accounts (user_id);
create index if not exists affiliate_accounts_platform_id_idx on public.affiliate_accounts (platform_id);

drop trigger if exists set_affiliate_accounts_updated_at on public.affiliate_accounts;
create trigger set_affiliate_accounts_updated_at
  before update on public.affiliate_accounts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Categorias de Produtos (16 iniciais + personalizadas)
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id bigint generated always as identity primary key,
  slug text not null,
  name text not null,
  icon text not null default 'tag',
  is_system boolean not null default true,
  user_id uuid references public.users(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists categories_system_slug_uidx on public.categories (slug) where user_id is null;
create unique index if not exists categories_user_slug_uidx on public.categories (user_id, slug) where user_id is not null;
create index if not exists categories_user_id_idx on public.categories (user_id);

insert into public.categories (slug, name, icon, is_system, sort_order) values
  ('eletronicos', 'Eletronicos', 'cpu', true, 1),
  ('celulares', 'Celulares', 'smartphone', true, 2),
  ('informatica', 'Informatica', 'laptop', true, 3),
  ('perifericos-gamer', 'Perifericos gamer', 'gamepad-2', true, 4),
  ('casa-e-decoracao', 'Casa e decoracao', 'home', true, 5),
  ('eletrodomesticos', 'Eletrodomesticos', 'refrigerator', true, 6),
  ('moda-masculina', 'Moda masculina', 'shirt', true, 7),
  ('moda-feminina', 'Moda feminina', 'sparkles', true, 8),
  ('calcados', 'Calcados', 'footprints', true, 9),
  ('esportes', 'Esportes', 'dumbbell', true, 10),
  ('beleza', 'Beleza', 'heart', true, 11),
  ('perfumes', 'Perfumes', 'spray-can', true, 12),
  ('brinquedos', 'Brinquedos', 'puzzle', true, 13),
  ('produtos-automotivos', 'Produtos automotivos', 'car', true, 14),
  ('acessorios', 'Acessorios', 'watch', true, 15),
  ('ofertas-variadas', 'Ofertas variadas', 'flame', true, 16)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 5. Produtos Encontrados pelo Robo
-- -----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  platform_id bigint not null references public.platforms(id) on delete restrict,
  category_id bigint references public.categories(id) on delete set null,
  external_id text not null,
  title text not null,
  description text,
  image_url text,
  original_url text not null,
  original_price numeric(12,2),
  promo_price numeric(12,2) not null,
  discount_percent numeric(5,2) not null default 0,
  rating numeric(3,2),
  review_count integer,
  sales_count integer,
  in_stock boolean,
  raw_metadata jsonb not null default '{}'::jsonb,
  last_verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform_id, external_id)
);

create index if not exists products_user_id_idx on public.products (user_id);
create index if not exists products_platform_id_idx on public.products (platform_id);
create index if not exists products_category_id_idx on public.products (category_id);

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Historico de Links de Afiliado Gerados
-- -----------------------------------------------------------------------------
create table if not exists public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  affiliate_account_id uuid not null references public.affiliate_accounts(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  original_url text not null,
  affiliate_url text,
  status text not null default 'valid' check (status in ('valid', 'failed', 'expired')),
  error_reason text,
  clicks_count integer,
  created_at timestamptz not null default now()
);

create index if not exists affiliate_links_user_id_idx on public.affiliate_links (user_id);
create index if not exists affiliate_links_account_id_idx on public.affiliate_links (affiliate_account_id);
create index if not exists affiliate_links_product_id_idx on public.affiliate_links (product_id);

-- -----------------------------------------------------------------------------
-- 7. Canais de Divulgacao
-- -----------------------------------------------------------------------------
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  channel_type text not null check (channel_type in ('telegram', 'whatsapp_business', 'whatsapp_manual', 'webhook')),
  destination_id text,
  encrypted_config text,
  allowed_category_ids bigint[] not null default '{}',
  allowed_platform_ids bigint[] not null default '{}',
  schedule_start time not null default '08:00',
  schedule_end time not null default '22:00',
  interval_minutes integer not null default 15 check (interval_minutes >= 1),
  daily_limit integer not null default 30 check (daily_limit >= 1),
  is_active boolean not null default true,
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists channels_user_id_idx on public.channels (user_id);

drop trigger if exists set_channels_updated_at on public.channels;
create trigger set_channels_updated_at
  before update on public.channels
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Configuracao Central do Robo ("Meu Robo")
-- -----------------------------------------------------------------------------
create table if not exists public.robot_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  is_active boolean not null default false,
  is_paused boolean not null default false,
  selected_platform_ids bigint[] not null default '{}',
  selected_category_ids bigint[] not null default '{}',
  selected_channel_ids uuid[] not null default '{}',
  min_price numeric(12,2),
  max_price numeric(12,2),
  min_discount numeric(5,2) not null default 15,
  min_rating numeric(3,2),
  only_in_stock boolean not null default true,
  prefer_bestsellers boolean not null default true,
  offers_per_run integer not null default 5 check (offers_per_run between 1 and 50),
  interval_minutes integer not null default 30 check (interval_minutes >= 5),
  daily_limit integer not null default 40 check (daily_limit >= 1),
  active_days integer[] not null default '{1,2,3,4,5,6,0}',
  start_hour time not null default '08:00',
  end_hour time not null default '22:00',
  ai_style text not null default 'achadinho' check (ai_style in (
    'oferta_relampago', 'achadinho', 'preco_imperdivel',
    'promocao_especial', 'oportunidade_economia', 'custo_beneficio', 'oferta_selecionada'
  )),
  ai_variations_count integer not null default 3 check (ai_variations_count between 1 and 10),
  dedup_window_hours integer not null default 72 check (dedup_window_hours >= 1),
  last_run_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists robot_configs_user_id_idx on public.robot_configs (user_id);

drop trigger if exists set_robot_configs_updated_at on public.robot_configs;
create trigger set_robot_configs_updated_at
  before update on public.robot_configs
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. Historico de Promocoes Processadas e Enviadas
-- -----------------------------------------------------------------------------
create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  affiliate_link_id uuid references public.affiliate_links(id) on delete set null,
  channel_id uuid references public.channels(id) on delete set null,
  platform_id bigint not null references public.platforms(id) on delete restrict,
  category_id bigint references public.categories(id) on delete set null,
  product_title text not null,
  product_image_url text,
  original_price numeric(12,2),
  promo_price numeric(12,2) not null,
  discount_percent numeric(5,2) not null default 0,
  original_url text not null,
  affiliate_url text not null,
  message_text text not null,
  message_hash text not null,
  style_used text not null,
  status text not null default 'pending' check (status in (
    'pending', 'sent', 'failed', 'cancelled_price_changed', 'cancelled_out_of_stock', 'manual_ready'
  )),
  error_message text,
  clicks_count integer,
  commission_amount numeric(12,2),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists promotions_user_id_idx on public.promotions (user_id);
create index if not exists promotions_platform_id_idx on public.promotions (platform_id);
create index if not exists promotions_category_id_idx on public.promotions (category_id);
create index if not exists promotions_channel_id_idx on public.promotions (channel_id);
create index if not exists promotions_product_id_idx on public.promotions (product_id);
create index if not exists promotions_affiliate_link_id_idx on public.promotions (affiliate_link_id);
create index if not exists promotions_user_created_at_idx on public.promotions (user_id, created_at desc);
create index if not exists promotions_message_hash_idx on public.promotions (user_id, message_hash);

-- -----------------------------------------------------------------------------
-- 10. Fila de Execucoes do Robo
-- -----------------------------------------------------------------------------
create table if not exists public.automation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  robot_config_id uuid not null references public.robot_configs(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'retrying')),
  retry_count integer not null default 0,
  max_retries integer not null default 3,
  products_found integer not null default 0,
  links_generated integer not null default 0,
  messages_sent integer not null default 0,
  errors_count integer not null default 0,
  error_log text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists automation_jobs_user_id_idx on public.automation_jobs (user_id);
create index if not exists automation_jobs_robot_config_id_idx on public.automation_jobs (robot_config_id);
create index if not exists automation_jobs_status_idx on public.automation_jobs (status, created_at);

-- -----------------------------------------------------------------------------
-- 11. Logs de Auditoria e Atividades
-- -----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists activity_logs_user_id_idx on public.activity_logs (user_id, created_at desc);
