/**
 * BaseOpenAiCompatibleAdapter
 *
 * 为所有 OpenAI Chat Completions 兼容的 Provider 提供通用实现。
 * 子类只需配置 providerName / displayName / defaultEndpoint / modelListEndpoint 即可。
 */
import type { ProviderAdapter, AdapterRequest, ChatParams, ModelListItem, StreamChunk } from '../provider-adapter.interface'

export function isOpenAiGpt62Model(model: string): boolean {
  return /^gpt-6[.-]2-(sol|astra)$/.test(model)
}

export abstract class BaseOpenAiCompatibleAdapter implements ProviderAdapter {
  abstract readonly providerName: string
  abstract readonly displayName: string
  abstract readonly defaultEndpoint: string

  /** 模型列表接口地址，null 表示不支持远程拉取 */
  abstract readonly modelListEndpoint: string | null

  // ── 测试连接 ──

  buildTestConnectionRequest(apiKey: string, modelCode: string): AdapterRequest {
    const tokenParam: Record<string, number> = {}
    const isGpt62 = this.providerName === 'openai' && isOpenAiGpt62Model(modelCode)
    const usesNewParam = isGpt62 || /^(gpt-5|o[0-9])/.test(modelCode)
    const isKimiK2 = /^kimi-k2(?:\.|$)/.test(modelCode)
    const isKimiK3 = /^kimi-k3(?:\.|$)/.test(modelCode)
    const shouldDisableKimiThinking = /^kimi-k2\.(?:5|6)(?:$|-)/.test(modelCode)
    tokenParam[usesNewParam || isKimiK3 ? 'max_completion_tokens' : 'max_tokens'] = isGpt62 ? 512 : 50

    const extraParams: Record<string, any> = { ...tokenParam }
    if (!usesNewParam && !isKimiK3) extraParams.temperature = isKimiK2
      ? shouldDisableKimiThinking ? 0.6 : 1
      : 0.1
    if (shouldDisableKimiThinking) extraParams.thinking = { type: 'disabled' }
    if (isGpt62) extraParams.reasoning_effort = 'low'
    if (this.providerName === 'zhipu' && modelCode === 'glm-5.3-flash') extraParams.reasoning_effort = 'low'

    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: {
        model: modelCode,
        messages: [
          { role: 'system', content: '你是一个测试助手。请只回复：连接成功' },
          { role: 'user', content: '测试连接' },
        ],
        ...extraParams,
      },
    }
  }

  parseTestConnectionResponse(data: any): string {
    return data?.choices?.[0]?.message?.content || ''
  }

  // ── 模型列表 ──

  supportsModelListFetch(): boolean {
    return !!this.modelListEndpoint
  }

  getModelListEndpoint(): string | null {
    return this.modelListEndpoint
  }

  buildModelListRequest(apiKey: string): AdapterRequest {
    return {
      url: this.modelListEndpoint!,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    }
  }

  parseModelListResponse(data: any): ModelListItem[] {
    const models = data?.data || data?.models || []
    if (!Array.isArray(models)) return []

    return models
      .filter((m: any) => {
        const id = m.id || m.name || ''
        return !/(0301|0314|0613|legacy)/.test(id)
      })
      .map((m: any) => {
        const id = m.id || m.name || ''
        const code = id.includes('/') ? id.split('/').pop()! : id
        return { value: code, label: code }
      })
  }

  // ── 聊天补全（非流式） ──

  buildChatRequest(apiKey: string, params: ChatParams): AdapterRequest {
    const tokenParam: Record<string, number> = {}
    const usesNewParam = /^(gpt-5|o[0-9])/.test(params.model)
      || (this.providerName === 'openai' && isOpenAiGpt62Model(params.model))
    const isKimiK2 = /^kimi-k2(?:\.|$)/.test(params.model)
    const isKimiK3 = /^kimi-k3(?:\.|$)/.test(params.model)
    const shouldDisableKimiThinking = /^kimi-k2\.(?:5|6)(?:$|-)/.test(params.model)
    tokenParam[usesNewParam || isKimiK3 ? 'max_completion_tokens' : 'max_tokens'] = params.maxTokens

    const body: Record<string, any> = {
      model: params.model,
      messages: params.messages,
      ...tokenParam,
    }
    if (!usesNewParam && !isKimiK3) {
      body.temperature = isKimiK2
        ? shouldDisableKimiThinking ? 0.6 : 1
        : params.temperature
      body.top_p = isKimiK2 ? 0.95 : params.topP
    }
    if (isKimiK3 || (this.providerName === 'zhipu' && params.model === 'glm-5.3-flash')) body.reasoning_effort = 'low'
    if (shouldDisableKimiThinking) body.thinking = { type: 'disabled' }

    return {
      url: params.stream && this.supportsStreaming()
        ? this.defaultEndpoint
        : this.defaultEndpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body,
    }
  }

  parseChatResponse(data: any): string {
    return data?.choices?.[0]?.message?.content || '（模型返回为空）'
  }

  // ── 流式聊天 ──

  supportsStreaming(): boolean {
    return true
  }

  buildStreamRequest(apiKey: string, params: ChatParams): AdapterRequest {
    const req = this.buildChatRequest(apiKey, { ...params, stream: true })
    ;(req.body as any).stream = true
    return req
  }

  parseStreamLine(line: string): StreamChunk | null {
    if (!line || !line.startsWith('data: ')) return null
    const payload = line.slice(6).trim()
    if (payload === '[DONE]') return { content: undefined, done: true }

    try {
      const json = JSON.parse(payload)
      const delta = json?.choices?.[0]?.delta
      if (delta?.content) {
        return { content: delta.content, done: false }
      }
      if (json?.choices?.[0]?.finish_reason === 'stop') {
        return { content: undefined, done: true }
      }
      return null
    } catch {
      return null
    }
  }
}
