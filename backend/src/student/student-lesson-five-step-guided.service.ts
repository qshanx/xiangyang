import { Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../learning-core/public/v1'
import { LearningAssessmentHandler } from '../learning-core/assessment/implementation/learning-assessment-handler'
import { decodeRelationAttempts, knowledgePointPassed } from '../learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { CourseGenerationAiService } from '../courses-admin/course-generation-ai.service'

type GuidedRelation = { knowledgePointId: number; name: string; relations: [string, string] }
type GuidedProgress = { knowledgePointId: number; name: string; passed: boolean; nextRelationIndex: 0 | 1 }

/**
 * In-page guided learning for issue #530 step 2. The AI conversation and the
 * pass/fail evidence both live behind the server: relation snapshots and
 * every evaluated attempt are recorded as spine events, and a knowledge
 * point only passes after both key relations are expressed correctly in a
 * row. The client can only submit messages.
 */
@Injectable()
export class StudentLessonFiveStepGuidedService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(LearningAssessmentHandler) private readonly assessments: LearningAssessmentHandler,
    private readonly generation: CourseGenerationAiService,
  ) {}

  async relations(input: { learnerId: number; lessonId: number }) {
    const context = await this.requireActiveStep(input, 2)
    const snapshot = context.events.find(event => event.transition === 'relations_snapshot')
    if (snapshot) {
      const relations = (snapshot.summary as { relations?: GuidedRelation[] })?.relations
      if (Array.isArray(relations) && relations.length) return this.publicRelations(relations, context.learning.revision, input)
    }
    const generated = await this.deriveRelations(context.lesson.title, context.knowledgePoints)
    const revision = context.learning.revision + 1
    await this.prisma.$transaction(async tx => {
      await tx.lessonFiveStepLearningEvent.create({ data: {
        lessonFiveStepLearningId: context.learning.id,
        revision,
        step: 2,
        transition: 'relations_snapshot',
        summary: { relations: generated } as never,
        occurredAt: new Date(),
      } })
      await tx.lessonFiveStepLearning.update({ where: { id: context.learning.id }, data: { revision, lastTransitionAt: new Date() } })
    })
    return this.publicRelations(generated, revision, input)
  }

  async turn(input: { learnerId: number; lessonId: number; knowledgePointId: number; relationIndex: number; message: string; expectedRevision: number }) {
    const context = await this.requireActiveStep(input, 2)
    if (context.learning.revision !== input.expectedRevision) {
      throw new LearningCoreError('source_version_changed', '学习进度已更新，请刷新后重试', { currentRevision: context.learning.revision })
    }
    if (!Number.isSafeInteger(input.knowledgePointId) || input.knowledgePointId < 1
      || !Number.isSafeInteger(input.relationIndex) || ![0, 1].includes(input.relationIndex)
      || typeof input.message !== 'string' || !input.message.trim() || input.message.length > 20_000) {
      throw new LearningCoreError('invalid_command', '引导学习回合请求格式错误')
    }
    const snapshot = context.events.find(event => event.transition === 'relations_snapshot')
    const relations = (snapshot?.summary as { relations?: GuidedRelation[] } | undefined)?.relations
    const relation = Array.isArray(relations) ? relations.find(item => item.knowledgePointId === input.knowledgePointId) : undefined
    if (!relation) throw new LearningCoreError('invalid_state', '请先开始本课知识点的引导学习')
    const current = (await this.relationProgress(input)).find(item => !item.passed)
    if (!current || current.knowledgePointId !== input.knowledgePointId || current.nextRelationIndex !== input.relationIndex) {
      throw new LearningCoreError('invalid_state', '请按当前引导顺序完成知识点表达')
    }

    const evaluation = await this.evaluateTurn(relation, input.relationIndex, input.message.trim())
    const revision = context.learning.revision + 1
    await this.prisma.$transaction(async tx => {
      await tx.lessonFiveStepLearningEvent.create({ data: {
        lessonFiveStepLearningId: context.learning.id,
        revision,
        step: 2,
        transition: 'relation_attempt',
        summary: { knowledgePointId: input.knowledgePointId, relationIndex: input.relationIndex, correct: evaluation.correct } as never,
        occurredAt: new Date(),
      } })
      await tx.lessonFiveStepLearning.update({ where: { id: context.learning.id }, data: { revision, lastTransitionAt: new Date() } })
    })
    return {
      correct: evaluation.correct,
      feedback: evaluation.feedback,
      nextPrompt: evaluation.nextPrompt,
      revision,
      progress: await this.relationProgress(input),
    }
  }

  /** Issue #530 step 3: real per-lesson type summary from the fixed bank (no answers exposed). */
  async questionTypeSummary(input: { learnerId: number; lessonId: number }) {
    await this.requireActiveStep(input, 3)
    const questions = await this.prisma.question.findMany({
      where: { chapterId: input.lessonId, reviewStatus: 'approved', status: 1, contentHash: { not: null }, sourceLabel: { not: null }, OR: [{ authoringState: null }, { authoringState: 'published_ready' }] },
      orderBy: [{ id: 'asc' }],
      select: { type: true, title: true, analysis: true, difficulty: true },
    })
    const grouped = new Map<string, { type: string; count: number; exampleStem: string | null; exampleAnalysis: string | null }>()
    for (const question of questions) {
      const entry = grouped.get(question.type) ?? { type: question.type, count: 0, exampleStem: null, exampleAnalysis: null }
      entry.count += 1
      if (entry.exampleStem === null && question.title) {
        entry.exampleStem = question.title.slice(0, 300)
        entry.exampleAnalysis = (question.analysis ?? '').slice(0, 600) || null
      }
      grouped.set(question.type, entry)
    }
    return { types: [...grouped.values()] }
  }

  /** Issue #530 step 5: reflection contract — 卡点 / 易错点 / 下一次行动. */
  async saveReflection(input: { learnerId: number; lessonId: number; stuckPoints: string; errorPatterns: string; nextAction: string }) {
    const context = await this.requireActiveStep({ learnerId: input.learnerId, lessonId: input.lessonId }, 5)
    for (const [field, value] of Object.entries({ stuckPoints: input.stuckPoints, errorPatterns: input.errorPatterns, nextAction: input.nextAction })) {
      if (typeof value !== 'string' || !value.trim() || value.length > 2_000) throw new LearningCoreError('invalid_command', `反思卡字段不合法：${field}`)
    }
    const title = `课时五步反思·lesson:${input.lessonId}`
    const existing = await this.prisma.reflectionCard.findFirst({ where: { userId: input.learnerId, title, status: 1 } })
    if (existing) return { reflectionRef: `reflection-card:${existing.id}`, status: 'completed' as const }
    const round = await this.prisma.learningRound.findFirst({ where: { learnerId: input.learnerId, lessonId: input.lessonId, state: 'completed' }, orderBy: { updatedAt: 'desc' }, select: { id: true } })
    const card = await this.prisma.reflectionCard.create({ data: {
      userId: input.learnerId,
      sourceRoundId: round?.id ?? null,
      title,
      questions: [
        { key: 'stuckPoints', label: '这一课我卡在哪里？' },
        { key: 'errorPatterns', label: '我容易在什么地方出错？' },
        { key: 'nextAction', label: '下一次我要怎么做？' },
      ] as never,
      status: 1,
    } })
    await this.prisma.reflectionRecord.create({ data: {
      reflectionCardId: card.id,
      answers: { stuckPoints: input.stuckPoints.trim(), errorPatterns: input.errorPatterns.trim(), nextAction: input.nextAction.trim() } as never,
    } })
    return { reflectionRef: `reflection-card:${card.id}`, status: 'completed' as const }
  }

  /** Issue #530 step 4: lesson-wide post-class quiz excluding this attempt's pre-class items. */
  async startPostClass(input: { learnerId: number; lessonId: number }) {
    const context = await this.requireActiveStep(input, 4)
    const knowledgePointIds = context.knowledgePoints.map(point => point.id)
    if (!knowledgePointIds.length) throw new LearningCoreError('invalid_state', '本课没有知识点，无法开始课后小测')
    const preClass = await this.prisma.learningAssessment.findFirst({
      where: { learnerId: input.learnerId, lessonId: input.lessonId, kind: 'pre_class', state: 'completed' },
      orderBy: { completedAt: 'desc' },
      select: { questionSnapshot: true },
    })
    const snapshot = preClass?.questionSnapshot as { questions?: Array<{ questionRef?: unknown }> } | null
    const excludeQuestionRefs = Array.isArray(snapshot?.questions)
      ? snapshot.questions.map(item => (typeof item?.questionRef === 'string' ? item.questionRef : null)).filter((ref): ref is string => ref !== null)
      : []
    return this.assessments.createLessonPostClass({
      learnerRef: `student:${input.learnerId}`,
      lessonRef: `lesson:${input.lessonId}`,
      courseRef: `course:${context.learning.courseId}`,
      knowledgePointRefs: knowledgePointIds.map(id => `knowledge-point:${id}`),
      excludeQuestionRefs,
      fiveStepAttempt: context.learning.attempt,
    })
  }

  private async relationProgress(input: { learnerId: number; lessonId: number }): Promise<GuidedProgress[]> {
    const learning = await this.prisma.lessonFiveStepLearning.findFirst({ where: { learnerId: input.learnerId, lessonId: input.lessonId }, orderBy: { attempt: 'desc' } })
    if (!learning) throw new LearningCoreError('not_found', '五步学习进度不存在')
    const events = await this.prisma.lessonFiveStepLearningEvent.findMany({ where: { lessonFiveStepLearningId: learning.id }, orderBy: { revision: 'asc' } })
    const attempts = decodeRelationAttempts(events.map(event => ({ ...event, summary: event.summary as unknown })))
    const knowledgePoints = await this.prisma.knowledgePoint.findMany({ where: { chapterId: input.lessonId }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } })
    return knowledgePoints.map(point => {
      const sequence = attempts.filter(attempt => attempt.knowledgePointId === point.id)
      const passed = knowledgePointPassed(attempts, point.id)
      const last = sequence[sequence.length - 1]
      const nextRelationIndex: 0 | 1 = !passed && last?.relationIndex === 0 && last.correct ? 1 : 0
      return { knowledgePointId: point.id, name: point.name, passed, nextRelationIndex }
    })
  }

  /** The answer-key relations remain server-side; the browser receives only its current learning targets. */
  private async publicRelations(relations: GuidedRelation[], revision: number, input: { learnerId: number; lessonId: number }) {
    return {
      knowledgePoints: relations.map(({ knowledgePointId, name }) => ({ knowledgePointId, name })),
      revision,
      progress: await this.relationProgress(input),
    }
  }

  private async requireActiveStep(input: { learnerId: number; lessonId: number }, step: number) {
    const lesson = await this.prisma.chapter.findFirst({ where: { id: input.lessonId, type: 'lesson' }, select: { id: true, title: true, lessonContent: true, course: { select: { id: true, name: true, defaultAiModelId: true } } } })
    if (!lesson) throw new LearningCoreError('not_found', '课时不存在')
    const learning = await this.prisma.lessonFiveStepLearning.findFirst({ where: { learnerId: input.learnerId, lessonId: input.lessonId }, orderBy: { attempt: 'desc' } })
    if (!learning) throw new LearningCoreError('not_found', '五步学习进度不存在')
    if (learning.state !== 'active' || learning.currentStep !== step) {
      throw new LearningCoreError('invalid_state', `当前不在第 ${step} 步，不能执行该操作`, { currentStep: learning.currentStep })
    }
    const events = await this.prisma.lessonFiveStepLearningEvent.findMany({ where: { lessonFiveStepLearningId: learning.id }, orderBy: { revision: 'asc' } })
    const knowledgePoints = await this.prisma.knowledgePoint.findMany({ where: { chapterId: input.lessonId }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, description: true } })
    return { lesson, learning, events, knowledgePoints }
  }

  private async deriveRelations(lessonTitle: string, knowledgePoints: Array<{ id: number; name: string; description: string | null }>): Promise<GuidedRelation[]> {
    if (!knowledgePoints.length) throw new LearningCoreError('invalid_state', '本课没有知识点，无法开始引导学习')
    const completion = await this.generation.completeJson({
      systemPrompt: '你是严谨的学科老师。为每个知识点提炼两个最关键的“关系表述”（学生必须能用自己的话讲对的关系）。只输出合法 JSON。',
      userPrompt: [
        `课时：${lessonTitle}`,
        `知识点：${JSON.stringify(knowledgePoints.map(point => ({ id: point.id, name: point.name, description: point.description })))}`,
        '输出格式：{"relations":[{"knowledgePointId":1,"relations":["关系一（陈述句，不超过60字）","关系二（陈述句，不超过60字）"]}]}',
        '要求：relations 数组每项恰好两个字符串；关系必须来自该知识点的定义；只输出 JSON。',
      ].join('\n'),
      maxTokens: 4096,
      temperature: 0.2,
      timeoutMs: 60_000,
    })
    let decoded: any
    try { decoded = JSON.parse(completion.content.replace(/```json\s*|\s*```/g, '').trim()) } catch { throw new LearningCoreError('dependency_unavailable', '引导学习关系生成失败，请稍后重试') }
    const relations: GuidedRelation[] = []
    const list = decoded?.relations
    if (!Array.isArray(list)) throw new LearningCoreError('dependency_unavailable', '引导学习关系生成结果无效，请稍后重试')
    for (const point of knowledgePoints) {
      const found = list.find((item: any) => Number(item?.knowledgePointId) === point.id)
      const pair = found?.relations
      if (!Array.isArray(pair) || pair.length !== 2 || pair.some((text: unknown) => typeof text !== 'string' || !text.trim() || text.length > 200)) {
        throw new LearningCoreError('dependency_unavailable', '引导学习关系生成结果无效，请稍后重试')
      }
      relations.push({ knowledgePointId: point.id, name: point.name, relations: [pair[0].trim(), pair[1].trim()] })
    }
    return relations
  }

  private async evaluateTurn(relation: GuidedRelation, relationIndex: number, message: string) {
    const statement = relation.relations[relationIndex]
    const completion = await this.generation.completeJson({
      systemPrompt: '你是一对一辅导老师，正在引导学生用自己的话讲清关键关系。只输出合法 JSON。',
      userPrompt: [
        `知识点：${relation.name}`,
        `学生应当讲对的关键关系：${statement}`,
        `学生回答：${message}`,
        '判定规则：回答表达了该关系的核心含义即 correct=true；遗漏关键含义或说错则 correct=false。不要因为措辞不同判错。',
        'correct=true 时 feedback 给一句肯定并自然过渡到下一个任务；correct=false 时 feedback 指出缺失，nextPrompt 给一个更小的提示性问题（不要直接说出答案）。',
        '输出格式：{"correct":true|false,"feedback":"不超过120字","nextPrompt":"一个引导问题，不超过80字"}',
      ].join('\n'),
      maxTokens: 2048,
      temperature: 0.2,
      timeoutMs: 60_000,
    })
    let decoded: any
    try { decoded = JSON.parse(completion.content.replace(/```json\s*|\s*```/g, '').trim()) } catch { throw new LearningCoreError('dependency_unavailable', '引导学习判定暂时不可用，请稍后重试') }
    if (!decoded || typeof decoded.correct !== 'boolean'
      || typeof decoded.feedback !== 'string' || !decoded.feedback.trim()
      || typeof decoded.nextPrompt !== 'string' || !decoded.nextPrompt.trim()) {
      throw new LearningCoreError('dependency_unavailable', '引导学习判定结果无效，请稍后重试')
    }
    return { correct: decoded.correct, feedback: decoded.feedback.trim().slice(0, 2_000), nextPrompt: decoded.nextPrompt.trim().slice(0, 1_000) }
  }
}
