import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'

export type ReviewDecision = 'pass' | 'problem' | 'pending'
export type ReviewResult = {
  status: ReviewDecision | 'needs_re_review'
  revision: number
  reviewedAt: Date | null
  contentHash: string | null
  documentVersionRef: string | null
  sectionVersionRef: string | null
}
type ReviewInput = { actorId: number; knowledgePointId: number; expectedRevision: number; decision: ReviewDecision; note: string; confirmedBindingId?: number }

@Injectable()
export class TextbookKnowledgeReviewService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async reviewKnowledgePoint(input: ReviewInput): Promise<ReviewResult> {
    this.positive(input.actorId, 'actorId')
    this.positive(input.knowledgePointId, 'knowledgePointId')
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw new BadRequestException('expectedRevision 必须是非负整数')
    if (!['pass', 'problem', 'pending'].includes(input.decision)) throw new BadRequestException('复核结论不合法')
    if (typeof input.note !== 'string' || input.note.trim().length > 2000) throw new BadRequestException('复核备注不合法')
    const note = input.note.trim()
    if (input.decision === 'problem' && !note) throw new BadRequestException('有问题时必须填写原因')
    if (input.decision === 'pass') this.positive(input.confirmedBindingId, 'confirmedBindingId')
    try {
      return await (this.prisma as any).$transaction(async (tx: any) => {
        await tx.$queryRawUnsafe('SELECT id FROM public.knowledge_points WHERE id = $1 FOR UPDATE', input.knowledgePointId)
        const point = await this.point(tx, input.knowledgePointId)
        await this.authorize(tx, input.actorId, point.chapter.course.defaultKnowledgeBaseId, true)
        const bindings = await this.bindings(tx, point.chapterId)
        const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId: point.id } })
        const revision = current?.revision ?? 0
        if (revision !== input.expectedRevision) throw new ConflictException('复核记录已更新，请刷新后重试')

