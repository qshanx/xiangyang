import { createHash } from 'node:crypto'
import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { canonicalReviewedQuestionContentHash, isCompleteReviewedQuestionContent } from '../learning-core/content/implementation/reviewed-question-content'
import { isWrittenResponseContent } from '../learning-core/content/implementation/written-response-content'
import { PrismaQuestionAuthoringScopeGuard } from '../learning-core/content/adapters/prisma-question-authoring-scope-guard'
import { CourseGenerationAiService } from './course-generation-ai.service'

export const FIXED_BANK_BASELINE: Readonly<Record<'choice' | 'fill_blank' | 'written_response', number>> = {
  choice: 4,
  fill_blank: 3,
  written_response: 1,
}

type GeneratedOption = { label: string; content: string; isCorrect: number }
type GeneratedQuestion = {
  type: 'choice' | 'fill_blank' | 'written_response'
  title: string
  options: GeneratedOption[]
  correctAnswer: string
  analysis: string
  difficulty: 1 | 2 | 3
  content: unknown
}

export type KnowledgePointBankStatus = {
  knowledgePointId: number
  name: string
  ready: boolean
  available: { choice: number; fill_blank: number; written_response: number }
  missing: string[]
}

const OBJECTIVE_TYPES = ['choice', 'fill_blank', 'written_response'] as const

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function clampLabel(value: string) {
  const text = value.trim()
  return text.length <= 200 ? text : text.slice(0, 200)
}

/**
 * Teacher-side fixed question bank generation for issue #530.
 *
 * Writes each knowledge point's baseline bank (4 choice + 3 fill_blank +
 * 1 written_response) as reviewed, published_ready questions so the student
 * assessment bootstrap gate can read them. Generation is idempotent per
 * Idempotency-Key via deterministic sourceRefs; a failed knowledge point
 * leaves no partial bank behind (per-KP transaction).
 */
