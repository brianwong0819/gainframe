import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { type ClaudeClient, claudeProvider, configuredProvider } from './claude.ts'

// Answers from a fake `fetch` (Bedrock signs with fixed keys), so the test
// shows the request the provider sends and how it reads the reply.
function provider(reply: object, client: 'anthropic' | 'bedrock' = 'bedrock') {
  const requests: { url: string; body: unknown; headers: Headers }[] = []
  const fetch = (input: string | URL | Request, init?: RequestInit) => {
    const body = init?.body
    requests.push({
      url: input instanceof Request ? input.url : input.toString(),
      body: typeof body === 'string' ? JSON.parse(body) : null,
      headers: new Headers(init?.headers),
    })
    return Promise.resolve(
      new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } }),
    )
  }
  const options: ClaudeClient =
    client === 'anthropic'
      ? { provider: 'anthropic', options: { apiKey: 'sk-test', fetch, maxRetries: 0 } }
      : {
          provider: 'bedrock',
          options: {
            awsRegion: 'ap-southeast-1',
            awsAccessKey: 'AKIDEXAMPLE',
            awsSecretAccessKey: 'secret',
            fetch,
            maxRetries: 0,
          },
        }
  return { claude: claudeProvider(options), requests }
}

const message = (stop_reason: string, text: string) => ({
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'anthropic.claude-haiku-5-5',
  stop_reason,
  stop_sequence: null,
  content: [{ type: 'text', text }],
  usage: {
    input_tokens: 120,
    output_tokens: 15,
    cache_read_input_tokens: null,
    cache_creation_input_tokens: 4,
  },
})

