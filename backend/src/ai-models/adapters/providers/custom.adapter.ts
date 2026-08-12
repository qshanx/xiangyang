/**
 * CustomAdapter
 * - 用户自行配置全部参数
 * - 不提供内置端点、模型列表、测试连接
 */
import type { ProviderAdapter, AdapterRequest, ChatParams, ModelListItem, StreamChunk } from '../provider-adapter.interface'

export class CustomAdapter implements ProviderAdapter {
  readonly providerName = 'custom'
  readonly displayName = '自定义'
  readonly defaultEndpoint = ''

  buildTestConnectionRequest(_apiKey: string, _modelCode: string): AdapterRequest {
    throw new Error('自定义类型不支持自动测试连接')
  }

  parseTestConnectionResponse(_data: any): string {
    return ''
  }

  supportsModelListFetch(): boolean {
    return false
  }

  getModelListEndpoint(): string | null {
    return null
  }

  buildModelListRequest(_apiKey: string): AdapterRequest {
    throw new Error('自定义类型不支持远程模型列表')
  }

  parseModelListResponse(_data: any): ModelListItem[] {
    return []
  }

  buildChatRequest(_apiKey: string, _params: ChatParams): AdapterRequest {
    throw new Error('自定义类型不支持自动聊天请求')
  }

  parseChatResponse(_data: any): string {
    return ''
  }

  supportsStreaming(): boolean {
    return false
  }

  buildStreamRequest(_apiKey: string, _params: ChatParams): AdapterRequest {
    throw new Error('自定义类型不支持流式请求')
  }

  parseStreamLine(_line: string): StreamChunk | null {
    return null
  }
}
