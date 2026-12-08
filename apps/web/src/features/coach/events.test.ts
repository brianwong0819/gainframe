import type { CoachEvent } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { readCoachEvents } from './events'

// A response body that delivers `chunks` one read at a time.
function body(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

const frame = (event: CoachEvent) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`

async function read(chunks: string[]): Promise<CoachEvent[]> {
  const events: CoachEvent[] = []
  await readCoachEvents(body(chunks), (event) => {
    events.push(event)
  })
  return events
}

const done: CoachEvent = {
  type: 'done',
  reply: { kind: 'answer', text: 'Bench 62.5 kg × 6' },
  model: 'fake',
  promptVersion: 2,
}

describe('readCoachEvents', () => {
  it('reads each event in order', async () => {
    const events: CoachEvent[] = [
      { type: 'tool', name: 'get_exercise_progress' },
      { type: 'text', text: 'Bench ' },
      done,
    ]
    expect(await read([events.map(frame).join('')])).toEqual(events)
  })

  it('joins an event split across reads, including inside a multi-byte character', async () => {
    const whole = frame({ type: 'text', text: '卧推 62.5 kg' }) + frame(done)
    const bytes = new TextEncoder().encode(whole)
    const cut = new TextEncoder().encode(whole.slice(0, whole.indexOf('推'))).length + 1
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut))
        controller.enqueue(bytes.slice(cut))
        controller.close()
      },
    })
    const events: CoachEvent[] = []
    await readCoachEvents(stream, (event) => {
      events.push(event)
    })
    expect(events).toEqual([{ type: 'text', text: '卧推 62.5 kg' }, done])
  })

  it('accepts CRLF line ends split between reads and skips comment blocks', async () => {
    const crlf = frame(done).replaceAll('\n', '\r\n')
    const split = crlf.lastIndexOf('\r\n') + 1
    expect(await read([': keep-alive\r\n\r\n', crlf.slice(0, split), crlf.slice(split)])).toEqual([
      done,
    ])
  })

  it('reads a last event with no blank line after it', async () => {
    expect(await read([frame(done).trimEnd()])).toEqual([done])
  })

  it('throws on an event outside the schema', async () => {
    await expect(read(['data: {"type":"secret"}\n\n'])).rejects.toThrow()
  })
})
