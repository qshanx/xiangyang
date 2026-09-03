import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CourseGenerationAiService } from '../courses-admin/course-generation-ai.service'
import { canonicalReviewedQuestionContentHash, isCompleteReviewedQuestionContent } from '../learning-core/content/implementation/reviewed-question-content'
import { getStudentAccessibleKbIds } from './student-kb-access'

type AssessmentKind = 'pre_class' | 'post_class'
type GeneratedQuestion = {
  type: 'choice' | 'fill_blank' | 'written_response'
  title: string
  options: Array<{ label: string; content: string }>
  answer: string
  analysis: string
  difficulty: 1 | 2 | 3
  scoringRubric?: Array<{ criterion: string; points: number }>
}

/**
 * Keeps the formal assessment path usable when a selected textbook knowledge
 * point has not yet been populated with reviewed questions. Generated records
 * use the same reviewed-question contract as imported question-bank records.
 */
@Injectable()
export class StudentLearningAssessmentQuestionBootstrapService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly generation: CourseGenerationAiService,
  ) {}

  async ensure(input: { learnerId: number; lessonId: number; knowledgePointId: number; kind: AssessmentKind }) {
    const lesson = await this.prisma.chapter.findFirst({
      where: { id: input.lessonId },
      select: {
        id: true, title: true, courseId: true,
        course: { select: { id: true, name: true, gradeId: true, subjectId: true, defaultAiModelId: true, defaultKnowledgeBaseId: true } },
      },
    })
    const knowledgePoint = await this.prisma.knowledgePoint.findFirst({
      where: { id: input.knowledgePointId, chapterId: input.lessonId },
      select: { id: true, name: true, description: true },
    })
    if (!lesson?.course || !knowledgePoint) throw new NotFoundException('学习范围不存在或知识点不属于当前课时')

    const accessibleKnowledgeBases = await getStudentAccessibleKbIds(this.prisma, input.learnerId)
    if (!lesson.course.defaultKnowledgeBaseId || !accessibleKnowledgeBases.has(lesson.course.defaultKnowledgeBaseId)) {
      throw new NotFoundException('当前学生无权为该教材补充测试题')
    }

    const existing = await this.prisma.question.findMany({
      where: {
        chapterId: input.lessonId,
        knowledgePointId: input.knowledgePointId,
        reviewStatus: 'approved',
        status: 1,
        contentHash: { not: null },
        sourceLabel: { not: null },
        OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
      },
      select: {
        type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true,
        chapterId: true, knowledgePointId: true, origin: true, sourceLabel: true, contentHash: true,
        knowledgePoints: { select: { knowledgePointId: true } },
        options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
      },
    })
    const usable = existing.filter(question => {
      const hasPrimary = question.knowledgePointId === input.knowledgePointId
        && question.knowledgePoints.some(item => item.knowledgePointId === input.knowledgePointId)
      return hasPrimary
        && isCompleteReviewedQuestionContent(question)
        && question.contentHash === canonicalReviewedQuestionContentHash(question)
    })
    const required = input.kind === 'pre_class'
      ? ['choice', 'fill_blank', 'choice'] as const
      : ['choice', 'choice', 'fill_blank', 'fill_blank', 'written_response'] as const
    const remaining = this.missingKinds(required, usable.map(question => question.type))
    if (remaining.length === 0) return

    const generated = await this.generate({
      lessonTitle: lesson.title,
      knowledgePointName: knowledgePoint.name,
      knowledgePointDescription: knowledgePoint.description,
      requiredTypes: remaining,
      preferredModelId: lesson.course.defaultAiModelId,
    })
    if (generated.length !== remaining.length || generated.some((question, index) => question.type !== remaining[index])) {
      throw new BadRequestException('AI 补充题格式不完整，请稍后重试')
    }

    let bank = await this.prisma.questionBank.findUnique({ where: { courseId: lesson.courseId } })
    if (!bank) {
      bank = await this.prisma.questionBank.create({
        data: {
          name: `${lesson.course.name} AI 补充题库`,
          courseId: lesson.course.id,
          subjectId: lesson.course.subjectId,
          gradeId: lesson.course.gradeId,
          status: 1,
          createdById: input.learnerId,
        },
      })
    }
    const latest = await this.prisma.question.findFirst({
      where: { chapterId: input.lessonId, knowledgePointId: input.knowledgePointId },
      select: { sortOrder: true },
      orderBy: [{ sortOrder: 'desc' }, { id: 'desc' }],
    })
    await this.prisma.$transaction(async tx => {
      for (const [index, question] of generated.entries()) {
        const options = question.options.map(option => ({
          label: option.label,
          content: option.content,
          isCorrect: option.label === question.answer || option.content === question.answer ? 1 : 0,
        }))
        const content = question.type === 'written_response'
          ? { scoringRubric: question.scoringRubric! }
          : { provenance: { schemaVersion: 'coach-question-provenance.v1', origin: 'ai_supplement', lessonId: input.lessonId, knowledgePointId: input.knowledgePointId } }
        const contentHash = canonicalReviewedQuestionContentHash({
          type: question.type,
          title: question.title,
          content,
          correctAnswer: question.answer,
          analysis: question.analysis,
          difficulty: question.difficulty,
          chapterId: input.lessonId,
          knowledgePointId: input.knowledgePointId,
          origin: 'ai_supplement',
          sourceLabel: 'AI 学习教练补充题（自动审核）',
          options,
        })
        await tx.question.create({ data: {
          questionBankId: bank.id,
          chapterId: input.lessonId,
          knowledgePointId: input.knowledgePointId,
          gradeId: lesson.course.gradeId,
          subjectId: lesson.course.subjectId,
          type: question.type,
          title: question.title,
          content,
          analysis: question.analysis,
          correctAnswer: question.answer,
          difficulty: question.difficulty,
          status: 1,
          origin: 'ai_supplement',
          sourceRef: `coach-assessment:${input.lessonId}:${input.knowledgePointId}`,
          sourceLabel: 'AI 学习教练补充题（自动审核）',
          reviewStatus: 'approved',
          reviewVersion: 1,
          contentHash,
          authoringState: 'published_ready',
          reviewedAt: new Date(),
          sortOrder: (latest?.sortOrder || 0) + index + 1,
          createdById: input.learnerId,
          knowledgePoints: { create: { knowledgePointId: input.knowledgePointId } },
          options: { create: options.map((option, optionIndex) => ({ ...option, sortOrder: optionIndex })) },
        } })
      }
      await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: await tx.question.count({ where: { questionBankId: bank.id } }) } })
    })
  }

  private missingKinds(required: readonly string[], existing: readonly string[]) {
    const remaining = [...existing]
    return required.filter(type => {
      const index = remaining.indexOf(type)
      if (index >= 0) { remaining.splice(index, 1); return false }
      return true
    }) as Array<GeneratedQuestion['type']>
  }

  private async generate(input: {
    lessonTitle: string
    knowledgePointName: string
    knowledgePointDescription: string | null
    requiredTypes: Array<GeneratedQuestion['type']>
    preferredModelId: number | null
  }): Promise<GeneratedQuestion[]> {
    const completion = await this.generation.completeJson({
      systemPrompt: '你是严谨的初中学科命题老师。只输出合法 JSON，不要输出 Markdown 或说明文字。',
      userPrompt: [
        `围绕教材课时“${input.lessonTitle}”和知识点“${input.knowledgePointName}”按指定顺序生成 ${input.requiredTypes.length} 道题。`,
        input.knowledgePointDescription ? `知识点说明：${input.knowledgePointDescription}` : '',
        `题型顺序必须是：${input.requiredTypes.join('、')}。`,
        '每题答案唯一、符号规范、难度为基础到中等，解析必须包含【分步提示】【完整解析】【易错点提醒】。',
        'choice 必须有 A、B、C、D 四个选项，answer 填正确选项字母；fill_blank 的 options 必须是空数组；written_response 的 options 必须是空数组，scoringRubric 是至少两条 {criterion,points}。',
        '只输出 JSON：{"questions":[{"type":"choice|fill_blank|written_response","title":"题干","options":[{"label":"A","content":"选项"}],"answer":"标准答案","analysis":"解析","difficulty":1,"scoringRubric":[{"criterion":"要点","points":1}]}]}',
      ].filter(Boolean).join('\n'),
      preferredModelId: input.preferredModelId,
      maxTokens: Math.max(4096, input.requiredTypes.length * 1100),
      temperature: 0.2,
      timeoutMs: 60_000,
    })
    let decoded: unknown
    try { decoded = JSON.parse(completion.content.replace(/```json\s*|\s*```/g, '').trim()) } catch { throw new BadRequestException('AI 补充题生成结果无法解析') }
    if (!decoded || typeof decoded !== 'object' || !Array.isArray((decoded as { questions?: unknown }).questions)) throw new BadRequestException('AI 补充题生成结果缺少题目')
    return (decoded as { questions: unknown[] }).questions.map(question => this.normalize(question)).filter((question): question is GeneratedQuestion => question !== null)
  }

  private normalize(value: unknown): GeneratedQuestion | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const row = value as Record<string, unknown>
    const type = row.type === 'choice' || row.type === 'fill_blank' || row.type === 'written_response' ? row.type : null
    const title = text(row.title, 20_000)
    const answer = text(row.answer, 20_000)
    const analysis = text(row.analysis, 20_000)
    const difficulty = row.difficulty === 2 || row.difficulty === 3 ? row.difficulty : 1
    const options = Array.isArray(row.options) ? row.options.map(option => {
      if (!option || typeof option !== 'object' || Array.isArray(option)) return null
      const item = option as Record<string, unknown>
      const label = text(item.label, 10)?.toUpperCase()
      const content = text(item.content, 20_000)
      return label && content ? { label, content } : null
    }).filter((option): option is { label: string; content: string } => option !== null) : []
    const rubric = Array.isArray(row.scoringRubric) ? row.scoringRubric.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const criterion = text((item as Record<string, unknown>).criterion, 2_000)
      const points = (item as Record<string, unknown>).points
      return criterion && Number.isSafeInteger(points) && (points as number) >= 1 ? { criterion, points: points as number } : null
    }).filter((item): item is { criterion: string; points: number } => item !== null) : []
    if (!type || !title || !answer || !analysis) return null
    if (type === 'choice' && (options.map(option => option.label).join('') !== 'ABCD' || !/^[A-D]$/.test(answer))) return null
    if (type === 'fill_blank' && options.length > 0) return null
    if (type === 'written_response' && (options.length > 0 || rubric.length < 2)) return null
    return { type, title, options, answer, analysis, difficulty, ...(type === 'written_response' ? { scoringRubric: rubric } : {}) }
  }
}

function text(value: unknown, max: number) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max ? value.trim() : null
}
