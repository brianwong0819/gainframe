import { type CoachEvent, type CoachRequest, coachReplySchema } from '@gainframe/shared'

import { z } from 'zod'

import { aiConfig } from '../ai/config.ts'
import type { AiOutcome } from '../ai/generate.ts'
import type { AiContent, AiMessage, AiProvider, AiResponse, AiUsage } from '../ai/provider.ts'
import type { UsageKey, UsageStore } from '../ai/usage.ts'
import { errorFields, type Logger } from '../log.ts'
import { answerTextReader } from './answer-text.ts'
import { coachPrompt } from './prompt.ts'
import { coachToolDefinitions, runCoachTool } from './toolbox.ts'
import type { CoachToolContext } from './tools.ts'

// The coach's answer to one question (M6-03): a tool loop over the data tools
// with the reply streamed as events. Like `createAi` (ai/generate.ts) it
// counts the call against the daily cap first, times out every model call and
// writes one log line; unlike it, a reply that fails its schema is not
// retried, since its text has already been shown.

type Emit = (event: CoachEvent) => void

interface CoachDeps {
  provider: AiProvider
  usage: UsageStore
  now?: () => Date
  // The served version unless the eval (`pnpm eval:coach`) compares another.
  promptVersion?: number
}

const FAILURE_CODES = {
  refused: 'ai_refused',
  timeout: 'ai_timeout',
  invalid: 'ai_failed',
  provider_error: 'ai_unavailable',
} as const

const addUsage = (a: AiUsage, b: AiUsage): AiUsage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
})

// The earlier turns as the model wrote them, so it reads its own replies.
function historyMessages(
  request: CoachRequest,
  wrap: (question: string, locale: CoachRequest['locale']) => string,
): AiMessage[] {
  return request.history.flatMap((turn): AiMessage[] => [
    { role: 'user', content: [{ type: 'text', text: wrap(turn.question, request.locale) }] },
    {
      role: 'assistant',
      content: [{ type: 'text', text: JSON.stringify({ kind: 'answer', text: turn.answer }) }],
    },
  ])
}

export function createCoach({
  provider,
  usage,
  now = () => new Date(),
  promptVersion = aiConfig.features.coach.promptVersion,
}: CoachDeps) {
  const config = aiConfig.features.coach
  const prompt = coachPrompt(promptVersion)
  const tools = coachToolDefinitions()
  const jsonSchema = z.toJSONSchema(coachReplySchema)

  return {
    /** Counts one answer against the user's daily cap; null when it is used up. */
    reserve: async (userId: string, log: Logger): Promise<UsageKey | null> => {
      // The UTC date on purpose: see `aiUsage` in db/schema.ts.
      const key = { userId, feature: 'coach', day: now().toISOString().slice(0, 10) }
      if (await usage.reserve(key, config.dailyCap)) return key
      log.info('ai call', { feature: 'coach', outcome: 'capped', model: config.model })
      return null
    },

    /**
     * Answers `request` for the user in `context`, sending events through
     * `emit`; the last one is `done` or `error`. A failed tool read rejects
     * after its error event, so the caller logs it as unexpected.
     */
    answer: async (
      key: UsageKey,
      request: CoachRequest,
      context: CoachToolContext,
      emit: Emit,
      log: Logger,
    ): Promise<void> => {
      const start = performance.now()
      const deadline = start + aiConfig.coach.answerTimeoutMs
      let tokens: AiUsage = {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      }
      let stopReason: AiResponse['stopReason'] | null = null
      let toolCalls = 0
      let rounds = 0

      const finish = (outcome: AiOutcome, error?: unknown) => {
        log.info('ai call', {
          feature: 'coach',
          provider: provider.name,
          model: config.model,
          promptVersion,
          outcome,
          latencyMs: Math.round(performance.now() - start),
          inputTokens: tokens.inputTokens,
          outputTokens: tokens.outputTokens,
          cacheReadTokens: tokens.cacheReadTokens,
          cacheWriteTokens: tokens.cacheWriteTokens,
          stopReason,
          rounds,
          toolCalls,
          ...(error === undefined ? {} : errorFields(error)),
        })
      }
      const fail = (outcome: keyof typeof FAILURE_CODES, error?: unknown) => {
        emit({ type: 'error', code: FAILURE_CODES[outcome] })
        finish(outcome, error)
      }

      const messages: AiMessage[] = [
        ...historyMessages(request, prompt.request),
        {
          role: 'user',
          content: [{ type: 'text', text: prompt.request(request.question, request.locale) }],
        },
      ]
      try {
        for (;;) {
          rounds += 1
          const read = answerTextReader()
          // Whether this round's text reached the user (set from the stream callback).
          const shown = { text: false }
          const controller = new AbortController()
          const timer = setTimeout(
            () => {
              controller.abort()
            },
            Math.max(0, Math.min(config.timeoutMs, deadline - performance.now())),
          )
          let response: AiResponse
          try {
            response = await provider.generate({
              model: config.model,
              effort: config.effort,
              maxTokens: config.maxTokens,
              system: prompt.system(),
              cacheSystem: true,
              // A copy: the loop appends to its own list after the call.
              messages: [...messages],
              jsonSchema,
              tools,
              // The last round must answer with what it has read.
              toolChoice: rounds > aiConfig.coach.toolRoundsMax ? 'none' : 'auto',
              onText: (piece) => {
                const text = read(piece)
                if (text === '') return
                shown.text = true
                emit({ type: 'text', text })
              },
              signal: controller.signal,
            })
          } catch (error) {
            if (controller.signal.aborted) {
              fail('timeout')
              return
            }
            fail('provider_error', error)
            return
          } finally {
            clearTimeout(timer)
          }
          tokens = addUsage(tokens, response.usage)
          stopReason = response.stopReason

          if (response.stopReason === 'tool_use') {
            if (rounds > aiConfig.coach.toolRoundsMax) {
              fail('invalid')
              return
            }
            if (shown.text) emit({ type: 'reset' })
            const calls = response.content.flatMap((block) =>
              block.type === 'tool_use' ? [block] : [],
            )
            toolCalls += calls.length
            for (const call of calls) emit({ type: 'tool', name: call.name })
            const results = await Promise.all(
              calls.map(async (call): Promise<AiContent> => {
                const result = await runCoachTool(context, call)
                return {
                  type: 'tool_result',
                  toolUseId: call.id,
                  content: JSON.stringify(result.ok ? result.value : result.error),
                  isError: !result.ok,
                }
              }),
            )
            messages.push(
              { role: 'assistant', content: response.content },
              { role: 'user', content: results },
            )
            continue
          }
          if (response.stopReason === 'refusal') {
            fail('refused')
            return
          }
          if (response.stopReason !== 'end_turn') {
            fail('invalid')
            return
          }

          let json: unknown
          try {
            json = JSON.parse(response.text)
          } catch {
            fail('invalid')
            return
          }
          const reply = coachReplySchema.safeParse(json)
          if (!reply.success) {
            fail('invalid')
            return
          }
          emit({
            type: 'done',
            reply: reply.data,
            model: config.model,
            promptVersion,
          })
          finish('ok')
          return
        }
      } catch (error) {
        emit({ type: 'error', code: 'internal_error' })
        throw error
      } finally {
        await usage.addTokens(key, tokens, config.model)
      }
    },
  }
}
