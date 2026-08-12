/**
 * AdapterRegistry
 *
 * 所有 Provider Adapter 的注册中心。
 * 作为 NestJS 全局单例使用，任何模块均可注入。
 *
 * 职责：
 * 1. 管理所有 adapter 实例
 * 2. 提供 provider 列表（给前端和管理界面）
 * 3. 提供默认端点地图（给前端自动填充）
 * 4. 处理别名兼容（如 claude → anthropic）
 */
import { Injectable, Logger } from '@nestjs/common'
import type { ProviderAdapter } from './provider-adapter.interface'
import { OpenAiAdapter } from './providers/openai.adapter'
import { DeepSeekAdapter } from './providers/deepseek.adapter'
import { AnthropicAdapter } from './providers/anthropic.adapter'
import { AlibabaAdapter } from './providers/alibaba.adapter'
import { GoogleAdapter } from './providers/google.adapter'
import { OllamaAdapter } from './providers/ollama.adapter'
import { OpenRouterAdapter } from './providers/openrouter.adapter'
import { CustomAdapter } from './providers/custom.adapter'
import { GenericOpenAiCompatibleAdapter } from './providers/generic-openai-compatible.adapter'

@Injectable()
export class AdapterRegistry {
  private readonly logger = new Logger(AdapterRegistry.name)
  private readonly adapters = new Map<string, ProviderAdapter>()

  /** 旧 provider 名 → 新 provider 名 */
  private readonly aliases: Record<string, string> = {
    claude: 'anthropic',
  }

  constructor() {
    this.register(new OpenAiAdapter())
    this.register(new DeepSeekAdapter())
    this.register(new AnthropicAdapter())
    this.register(new AlibabaAdapter())
    this.register(new GoogleAdapter())
    this.register(new OllamaAdapter())
    this.register(new OpenRouterAdapter())
    this.register(new CustomAdapter())

    // Generic OpenAI-compatible providers
    this.register(new GenericOpenAiCompatibleAdapter(
      'bytedance', '豆包 / 火山方舟',
      'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
      'https://ark.cn-beijing.volces.com/api/v3/models',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'moonshot', 'Kimi / Moonshot',
      'https://api.moonshot.cn/v1/chat/completions',
      'https://api.moonshot.cn/v1/models',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'zhipu', '智谱清言 / GLM',
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      'https://open.bigmodel.cn/api/paas/v4/models',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'minimax', 'MiniMax',
      'https://api.minimax.chat/v1/chat/completions',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'baichuan', '百川智能',
      'https://api.baichuan-ai.com/v1/chat/completions',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'yi', '零一万物',
      'https://api.lingyiwanwu.com/v1/chat/completions',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'hunyuan', '腾讯混元',
      'https://api.hunyuan.cloud.tencent.com/v1/chat/completions',
    ))
    this.register(new GenericOpenAiCompatibleAdapter(
      'baidu', '百度文心',
      'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat',
    ))

    this.logger.log(`AdapterRegistry initialized: ${this.adapters.size} adapters`)
  }

  register(adapter: ProviderAdapter): void {
    this.adapters.set(adapter.providerName, adapter)
  }

  /**
   * 获取指定 provider 的 adapter
   * 支持别名（claude → anthropic）
   * 未注册的 provider 返回默认 OpenAI 兼容 adapter
   */
  get(providerName: string): ProviderAdapter {
    const resolved = this.aliases[providerName] || providerName
    const adapter = this.adapters.get(resolved)
    if (adapter) return adapter

    // 未注册的 provider：返回泛用 OpenAI 兼容 adapter（允许用户自行配置）
    this.logger.warn(`No adapter registered for "${providerName}", using fallback`)
    return new GenericOpenAiCompatibleAdapter(
      providerName,
      providerName,
      'https://api.deepseek.com/v1/chat/completions',
    )
  }

  /** 获取全部 adapter */
  getAll(): ProviderAdapter[] {
    return [...this.adapters.values()]
  }

  /** 返回前端需要的 provider 列表 */
  getProviderList(): Array<{ value: string; label: string }> {
    return this.getAll().map(a => ({ value: a.providerName, label: a.displayName }))
  }

  /** 返回前端需要的端点地图（用于自动填充 API 地址） */
  getProviderEndpoints(): Record<string, string> {
    const map: Record<string, string> = {}
    for (const a of this.getAll()) {
      if (a.defaultEndpoint) {
        map[a.providerName] = this.toBaseUrl(a.defaultEndpoint)
      }
    }
    return map
  }

  /** 从完整地址提取 Base URL（去掉 /v1/xxx/yyy 部分） */
  private toBaseUrl(fullUrl: string): string {
    try {
      const url = new URL(fullUrl)
      const segments = url.pathname.split('/').filter(Boolean)
      // 找第一个 v1/v2/v3/v1beta 版本号段
      let cutIndex = segments.length
      for (let i = 0; i < segments.length; i++) {
        if (/^v\d/.test(segments[i]) || segments[i] === 'api') {
          cutIndex = i + 1
          break
        }
      }
      return url.origin + '/' + segments.slice(0, cutIndex).join('/')
    } catch {
      return fullUrl
    }
  }
}
