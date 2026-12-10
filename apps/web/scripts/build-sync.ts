// Builds the static export with sign-in configured, into `out-sync`, for the
// sync e2e spec: the ordinary export has no sign-in and so no sync engine. The
// origin and client ID are placeholders, since e2e sets sessions directly and
// never reaches Cognito. The ordinary export in `out`, if any, is left as it was.
import { spawnSync } from 'node:child_process'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const out = join(root, 'out')
const aside = join(root, 'out-app')
const target = join(root, 'out-sync')

rmSync(target, { recursive: true, force: true })
const kept = existsSync(out)
if (kept) {
  rmSync(aside, { recursive: true, force: true })
  renameSync(out, aside)
}
const build = spawnSync('pnpm', ['build'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    GAINFRAME_DEV_PAGES: '1',
    NEXT_PUBLIC_AUTH_ORIGIN: 'https://auth.e2e.invalid',
    NEXT_PUBLIC_AUTH_CLIENT_ID: 'e2e-client',
  },
})
try {
  if (build.status === 0) renameSync(out, target)
} finally {
  if (kept) renameSync(aside, out)
}
process.exit(build.status ?? 1)
