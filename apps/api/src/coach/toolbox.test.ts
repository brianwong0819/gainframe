import { localDateSchema } from '@gainframe/shared'
import { afterAll, describe, expect, it } from 'vitest'

import { createDatabase, createPool } from '../db/client.ts'
import { createLogger } from '../log.ts'
import { coachToolDefinitions, runCoachTool } from './toolbox.ts'
import { coachToolContext } from './tools.ts'

// Never connects: every call here fails validation before a read.
const pool = createPool(
  'postgres://test@127.0.0.1:1/test',
  createLogger({ release: 'test', write: () => undefined }),
)
const context = coachToolContext({
  db: createDatabase(pool),
  userId: 'user-a',
  today: localDateSchema.parse('2026-12-02'),
  locale: 'zh',
})

afterAll(async () => {
  await pool.end()
})

describe('coachToolDefinitions', () => {
  it('declares strict parameters with defaults optional and no user ID', () => {
    const definitions = coachToolDefinitions()
    expect(definitions.map(({ name }) => name)).toEqual([
      'get_workouts',
      'get_exercise_progress',
      'get_plans',
      'get_nutrition_summary',
      'get_weight_trend',
      'get_plateaus',
      'get_learned_facts',
    ])
    for (const { inputSchema } of definitions) {
      expect(inputSchema).toMatchObject({ type: 'object', additionalProperties: false })
      expect(JSON.stringify(inputSchema)).not.toMatch(/user/i)
    }
    expect(definitions[1]?.inputSchema).toMatchObject({ required: ['exercise'] })
  })
})

describe('runCoachTool', () => {
  it('returns an error for a tool that does not exist', async () => {
    expect(await runCoachTool(context, { name: 'get_users', input: {} })).toEqual({
      ok: false,
      error: 'No tool named get_users.',
    })
  })

  it('returns the validation error for parameters out of range', async () => {
    const result = await runCoachTool(context, { name: 'get_workouts', input: { days: 365 } })
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toContain('days')
  })

  it('rejects a parameter the tool does not name', async () => {
    const result = await runCoachTool(context, {
      name: 'get_workouts',
      input: { days: 7, userId: 'user-b' },
    })
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toContain('userId')
  })
})
