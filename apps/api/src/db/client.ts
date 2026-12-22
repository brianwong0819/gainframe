import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import pg from 'pg'

import { errorFields, type Logger } from '../log.ts'

// Neon suspends the compute after five idle minutes, and the next connection
// waits for it to wake: usually a few hundred milliseconds, now and then a few
// seconds. Neon's guidance is 10 s or more; this still ends well before the
// API function's 30 s timeout when the database is down.
const CONNECTION_TIMEOUT_MS = 10_000

export function createPool(databaseUrl: string, log: Logger): pg.Pool {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  })
  // An idle pooled client can fail, e.g. when the database restarts. Without a
  // listener Node treats the emitted 'error' as fatal and the process exits.
  pool.on('error', (error) => {
    log.error('idle database client failed', errorFields(error))
  })
  return pool
}

export async function pingDatabase(pool: pg.Pool): Promise<void> {
  await pool.query('select 1')
}

export type Database = NodePgDatabase

export function createDatabase(pool: pg.Pool): Database {
  return drizzle(pool)
}
