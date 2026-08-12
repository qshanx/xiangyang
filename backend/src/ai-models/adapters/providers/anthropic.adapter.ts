/**
 * AnthropicAdapter
 * - 非 OpenAI 兼容（x-api-key 鉴权，/v1/messages 端点）
 * - 不同请求/响应/流式格式
 */
import type { ProviderAdapter, AdapterRequest, ChatParams, ModelListItem, StreamChunk } from '../provider-adapter.interface'

export class AnthropicAdapter implements ProviderAdapter {
  readonly providerName = 'anthropic'
  readonly displayName = 'Anthropic Claude'
  readonly defaultEndpoint = 'https://api.anthropic.com/v1/messages'

  // ── 测试连接 ──

  buildTestConnectionRequest(apiKey: string, modelCode: string): AdapterRequest {
    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: modelCode,
        max_tokens: 50,
        messages: [{ role: 'user', content: '请只回复：连接成功' }],
      },
    }
  }

  parseTestConnectionResponse(data: any): string {
    return data?.content?.[0]?.text || ''
  }

  // ── 模型列表（不支持远程拉取） ──

  supportsModelListFetch(): boolean {
    return false
  }

  getModelListEndpoint(): string | null {
    return null
  }

  buildModelListRequest(_apiKey: string): AdapterRequest {
    throw new Error('Anthropic does not support remote model list fetching')
  }

  parseModelListResponse(_data: any): ModelListItem[] {
    return []
  }

  // ── 聊天补全（非流式） ──

  buildChatRequest(apiKey: string, params: ChatParams): AdapterRequest {
    const claudeMessages = params.messages.filter(m => m.role !== 'system')
    const body: Record<string, any> = {
      model: params.model,
      max_tokens: params.maxTokens,
      messages: claudeMessages,
      temperature: params.temperature,
    }
    if (params.system) body.system = params.system

    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body,
    }
  }

  parseChatResponse(data: any): string {
    return data?.content?.[0]?.text || '（模型返回为空）'
  }

  // ── 流式聊天 ──

  supportsStreaming(): boolean {
    return true
  }

  buildStreamRequest(apiKey: string, params: ChatParams): AdapterRequest {
    const req = this.buildChatRequest(apiKey, params)
    ;(req.body as any).stream = true
    return req
  }

  parseStreamLine(line: string): StreamChunk | null {
    if (!line) return null
    // Anthropic SSE: event + data 两行一组
    if (line.startsWith('event: ')) return null
    if (!line.startsWith('data: ')) return null
    try {
      const json = JSON.parse(line.slice(6))
      if (json.type === 'content_block_delta' && json.delta?.text) {
        return { content: json.delta.text, done: false }
      }
      if (json.type === 'message_stop') {
        return { content: undefined, done: true }
      }
      return null
    } catch {
      return null
    }
  }
}
