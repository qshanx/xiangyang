/**
 * GoogleAdapter（Gemini）
 * - 聊天兼容 OpenAI 格式（/v1beta/openai/chat/completions）
 * - 模型列表使用 query-param 鉴权（?key=xxx）
 */
import { BaseOpenAiCompatibleAdapter } from '../base/openai-compatible.adapter'
import type { AdapterRequest } from '../provider-adapter.interface'

export class GoogleAdapter extends BaseOpenAiCompatibleAdapter {
  readonly providerName = 'google'
  readonly displayName = 'Google Gemini'
  readonly defaultEndpoint = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
  readonly modelListEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models'

  supportsModelListFetch(): boolean {
    return true
  }

  buildModelListRequest(apiKey: string): AdapterRequest {
    // Google 使用 query-param 鉴权，不传 Authorization 头
    return {
      url: `${this.modelListEndpoint}?key=${apiKey}`,
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    }
  }

  parseModelListResponse(data: any): any[] {
    // Google 响应结构：{ models: [...] }
    const models = data?.models || []
    if (!Array.isArray(models)) return []
    return models
      .filter((m: any) => {
        const id = m.name || m.id || ''
        return !id.includes('legacy') && !id.includes('deprecated')
      })
      .map((m: any) => {
        const fullName = m.name || m.id || ''
        const code = fullName.includes('/') ? fullName.split('/').pop()! : fullName
        return { value: code, label: code }
      })
  }
}
