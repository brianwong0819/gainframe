import { AnthropicBedrockMantle } from '@anthropic-ai/bedrock-sdk'
import Anthropic from '@anthropic-ai/sdk'
import { transformJSONSchema } from '@anthropic-ai/sdk/lib/transform-json-schema'

import type { AiContent, AiProvider, AiResponse } from './provider.ts'

type CreateParams = Parameters<Anthropic['messages']['create']>[0]
type Message = CreateParams['messages'][number]
type Block = Exclude<Message['content'], string>[number]
type Reply = Anthropic.Message

function toBlock(block: AiContent): Block {
  switch (block.type) {
    case 'text':
      return { type: 'text', text: block.text }
    case 'image':
      return {
        type: 'image',
        source: { type: 'base64', media_type: block.mediaType, data: block.data },
      }
    case 'thinking':
      return { type: 'thinking', thinking: block.thinking, signature: block.signature }
    case 'redacted_thinking':
      return { type: 'redacted_thinking', data: block.data }
    case 'tool_use':
      return { type: 'tool_use', id: block.id, name: block.name, input: block.input }
    case 'tool_result':
      return {
        type: 'tool_result',
        tool_use_id: block.toolUseId,
        content: block.content,
        is_error: block.isError,
      }
  }
}

// The reply's blocks this app sends back; server tool blocks never occur,
// since the request offers no server tools.
function fromBlocks(content: Reply['content']): AiContent[] {
  return content.flatMap((block): AiContent[] => {
    if (block.type === 'text') return [{ type: 'text', text: block.text }]
    if (block.type === 'thinking') {
      return [{ type: 'thinking', thinking: block.thinking, signature: block.signature }]
    }
    if (block.type === 'redacted_thinking') return [{ type: 'redacted_thinking', data: block.data }]
    if (block.type === 'tool_use') {
      return [{ type: 'tool_use', id: block.id, name: block.name, input: block.input }]
    }
    return []
  })
}

function stopReason(reason: string | null): AiResponse['stopReason'] {
  return reason === 'end_turn' ||
    reason === 'tool_use' ||
    reason === 'max_tokens' ||
    reason === 'refusal'
    ? reason
    : 'other'
}

// Where Claude is called ("Providers" in docs/ai.md). Both take the same
// Messages request; only the client and its authentication differ.
// - `anthropic`: Anthropic's API, with an API key read from SSM.
// - `bedrock`: Amazon Bedrock's Messages API endpoint (`bedrock-mantle`),
//   signed with the Lambda role's credentials; model IDs carry the
//   `anthropic.` prefix.
// Tests pass client options with a fake `fetch` (and fixed keys).
export type ClaudeClient =
  | { provider: 'anthropic'; options: NonNullable<ConstructorParameters<typeof Anthropic>[0]> }
  | {
      provider: 'bedrock'
      options: NonNullable<ConstructorParameters<typeof AnthropicBedrockMantle>[0]>
    }

export function claudeProvider(client: ClaudeClient): AiProvider {
  // Retries are left to the SDK (2, for throttling and 5xx), inside the
  // caller's timeout; the pipeline's own retry is for invalid replies only.
  const { messages } =
    client.provider === 'anthropic'
      ? new Anthropic(client.options)
      : new AnthropicBedrockMantle(client.options)
  return {
    name: client.provider,
    generate: async (request) => {
      // The output format supports a subset of JSON Schema: the SDK's own
      // transform drops the dialect line and moves limits it cannot enforce,
      // such as `maximum` and `maxLength`, into descriptions. Zod still checks them.
      const schema = transformJSONSchema(request.jsonSchema)
      const params = {
        model: request.model,
        max_tokens: request.maxTokens,
        system:
          request.cacheSystem === true
            ? [
                {
                  type: 'text' as const,
                  text: request.system,
                  cache_control: { type: 'ephemeral' as const },
                },
              ]
            : request.system,
        messages: request.messages.map((m) => ({ role: m.role, content: m.content.map(toBlock) })),
        output_config: { effort: request.effort, format: { type: 'json_schema' as const, schema } },
        ...(request.tools === undefined
          ? {}
          : {
              tools: request.tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                input_schema: { type: 'object' as const, ...tool.inputSchema },
              })),
              tool_choice: { type: request.toolChoice ?? 'auto' },
            }),
      }
      const { onText } = request
      let message: Reply
      if (onText === undefined) {
        message = await messages.create(params, { signal: request.signal })
      } else {
        const stream = messages.stream(params, { signal: request.signal })
        stream.on('text', (delta) => {
          onText(delta)
        })
        message = await stream.finalMessage()
      }
      return {
        stopReason: stopReason(message.stop_reason),
        text: message.content
          .flatMap((block) => (block.type === 'text' ? [block.text] : []))
          .join(''),
        content: fromBlocks(message.content),
        usage: {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
        },
      }
    },
  }
}

// The provider `aiConfig.provider` names. Without a key the Anthropic client
// still starts, and each call fails as `provider_error` (local runs without one).
export function configuredProvider(config: {
  provider: ClaudeClient['provider']
  region: string
  anthropicApiKey: string | undefined
}): AiProvider {
  return config.provider === 'anthropic'
    ? claudeProvider({ provider: 'anthropic', options: { apiKey: config.anthropicApiKey ?? null } })
    : claudeProvider({ provider: 'bedrock', options: { awsRegion: config.region } })
}
