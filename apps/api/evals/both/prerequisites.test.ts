import { describe, expect, it } from 'vitest'

import { type Computer, missingPrerequisites } from './prerequisites.ts'

const ready: Computer = {
  nodeVersion: '24.19.0',
  nodeWanted: '24',
  env: {
    DATABASE_URL: 'postgres://gainframe:gainframe@localhost:5432/gainframe',
    ANTHROPIC_API_KEY: 'test-key',
  },
  dockerRuns: () => Promise.resolve(true),
  databaseAnswers: () => Promise.resolve(true),
}
const no = () => Promise.resolve(false)
const missing = async (changes: Partial<Computer>) =>
  (await missingPrerequisites({ ...ready, ...changes })).map(({ what }) => what)

describe('missingPrerequisites', () => {
  it('finds nothing missing on a computer that is ready', async () => {
    expect(await missing({})).toEqual([])
  })

  it('names another major version of Node', async () => {
    expect(await missing({ nodeVersion: '22.24.0' })).toEqual(['node'])
  })

  it('tells a stopped database from a stopped Docker', async () => {
    expect(await missing({ databaseAnswers: no })).toEqual(['database'])
    expect(await missing({ databaseAnswers: no, dockerRuns: no })).toEqual(['docker'])
  })

  it('does not ask for Docker when the database answers', async () => {
    expect(await missing({ dockerRuns: no })).toEqual([])
  })

  it('refuses a database that is not set or not on this computer', async () => {
    const env = { ANTHROPIC_API_KEY: 'test-key' }
    expect(await missing({ env })).toEqual(['database'])
    const remote = 'postgres://user:password@db.example.com/gainframe'
    expect(await missing({ env: { ...env, DATABASE_URL: remote } })).toEqual(['database'])
  })

  it('names an absent or blank key', async () => {
    const { DATABASE_URL } = ready.env
    expect(await missing({ env: { DATABASE_URL } })).toEqual(['key'])
    expect(await missing({ env: { DATABASE_URL, ANTHROPIC_API_KEY: ' ' } })).toEqual(['key'])
  })

  it('lists everything missing at once, without a value from the environment', async () => {
    const list = await missingPrerequisites({
      ...ready,
      nodeVersion: '22.24.0',
      env: { DATABASE_URL: 'postgres://user:secret@db.example.com/gainframe' },
    })
    expect(list.map(({ what }) => what)).toEqual(['node', 'database', 'key'])
    expect(JSON.stringify(list)).not.toContain('secret')
  })
})
