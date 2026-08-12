/**
 * OllamaAdapter
 * - 本地部署，无鉴权
 * - 使用 /api/tags 获取模型列表
 * - 使用 /api/chat 进行聊天
 */
import type { ProviderAdapter, AdapterRequest, ChatParams, ModelListItem, StreamChunk } from '../provider-adapter.interface'

export class OllamaAdapter implements ProviderAdapter {
  readonly providerName = 'ollama'
  readonly displayName = 'Ollama / 本地模型'
  readonly defaultEndpoint = 'http://localhost:11434/api/chat'

  // ── 测试连接 ──

  buildTestConnectionRequest(_apiKey: string, modelCode: string): AdapterRequest {
    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: {
        model: modelCode,
        messages: [
          { role: 'system', content: '你是一个测试助手。请只回复：连接成功' },
          { role: 'user', content: '测试连接' },
        ],
        stream: false,
      },
    }
  }

  parseTestConnectionResponse(data: any): string {
    return data?.message?.content || ''
  }

  // ── 模型列表 ──

  supportsModelListFetch(): boolean {
    return true
  }

  getModelListEndpoint(): string | null {
    return 'http://localhost:11434/api/tags'
  }

  buildModelListRequest(_apiKey: string): AdapterRequest {
    return {
      url: 'http://localhost:11434/api/tags',
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    }
  }

  parseModelListResponse(data: any): ModelListItem[] {
    const models = data?.models || []
    if (!Array.isArray(models)) return []
    return models.map((m: any) => ({
      value: m.name || m.model || '',
      label: m.name || m.model || '',
    }))
  }

  // ── 聊天补全（非流式） ──

  buildChatRequest(_apiKey: string, params: ChatParams): AdapterRequest {
    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: {
        model: params.model,
        messages: params.messages,
        stream: false,
        think: false,
        options: {
          temperature: params.temperature,
          ...(params.temperature === 0 ? { seed: 42 } : {}),
          num_predict: params.maxTokens,
        },
      },
    }
  }

  parseChatResponse(data: any): string {
    return data?.message?.content || '（模型返回为空）'
  }

  // ── 流式聊天 ──

  supportsStreaming(): boolean {
    return true
  }

  buildStreamRequest(_apiKey: string, params: ChatParams): AdapterRequest {
    const body: Record<string, any> = {
      model: params.model,
      messages: params.messages,
      stream: true,
    }
    if (params.temperature) body.options = { temperature: params.temperature }
    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    }
  }

  parseStreamLine(line: string): StreamChunk | null {
    if (!line) return null
    try {
      const json = JSON.parse(line)
      if (json.done) return { content: undefined, done: true }
      if (json.message?.content) {
        return { content: json.message.content, done: false }
      }
      return null
    } catch {
      return null
    }
  }
}
