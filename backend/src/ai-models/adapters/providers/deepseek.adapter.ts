/**
 * DeepSeekAdapter
 * - 标准 OpenAI 兼容格式
 * - 45 秒超时（DeepSeek 响应较慢）
 */
import { BaseOpenAiCompatibleAdapter } from '../base/openai-compatible.adapter'
import type { AdapterRequest, ChatParams } from '../provider-adapter.interface'

export class DeepSeekAdapter extends BaseOpenAiCompatibleAdapter {
  readonly providerName = 'deepseek'
  readonly displayName = 'DeepSeek'
  readonly defaultEndpoint = 'https://api.deepseek.com/v1/chat/completions'
  readonly modelListEndpoint = 'https://api.deepseek.com/v1/models'

  buildTestConnectionRequest(apiKey: string, modelCode: string): AdapterRequest {
    return {
      ...super.buildTestConnectionRequest(apiKey, modelCode),
      timeout: 45000,
    }
  }

  buildChatRequest(apiKey: string, params: ChatParams): AdapterRequest {
    const req = super.buildChatRequest(apiKey, params)
    req.timeout = 45000
    // V4 默认先输出 reasoning_content；学生端只消费可展示正文，关闭推理避免长时间空流。
    if (/^deepseek-v4-/.test(params.model)) {
      ;(req.body as Record<string, unknown>).thinking = { type: 'disabled' }
    }
    return req
  }
}
