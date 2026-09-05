import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { StudentWrongQuestionAiAnalysisService, type UploadedWrongQuestionCard, type UploadedWrongQuestionVariant } from './student-wrong-question-ai-analysis.service'

type UploadedImage = { path: string; filename: string; originalname: string; mimetype: string; size: number }

/** Owns the upload → confirmation → five-question remediation loop. */
@Injectable()
export class StudentUploadedWrongQuestionService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly coach: StudentWrongQuestionAiAnalysisService,
  ) {}

  async recognize(userId: number, image: UploadedImage) {
    const recognized = await this.coach.recognizeUploadedQuestionImage({ mimeType: image.mimetype, data: await readFile(image.path) })
    const draft = await (this.prisma as any).studentUploadedWrongQuestionDraft.create({
      data: { userId, recognized, expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
      select: { id: true },
    })
    return { draftId: draft.id, recognized, warnings: [] }
  }

  async confirm(userId: number, body: unknown) {
    const input = confirmation(body)
    return (this.prisma as any).$transaction(async (tx: any) => {
      const draft = await tx.studentUploadedWrongQuestionDraft.findFirst({ where: { id: input.draftId, userId, status: 'recognized', expiresAt: { gt: new Date() } } })
      if (!draft) throw new NotFoundException('错题识别卡已失效，请重新上传')
      const claimed = await tx.studentUploadedWrongQuestionDraft.updateMany({ where: { id: draft.id, userId, status: 'recognized', expiresAt: { gt: new Date() } }, data: { status: 'confirming' } })
      if (claimed.count !== 1) throw new NotFoundException('错题识别卡已失效，请重新上传')
      const card = validCard(draft.recognized)
      if (input.title) card.title = input.title
      if (input.userAnswer) card.userAnswer = input.userAnswer
      const subject = card.subject ? await tx.subject.findFirst({ where: { name: card.subject }, select: { id: true } }) : null
      const pointCandidates = card.knowledgePoints.length
        ? await tx.knowledgePoint.findMany({ where: { name: { in: card.knowledgePoints }, ...(subject ? { chapter: { subjectId: subject.id } } : {}) }, select: { id: true, name: true, chapterId: true } })
        : []
      // Prefer the most specific AI label that maps to exactly one textbook point.
      const point = [...card.knowledgePoints]
        .sort((left, right) => right.length - left.length)
        .map(name => pointCandidates.filter((candidate: any) => candidate.name === name))
        .find((candidates: any[]) => candidates.length === 1)?.[0] || null
      const bank = await publicBank(tx, userId, subject?.id)
      const knowledgePointLabels = card.knowledgePoints
      const original = await createQuestion(tx, bank.id, userId, card, { sourceLabel: '学生上传', sourceRef: 'student-uploaded:pending', subjectId: subject?.id, knowledgePointId: point?.id, chapterId: point?.chapterId, knowledgePointLabels })
      const now = new Date()
      const wrong = await tx.wrongQuestion.create({ data: {
        userId, questionId: original.id, sourceType: 'student_upload', userAnswer: card.userAnswer, correctAnswer: card.correctAnswer,
        errorReason: card.errorReason.slice(0, 50), errorReasonDetail: `${card.remediation}\n\n${card.analysis}`.slice(0, 20_000), difficulty: card.difficulty,
        wrongCount: 1, isMastered: 0, lastWrongAt: now, correctionStatus: 'pending', stateVersion: 1, errorOccurrenceCount: 1, lastOccurredAt: now,
        sourceVersion: questionHash(card), sourceContentVersion: questionHash(card), uploadCoachCard: card,
      } })
      await tx.question.update({ where: { id: original.id }, data: { sourceRef: `student-uploaded:${wrong.id}` } })
      const variants = await Promise.all(card.variants.map(item => createQuestion(tx, bank.id, userId, item, { sourceLabel: '学生上传 · 变式训练', sourceRef: `wrong-question:${wrong.id}`, subjectId: subject?.id, knowledgePointId: point?.id, chapterId: point?.chapterId, knowledgePointLabels })))
      await tx.studentUploadedWrongQuestionTrainingSet.create({ data: { wrongQuestionId: wrong.id, userId, attempt: 1, questionIds: variants.map(item => item.id), status: 'active' } })
      await tx.studentUploadedWrongQuestionDraft.update({ where: { id: draft.id }, data: { status: 'confirmed' } })
      await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: { increment: 6 } } })
      return { wrongQuestionId: wrong.id, trainingAttempt: 1 }
    })
  }

  async training(userId: number, wrongQuestionId: number) {
    const set = await (this.prisma as any).studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId, status: 'active' }, orderBy: { attempt: 'desc' } })
    if (!set) throw new NotFoundException('当前没有待完成的变式训练')
    return { attempt: set.attempt, questions: await this.questions(set.questionIds) }
  }

  async submitTraining(userId: number, wrongQuestionId: number, body: unknown) {
    const answers = trainingAnswers(body)
    const outcome = await (this.prisma as any).$transaction(async (tx: any) => {
      const set = await tx.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId, status: 'active' }, orderBy: { attempt: 'desc' } })
      if (!set) throw new NotFoundException('当前没有待完成的变式训练')
      const ids = questionIds(set.questionIds)
      if (answers.length !== 5 || new Set(answers.map(item => item.questionId)).size !== 5 || answers.some(item => !ids.includes(item.questionId))) throw new BadRequestException('请完成当前全部五道训练题')
      const questions = await tx.question.findMany({ where: { id: { in: ids } }, select: { id: true, correctAnswer: true, analysis: true } })
      if (questions.length !== 5) throw new BadRequestException('训练题数据不完整，请重新生成')
      const results = ids.map(id => {
        const question = questions.find((item: any) => item.id === id)!
        const answer = answers.find(item => item.questionId === id)!.answer
        return { questionId: id, correct: normalized(answer) === normalized(question.correctAnswer), correctAnswer: question.correctAnswer, analysis: question.analysis || '' }
      })
      const mastered = results.every(item => item.correct)
      await tx.studentUploadedWrongQuestionTrainingSet.update({ where: { id: set.id }, data: { status: mastered ? 'mastered' : 'retry_required', submittedAnswers: results } })
      if (mastered) await tx.wrongQuestion.update({ where: { id: wrongQuestionId, userId }, data: { wrongCount: 0, isMastered: 1, masteredAt: new Date(), correctionStatus: 'resolved', resolvedAt: new Date() } })
      return { mastered, results, attempt: set.attempt, setId: set.id }
    })
    if (outcome.mastered) return { ...outcome, retryRequired: false }
    let nextAttempt: number
    try {
      nextAttempt = await this.createRetryTraining(userId, wrongQuestionId, outcome.attempt, outcome.results)
    } catch {
      await (this.prisma as any).studentUploadedWrongQuestionTrainingSet.update({ where: { id: outcome.setId }, data: { status: 'active' } })
      throw new BadRequestException('变式训练生成失败，已保留本轮结果，请稍后重新提交')
    }
    return { ...outcome, retryRequired: true, nextAttempt }
  }

  private async createRetryTraining(userId: number, wrongQuestionId: number, attempt: number, results: Array<{ questionId: number; correct: boolean }>) {
    const wrong = await (this.prisma as any).wrongQuestion.findFirst({ where: { id: wrongQuestionId, userId }, include: { question: true } })
    if (!wrong) throw new NotFoundException('错题不存在')
    const card = validCard(wrong.uploadCoachCard)
    const variants = await this.coach.generateUploadedVariants(card, results)
    return (this.prisma as any).$transaction(async (tx: any) => {
      const existing = await tx.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { wrongQuestionId, userId, attempt: attempt + 1 }, select: { attempt: true } })
      if (existing) return existing.attempt
      const original = await tx.question.findUnique({ where: { id: wrong.questionId }, select: { questionBankId: true, subjectId: true, knowledgePointId: true, chapterId: true } })
      if (!original) throw new BadRequestException('原错题数据不完整')
      const created = await Promise.all(variants.map(item => createQuestion(tx, original.questionBankId, userId, item, { sourceLabel: '学生上传 · 变式训练', sourceRef: `wrong-question:${wrongQuestionId}`, subjectId: original.subjectId, knowledgePointId: original.knowledgePointId, chapterId: original.chapterId })))
      await tx.studentUploadedWrongQuestionTrainingSet.create({ data: { wrongQuestionId, userId, attempt: attempt + 1, questionIds: created.map(item => item.id), status: 'active' } })
      await tx.questionBank.update({ where: { id: original.questionBankId }, data: { totalQuestions: { increment: 5 } } })
      return attempt + 1
    })
  }

  private async questions(value: unknown) {
    const ids = questionIds(value)
    const found = await (this.prisma as any).question.findMany({ where: { id: { in: ids } }, include: { options: { orderBy: { sortOrder: 'asc' } } } })
    if (found.length !== 5) throw new BadRequestException('训练题数据不完整，请重新生成')
    return ids.map(id => {
      const item = found.find((question: any) => question.id === id)!
      return { id: item.id, title: item.title, type: item.type, options: item.options.map((option: any) => ({ label: option.label, content: option.content })) }
    })
  }
}

