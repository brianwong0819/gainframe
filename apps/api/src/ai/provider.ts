// The one interface every model provider implements: Claude through Anthropic's
// API or Bedrock in production, the fake in tests (docs/ai.md). Only
// `apps/api/src/ai` imports a provider SDK.

export type AiContent =
  | { type: 'text'; text: string }
  // Base64 data of an image re-encoded on the device (M3-03).
  | { type: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
  // The model's reasoning, passed back unchanged within a tool loop: the API
  // rejects a changed block. `thinking` is empty unless a summary was asked for.
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string }
  // A tool the model asked to run (assistant), and its result (user).
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; toolUseId: string; content: string; isError: boolean }

export type AiMessage =
  | { role: 'user'; content: readonly AiContent[] }
  | { role: 'assistant'; content: readonly AiContent[] }

export interface AiTool {
  name: string
  // Read by the model to choose the tool.
  description: string
  // The JSON schema of the parameters the model writes.
  inputSchema: Record<string, unknown>
}

export interface AiRequest {
  model: string
  effort: 'low' | 'medium' | 'high'
  maxTokens: number
  system: string
  // Marks the system prompt, and the tools rendered before it, as a cache
  // prefix; worth it only for a prompt sent again within minutes (a tool loop).
  cacheSystem?: boolean
  messages: readonly AiMessage[]
  // The JSON schema the reply must follow (structured outputs).
  jsonSchema: Record<string, unknown>
  tools?: readonly AiTool[]
  // `none` keeps the tools in the request (and the cache prefix) but asks for
  // a reply without calling one: the tool loop's last step.
  toolChoice?: 'auto' | 'none'
  // Called with each piece of the reply's text as the model writes it. With
  // it, the provider streams; the response is the same either way.
  onText?: (text: string) => void
  signal: AbortSignal
}

export interface AiUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface AiResponse {
  // `other` covers stop reasons no caller expects, e.g. `pause_turn`.
  stopReason: 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal' | 'other'
  // The reply's text blocks joined.
  text: string
  // Every block of the reply in order, to send back in a tool loop.
  content: readonly AiContent[]
  usage: AiUsage
}

export interface AiProvider {
  name: string
  // Rejects when the request fails or `signal` aborts it.
  generate: (request: AiRequest) => Promise<AiResponse>
}
