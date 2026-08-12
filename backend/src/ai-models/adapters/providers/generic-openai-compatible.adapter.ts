/**
 * GenericOpenAiCompatibleAdapter
 *
 * 为纯 OpenAI 兼容格式的 Provider 提供工厂实例化。
 * 无需单独文件，只需在 AdapterRegistry 中 new 一个即可。
 */
import { BaseOpenAiCompatibleAdapter } from '../base/openai-compatible.adapter'

export class GenericOpenAiCompatibleAdapter extends BaseOpenAiCompatibleAdapter {
  readonly providerName: string
  readonly displayName: string
  readonly defaultEndpoint: string
  readonly modelListEndpoint: string | null

  constructor(
    providerName: string,
    displayName: string,
    defaultEndpoint: string,
    modelListEndpoint: string | null = null,
  ) {
    super()
    this.providerName = providerName
    this.displayName = displayName
    this.defaultEndpoint = defaultEndpoint
    this.modelListEndpoint = modelListEndpoint
  }
}
