import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma, type PrismaClient } from '@prisma/client'
import type { WrongQuestionCoachingOwner } from '../../learning-core/correction/public/v1'
import type { WrongQuestionConversationSession } from '../wrong-question-conversation'
import { photoCandidateCoachingImage, photoCandidateImage, photoPageAgentView, wholePageSource, wholePageTeachingBatch } from '../photo-study/photo-candidate-source'
import type { Region } from '../photo-study/photo-study.types'
import type { CoachingState } from './question-coaching.service'
import type { CoachTarget, CoachingContext, CoachingImage, QuestionCoachingStore, SourceImagePurpose } from './question-coaching.store'

export class PrismaQuestionCoachingStore implements QuestionCoachingStore {
  constructor(private readonly prisma: PrismaClient, private readonly owner: WrongQuestionCoachingOwner, private readonly conversations?: WrongQuestionConversationSession) {}

  private async resolve(userId: number, target: CoachTarget, tx: Prisma.TransactionClient | PrismaClient = this.prisma): Promise<CoachTarget> {
    if (target.kind === 'wrong-question') {
      let candidate = await tx.photoStudyCandidate?.findFirst({ where: { wrongQuestionId: target.id, batch: { userId } }, include: { session: true } })
      const seen = new Set<string>()
      while (candidate?.status === 'superseded') {
        if (seen.has(candidate.id) || seen.size >= 20) throw new ConflictException({ message: '识别版本关系待核对，请返回本次上传', recovery: { batchId: candidate.batchId } })
        seen.add(candidate.id)
        const successors = (candidate.lineage as any)?.successorIds
        if (!Array.isArray(successors) || successors.length !== 1) throw new ConflictException({ message: '题目已拆分或合并，请从本次上传选题核对', recovery: { batchId: candidate.batchId } })
        candidate = await tx.photoStudyCandidate.findFirst({ where: { id: successors[0], batch: { userId } }, include: { session: true } })
        if (!candidate) throw new ConflictException('后继题目待核对，请返回本次上传')
        if (candidate.status !== 'superseded' && !candidate.session) throw new ConflictException({ message: '新版本待核对或学习，请从本次上传继续', recovery: { batchId: candidate.batchId } })
      }
      if (candidate?.session) return { kind: 'photo-session', id: candidate.session.id }
      const linked = await tx.photoStudySession?.findFirst({ where: { userId, candidate: { wrongQuestionId: target.id } }, select: { id: true } })
      return linked ? { kind: 'photo-session', id: linked.id } : target
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target.id)) throw new BadRequestException('编号无效')
    return target
  }

  async load(userId: number, requested: CoachTarget): Promise<CoachingContext> {
    const target = await this.resolve(userId, requested)
    if (target.kind === 'photo-session') {
      const row = await this.prisma.photoStudySession.findFirst({ where: { id: target.id, userId, candidate: { batch: { userId } } }, include: { user: { select: { studentProfile: { select: { grade: { select: { name: true } } } } } }, candidate: { include: { batch: { select: { mode: true, contractVersion: true } } } } } })
      if (!row) throw new NotFoundException('学习会话不存在')
      const card = row.candidate.card as any
      if (!card?.title || typeof card.correctAnswer !== 'string') throw new BadRequestException('题卡不完整，请重新识别')
      const desktopPhotoSolve = requested.kind === 'photo-session' && wholePageTeachingBatch(row.candidate.batch)
      const evidence = row.candidate.recognitionEvidence as { complete?: unknown; missing?: unknown } | null
      const photoMissingReadingMaterial = desktopPhotoSolve && evidence?.complete === false && Array.isArray(evidence.missing)
        && evidence.missing.some(item => typeof item === 'string' && /阅读(?:原文|材料|短文|文章|篇章)|(?:短文|文章|篇章|[A-ZＡ-Ｚ]\s*篇)原文/.test(item))
      return { id: row.id, userId, target, photoStudyOrigin: true, desktopPhotoSolve, photoMissingReadingMaterial, mobilePhotoSolve: requested.kind === 'photo-session' && row.candidate.batch.mode === 'solve', coachingRevision: row.revision, wrongQuestionId: requested.kind === 'wrong-question' ? requested.id : row.candidate.wrongQuestionId, coachingState: { ...(row.coachingState as any), ...(row.candidate.status === 'superseded' ? { historicalVersion: true } : {}) } as any, user: row.user,
        uploadCoachCard: card, userAnswer: card.userAnswer, correctAnswer: card.correctAnswer, difficulty: card.difficulty || 2, errorReason: card.errorReason,
        question: { title: card.title, type: card.type, options: card.options || [], analysis: card.analysis, subject: card.subject ? { name: card.subject } : null, knowledgePoints: (card.knowledgePoints || []).map((name: string) => ({ knowledgePoint: { name } })) },
        hasSourceImage: !!wholePageSource(row.candidate) || Array.isArray(row.candidate.regions) && row.candidate.regions.length > 0,
        readConversation: async () => null, readTraining: async () => null, readHistory: async () => [],
      }
    }
    const id = target.id
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId, photoSupersededAt: null }, include: { photoStudyCandidate: { select: { regions: true, source: true } }, user: { select: { studentProfile: { select: { grade: { select: { name: true } } } } } }, question: { include: { options: { orderBy: { sortOrder: 'asc' } }, subject: true, knowledgePoints: { include: { knowledgePoint: true } } } } } })
    if (!row) throw new NotFoundException('错题不存在')
    const source = await this.prisma.studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: id }, select: { id: true } })
    return { ...row, coachingState: row.coachingState as any, target, photoStudyOrigin: !!row.photoStudyCandidate,
      question: row.photoStudyCandidate ? { ...row.question, analysis: (row.uploadCoachCard as any)?.analysis || null } : row.question,
      hasSourceImage: !!source || !!(row.photoStudyCandidate && wholePageSource(row.photoStudyCandidate)) || (Array.isArray(row.photoStudyCandidate?.regions) && row.photoStudyCandidate.regions.length > 0),
      runConversationAction: this.conversations ? async (body, stream) => {
        await this.conversations!.requireTarget(userId, id)
        await this.conversations!.action(userId, id, body, stream)
      } : undefined,
      readConversation: async () => this.conversations ? this.conversations.read(userId, id) : null,
      readTraining: async () => {
        const set = await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'desc' } })
        if (!set || set.status !== 'active') return set
        const ids = set.questionIds
        if (!Array.isArray(ids) || ![1, 5].includes(ids.length) || ids.some(id => !Number.isSafeInteger(id) || Number(id) < 1)) throw new BadRequestException('训练题数据不完整，请重新生成')
        const questions = await this.prisma.question.findMany({ where: { id: { in: ids as number[] } }, include: { options: { orderBy: { sortOrder: 'asc' } } } })
        if (questions.length !== ids.length) throw new BadRequestException('训练题数据不完整，请重新生成')
        return { ...set, publicTraining: { attempt: set.attempt, questions: (ids as number[]).map(id => {
          const q = questions.find(item => item.id === id)!
          return { id: q.id, title: q.title, type: q.type, options: q.options.map(({ label, content }) => ({ label, content })), ...((q.content as any)?.diagram ? { diagram: (q.content as any).diagram } : {}) }
        }) } }
      },
      readHistory: () => this.prisma.studentUploadedWrongQuestionTrainingSet.findMany({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'asc' } }),
    }
  }

  async compareAndSwap(userId: number, target: CoachTarget, expected: CoachingState | null, next: CoachingState, expectedRevision?: number): Promise<CoachingState> {
    return this.save(this.prisma, userId, target, expected, next, expectedRevision)
  }

  private async save(tx: Prisma.TransactionClient | PrismaClient, userId: number, requested: CoachTarget, expected: CoachingState | null, next: CoachingState, expectedRevision?: number): Promise<CoachingState> {
    const target = await this.resolve(userId, requested, tx)
    const clean = JSON.parse(JSON.stringify(next))
    if (target.kind === 'wrong-question') {
      try { return await this.owner.save(userId, target.id, expected, clean, tx) as CoachingState }
      catch (error) {
        if ((error as { code?: string }).code === 'idempotency_conflict') throw new ConflictException('学习进度已更新，请同步后继续')
        throw error
      }
    }
    const saved = await tx.photoStudySession.updateMany({ where: { id: target.id, userId, ...(expectedRevision !== undefined ? { revision: expectedRevision } : {}), candidate: { batch: { userId }, status: { not: 'superseded' } }, coachingState: { equals: expected as any ?? Prisma.DbNull } }, data: { coachingState: clean, revision: { increment: 1 } } })
    if (saved.count !== 1) throw new ConflictException('学习进度已更新，请同步后继续')
    return clean
  }

  async saveImageAndState(userId: number, requested: CoachTarget, image: CoachingImage, expected: CoachingState | null, next: CoachingState, expectedRevision?: number): Promise<CoachingState> {
    return this.prisma.$transaction(async tx => {
      const target = await this.resolve(userId, requested, tx)
      const saved = target.kind === 'photo-session'
        ? await tx.photoStudyCoachingImage.create({ data: { sessionId: target.id, mimeType: image.mimeType, data: image.data } })
        : await tx.wrongQuestionCoachingImage.create({ data: { wrongQuestionId: target.id, mimeType: image.mimeType, data: image.data } })
      const state = structuredClone(next)
      state.messages[state.messages.length - 2].imageId = saved.id
      return this.save(tx, userId, target, expected, state, expectedRevision)
    })
  }

  async readImage(userId: number, requested: CoachTarget, imageId: number): Promise<CoachingImage> {
    const row = await this.load(userId, requested), target = row.target
    const image = target.kind === 'photo-session'
      ? await this.prisma.photoStudyCoachingImage.findFirst({ where: { id: imageId, sessionId: target.id } })
      : await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: imageId, wrongQuestionId: target.id } })
    if (!image) throw new NotFoundException('图片不存在')
    return { mimeType: image.mimeType, data: Buffer.from(image.data) }
  }

  readSourceImage(userId: number, requested: CoachTarget, purpose?: SourceImagePurpose): Promise<CoachingImage>
  readSourceImage(userId: number, requested: CoachTarget, purpose: 'coaching-model'): Promise<CoachingImage | undefined>
  async readSourceImage(userId: number, requested: CoachTarget, purpose?: SourceImagePurpose | 'coaching-model'): Promise<CoachingImage | undefined> {
    const target = await this.resolve(userId, requested)
    const preview = purpose === 'wrong-book-preview' && requested.kind === 'wrong-question'
    if (target.kind === 'wrong-question') {
      const candidate = await this.prisma.photoStudyCandidate?.findFirst({ where: { wrongQuestionId: target.id, batch: { userId }, wrongQuestion: { userId } }, include: { batch: { include: { pages: true } } } })
      if (candidate) return purpose === 'coaching-model' ? photoCandidateCoachingImage(candidate, candidate.batch.pages) : photoCandidateImage(candidate, candidate.batch.pages, preview && candidate.batch.mode === 'solve')
      await this.load(userId, target)
      const image = await this.prisma.studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: target.id }, select: { mimeType: true, data: true } })
      if (!image) throw new NotFoundException('原题图片不存在')
      return { mimeType: image.mimeType, data: Buffer.from(image.data) }
    }
    const session = await this.prisma.photoStudySession.findFirst({ where: { id: target.id, userId, candidate: { batch: { userId } } }, include: { candidate: { include: { batch: { include: { pages: true } } } } } })
    if (!session) throw new NotFoundException('学习会话不存在')
    const { candidate } = session
    const { batch } = candidate
    if (purpose === 'coaching-model') {
      if (requested.kind === 'wrong-question' || batch.mode === 'collect') return photoCandidateCoachingImage(candidate, batch.pages)
      if (wholePageTeachingBatch(batch)) {
        const source = wholePageSource(candidate)
        const page = source && batch.pages.find(item => item.id === source.pageId)
        const view = photoPageAgentView(page?.agentState)
        const frame = view?.status === 'ready' ? view.questionFrames?.find(item => item.candidateId === candidate.id) : undefined
        const primary = frame?.regions[0]
        if (page && frame && primary && (primary.rect.width < page.width || primary.rect.height < page.height)
          && frame.regions.every(({ pageId, rect }) =>
            pageId === page.id && rect.x + rect.width <= page.width && rect.y + rect.height <= page.height)) {
          const hasLinkedMaterial = Array.isArray(candidate.regions) && (candidate.regions as Region[]).some(region =>
            region?.role === 'material' && region.pageId !== page.id && batch.pages.some(item => item.id === region.pageId))
          if (frame.regions.length > 1 || hasLinkedMaterial) {
            const scoped = await photoCandidateCoachingImage(candidate, batch.pages)
            if (scoped) return scoped
          }
        }
      }
    }
    return photoCandidateImage(candidate, batch.pages, preview && batch.mode === 'solve')
  }
}
