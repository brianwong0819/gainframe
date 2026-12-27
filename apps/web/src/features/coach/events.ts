import { type CoachEvent, coachEventSchema } from '@gainframe/shared'

import { overNetwork } from '../../api/connection-error'

// One server-sent event's data: its `data:` lines joined by newlines, or null
// for a block with none (a comment or a keep-alive).
function dataOf(block: string): string | null {
  const lines = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice('data:'.length).replace(/^ /, ''))
  return lines.length === 0 ? null : lines.join('\n')
}

/**
 * Reads the coach's event stream (`POST /api/coach`, ADR-0012) as it arrives
 * and calls `onEvent` with each event, checked against `coachEventSchema`.
 * Read with a reader rather than `for await`, which WebKit does not support
 * on a response body. Throws when an event does not match the schema.
 */
export async function readCoachEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: CoachEvent) => void | Promise<void>,
): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  const emit = async (block: string) => {
    const data = dataOf(block)
    if (data !== null) await onEvent(coachEventSchema.parse(JSON.parse(data)))
  }
  for (;;) {
    const { done, value } = await overNetwork(reader.read())
    buffered = (buffered + decoder.decode(value, { stream: !done })).replaceAll('\r\n', '\n')
    let end = buffered.indexOf('\n\n')
    while (end !== -1) {
      await emit(buffered.slice(0, end))
      buffered = buffered.slice(end + 2)
      end = buffered.indexOf('\n\n')
    }
    if (done) break
  }
  if (buffered.trim() !== '') await emit(buffered)
}
