import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { domainConfig } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

// The nudge job runs only in the hours in which its rule can push, because
// each run wakes the database and spends compute hours (L-080). The hours are
// written in Terraform, so this keeps them in step with the rule's config.
const terraform = readFileSync(
  join(import.meta.dirname, '../../../../infra/modules/scheduler/main.tf'),
  'utf8',
)

describe('the nudge schedule', () => {
  it('covers exactly the hours the evening protein rule can push in', () => {
    const { proteinPace, proteinAfterSession, proteinNudgeWindow } = domainConfig
    const firstHour = proteinPace.toHour - proteinAfterSession.hoursBeforeEnd
    const lastHour = proteinNudgeWindow.latestHour - 1

    const hours = /"cron\(0\/30 (\S+) \* \* \? \*\)"/.exec(terraform)?.[1]

    expect(hours).toBe(`${String(firstHour)}-${String(lastHour)}`)
  })
})
