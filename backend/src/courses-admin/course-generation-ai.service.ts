import { Inject, Injectable, Optional } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { decrypt } from '../common/crypto.util'
import { proxyFetch, type ProxyFetchOptions } from '../common/proxy-fetch'
import { AdapterRegistry } from '../ai-models/adapters/adapter-registry'
import {
  CHAT_COMPLETION_PORT,
  type ChatCompletionPort,
} from '../learning-core/ports/chat-completion.port'
import {
  ChatGatewayRouting,
  COURSES_ADMIN_CHAT_GATEWAY_ROUTING,
} from '../learning-core/adapters/ai-gateway/chat-gateway-routing'

export type CourseGenerationAiRequest = {
  systemPrompt: string
  userPrompt: string
  preferredModelId?: number | null
  maxTokens: number
  temperature: number
  timeoutMs: number
}

export type CourseGenerationAiResult = {
  content: string
  modelName: string
  transport: 'gateway' | 'compatibility'
}

type Fetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

const COURSE_GENERATION_FETCHER = Symbol('COURSE_GENERATION_FETCHER')

/**
 * Course generation's private AI boundary.
 *
 * Business workflows only provide prompts and a preferred model. Gateway is the
 * production-facing route; the Provider Adapter path is retained temporarily
 * for models that have not yet been assigned a Gateway alias.
 */
@Injectable()
export class CourseGenerationAiService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly adapterRegistry: AdapterRegistry,
    @Inject(CHAT_COMPLETION_PORT) private readonly chatCompletion: ChatCompletionPort,
    @Inject(COURSES_ADMIN_CHAT_GATEWAY_ROUTING) private readonly gatewayRouting: ChatGatewayRouting,
    @Optional() @Inject(COURSE_GENERATION_FETCHER) private readonly fetcher: Fetcher = proxyFetch,
  ) {}

  async completeJson(request: CourseGenerationAiRequest): Promise<CourseGenerationAiResult> {
    const models = await this.prisma.aiModel.findMany({
      where: { isActive: 1 },
      orderBy: { sortOrder: 'asc' },
    })
    this.prioritize(models, request.preferredModelId)
    if (models.length === 0) throw new Error('无可用 AI 模型')

    let lastError = ''
    for (const model of models) {
      try {
        const alias = this.gatewayRouting.resolve({
          provider: model.provider,
          modelCode: model.modelCode,
        })
        if (alias) {
          const result = await this.chatCompletion.complete({
            modelAlias: alias,
            messages: [
              { role: 'system', content: request.systemPrompt },
              { role: 'user', content: request.userPrompt },
            ],
            maxTokens: request.maxTokens,
            temperature: request.temperature,
            topP: 1,
          })
          if (!result.content.trim()) throw new Error('空响应')
          return { content: result.content, modelName: model.name, transport: 'gateway' }
        }

        const content = await this.completeWithCompatibilityAdapter(model, request)
        return { content, modelName: model.name, transport: 'compatibility' }
      } catch (error: any) {
        lastError = error?.message || String(error)
      }
    }
    throw new Error(lastError || '全部模型调用失败')
  }

  private prioritize(models: any[], preferredModelId?: number | null) {
    if (!preferredModelId) return
    const index = models.findIndex(model => model.id === preferredModelId)
    if (index > 0) models.unshift(models.splice(index, 1)[0])
  }

  private async completeWithCompatibilityAdapter(model: any, request: CourseGenerationAiRequest): Promise<string> {
    const apiKey = decrypt(model.encryptedApiKey)
    if (!apiKey || apiKey.length < 10 || apiKey.includes('placeholder')) {
      throw new Error(`${model.name} 无有效 Key`)
    }

    const adapter = this.adapterRegistry.get(model.provider)
    const adapterRequest = adapter.buildChatRequest(apiKey, {
      model: model.modelCode,
      messages: [
        { role: 'system', content: request.systemPrompt },
        { role: 'user', content: request.userPrompt },
      ],
      system: request.systemPrompt,
      maxTokens: request.maxTokens,
      temperature: request.temperature,
      topP: 1,
    })
    const response = await this.fetcher(
      String(model.apiEndpoint || adapterRequest.url).replace(/\/+$/, ''),
      {
        method: adapterRequest.method,
        headers: adapterRequest.headers,
        body: adapterRequest.body ? JSON.stringify(adapterRequest.body) : undefined,
        timeout: request.timeoutMs || adapterRequest.timeout || 60000,
      },
    )
    if (!response.ok) throw new Error(`${model.name} HTTP ${response.status}`)

    const content = adapter.parseChatResponse(await response.json())
    if (!content || !content.trim() || content === '（模型返回为空）') {
      throw new Error(`${model.name} 空响应`)
    }
    return content
  }
}
