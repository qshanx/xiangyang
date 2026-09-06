import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { canonicalReviewedQuestionContentHash, isCompleteReviewedQuestionContent } from '../learning-core/content/implementation/reviewed-question-content'

type ImportedOption = { label: string; content: string; isCorrect: number }
type ImportedQuestion = {
  externalId: string
  chapterNo: number
  sectionNo: string
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'
  title: string
  options: ImportedOption[]
  correctAnswer: string
  analysis: string
  difficulty: 1 | 2 | 3
  source: { relativePath: string; sha256: string; pageStart: number; pageEnd: number; paperName: string; originalQuestionNo: string; originalOrder: number }
  provenance: 'original' | 'original_with_supplemented_analysis' | 'ai_generated'
}

type ImportManifest = { schemaVersion: 1; sourceBundleRef: string; questions: ImportedQuestion[]; unresolved?: Array<{ relativePath: string; reason: string; pageStart?: number; pageEnd?: number }> }

const QUESTION_TYPES = new Set(['single_choice', 'multiple_choice', 'true_false', 'fill_blank'])

function text(value: unknown, field: string, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new BadRequestException(`题库清单字段不合法：${field}`)
  return value.trim()
}

function positiveInteger(value: unknown, field: string) {
  if (!Number.isSafeInteger(value) || (value as number) < 1) throw new BadRequestException(`题库清单字段不合法：${field}`)
  return value as number
}

function normalizedPath(value: unknown) {
  const path = text(value, 'source.relativePath', 500).normalize('NFC').replace(/\\/g, '/')
  if (path.startsWith('/') || path.split('/').some(part => !part || part === '.' || part === '..')) throw new BadRequestException('题库来源路径不合法')
  return path
}

function compactSourceLabel(question: ImportedQuestion) {
  const value = `${question.source.paperName}·第${question.source.originalQuestionNo}题·${question.source.relativePath} 第${question.source.pageStart}-${question.source.pageEnd}页`
  return value.length <= 200 ? value : value.slice(0, 200)
}

@Injectable()
export class CurriculumQuestionBankImportService {
  constructor(@Inject('PRISMA') private readonly prisma: any) {}

