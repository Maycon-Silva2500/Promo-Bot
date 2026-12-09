import crypto from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { isDatabaseConfigured, query } from './db';

export const SESSION_COOKIE_NAME = 'promobot_session';
const SESSION_TTL_DAYS = 14;
const SCRYPT_KEYLEN = 64;

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: 'user' | 'admin';
  theme: 'dark' | 'light';
  timezone: string;
}

/**
 * Gera hash seguro de senha usando scrypt com salt aleatorio de 16 bytes.
 * Formato: saltHex:derivedKeyHex
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifica senha usando comparacao em tempo constante (timingSafeEqual).
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;

  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const storedKey = Buffer.from(keyHex, 'hex');

  if (derived.length !== storedKey.length) return false;
  return crypto.timingSafeEqual(derived, storedKey);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createSession(userId: string, userAgent?: string | null) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await query(
    `insert into public.sessions (user_id, token_hash, expires_at, user_agent)
     values ($1, $2, $3, $4)`,
    [userId, tokenHash, expiresAt.toISOString(), userAgent ?? null]
  );

  const isHttps =
    (process.env.NEXT_PUBLIC_APP_URL ?? '').startsWith('https://') ||
    process.env.VERCEL === '1' ||
    process.env.RENDER === 'true';
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    expires: expiresAt,
  });

  return { expiresAt };
}

export async function destroySession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken && isDatabaseConfigured()) {
    await query('delete from public.sessions where token_hash = $1', [
      hashToken(rawToken),
    ]);
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  if (!isDatabaseConfigured()) return null;

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const { rows } = await query<SessionUser>(
    `select u.id, u.email, u.full_name, u.role, u.theme, u.timezone
     from public.sessions s
     join public.users u on u.id = s.user_id
     where s.token_hash = $1
       and s.expires_at > now()
     limit 1`,
    [tokenHash]
  );

  return rows[0] ?? null;
});
