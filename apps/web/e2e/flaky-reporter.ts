import { appendFileSync } from 'node:fs'
import { basename } from 'node:path'

import type { Reporter, Suite } from '@playwright/test/reporter'

// Lists the tests that failed and then passed on the retry, one per line, in
// the file named by FLAKY_TESTS_FILE. CI retries on main only and reports the
// list in the "Flaky tests" job (M7-19).
export default class FlakyReporter implements Reporter {
  private suite: Suite | undefined

  onBegin(_config: unknown, suite: Suite) {
    this.suite = suite
  }

  onEnd() {
    const file = process.env.FLAKY_TESTS_FILE
    if (!file) return
    for (const test of this.suite?.allTests() ?? []) {
      if (test.outcome() !== 'flaky') continue
      const device = test.parent.project()?.name ?? 'no device'
      const place = `${basename(test.location.file)}:${String(test.location.line)}`
      appendFileSync(file, `${device}, ${place}, ${test.title}\n`)
    }
  }
}