        const source = this.validSource(point, bindings)
        if (input.decision === 'pass') {
          if (!point.description?.trim()) throw new BadRequestException('正文缺失，不能通过')
          if (!source || source.id !== input.confirmedBindingId) throw new BadRequestException('必须显式确认当前唯一有效的教材小节绑定')
        }
        const contentHash = this.hash(point.description ?? '')
        const reviewedAt = new Date()
        const data = {
          status: input.decision, revision: revision + 1, contentHash,
          documentVersionId: source?.documentVersionId ?? null,
          sectionVersionId: source?.sectionVersionId ?? null,
          bindingId: input.decision === 'pass' ? source!.id : null,
          note, reviewedById: input.actorId, reviewedAt,
        }
        if (current) {
          const updated = await tx.knowledgePointTextbookReview.updateMany({ where: { knowledgePointId: point.id, revision }, data: { ...data, revision: { increment: 1 } } })
          if (updated.count !== 1) throw new ConflictException('复核记录已更新，请刷新后重试')
        } else {
          await tx.knowledgePointTextbookReview.create({ data: { knowledgePointId: point.id, ...data } })
        }
        await tx.knowledgePointTextbookReviewEvent.create({ data: {
          knowledgePointId: point.id, revision: data.revision, oldStatus: current?.status ?? null, newStatus: input.decision,
          oldBindingId: current?.bindingId ?? null, newBindingId: data.bindingId,
          oldDocumentVersionId: current?.documentVersionId ?? null, newDocumentVersionId: data.documentVersionId,
          oldSectionVersionId: current?.sectionVersionId ?? null, newSectionVersionId: data.sectionVersionId,
          contentHash, note, reviewedById: input.actorId, reviewedAt,
        } })
        return this.result(data, source)
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      if (['P2002', 'P2034'].includes((error as { code?: string }).code ?? '')) throw new ConflictException('复核记录已更新，请刷新后重试')
      throw error
    }
  }

  async getReviewStatus(knowledgePointId: number, actorId: number): Promise<ReviewResult> {
    this.positive(knowledgePointId, 'knowledgePointId')
    this.positive(actorId, 'actorId')
    return (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, point.chapter.course.defaultKnowledgeBaseId, false)
      const bindings = await this.bindings(tx, point.chapterId)
      const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId } })
      const source = this.validSource(point, bindings)
      if (!current) return { status: 'pending', revision: 0, reviewedAt: null, contentHash: null, documentVersionRef: source?.documentVersion.versionRef ?? null, sectionVersionRef: source?.sectionVersion?.sectionRef ?? null }
      const effective = current.status !== 'pending' && (
        current.contentHash !== this.hash(point.description ?? '') ||
        (current.status === 'pass' && (!source || source.id !== current.bindingId)) ||
        (source?.documentVersionId ?? null) !== current.documentVersionId || (source?.sectionVersionId ?? null) !== current.sectionVersionId
      ) ? 'needs_re_review' : current.status
      return { ...this.result(current, source), status: effective }
    }, { isolationLevel: 'RepeatableRead' })
  }

  private async point(tx: any, id: number): Promise<any> {
    const point = await tx.knowledgePoint.findUnique({ where: { id }, select: { id: true, chapterId: true, description: true, chapter: { select: {
      id: true, type: true, course: { select: { id: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true } },
    } } } })
    if (!point || point.chapter?.type !== 'lesson') throw new NotFoundException('知识点不存在或未归属课时')
    return point
  }

  private bindings(tx: any, lessonId: number): Promise<any[]> {
    return tx.courseContentScopeBinding.findMany({ where: { lessonId, status: 'active' }, take: 2, select: {
      id: true, lessonId: true, status: true, sectionVersionId: true, documentVersionId: true,
      sectionVersion: { select: { id: true, sectionRef: true } },
      documentVersion: { select: { id: true, versionRef: true, status: true, document: { select: {
        id: true, knowledgeBaseId: true, currentReadyVersionId: true,
        knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } },
      } } } },
    } })
  }

  private validSource(point: any, bindings: any[]): any | null {
    if (bindings.length !== 1) return null
    const binding = bindings[0]
    const version = binding.documentVersion
    const document = version?.document
    const course = point.chapter.course
    const base = document?.knowledgeBase
    return binding.status === 'active' && binding.lessonId === point.chapterId && binding.sectionVersionId && binding.sectionVersion?.id === binding.sectionVersionId
      && version?.status === 'ready' && version.id === binding.documentVersionId && version.id === document?.currentReadyVersionId
      && course.textbookId && course.defaultKnowledgeBaseId && document.knowledgeBaseId === course.defaultKnowledgeBaseId
      && base?.gradeId === course.gradeId && base?.subjectId === course.subjectId && base?.textbookId === course.textbookId ? binding : null
  }

  private async authorize(tx: any, actorId: number, knowledgeBaseId: number | null, write: boolean): Promise<void> {
    const roles = await tx.userRole.findMany({ where: { userId: actorId }, include: { role: { select: { name: true, permissions: { include: { permission: { select: { code: true } } } } } } } })
    if (roles.some((membership: any) => membership.role?.name === 'admin_super')) return
    const codes = new Set(roles.flatMap((membership: any) => membership.role?.permissions?.map((entry: any) => entry.permission?.code) ?? []))
    if (!roles.some((membership: any) => membership.role?.name === 'admin_authorized')
      || !codes.has('course:view') || (write && !codes.has('course:edit')) || !codes.has('knowledge_base:view') || !knowledgeBaseId) throw new ForbiddenException('无权复核该知识点')
    const roleIds = roles.map((membership: any) => membership.roleId).filter((id: unknown) => Number.isSafeInteger(id))
    const grants = await tx.knowledgeBasePermission.findMany({ where: {
      knowledgeBaseId, OR: [{ grantType: 'user', grantId: actorId }, ...(roleIds.length ? [{ grantType: 'role', grantId: { in: roleIds } }] : [])],
      permissionLevel: { in: ['view', 'edit', 'manage', 'audit'] },
    }, select: { id: true }, take: 1 })
    if (!grants.length) throw new ForbiddenException('无权读取该知识库的文档版本')
  }

  private result(row: any, source: any | null): ReviewResult {
    return { status: row.status, revision: row.revision, reviewedAt: row.reviewedAt, contentHash: row.contentHash,
      documentVersionRef: source && row.documentVersionId === source.documentVersionId ? source.documentVersion.versionRef : null,
      sectionVersionRef: source && row.sectionVersionId === source.sectionVersionId ? source.sectionVersion.sectionRef : null }
  }
  private hash(value: string): string { return createHash('sha256').update(value).digest('hex') }
  private positive(value: unknown, name: string): void { if (!Number.isSafeInteger(value) || (value as number) <= 0) throw new BadRequestException(`${name} 必须是正整数`) }
}
