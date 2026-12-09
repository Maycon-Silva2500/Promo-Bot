export type IntegrationType = 'oauth' | 'api_key' | 'semi_automatic';
export type AccountStatus = 'connected' | 'disconnected' | 'error' | 'pending_approval';
export type ChannelType = 'telegram' | 'whatsapp_business' | 'whatsapp_manual' | 'webhook';
export type PromotionStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'cancelled_price_changed'
  | 'cancelled_out_of_stock'
  | 'manual_ready';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: 'user' | 'admin';
  theme: 'dark' | 'light';
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Platform {
  id: number;
  slug: string;
  name: string;
  integration_type: IntegrationType;
  supports_auto_search: boolean;
  supports_link_generation: boolean;
  supports_clicks_metrics: boolean;
  supports_commission_metrics: boolean;
  docs_url: string | null;
  limitation_note: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface AffiliateAccount {
  id: string;
  user_id: string;
  platform_id: number;
  account_label: string;
  affiliate_id: string;
  status: AccountStatus;
  auth_mode: IntegrationType;
  last_tested_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  icon: string;
  is_system: boolean;
  user_id: string | null;
  sort_order: number;
}

export interface RobotConfig {
  id: string;
  user_id: string;
  is_active: boolean;
  is_paused: boolean;
  selected_platform_ids: number[];
  selected_category_ids: number[];
  selected_channel_ids: string[];
  min_price: number | null;
  max_price: number | null;
  min_discount: number;
  min_rating: number | null;
  only_in_stock: boolean;
  prefer_bestsellers: boolean;
  offers_per_run: number;
  interval_minutes: number;
  daily_limit: number;
  active_days: number[];
  start_hour: string;
  end_hour: string;
  ai_style: string;
  ai_variations_count: number;
  dedup_window_hours: number;
  last_run_at: string | null;
  next_run_at: string | null;
}
