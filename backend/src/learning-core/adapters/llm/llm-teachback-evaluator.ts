import {
  LearningCoreError,
  type TeachbackEvaluation,
} from '../../public/v1'
import type { TeachbackEvaluator } from '../../implementation/ports'

type EvaluationStore = {
  aiModel: {
    findFirst(args: unknown): Promise<{ id: number } | null>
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
  ) {}

  async evaluate(request: Parameters<TeachbackEvaluator['evaluate']>[0]): Promise<TeachbackEvaluation> {
    const lessonId = this.readNumericRef(request.unitRef, 'lesson')
    const questionIds = request.questionRefs.map(ref => this.readNumericRef(ref, 'question'))
    const knowledgePointIds = request.knowledgePointRefs.map(ref => (
      this.readNumericRef(ref, 'knowledge-point')
    ))
    const [model, questions, knowledgePoints] = await Promise.all([
      this.findModel(request.modelRef),
      this.store.question.findMany({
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

    const completion = await this.llm.answerWithModel(
      this.buildPrompt(request, questions, knowledgePoints),
      [],
      model.id,
      {
        instructionNames: ['费曼学习评估'],
        instructionPrompts: [EVALUATOR_INSTRUCTION],
        responseMode: 'teaching',
      },
    )
    return this.parseEvaluation(completion.content)
  }

  private findModel(modelRef?: string) {
    const requestedId = modelRef ? this.readNumericRef(modelRef, 'model') : undefined
    return this.store.aiModel.findFirst({
      where: {
        ...(requestedId ? { id: requestedId } : {}),
        isActive: 1,
        allowStudentSelect: 1,
      },
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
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
    if (booleanFields.some(field => typeof parsed[field] !== 'boolean') || typeof parsed.feedback !== 'string') {
      throw new LearningCoreError('dependency_unavailable', 'AI 费曼评估结果字段不完整')
    }
    return {
      conceptCorrect: parsed.conceptCorrect,
      evidenceUsed: parsed.evidenceUsed,
      logicalSteps: parsed.logicalSteps,
      followUpHandled: parsed.followUpHandled,
      feedback: parsed.feedback,
      ...(typeof parsed.followUpQuestion === 'string' && parsed.followUpQuestion.trim()
        ? { followUpQuestion: parsed.followUpQuestion.trim() }
        : {}),
    }
  }

  private readNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new LearningCoreError('invalid_command', `无效的 ${prefix} 引用`)
    }
    return value
  }
}
