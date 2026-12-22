// What `pnpm eval:both` needs before its first paid call. Every missing item is
// listed at once, each with the PowerShell commands that fix it.
import { isLocalDatabase } from '../coach/user.ts'

// The state of the computer; tests pass their own.
export interface Computer {
  nodeVersion: string
  // The major version in .nvmrc.
  nodeWanted: string
  env: Readonly<Record<string, string | undefined>>
  dockerRuns: () => Promise<boolean>
  databaseAnswers: (url: string) => Promise<boolean>
}

export interface Missing {
  what: 'node' | 'docker' | 'database' | 'key'
  fix: string
}

export async function missingPrerequisites(computer: Computer): Promise<Missing[]> {
  const missing: Missing[] = []
  if (computer.nodeVersion.split('.')[0] !== computer.nodeWanted) {
    missing.push({
      what: 'node',
      fix: `Node ${computer.nodeWanted} is needed and this is ${computer.nodeVersion}. Install it from https://nodejs.org and open a new PowerShell window.`,
    })
  }

  const url = computer.env.DATABASE_URL
  if (url === undefined || !URL.canParse(url)) {
    missing.push({
      what: 'database',
      fix: 'DATABASE_URL is not set. Run: Copy-Item apps/api/.env.example apps/api/.env',
    })
  } else if (!isLocalDatabase(url)) {
    missing.push({
      what: 'database',
      fix: 'DATABASE_URL is not on this computer, and the coach eval writes a made-up user to it. Use the value in apps/api/.env.example.',
    })
  } else if (!(await computer.databaseAnswers(url))) {
    // Docker matters only as the way to start the database.
    missing.push(
      (await computer.dockerRuns())
        ? { what: 'database', fix: 'The database does not answer. Run: pnpm db:up' }
        : {
            what: 'docker',
            fix: 'Docker is not running. Start Docker Desktop, wait until it says it is running, then run: pnpm db:up',
          },
    )
  }

  if ((computer.env.ANTHROPIC_API_KEY ?? '').trim() === '') {
    missing.push({
      what: 'key',
      fix: 'ANTHROPIC_API_KEY is not set in this window. Run: aws login --profile gainframe; $env:ANTHROPIC_API_KEY = aws ssm get-parameter --name /gainframe/dev/anthropic-api-key --with-decryption --query Parameter.Value --output text --profile gainframe',
    })
  }
  return missing
}
