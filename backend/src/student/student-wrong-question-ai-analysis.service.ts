import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { AdapterRegistry } from '../ai-models/adapters/adapter-registry'
import { decrypt } from '../common/crypto.util'
import { proxyFetch, type ProxyFetchOptions } from '../common/proxy-fetch'
import {
  ChatGatewayRouting,
  STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING,
} from '../learning-core/adapters/ai-gateway/chat-gateway-routing'
import {
  CHAT_COMPLETION_PORT,
  type ChatCompletionPort,
} from '../learning-core/ports/chat-completion.port'

type Fetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

const STUDENT_WRONG_QUESTION_ANALYSIS_FETCHER = Symbol('STUDENT_WRONG_QUESTION_ANALYSIS_FETCHER')

class WrongQuestionAnalysisUnavailableError extends Error {}

type WrongQuestionAnalysisInput = {
  questionType?: string
  questionTitle?: string
  options?: Array<{ label?: string; content?: string }>
  userAnswer?: string
  correctAnswer?: string
  analysis?: string
}

/**
 * Owns the entire wrong-question AI analysis workflow behind one operation.
 * The controller and StudentService neither build provider requests nor handle
 * model credentials; a configured alias uses the Chat Gateway first.
 */
@Injectable()
export class StudentWrongQuestionAiAnalysisService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly adapterRegistry: AdapterRegistry,
    @Inject(CHAT_COMPLETION_PORT) private readonly chatCompletion: ChatCompletionPort,
    @Inject(STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING)
    private readonly gatewayRouting: ChatGatewayRouting,
    @Optional() @Inject(STUDENT_WRONG_QUESTION_ANALYSIS_FETCHER) private readonly fetcher: Fetcher = proxyFetch,
  ) {}

  async analyze(wrongQuestionId: number, userId: number, input: WrongQuestionAnalysisInput) {
    const wrongQuestion = await this.prisma.wrongQuestion.findFirst({
      where: { id: wrongQuestionId, userId },
      select: { id: true },
    })
    if (!wrongQuestion) throw new NotFoundException('错题记录不存在')

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
    const model = await this.prisma.aiModel.findFirst({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
    if (!model) return { analysis: 'AI 分析暂时不可用（无可用模型）' }

    const prompt = this.buildPrompt(user?.name || '同学', input)
    try {
      const alias = this.gatewayRouting.resolve({ provider: model.provider, modelCode: model.modelCode })
      const content = alias
        ? (await this.chatCompletion.complete({
          modelAlias: alias,
          messages: [{ role: 'user', content: prompt }],
          maxTokens: 2048,
          temperature: 0.7,
          topP: 1,
        })).content
        : await this.completeWithCompatibilityAdapter(model, prompt)
      return { analysis: content.trim() || 'AI 分析生成失败' }
    } catch (error: any) {
      if (error instanceof WrongQuestionAnalysisUnavailableError) {
        return { analysis: error.message }
      }
      return { analysis: `AI 分析暂时不可用：${error?.message || String(error)}` }
    }
  }

  private buildPrompt(studentName: string, input: WrongQuestionAnalysisInput): string {
    const typeLabels: Record<string, string> = {
      choice: '选择题', multiple_choice: '多选题', true_false: '判断题', fill: '填空题', essay: '简答题', short_answer: '简答题',
    }
    const questionType = typeLabels[input.questionType || ''] || input.questionType || '题目'
    const lines = [
      `你是一个耐心的初中学科老师。请为${studentName}同学做这道${questionType}的个性化错题分析。`,
      '',
      `【题目】${input.questionTitle || ''}`,
    ]
    if (Array.isArray(input.options) && input.options.length > 0) {
      lines.push('【选项】', ...input.options.map(option => `${option.label || ''}. ${option.content || ''}`))
    }
    lines.push(
      `【学生答案】${input.userAnswer || '未作答'}`,
      `【正确答案】${input.correctAnswer || ''}`,
    )
    if (input.analysis) lines.push(`【标准解析】${input.analysis}`)
    lines.push(
      '',
      '请按以下格式输出分析：',
      '1. 【错因分析】指出学生的答案错在哪里，为什么错。',
      '2. 【正确思路】讲解这道题应该怎么思考，正确解法是什么。',
      '3. 【知识联结】跟本错题相关的知识点是什么，帮助学生巩固。',
      '4. 【避坑指南】这类题容易在什么地方出错，以后怎么避免。',
      '',
      '语气亲切、有针对性，就像一对一辅导一样。300-500字。',
    )
    return lines.join('\n')
  }

  private async completeWithCompatibilityAdapter(model: any, prompt: string): Promise<string> {
    const apiKey = decrypt(model.encryptedApiKey)
    if (!apiKey || apiKey.length < 10 || apiKey.includes('placeholder')) {
      throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型未配置）')
    }
    const adapter = this.adapterRegistry.get(model.provider)
    const request = adapter.buildChatRequest(apiKey, {
      model: model.modelCode,
      messages: [{ role: 'user', content: prompt }],
      maxTokens: 2048,
      temperature: 0.7,
      topP: 1,
    })
    const response = await this.fetcher(String(model.apiEndpoint || request.url).replace(/\/+$/, ''), {
      method: request.method,
      headers: request.headers,
      body: request.body ? JSON.stringify(request.body) : undefined,
      timeout: request.timeout || 45000,
    })
    if (!response.ok) throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（API错误）')
    const content = adapter.parseChatResponse(await response.json())
    if (!content || !content.trim() || content === '（模型返回为空）') throw new Error('AI 分析生成失败')
    return content
  }
}
