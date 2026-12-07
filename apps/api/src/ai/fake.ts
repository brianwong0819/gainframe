import type { AiProvider, AiRequest, AiResponse } from './provider.ts'

// The provider used by unit tests: each call takes the next scripted step and
// records the request. A step that waits for the abort stands in for a timeout.
// A streamed request gets the reply's text in pieces of `STREAM_PIECE`
// characters before the response, as a model's text arrives.
export type FakeStep = AiResponse | { throws: Error } | 'hang'

const STREAM_PIECE = 7

export function fakeProvider(steps: readonly FakeStep[]): AiProvider & { requests: AiRequest[] } {
  const queue = [...steps]
  const requests: AiRequest[] = []
  return {
    name: 'fake',
    requests,
    generate: (request) => {
      requests.push(request)
      const step = queue.shift()
      if (step === undefined) return Promise.reject(new Error('fake provider: no step left'))
      if (step === 'hang') {
        return new Promise((_, reject) => {
          request.signal.addEventListener('abort', () => {
            reject(new Error('aborted'))
          })
        })
      }
      if ('throws' in step) return Promise.reject(step.throws)
      for (let at = 0; at < step.text.length; at += STREAM_PIECE) {
        request.onText?.(step.text.slice(at, at + STREAM_PIECE))
      }
      return Promise.resolve(step)
    },
  }
}

export function reply(text: string, stopReason: AiResponse['stopReason'] = 'end_turn'): AiResponse {
  return {
    stopReason,
    text,
    content: text === '' ? [] : [{ type: 'text', text }],
    usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
}

// A reply that asks to run tools, with the IDs `toolu_1`, `toolu_2` … in order.
export function toolUse(calls: readonly { name: string; input: unknown }[]): AiResponse {
  return {
    stopReason: 'tool_use',
    text: '',
    content: calls.map((call, index) => ({
      type: 'tool_use',
      id: `toolu_${String(index + 1)}`,
      ...call,
    })),
    usage: { inputTokens: 300, outputTokens: 30, cacheReadTokens: 200, cacheWriteTokens: 0 },
  }
}