  async import(courseId: number, actorId: number, raw: unknown) {
    if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(actorId) || actorId < 1) throw new BadRequestException('题库导入参数不合法')
    const manifest = this.manifest(raw)
    return this.prisma.$transaction((tx: any) => this.importInTransaction(tx, courseId, actorId, manifest))
  }

  private async importInTransaction(tx: any, courseId: number, actorId: number, manifest: ImportManifest) {
    const course = await tx.course.findUnique({
      where: { id: courseId },
      select: { id: true, gradeId: true, subjectId: true, defaultKnowledgeBaseId: true, grade: { select: { name: true } }, subject: { select: { name: true } }, textbook: { select: { name: true } } },
    })
    if (!course) throw new NotFoundException('课程不存在')
    if (course.grade?.name !== '三年级' || course.subject?.name !== '数学' || !course.textbook?.name?.includes('人教') || !course.defaultKnowledgeBaseId) {
      throw new ConflictException('仅能向三年级上册数学·人教版教材课程导入题库')
    }
    const bundle = await tx.curriculumSourceBundle.findUnique({ where: { bundleRef: manifest.sourceBundleRef }, select: { knowledgeBaseId: true, manifest: true } })
    if (!bundle || bundle.knowledgeBaseId !== course.defaultKnowledgeBaseId) throw new ConflictException('题库来源资料包不属于本课程教材知识库')
    const sourceFiles = this.sourceFiles(bundle.manifest)
    const structure = await this.courseStructure(tx, courseId)
    const current = await tx.questionBank.findUnique({ where: { courseId }, select: { id: true } })
    const bank = current ?? await tx.questionBank.create({ data: {
      name: '三年级上册数学·人教版章节题库', courseId, gradeId: course.gradeId, subjectId: course.subjectId, status: 1, createdById: actorId,
      description: '已审核导入的章节练习与测试题；每题保留原试卷、题号和页码。',
    } })
    let imported = 0
    let replayed = 0
    for (const question of manifest.questions) {
      const sourceFile = sourceFiles.get(question.source.relativePath)
      if (!sourceFile || sourceFile !== question.source.sha256) throw new ConflictException(`题目来源未在原始资料包中核验：${question.externalId}`)
      const lesson = structure.get(`${question.chapterNo}/${question.sectionNo}`)
      if (!lesson) throw new ConflictException(`题目没有可用课时关联：${question.externalId}`)
      const sourceRef = `curriculum:${manifest.sourceBundleRef}:${question.externalId}`
      const existing = await tx.question.findFirst({ where: { sourceRef }, select: { id: true } })
      if (existing) { replayed += 1; continue }
      const sourceLabel = compactSourceLabel(question)
      const origin = question.provenance === 'ai_generated' ? 'curriculum_ai_generated' : 'curriculum_original'
      const content = {
        format: 'curriculum-question/v1',
        provenance: question.provenance,
        source: { bundleRef: manifest.sourceBundleRef, ...question.source },
      }
      const reviewed = {
        type: question.type, title: question.title, correctAnswer: question.correctAnswer, analysis: question.analysis, difficulty: question.difficulty,
        chapterId: lesson.lessonId, knowledgePointId: lesson.knowledgePointId, origin, sourceLabel, content, options: question.options,
      }
      if (!isCompleteReviewedQuestionContent(reviewed)) throw new BadRequestException(`题目内容不完整，不能发布：${question.externalId}`)
      const contentHash = canonicalReviewedQuestionContentHash(reviewed)
      const created = await tx.question.create({ data: {
        questionBankId: bank.id, type: question.type, title: question.title, content, analysis: question.analysis, correctAnswer: question.correctAnswer,
        difficulty: question.difficulty, status: 1, origin, sourceRef, sourceLabel, reviewStatus: 'approved', reviewedById: actorId, reviewedAt: new Date(), reviewVersion: 1,
        contentHash, authoringState: 'published_ready', contentVersion: 1, placementVersion: 1, sortOrder: question.source.originalOrder,
        chapterId: lesson.lessonId, knowledgePointId: lesson.knowledgePointId, gradeId: course.gradeId, subjectId: course.subjectId, createdById: actorId,
      } })
      if (question.options.length) await tx.questionOption.createMany({ data: question.options.map((option, index) => ({ questionId: created.id, label: option.label, content: option.content, isCorrect: option.isCorrect, sortOrder: index + 1 })) })
      await tx.questionKnowledgePoint.create({ data: { questionId: created.id, knowledgePointId: lesson.knowledgePointId } })
      await tx.questionReviewEvent.create({ data: {
        questionId: created.id, fromStatus: 'pending_review', toStatus: 'approved', contentHash, reviewVersion: 1, adminRef: `user:${actorId}`, adminId: actorId,
        reason: question.provenance === 'original_with_supplemented_analysis' ? '原题保留，补充解析已单独标记并审核' : '教材配套原题已核验导入',
        idempotencyKey: `curriculum:${manifest.sourceBundleRef.slice(-48)}:${question.externalId}`.slice(0, 160), commandHash: contentHash,
      } })
      await tx.auditLog.create({ data: { userId: actorId, auditType: 'curriculum_question_import', targetType: 'question', targetId: created.id, action: 'publish_verified_curriculum_question', afterValue: { sourceRef, provenance: question.provenance, lessonId: lesson.lessonId, knowledgePointId: lesson.knowledgePointId }, isSuspicious: 0 } })
      imported += 1
    }
    if (imported) {
      const totalQuestions = await tx.question.count({ where: { questionBankId: bank.id } })
      await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions } })
    }
    await tx.auditLog.create({ data: { userId: actorId, auditType: 'curriculum_question_import', targetType: 'question_bank', targetId: bank.id, action: 'import_verified_curriculum_batch', afterValue: { sourceBundleRef: manifest.sourceBundleRef, imported, replayed, unresolved: manifest.unresolved?.length || 0 }, isSuspicious: 0 } })
    return { questionBankId: bank.id, imported, replayed, unresolved: manifest.unresolved?.length || 0 }
  }

  private async courseStructure(tx: any, courseId: number) {
    const units = await tx.chapter.findMany({
      where: { courseId, parentId: null, type: 'unit' }, orderBy: { sortOrder: 'asc' },
      select: { sortOrder: true, children: { where: { type: 'lesson' }, orderBy: { sortOrder: 'asc' }, select: { id: true, sortOrder: true, knowledgePoints: { orderBy: { sortOrder: 'asc' }, select: { id: true } } } } },
    })
    const results = new Map<string, { lessonId: number; knowledgePointId: number }>()
    for (const unit of units) for (const lesson of unit.children) {
      const knowledgePointId = lesson.knowledgePoints[0]?.id
      if (!knowledgePointId) continue
      results.set(`${unit.sortOrder + 1}/${unit.sortOrder + 1}.${lesson.sortOrder + 1}`, { lessonId: lesson.id, knowledgePointId })
    }
    return results
  }

  private sourceFiles(value: unknown) {
    const files = value && typeof value === 'object' && !Array.isArray(value) ? (value as any).files : undefined
    if (!Array.isArray(files)) throw new ConflictException('原始资料包清单损坏')
    const result = new Map<string, string>()
    for (const item of files) {
      if (!item || typeof item !== 'object' || typeof item.path !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256 || '')) continue
      result.set(item.path, item.sha256)
    }
    return result
  }

  private manifest(value: unknown): ImportManifest {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('题库清单不是有效对象')
    const input = value as any
    if (input.schemaVersion !== 1 || typeof input.sourceBundleRef !== 'string' || !/^curriculum-source-bundle:[0-9a-f-]{36}$/.test(input.sourceBundleRef) || !Array.isArray(input.questions) || input.questions.length < 1 || input.questions.length > 200) {
      throw new BadRequestException('题库清单结构不合法')
    }
    const seen = new Set<string>()
    const questions = input.questions.map((item: unknown) => this.question(item, seen))
    const unresolved = input.unresolved === undefined ? undefined : this.unresolved(input.unresolved)
    return { schemaVersion: 1, sourceBundleRef: input.sourceBundleRef, questions, ...(unresolved ? { unresolved } : {}) }
  }

  private question(value: unknown, seen: Set<string>): ImportedQuestion {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('题目清单条目不合法')
    const item = value as any
    const externalId = text(item.externalId, 'externalId', 80)
    if (!/^[A-Za-z0-9._:-]+$/.test(externalId) || seen.has(externalId)) throw new BadRequestException('题目 externalId 必须唯一且只含安全字符')
    seen.add(externalId)
    if (!QUESTION_TYPES.has(item.type)) throw new BadRequestException(`题型暂不支持：${externalId}`)
    if (!['original', 'original_with_supplemented_analysis', 'ai_generated'].includes(item.provenance)) throw new BadRequestException(`题目来源标记不合法：${externalId}`)
    if (![1, 2, 3].includes(item.difficulty)) throw new BadRequestException(`题目难度不合法：${externalId}`)
    const rawOptions = item.options === undefined ? [] : item.options
    if (!Array.isArray(rawOptions) || rawOptions.length > 8) throw new BadRequestException(`题目选项不合法：${externalId}`)
    const options = rawOptions.map((option: unknown) => {
      if (!option || typeof option !== 'object' || Array.isArray(option)) throw new BadRequestException(`题目选项不合法：${externalId}`)
      const data = option as any
      if (![0, 1].includes(data.isCorrect)) throw new BadRequestException(`题目选项答案不合法：${externalId}`)
      return { label: text(data.label, 'option.label', 10), content: text(data.content, 'option.content', 5_000), isCorrect: data.isCorrect }
    })
    if (new Set(options.map(option => option.label)).size !== options.length) throw new BadRequestException(`题目选项标号重复：${externalId}`)
    const source = item.source
    if (!source || typeof source !== 'object' || Array.isArray(source)) throw new BadRequestException(`题目来源不合法：${externalId}`)
    const pageStart = positiveInteger(source.pageStart, 'source.pageStart')
    const pageEnd = positiveInteger(source.pageEnd, 'source.pageEnd')
    if (pageEnd < pageStart || !/^[a-f0-9]{64}$/.test(source.sha256 || '')) throw new BadRequestException(`题目来源页码或哈希不合法：${externalId}`)
    return {
      externalId, chapterNo: positiveInteger(item.chapterNo, 'chapterNo'), sectionNo: text(item.sectionNo, 'sectionNo', 20), type: item.type,
      title: text(item.title, 'title', 20_000), options, correctAnswer: text(item.correctAnswer, 'correctAnswer', 2_000), analysis: text(item.analysis, 'analysis', 20_000), difficulty: item.difficulty,
      provenance: item.provenance,
      source: { relativePath: normalizedPath(source.relativePath), sha256: source.sha256, pageStart, pageEnd, paperName: text(source.paperName, 'source.paperName', 100), originalQuestionNo: text(source.originalQuestionNo, 'source.originalQuestionNo', 30), originalOrder: positiveInteger(source.originalOrder, 'source.originalOrder') },
    }
  }

  private unresolved(value: unknown) {
    if (!Array.isArray(value) || value.length > 5_000) throw new BadRequestException('待整理清单不合法')
    return value.map((item: unknown) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new BadRequestException('待整理清单条目不合法')
      const data = item as any
      return { relativePath: normalizedPath(data.relativePath), reason: text(data.reason, 'unresolved.reason', 500), ...(data.pageStart === undefined ? {} : { pageStart: positiveInteger(data.pageStart, 'unresolved.pageStart') }), ...(data.pageEnd === undefined ? {} : { pageEnd: positiveInteger(data.pageEnd, 'unresolved.pageEnd') }) }
    })
  }
}