async function publicBank(tx: any, userId: number, subjectId?: number) {
  const existing = await tx.questionBank.findFirst({ where: { name: '学生上传公共题库', subjectId: subjectId || null }, select: { id: true } })
  return existing || tx.questionBank.create({ data: { name: '学生上传公共题库', description: '仅展示“学生上传”的已确认题目；上传者身份和作答记录不公开。', subjectId: subjectId || null, status: 1, createdById: userId }, select: { id: true } })
}
async function createQuestion(tx: any, bankId: number, userId: number, item: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'difficulty' | 'correctAnswer' | 'analysis' | 'options'> | UploadedWrongQuestionVariant, meta: { sourceLabel: string; sourceRef: string; subjectId?: number | null; knowledgePointId?: number | null; chapterId?: number | null; knowledgePointLabels?: string[] }) {
  const optionRows = item.options.map((option, sortOrder) => ({ label: option.label, content: option.content, isCorrect: option.label === item.correctAnswer || option.content === item.correctAnswer ? 1 : 0, sortOrder }))
  return tx.question.create({ data: {
    questionBankId: bankId, type: item.type, title: item.title, correctAnswer: item.correctAnswer, analysis: item.analysis || null, difficulty: item.difficulty, status: 1,
    origin: 'student_uploaded', sourceRef: meta.sourceRef, sourceLabel: meta.sourceLabel, reviewStatus: 'approved', reviewVersion: 1, authoringState: 'published_ready', createdById: userId,
    subjectId: meta.subjectId || null, knowledgePointId: meta.knowledgePointId || null, chapterId: meta.chapterId || null,
    content: { schemaVersion: 'student-uploaded-question.v1', publicAttribution: '学生上传', knowledgePoints: meta.knowledgePointLabels || [] }, contentHash: questionHash(item),
    ...(meta.knowledgePointId ? { knowledgePoints: { create: [{ knowledgePointId: meta.knowledgePointId }] } } : {}), options: { create: optionRows },
  } })
}
function confirmation(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('错题确认信息不正确'); const body = value as Record<string, unknown>; if (!Number.isSafeInteger(body.draftId) || Number(body.draftId) < 1) throw new BadRequestException('错题识别卡已失效，请重新上传'); return { draftId: Number(body.draftId), title: boundedText(body.title, 20_000), userAnswer: boundedText(body.userAnswer, 20_000) } }
function trainingAnswers(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray((value as any).answers)) throw new BadRequestException('请提交五道训练题的答案'); return (value as any).answers.map((item: any) => { if (!Number.isSafeInteger(item?.questionId) || item.questionId < 1 || typeof item.answer !== 'string' || !item.answer.trim() || item.answer.length > 20_000) throw new BadRequestException('训练答案格式不正确'); return { questionId: item.questionId, answer: item.answer.trim() } }) }
function boundedText(value: unknown, max: number) { return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : undefined }
function questionIds(value: unknown): number[] { if (!Array.isArray(value) || value.length !== 5 || value.some(id => !Number.isSafeInteger(id) || id < 1)) throw new BadRequestException('训练题数据不完整，请重新生成'); return value }
function normalized(value: string) { return value.replace(/\s+/g, '').toUpperCase() }
function isCard(value: unknown): value is UploadedWrongQuestionCard { return !!value && typeof value === 'object' && 'variants' in value }
function validCard(value: unknown): UploadedWrongQuestionCard { if (!isCard(value) || !Array.isArray(value.variants) || value.variants.length !== 5 || !value.title || !value.correctAnswer || !hasRequiredVariantMix(value.variants)) throw new BadRequestException('错题识别卡内容不完整，请重新上传'); return structuredClone(value) }
function hasRequiredVariantMix(variants: UploadedWrongQuestionVariant[]) { const counts = variants.reduce((result, item) => ({ ...result, [item.level || 'missing']: (result[item.level || 'missing'] || 0) + 1 }), {} as Record<string, number>); return counts.basic === 2 && counts.intermediate === 2 && counts.advanced === 1 && Object.keys(counts).length === 3 }
function questionHash(item: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'difficulty' | 'correctAnswer' | 'options'> | UploadedWrongQuestionVariant) { return createHash('sha256').update(JSON.stringify({ title: item.title, type: item.type, difficulty: item.difficulty, correctAnswer: item.correctAnswer, options: item.options })).digest('hex') }
