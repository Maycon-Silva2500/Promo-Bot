import { Pool, type QueryResult, type QueryResultRow } from 'pg';

declare global {
  var __promobotPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && !url.includes('USUARIO:SENHA'));
}

export function getPool(): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'DATABASE_URL não configurada. Defina a string de conexão PostgreSQL (Neon, Aiven, Supabase ou local) em .env.local.'
    );
  }

  if (!globalThis.__promobotPool) {
    const connectionString = process.env.DATABASE_URL!.trim();
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');

    globalThis.__promobotPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 120_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }

  return globalThis.__promobotPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}
