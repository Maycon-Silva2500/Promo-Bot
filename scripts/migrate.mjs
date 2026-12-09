import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Erro: DATABASE_URL nao definida em .env.local ou no ambiente.');
  process.exit(1);
}

const isLocal =
  databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(`
      create table if not exists public._migrations (
        id bigint generated always as identity primary key,
        filename text not null unique,
        applied_at timestamptz not null default now()
      );
    `);

    const migrationsDir = path.resolve(process.cwd(), 'db/migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const filename of files) {
      const { rows } = await client.query(
        'select 1 from public._migrations where filename = $1',
        [filename]
      );
      if (rows.length > 0) {
        console.log(`- Ja aplicada: ${filename}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query(
          'insert into public._migrations (filename) values ($1)',
          [filename]
        );
        await client.query('commit');
        console.log(`+ Aplicada com sucesso: ${filename}`);
      } catch (err) {
        await client.query('rollback');
        throw err;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Falha ao aplicar migrations:', err);
  process.exit(1);
});
