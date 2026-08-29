import {
  LearningCoreError,
  type TeachbackEvaluation,
} from '../../public/v1'
import type { ChatCompletionPort } from '../../ports/chat-completion.port'
import { ChatGatewayRouting } from '../ai-gateway/chat-gateway-routing'
import type { TeachbackEvaluator } from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type EvaluationStore = {
  aiModel: {
    findFirst(args: unknown): Promise<{
      id: number
      provider: string
      modelCode: string
    } | null>
  }
  question: {
    findMany(args: unknown): Promise<Array<{
      id: number
      title: string
      correctAnswer: string
      analysis?: string | null
    }>>
  }
  knowledgePoint: {
    findMany(args: unknown): Promise<Array<{
      id: number
      name: string
      description?: string | null
    }>>
  }
}

type EvaluationLlm = {
  answerWithModel(
    question: string,
    chunks: unknown[],
    modelId: number,
    options?: unknown,
  ): Promise<{ content: string }>
}

const EVALUATOR_INSTRUCTION = `你是向阳学力的费曼学习评估器。只评价学生是否真正理解，不评价文采、字数、口语流畅度或表达风格。
必须只输出一个 JSON 对象，字段固定为：conceptCorrect、evidenceUsed、logicalSteps、followUpHandled、feedback、followUpQuestion。
前四项必须是 boolean。feedback 要简短、具体、面向学生。若仍需追问，followUpQuestion 给出一个最关键的问题；否则省略该字段。`

export class LlmTeachbackEvaluator implements TeachbackEvaluator {
  constructor(
    private readonly store: EvaluationStore,
    private readonly llm: EvaluationLlm,
    private readonly chatCompletion: ChatCompletionPort,
    private readonly gatewayRouting: ChatGatewayRouting,
  ) {}

  async evaluate(request: Parameters<TeachbackEvaluator['evaluate']>[0]): Promise<TeachbackEvaluation> {
    const lessonId = requireCanonicalNumericLearningRef(request.unitRef, 'lesson')
    const questionIds = request.questionRefs.map(ref => (
      requireCanonicalNumericLearningRef(ref, 'question')
    ))
    const knowledgePointIds = request.knowledgePointRefs.map(ref => (
      requireCanonicalNumericLearningRef(ref, 'knowledge-point')
    ))
    const trustedQuestions = request.trustedQuestionSnapshot?.map(question => ({
      id: requireCanonicalNumericLearningRef(question.questionRef, 'question'),
      title: question.stem,
      correctAnswer: question.correctAnswer,
      analysis: question.analysis,
    }))
    const [model, questions, knowledgePoints] = await Promise.all([
      this.findModel(request.modelRef),
      trustedQuestions
        ? Promise.resolve(trustedQuestions)
        : this.store.question.findMany({
            where: { id: { in: questionIds }, chapterId: lessonId, status: 1 },
            select: { id: true, title: true, correctAnswer: true, analysis: true },
          }),
      this.store.knowledgePoint.findMany({
        where: { id: { in: knowledgePointIds }, chapterId: lessonId },
        select: { id: true, name: true, description: true },
      }),
    ])
    if (!model) {
      throw new LearningCoreError('dependency_unavailable', '当前没有可用于费曼评估的 AI 模型')
    }

    try {
      const prompt = this.buildPrompt(request, questions, knowledgePoints)
      const completion = this.gatewayRouting.enabled
        ? await this.completeThroughGateway(model, prompt)
        : await this.llm.answerWithModel(
            prompt,
            [],
            model.id,
            {
              instructionNames: ['费曼学习评估'],
              instructionPrompts: [EVALUATOR_INSTRUCTION],
              responseMode: 'teaching',
            },
          )
      return this.parseEvaluation(completion.content)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '费曼评估服务暂不可用')
    }
  }

  private async completeThroughGateway(
    model: { provider: string; modelCode: string },
    prompt: string,
  ): Promise<{ content: string }> {
    const alias = this.gatewayRouting.resolve(model)
    if (!alias) {
      throw new LearningCoreError('dependency_unavailable', '当前没有可用于费曼评估的 AI 网关模型')
    }
    return this.chatCompletion.complete({
      modelAlias: alias,
      messages: [
        { role: 'system', content: EVALUATOR_INSTRUCTION },
        { role: 'user', content: prompt },
      ],
      maxTokens: 1024,
      temperature: 0,
      topP: 1,
    })
  }

  private findModel(modelRef?: string) {
    const requestedId = modelRef
      ? requireCanonicalNumericLearningRef(modelRef, 'model')
      : undefined
    return this.store.aiModel.findFirst({
      where: {
        ...(requestedId ? { id: requestedId } : {}),
        isActive: 1,
        allowStudentSelect: 1,
      },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, provider: true, modelCode: true },
    })
  }

  private buildPrompt(
    request: Parameters<TeachbackEvaluator['evaluate']>[0],
    questions: Awaited<ReturnType<EvaluationStore['question']['findMany']>>,
    knowledgePoints: Awaited<ReturnType<EvaluationStore['knowledgePoint']['findMany']>>,
  ): string {
    const knowledgeText = knowledgePoints.length
      ? knowledgePoints.map(point => `- ${point.name}${point.description ? `：${point.description}` : ''}`).join('\n')
      : '- 未配置知识点说明，请以题目与标准答案为准'
    const questionText = questions.length
      ? questions.map(question => [
          `- 题目：${question.title}`,
          `  标准答案：${question.correctAnswer}`,
          ...(question.analysis ? [`  解析：${question.analysis}`] : []),
        ].join('\n')).join('\n')
      : '- 未取得题目详情'

    return `${EVALUATOR_INSTRUCTION}

【评价口径】只评价概念、依据、逻辑和追问，不评价文采与表达风格。

【本轮知识点】
${knowledgeText}

【本轮微测依据】
${questionText}

【学生第一次阐述】
${request.explanation}

【追问】
${request.followUpQuestion || '无'}

【学生对追问的回答】
${request.followUpAnswer || '无'}

请按固定 JSON 结构给出判断。`
  }

  private parseEvaluation(content: string): TeachbackEvaluation {
    const match = content.match(/\{[\s\S]*\}/)
    if (!match) {
      throw new LearningCoreError('dependency_unavailable', 'AI 未返回有效的费曼评估结果')
    }
    let parsed: any
    try {
      parsed = JSON.parse(match[0])
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'AI 未返回有效的费曼评估结果')
    }
    const booleanFields = ['conceptCorrect', 'evidenceUsed', 'logicalSteps', 'followUpHandled'] as const
    const hasValidFollowUpQuestion = typeof parsed.followUpQuestion === 'string'
      && Boolean(parsed.followUpQuestion.trim())
    if (booleanFields.some(field => typeof parsed[field] !== 'boolean')
      || typeof parsed.feedback !== 'string'
      || !parsed.feedback.trim()
      || (parsed.followUpQuestion !== undefined && !hasValidFollowUpQuestion)
      || (!parsed.followUpHandled && !hasValidFollowUpQuestion)) {
      throw new LearningCoreError('dependency_unavailable', 'AI 费曼评估结果字段不完整')
    }
    return {
      conceptCorrect: parsed.conceptCorrect,
      evidenceUsed: parsed.evidenceUsed,
      logicalSteps: parsed.logicalSteps,
      followUpHandled: parsed.followUpHandled,
      feedback: parsed.feedback.trim(),
      ...(hasValidFollowUpQuestion
        ? { followUpQuestion: parsed.followUpQuestion.trim() }
        : {}),
    }
  }

}
