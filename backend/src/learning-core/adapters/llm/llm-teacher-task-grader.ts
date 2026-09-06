import { LearningCoreError, type MicroAssessmentGrade } from '../../public/v1'
import type { ChatCompletionPort } from '../../ports/chat-completion.port'
import { ChatGatewayRouting } from '../ai-gateway/chat-gateway-routing'

type ModelStore = {
  aiModel: {
    findFirst(args: unknown): Promise<{ id: number; provider: string; modelCode: string } | null>
  }
}

type LegacyLlm = {
  answerWithModel(question: string, chunks: unknown[], modelId: number, options?: unknown): Promise<{ content: string }>
}

type GradeRequest = {
  learnerRef: string
  unitRef: string
  assessmentRef: string
  knowledgePointRefs: string[]
  responses: Array<{ questionRef: string; answer: string }>
  questions: Array<{ questionRef: string; type: string; stem: string; options: Array<{ label: string; content: string }> }>
  gradingSnapshot: Array<{ questionRef: string; correctAnswer: string }>
}

const DEFAULT_INSTRUCTION = `你是向阳学力的教师任务判题教练。根据题干、选项、参考答案、评分规则和学生作答逐题判定。
只输出一个 JSON 对象，字段固定为 items。items 必须按题目顺序包含 questionRef、correct、analysis；correct 必须是 boolean，analysis 必须是面向学生的简短错因或肯定理由。
选择题、填空题必须严格以参考答案为准；简答题可接受等价表述，但必须有明确数学或学科依据。不要编造题目中没有的信息。`

/**
 * Teacher-task grading is deliberately narrow: it receives only the frozen
 * question selection held by the learning round, so the model cannot grade a
 * different question after a question-bank edit.
 */
export class LlmTeacherTaskGrader {
  constructor(
    private readonly store: ModelStore,
    private readonly llm: LegacyLlm,
    private readonly chatCompletion: ChatCompletionPort,
    private readonly gatewayRouting: ChatGatewayRouting,
    private readonly instruction = process.env.TEACHER_TASK_AI_GRADING_PROMPT?.trim() || DEFAULT_INSTRUCTION,
  ) {}

  async grade(request: GradeRequest): Promise<MicroAssessmentGrade> {
    if (!this.sameRefs(request)) {
      throw new LearningCoreError('dependency_unavailable', '教师任务固定题组不完整')
    }
    const model = await this.store.aiModel.findFirst({
      where: { isActive: 1, allowStudentSelect: 1 },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, provider: true, modelCode: true },
    })
    if (!model) throw new LearningCoreError('dependency_unavailable', '当前没有可用于教师任务判题的 AI 模型')

    try {
      const prompt = this.prompt(request)
      const completion = this.gatewayRouting.enabled
        ? await this.throughGateway(model, prompt)
        : await this.llm.answerWithModel(prompt, [], model.id, {
            instructionNames: ['教师任务 AI 判题'],
            instructionPrompts: [this.instruction],
            responseMode: 'teaching',
          })
      return this.parse(completion.content, request)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师任务 AI 判题暂不可用，请稍后重新提交')
    }
  }

  private async throughGateway(model: { provider: string; modelCode: string }, prompt: string): Promise<{ content: string }> {
    const alias = this.gatewayRouting.resolve(model)
    if (!alias) throw new LearningCoreError('dependency_unavailable', '当前没有可用于教师任务判题的 AI 网关模型')
    return this.chatCompletion.complete({
      modelAlias: alias,
      messages: [{ role: 'system', content: this.instruction }, { role: 'user', content: prompt }],
      maxTokens: 1200,
      temperature: 0,
      topP: 1,
    })
  }

  private prompt(request: GradeRequest): string {
    const byRef = new Map(request.gradingSnapshot.map(item => [item.questionRef, item.correctAnswer]))
    const answers = new Map(request.responses.map(item => [item.questionRef, item.answer]))
    return `${this.instruction}

【任务】${request.assessmentRef}
【知识点】${request.knowledgePointRefs.join('、') || '未标注'}
【题目与学生作答】
${request.questions.map(item => [
  `题目引用：${item.questionRef}`,
  `题型：${item.type}`,
  `题干：${item.stem}`,
  ...(item.options.length ? [`选项：${item.options.map(option => `${option.label}. ${option.content}`).join('；')}`] : []),
  `参考答案：${byRef.get(item.questionRef)}`,
  `学生答案：${answers.get(item.questionRef)}`,
].join('\n')).join('\n\n')}

按题目顺序返回固定 JSON。`
  }

  private parse(content: string, request: GradeRequest): MicroAssessmentGrade {
    const match = content.match(/\{[\s\S]*\}/)
    if (!match) throw new LearningCoreError('dependency_unavailable', 'AI 未返回有效的教师任务判题结果')
    let parsed: any
    try { parsed = JSON.parse(match[0]) } catch { throw new LearningCoreError('dependency_unavailable', 'AI 未返回有效的教师任务判题结果') }
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length !== request.questions.length) {
      throw new LearningCoreError('dependency_unavailable', 'AI 教师任务判题结果不完整')
    }
    const answers = new Map(request.responses.map(item => [item.questionRef, item.answer]))
    const grading = new Map(request.gradingSnapshot.map(item => [item.questionRef, item.correctAnswer]))
    const items = parsed.items.map((item: unknown, index: number) => {
      const expected = request.questions[index]
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new LearningCoreError('dependency_unavailable', 'AI 教师任务判题条目无效')
      const value = item as Record<string, unknown>
      if (value.questionRef !== expected.questionRef || typeof value.correct !== 'boolean' || typeof value.analysis !== 'string' || !value.analysis.trim()) {
        throw new LearningCoreError('dependency_unavailable', 'AI 教师任务判题条目无效')
      }
      const answer = answers.get(expected.questionRef)!
      const correctAnswer = grading.get(expected.questionRef)!
      const correct = this.isObjective(expected.type)
        ? this.normalize(answer) === this.normalize(correctAnswer)
        : value.correct
      return { questionRef: expected.questionRef, correct, userAnswer: answer, correctAnswer, analysis: value.analysis.trim() }
    })
    return { items, knowledgePointRefs: [...request.knowledgePointRefs] }
  }

  private sameRefs(request: GradeRequest): boolean {
    const refs = request.questions.map(item => item.questionRef)
    return refs.length > 0
      && refs.length === request.responses.length
      && refs.length === request.gradingSnapshot.length
      && new Set(refs).size === refs.length
      && refs.every((ref, index) => request.responses[index]?.questionRef === ref && request.gradingSnapshot[index]?.questionRef === ref)
  }

  private isObjective(type: string): boolean { return !['written_response', 'essay', 'short_answer'].includes(type) }
  private normalize(value: string): string { return value.normalize('NFKC').replace(/\s+/gu, '').replace(/[。．]/gu, '').toLocaleLowerCase('zh-CN') }
}
