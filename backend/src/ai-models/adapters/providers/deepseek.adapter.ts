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
    // DeepSeek 的稳定别名（例如 deepseek-chat）也可能指向默认开启推理的新版本。
    // 学生端只消费可展示正文，因此所有教学请求都关闭隐藏推理以缩短首字延迟。
    ;(req.body as Record<string, unknown>).thinking = { type: 'disabled' }
    return req
  }
}
