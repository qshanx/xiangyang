/**
 * AlibabaAdapter（通义千问 / 阿里云 DashScope）
 * - 非 OpenAI 兼容（input/parameters 包裹）
 * - 模型列表兼容 OpenAI 格式（compatible-mode 端点）
 */
import type { AdapterRequest, ChatParams, ModelListItem } from '../provider-adapter.interface'
import { BaseOpenAiCompatibleAdapter } from '../base/openai-compatible.adapter'

export class AlibabaAdapter extends BaseOpenAiCompatibleAdapter {
  readonly providerName = 'alibaba'
  readonly displayName = '通义千问 / 阿里云'
  readonly defaultEndpoint = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation'
  readonly modelListEndpoint = 'https://dashscope.aliyuncs.com/compatible-mode/v1/models'

  // ── 测试连接（阿里云独特格式） ──

  buildTestConnectionRequest(apiKey: string, modelCode: string): AdapterRequest {
    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: {
        model: modelCode,
        input: { messages: [{ role: 'user', content: '请只回复：连接成功' }] },
        parameters: { max_tokens: 50, temperature: 0.1, result_format: 'message' },
      },
    }
  }

  parseTestConnectionResponse(data: any): string {
    return data?.output?.choices?.[0]?.message?.content || data?.output?.text || ''
  }

  // ── 聊天补全（阿里云独特格式） ──

  buildChatRequest(apiKey: string, params: ChatParams): AdapterRequest {
    return {
      url: this.defaultEndpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: {
        model: params.model,
        input: { messages: params.messages },
        parameters: {
          max_tokens: params.maxTokens,
          temperature: params.temperature,
          result_format: 'message',
        },
      },
    }
  }

  parseChatResponse(data: any): string {
    return data?.output?.choices?.[0]?.message?.content || data?.output?.text || '（模型返回为空）'
  }

  // ── 流式 ──

  supportsStreaming(): boolean {
    return false // 暂不支持
  }

  buildStreamRequest(_apiKey: string, _params: ChatParams): AdapterRequest {
    throw new Error('Alibaba streaming not yet implemented')
  }

  parseStreamLine(_line: string): null {
    return null
  }
}
