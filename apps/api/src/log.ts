// JSON-lines logger: one object per line on stdout, which CloudWatch Logs
// Insights parses without configuration. Design: "Observability" in
// docs/architecture.md.

import { DrizzleQueryError } from 'drizzle-orm/errors'
import pg from 'pg'

// Primitive values only, so a request, header or body object cannot be logged whole.
export type LogFields = Readonly<Record<string, string | number | boolean | null>>

type Level = 'info' | 'warn' | 'error'

export interface Logger {
  info: (msg: string, fields?: LogFields) => void
  warn: (msg: string, fields?: LogFields) => void
  error: (msg: string, fields?: LogFields) => void
  // A logger that adds `fields` (e.g. the request ID) to every line.
  child: (fields: LogFields) => Logger
}

interface LoggerOptions {
  release: string
  // Tests pass a function that collects lines; the default writes to stdout.
  write?: (line: string) => void
}

export function createLogger({ release, write }: LoggerOptions): Logger {
  return bind(write ?? ((line) => process.stdout.write(line)), { release })
}

function bind(write: (line: string) => void, context: LogFields): Logger {
  const emit = (level: Level, msg: string, fields: LogFields = {}) => {
    // Key order: level and msg first for readability; `context` and the fixed
    // keys are applied last so call-site fields cannot overwrite them.
    const line = Object.assign({ level, msg }, fields, context, { level, msg })
    write(`${JSON.stringify(line)}\n`)
  }
  return {
    info: (msg, fields) => {
      emit('info', msg, fields)
    },
    warn: (msg, fields) => {
      emit('warn', msg, fields)
    },
    error: (msg, fields) => {
      emit('error', msg, fields)
    },
    child: (fields) => bind(write, { ...context, ...fields }),
  }
}

// Drizzle's message for a failed query ends with the query's parameters, which
// are the user's rows; only the SQL text may be logged.
const loggableMessage = (error: Error) =>
  error instanceof DrizzleQueryError ? `Failed query: ${error.query}` : error.message

// What the error was thrown for, such as the lost connection behind Drizzle's
// "Failed query". Postgres's own messages can quote a value, so a database
// error is named by its SQLSTATE code only.
function causeFields(cause: unknown): LogFields {
  if (!(cause instanceof Error)) return {}
  return {
    causeName: cause.name,
    causeMessage: cause instanceof pg.DatabaseError ? null : cause.message,
    causeCode: 'code' in cause && typeof cause.code === 'string' ? cause.code : null,
  }
}

// The fields to log for a caught error: its name, message, stack and cause, never the object.
export function errorFields(error: unknown): LogFields {
  if (error instanceof Error) {
    const message = loggableMessage(error)
    return {
      errorName: error.name,
      errorMessage: message,
      // The stack repeats the message in its first lines.
      stack: error.stack?.replace(error.message, () => message) ?? null,
      ...causeFields(error.cause),
    }
  }
  return { errorName: typeof error, errorMessage: String(error), stack: null }
}
