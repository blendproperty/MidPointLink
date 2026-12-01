import { Pool, type QueryResultRow } from 'pg';

const globalDb = globalThis as typeof globalThis & { midpointPool?: Pool };
const pool = globalDb.midpointPool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 5000,
});
pool.on('error', (error) => console.error('Idle database connection failed', error.message));
if (process.env.NODE_ENV !== 'production') globalDb.midpointPool = pool;

export function query<Row extends QueryResultRow = QueryResultRow>(sql: string, values?: unknown[]) {
  return pool.query<Row>(sql, values);
}
