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
    return req
  }
}