@Injectable()
export class LessonFixedQuestionBankService {
  private readonly logger = new Logger(LessonFixedQuestionBankService.name)

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly ai: CourseGenerationAiService,
    private readonly scopes: PrismaQuestionAuthoringScopeGuard,
  ) {}

  async status(lessonId: number): Promise<{ lessonId: number; lessonTitle: string; ready: boolean; knowledgePoints: KnowledgePointBankStatus[] }> {
    const lesson = await this.lessonWithCourse(lessonId)
    const knowledgePoints = await this.prisma.knowledgePoint.findMany({
      where: { chapterId: lessonId },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true },
    })
    const statuses: KnowledgePointBankStatus[] = []
    for (const knowledgePoint of knowledgePoints) {
      const available = await this.usableTypeCounts(lessonId, knowledgePoint.id)
      const missing: string[] = []
      for (const type of OBJECTIVE_TYPES) {
        const gap = FIXED_BANK_BASELINE[type] - available[type]
        for (let i = 0; i < gap; i += 1) missing.push(type)
      }
      statuses.push({ knowledgePointId: knowledgePoint.id, name: knowledgePoint.name, ready: missing.length === 0, available, missing })
    }
    return { lessonId, lessonTitle: lesson.title, ready: statuses.length > 0 && statuses.every(status => status.ready), knowledgePoints: statuses }
  }

  async generate(input: { lessonId: number; actorId: number; idempotencyKey: string }) {
    const lesson = await this.lessonWithCourse(input.lessonId)
    const course = lesson.course
    if (!course.textbookId || !course.defaultKnowledgeBaseId) {
      throw new ConflictException('请先完成课程与教材、知识库的绑定，再生成固定题库')
    }
    const knowledgePoints = await this.prisma.knowledgePoint.findMany({
      where: { chapterId: input.lessonId },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, description: true },
    })
    if (!knowledgePoints.length) throw new BadRequestException('该课时没有知识点，无法生成固定题库')

    // Issue #530 review item 7: writes only pass after the existing teacher
    // authoring placement scope authorizes class + active textbook binding
    // for this course/lesson/knowledge-point chain.
    const scope = await this.authorizeGenerationScope(input.actorId, { id: lesson.id, courseId: course.id }, knowledgePoints[0].id)

    const idemHash = sha256(`${input.idempotencyKey}:lesson:${input.lessonId}`).slice(0, 48)
    const sourceLabel = clampLabel(`课时固定题库·${lesson.title}`)
    const bank = await this.ensureCourseBank(course.id, course.gradeId, course.subjectId, input.actorId)

    const results: Array<{ knowledgePointId: number; name: string; generated: number; replayed: number; error?: string }> = []
    for (const knowledgePoint of knowledgePoints) {
      const sourceRefs = Array.from({ length: 8 }, (_, index) => `lesson-fixed-bank:${idemHash}:kp:${knowledgePoint.id}:q:${index + 1}`)
      const existing = await this.prisma.question.findMany({ where: { sourceRef: { in: sourceRefs } }, select: { sourceRef: true } })
      if (existing.length === sourceRefs.length) {
        results.push({ knowledgePointId: knowledgePoint.id, name: knowledgePoint.name, generated: 0, replayed: sourceRefs.length })
        continue
      }
      try {
        await this.scopes.authorizePlacementScope({
          actor: { actorId: `teacher:${input.actorId}`, role: 'teacher' },
          classRef: scope.classRef,
          bindingRef: scope.bindingRef,
          courseRef: `course:${course.id}`,
          lessonRef: `lesson:${lesson.id}`,
          primaryKnowledgePointRef: `knowledge-point:${knowledgePoint.id}`,
          permission: 'question:create',
        })
        const questions = await this.generateForKnowledgePoint(lesson, course, knowledgePoint)
        const outcome = await this.prisma.$transaction(async tx => {
          let generated = 0
          let replayed = 0
          for (let index = 0; index < questions.length; index += 1) {
            const sourceRef = sourceRefs[index]
            const found = await tx.question.findFirst({ where: { sourceRef }, select: { id: true } })
            if (found) { replayed += 1; continue }
            const question = questions[index]
            const reviewed = {
              type: question.type, title: question.title, correctAnswer: question.correctAnswer, analysis: question.analysis,
              difficulty: question.difficulty, chapterId: lesson.id, knowledgePointId: knowledgePoint.id,
              origin: 'lesson_fixed_bank', sourceLabel, content: question.content, options: question.options,
            }
            if (!isCompleteReviewedQuestionContent(reviewed)) throw new BadRequestException(`生成题目内容不完整，不能发布：知识点 ${knowledgePoint.name} 第 ${index + 1} 题`)
            const contentHash = canonicalReviewedQuestionContentHash(reviewed)
            const created = await tx.question.create({ data: {
              questionBankId: bank.id, type: question.type, title: question.title, content: reviewed.content as object,
              analysis: question.analysis, correctAnswer: question.correctAnswer, difficulty: question.difficulty, status: 1,
              origin: 'lesson_fixed_bank', sourceRef, sourceLabel, reviewStatus: 'approved', reviewedById: input.actorId,
              reviewedAt: new Date(), reviewVersion: 1, contentHash, authoringState: 'published_ready',
              contentVersion: 1, placementVersion: 1, sortOrder: index + 1,
              chapterId: lesson.id, knowledgePointId: knowledgePoint.id, gradeId: course.gradeId, subjectId: course.subjectId, createdById: input.actorId,
            } })
            if (question.options.length) {
              await tx.questionOption.createMany({ data: question.options.map((option, optionIndex) => ({ questionId: created.id, label: option.label, content: option.content, isCorrect: option.isCorrect, sortOrder: optionIndex + 1 })) })
            }
            await tx.questionKnowledgePoint.create({ data: { questionId: created.id, knowledgePointId: knowledgePoint.id } })
            await tx.questionReviewEvent.create({ data: {
              questionId: created.id, fromStatus: 'pending_review', toStatus: 'approved', contentHash, reviewVersion: 1,
              adminId: input.actorId, adminRef: `user:${input.actorId}`, reason: '老师端生成本课时固定题库',
              idempotencyKey: `lesson-fixed-bank:${idemHash.slice(0, 40)}:${knowledgePoint.id}:${index + 1}`, commandHash: contentHash,
            } })
            generated += 1
          }
          return { generated, replayed }
        })
        results.push({ knowledgePointId: knowledgePoint.id, name: knowledgePoint.name, ...outcome })
      } catch (error: any) {
        this.logger.warn(`[lesson-fixed-bank] 知识点生成失败 lesson=${input.lessonId} kp=${knowledgePoint.id}: ${error?.message}`)
        results.push({ knowledgePointId: knowledgePoint.id, name: knowledgePoint.name, generated: 0, replayed: existing.length, error: error?.message ?? '生成失败' })
      }
    }

    const totalGenerated = results.reduce((sum, item) => sum + item.generated, 0)
    if (totalGenerated > 0) {
      const bank = await this.ensureCourseBank(course.id, course.gradeId, course.subjectId, input.actorId)
      await this.prisma.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: await this.prisma.question.count({ where: { questionBankId: bank.id } }) } })
    }
    await this.prisma.auditLog.create({ data: {
      userId: input.actorId, auditType: 'question_authoring', targetType: 'chapter', targetId: input.lessonId,
      action: 'generate_lesson_fixed_question_bank', beforeValue: Prisma.DbNull,
      afterValue: { lessonId: input.lessonId, idempotencyKeyHash: idemHash, results }, isSuspicious: 0,
    } })

    const status = await this.status(input.lessonId)
    return {
      lessonId: input.lessonId,
      results,
      knowledgePoints: status.knowledgePoints,
      ready: status.ready,
    }
  }

  /** Resolves a class + active textbook binding the teacher may publish under, then returns the authorized refs. */
  private async authorizeGenerationScope(actorId: number, lesson: { id: number; courseId: number }, firstKnowledgePointId: number) {
    const bindings = await this.prisma.courseContentScopeBinding.findMany({
      where: { lessonId: lesson.id, status: 'active' },
      orderBy: { id: 'desc' },
      select: { bindingRef: true },
      take: 10,
    })
    const classes = await this.prisma.class.findMany({
      where: { status: 1, teachers: { some: { teacherId: actorId, role: { in: ['head_teacher', 'subject'] } } } },
      select: { id: true },
      take: 20,
    })
    for (const binding of bindings) {
      for (const classroom of classes) {
        try {
          await this.scopes.authorizePlacementScope({
            actor: { actorId: `teacher:${actorId}`, role: 'teacher' },
            classRef: `class:${classroom.id}`,
            bindingRef: binding.bindingRef,
            courseRef: `course:${lesson.courseId}`,
            lessonRef: `lesson:${lesson.id}`,
            primaryKnowledgePointRef: `knowledge-point:${firstKnowledgePointId}`,
            permission: 'question:create',
          })
          return { classRef: `class:${classroom.id}`, bindingRef: binding.bindingRef }
        } catch { /* try the next candidate scope */ }
      }
    }
    throw new ConflictException('没有可发布本课题库的授权范围：需要教师所在班级与该课时的有效教材绑定')
  }

  private async ensureCourseBank(courseId: number, gradeId: number | null, subjectId: number | null, actorId: number) {
    const existing = await this.prisma.questionBank.findUnique({ where: { courseId }, select: { id: true } })
    if (existing) return existing
    return this.prisma.questionBank.create({ data: { name: '课程固定题库', courseId, gradeId, subjectId, status: 1, createdById: actorId } })
  }

  private async lessonWithCourse(lessonId: number) {
    const lesson = await this.prisma.chapter.findFirst({
      where: { id: lessonId, type: 'lesson' },
      select: {
        id: true, title: true, content: true, lessonContent: true,
        course: { select: { id: true, name: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true, defaultAiModelId: true } },
      },
    })
    if (!lesson) throw new NotFoundException('课时不存在')
    return lesson
  }

  private async usableTypeCounts(lessonId: number, knowledgePointId: number) {
    const questions = await this.prisma.question.findMany({
      where: {
        chapterId: lessonId, knowledgePointId, reviewStatus: 'approved', status: 1,
        contentHash: { not: null }, sourceLabel: { not: null },
        OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
      },
      select: {
        type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true,
        chapterId: true, knowledgePointId: true, origin: true, sourceLabel: true, contentHash: true,
        options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
      },
    })
    const counts = { choice: 0, fill_blank: 0, written_response: 0 }
    for (const question of questions) {
      if (!(question.type in counts)) continue
      if (!isCompleteReviewedQuestionContent(question)) continue
      if (question.contentHash !== canonicalReviewedQuestionContentHash(question)) continue
      counts[question.type as keyof typeof counts] += 1
    }
    return counts
  }

  private async generateForKnowledgePoint(
    lesson: { id: number; title: string; content: string | null; lessonContent: unknown },
    course: { id: number; name: string; defaultAiModelId: number | null },
    knowledgePoint: { id: number; name: string; description: string | null },
  ): Promise<GeneratedQuestion[]> {
    const material = this.lessonMaterial(lesson)
    const prompt = [
      '你是一个专业的学科教师。请为以下课时的一个知识点生成固定题库。',
      '',
      `课程：${course.name}`,
      `课时：${lesson.title}`,
      `知识点：${knowledgePoint.name}`,
      knowledgePoint.description ? `知识点说明：${knowledgePoint.description}` : '',
      material ? `课时教材依据（节选）：\n${material}` : '',
      '',
      '请严格按照以下JSON格式输出，questions 数组固定为 8 题，顺序必须是：',
      '第1-4题 type="choice"（单项选择题，恰好4个选项A-D，options 里 isCorrect 用 1/0 标注且只有一个正确），',
      '第5-7题 type="fill_blank"（填空题，options 为空数组，correctAnswer 为答案文本），',
      '第8题 type="written_response"（简答题，options 为空数组，correctAnswer 为参考答案，content.scoringRubric 为评分标准数组，每项 {criterion, points}）。',
      '{',
      '  "questions": [',
      '    { "type": "choice", "title": "题干", "options": [{"label":"A","content":"...","isCorrect":0}],',
      '      "correctAnswer": "A", "analysis": "详细解析", "difficulty": 1 },',
      '    { "type": "fill_blank", "title": "题干", "options": [], "correctAnswer": "答案", "analysis": "详细解析", "difficulty": 1 },',
      '    { "type": "written_response", "title": "题干", "options": [], "correctAnswer": "参考答案",',
      '      "analysis": "详细解析", "difficulty": 2, "content": { "scoringRubric": [{"criterion":"...","points":5}] } }',
      '  ]',
      '}',
      '约束：',
      '1. 题目必须紧扣上面给出的课时教材依据与知识点，不得超纲',
      '2. 每题必须有正确答案和详细解析，difficulty 取 1/2/3',
      '3. 选择题 correctAnswer 必须与 isCorrect=1 的选项 label 一致',
      '4. 简答题必须有 content.scoringRubric（1-20条）',
      '5. 只输出JSON',
    ].filter(Boolean).join('\n')

    let parsed: any
    try {
      const completion = await this.ai.completeJson({
        systemPrompt: '你是一个专业的学科教师。只输出JSON。',
        userPrompt: prompt,
        preferredModelId: course.defaultAiModelId,
        maxTokens: 65536,
        temperature: 0.7,
        timeoutMs: 120000,
      })
      parsed = JSON.parse(completion.content.replace(/```json\s*|\s*```/g, '').trim())
    } catch (error: any) {
      throw new BadRequestException('生成失败: ' + (error?.message ?? 'unknown'))
    }

    const questions = this.validateGenerated(parsed, knowledgePoint.name)
    return questions
  }

  private validateGenerated(parsed: any, knowledgePointName: string): GeneratedQuestion[] {
    const list = parsed?.questions
    if (!Array.isArray(list) || list.length !== 8) throw new BadRequestException(`知识点 ${knowledgePointName} 生成结果必须是 8 道题`)
    const expected = ['choice', 'choice', 'choice', 'choice', 'fill_blank', 'fill_blank', 'fill_blank', 'written_response'] as const
    return list.map((item: any, index: number): GeneratedQuestion => {
      const type: GeneratedQuestion['type'] = expected[index]
      if (item?.type !== type) throw new BadRequestException(`知识点 ${knowledgePointName} 第 ${index + 1} 题题型应为 ${type}`)
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const correctAnswer = typeof item.correctAnswer === 'string' ? item.correctAnswer.trim() : ''
      const analysis = typeof item.analysis === 'string' ? item.analysis.trim() : ''
      const difficulty = item.difficulty
      if (!title || !correctAnswer || !analysis || ![1, 2, 3].includes(difficulty)) {
        throw new BadRequestException(`知识点 ${knowledgePointName} 第 ${index + 1} 题缺少题干、答案、解析或难度不合法`)
      }
      let options: GeneratedOption[] = []
      if (type === 'choice') {
        if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 8) {
          throw new BadRequestException(`知识点 ${knowledgePointName} 第 ${index + 1} 题选项不合法`)
        }
        options = item.options.map((option: any) => ({
          label: String(option?.label ?? '').trim(),
          content: String(option?.content ?? '').trim(),
          isCorrect: option?.label === correctAnswer ? 1 : 0,
        }))
      }
      let content: unknown
      if (type === 'written_response') {
        content = { scoringRubric: item.content?.scoringRubric }
        if (!isWrittenResponseContent(content)) throw new BadRequestException(`知识点 ${knowledgePointName} 第 8 题缺少合法的评分标准`)
      } else {
        content = { format: 'lesson-fixed-bank/v1' }
      }
      return { type, title, options, correctAnswer, analysis, difficulty, content }
    })
  }

  private lessonMaterial(lesson: { content: string | null; lessonContent: unknown }) {
    const lessonContent = lesson.lessonContent as any
    const sections: string[] = []
    if (Array.isArray(lessonContent?.knowledgePoints)) {
      for (const point of lessonContent.knowledgePoints) {
        if (point?.title) sections.push(`### ${point.title}\n${point.content ?? ''}`)
      }
    }
    if (!sections.length && lesson.content) sections.push(lesson.content)
    const joined = sections.join('\n\n').trim()
    return joined ? joined.slice(0, 6000) : ''
  }
}
