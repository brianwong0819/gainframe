import { connect, createServer } from 'node:net'

import { afterAll, describe, expect, it } from 'vitest'

import { checkDatabase } from '../database-check.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { createPool, pingDatabase } from './client.ts'

// Longer than the 2 s the pool once allowed for a connection.
const WAKE_MS = 3000

// Stands in for a suspended Neon compute: a proxy to the real database that
// takes a connection at once and starts to answer only after `WAKE_MS`.
async function wakingDatabase() {
  const url = new URL(parseDatabaseUrl(process.env))
  const target = { host: url.hostname, port: Number(url.port || 5432) }
  const server = createServer((socket) => {
    socket.on('error', () => undefined)
    setTimeout(() => {
      const upstream = connect(target)
      upstream.on('error', () => socket.destroy())
      socket.pipe(upstream).pipe(socket)
    }, WAKE_MS)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('no port')
  url.hostname = '127.0.0.1'
  url.port = String(address.port)
  return { url: url.toString(), server }
}

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)

afterAll(async () => {
  await pool.end()
})

describe('database client (real Postgres)', () => {
  it('answers a ping', async () => {
    await expect(pingDatabase(pool)).resolves.toBeUndefined()
  })

  it('lets the database check report it as connected', async () => {
    await expect(checkDatabase(() => pingDatabase(pool), log)).resolves.toEqual({
      database: 'connected',
    })
  })

  it('waits for a suspended database to wake', async () => {
    const { url, server } = await wakingDatabase()
    const waking = createPool(url, log)
    try {
      await expect(pingDatabase(waking)).resolves.toBeUndefined()
    } finally {
      await waking.end()
      server.close()
    }
  }, 10_000)
})