describe('claudeProvider', () => {
  it('sends a signed Messages request with effort and the JSON schema as the output format', async () => {
    const { claude: bedrock, requests } = provider(message('end_turn', '{"answer":5}'))
    const response = await bedrock.generate({
      model: 'anthropic.claude-haiku-5-5',
      effort: 'low',
      maxTokens: 256,
      system: 'Answer.',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is 2 + 3?' },
            { type: 'image', mediaType: 'image/jpeg', data: 'AAAA' },
          ],
        },
      ],
      jsonSchema: z.toJSONSchema(z.object({ answer: z.int() })),
      signal: new AbortController().signal,
    })
    expect(requests[0]?.url).toBe(
      'https://bedrock-mantle.ap-southeast-1.api.aws/anthropic/v1/messages',
    )
    expect(requests[0]?.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 /)
    expect(requests[0]?.body).toMatchObject({
      model: 'anthropic.claude-haiku-5-5',
      max_tokens: 256,
      system: 'Answer.',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is 2 + 3?' },
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
          ],
        },
      ],
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: { type: 'object', required: ['answer'] } },
      },
    })
    expect(JSON.stringify(requests[0]?.body)).not.toContain('$schema')
    // Limits the output format cannot enforce leave the schema; Zod checks them.
    const answer = z
      .object({
        output_config: z.object({
          format: z.object({
            schema: z.object({
              properties: z.object({ answer: z.record(z.string(), z.unknown()) }),
            }),
          }),
        }),
      })
      .parse(requests[0]?.body).output_config.format.schema.properties.answer
    expect(answer).toMatchObject({ type: 'integer' })
    expect(answer).not.toHaveProperty('maximum')
    expect(answer).not.toHaveProperty('minimum')
    expect(JSON.stringify(requests[0]?.body)).not.toMatch(/temperature|top_p|top_k/)
    expect(response).toEqual({
      stopReason: 'end_turn',
      text: '{"answer":5}',
      content: [{ type: 'text', text: '{"answer":5}' }],
      usage: { inputTokens: 120, outputTokens: 15, cacheReadTokens: 0, cacheWriteTokens: 4 },
    })
  })

  it('reads a refusal and an unexpected stop reason', async () => {
    const request = {
      model: 'anthropic.claude-haiku-5-5',
      effort: 'low' as const,
      maxTokens: 256,
      system: 'Answer.',
      messages: [],
      jsonSchema: { type: 'object' },
      signal: new AbortController().signal,
    }
    const refused = await provider(message('refusal', '')).claude.generate(request)
    expect(refused.stopReason).toBe('refusal')
    const other = await provider(message('pause_turn', '')).claude.generate(request)
    expect(other.stopReason).toBe('other')
  })

  it('offers tools, caches the system prompt and sends a tool loop back unchanged', async () => {
    const { claude, requests } = provider({
      ...message('tool_use', ''),
      content: [
        { type: 'thinking', thinking: '', signature: 'sig-2' },
        { type: 'tool_use', id: 'toolu_2', name: 'get_plans', input: {} },
      ],
    })
    const response = await claude.generate({
      model: 'claude-haiku-5-5',
      effort: 'medium',
      maxTokens: 2048,
      system: 'Coach.',
      cacheSystem: true,
      tools: [
        {
          name: 'get_workouts',
          description: 'Recent workouts.',
          inputSchema: { properties: { days: { type: 'integer' } }, required: [] },
        },
      ],
      toolChoice: 'none',
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'Why has my bench stalled?' }] },
        {
          role: 'assistant',
          content: [
            { type: 'thinking', thinking: '', signature: 'sig-1' },
            { type: 'redacted_thinking', data: 'opaque' },
            { type: 'tool_use', id: 'toolu_1', name: 'get_workouts', input: { days: 28 } },
          ],
        },
        {
          role: 'user',
          content: [{ type: 'tool_result', toolUseId: 'toolu_1', content: '{}', isError: true }],
        },
      ],
      jsonSchema: { type: 'object' },
      signal: new AbortController().signal,
    })
    expect(requests[0]?.body).toMatchObject({
      system: [{ type: 'text', text: 'Coach.', cache_control: { type: 'ephemeral' } }],
      tools: [
        {
          name: 'get_workouts',
          description: 'Recent workouts.',
          input_schema: { type: 'object', properties: { days: { type: 'integer' } } },
        },
      ],
      tool_choice: { type: 'none' },
      messages: [
        { role: 'user' },
        {
          role: 'assistant',
          content: [
            { type: 'thinking', thinking: '', signature: 'sig-1' },
            { type: 'redacted_thinking', data: 'opaque' },
            { type: 'tool_use', id: 'toolu_1', name: 'get_workouts', input: { days: 28 } },
          ],
        },
        {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '{}', is_error: true }],
        },
      ],
    })
    expect(response.stopReason).toBe('tool_use')
    expect(response.content).toEqual([
      { type: 'thinking', thinking: '', signature: 'sig-2' },
      { type: 'tool_use', id: 'toolu_2', name: 'get_plans', input: {} },
    ])
  })

  it('streams the text as it arrives and returns the same response', async () => {
    const events = [
      {
        type: 'message_start',
        message: { ...message('end_turn', ''), content: [], stop_reason: null },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '{"kind":' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '"decline"}' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { output_tokens: 9 },
      },
      { type: 'message_stop' },
    ]
    const sse = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
    const requests: unknown[] = []
    const claude = claudeProvider({
      provider: 'anthropic',
      options: {
        apiKey: 'sk-test',
        maxRetries: 0,
        fetch: (_input: string | URL | Request, init?: RequestInit) => {
          requests.push(typeof init?.body === 'string' ? JSON.parse(init.body) : null)
          return Promise.resolve(
            new Response(sse, { headers: { 'content-type': 'text/event-stream' } }),
          )
        },
      },
    })
    const pieces: string[] = []
    const response = await claude.generate({
      model: 'claude-haiku-5-5',
      effort: 'medium',
      maxTokens: 2048,
      system: 'Coach.',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Write a poem.' }] }],
      jsonSchema: { type: 'object' },
      onText: (text) => pieces.push(text),
      signal: new AbortController().signal,
    })
    expect(requests[0]).toMatchObject({ stream: true })
    expect(pieces).toEqual(['{"kind":', '"decline"}'])
    expect(response).toMatchObject({
      stopReason: 'end_turn',
      text: '{"kind":"decline"}',
      content: [{ type: 'text', text: '{"kind":"decline"}' }],
      usage: { outputTokens: 9 },
    })
  })
  it('sends the same request to the Anthropic API with the API key', async () => {
    const { claude: anthropic, requests } = provider(
      message('end_turn', '{"answer":5}'),
      'anthropic',
    )
    const response = await anthropic.generate({
      model: 'claude-haiku-5-5',
      effort: 'low',
      maxTokens: 256,
      system: 'Answer.',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'What is 2 + 3?' }] }],
      jsonSchema: z.toJSONSchema(z.object({ answer: z.int() })),
      signal: new AbortController().signal,
    })
    expect(anthropic.name).toBe('anthropic')
    expect(requests[0]?.url).toBe('https://api.anthropic.com/v1/messages')
    expect(requests[0]?.headers.get('authorization')).toBe('Bearer sk-test')
    expect(requests[0]?.body).toMatchObject({
      model: 'claude-haiku-5-5',
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    })
    expect(response.text).toBe('{"answer":5}')
  })

  it('builds the configured provider', () => {
    const region = 'ap-southeast-1'
    expect(configuredProvider({ provider: 'anthropic', region, anthropicApiKey: 'k' }).name).toBe(
      'anthropic',
    )
    expect(
      configuredProvider({ provider: 'bedrock', region, anthropicApiKey: undefined }).name,
    ).toBe('bedrock')
  })
})
