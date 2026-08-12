/**
 * OpenRouterAdapter
 * - 完全 OpenAI 兼容格式
 */
import { BaseOpenAiCompatibleAdapter } from '../base/openai-compatible.adapter'

export class OpenRouterAdapter extends BaseOpenAiCompatibleAdapter {
  readonly providerName = 'openrouter'
  readonly displayName = 'OpenRouter'
  readonly defaultEndpoint = 'https://openrouter.ai/api/v1/chat/completions'
  readonly modelListEndpoint = 'https://openrouter.ai/api/v1/models'
}
