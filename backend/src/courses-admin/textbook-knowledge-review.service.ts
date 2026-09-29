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
export type ReviewSource = { bindingId: number; documentId: number; documentVersionId: number; documentVersionRef: string; sectionVersionRef: string; pageNumber: number | null }
export type PointDetail = {
  id: number; name: string; courseId: number; chapterId: number; path: { id: number; title: string; type: string }[]
  description: string | null; bodyState: 'present' | 'missing'; sourcePrecision: 'lesson_candidate' | 'ambiguous' | 'missing'
  source: ReviewSource | null; canPass: boolean; review: ReviewResult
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
      return this.effectiveReview(point, current, source)
    }, { isolationLevel: 'RepeatableRead' })
  }

  async getPointDetail(knowledgePointId: number, actorId: number): Promise<PointDetail> {
    this.positive(knowledgePointId, 'knowledgePointId')
    this.positive(actorId, 'actorId')
    return (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, point.chapter.course.defaultKnowledgeBaseId, false)
      const bindings = await this.bindings(tx, point.chapterId)
      const source = this.validSource(point, bindings)
      if (source) await this.authorize(tx, actorId, source.documentVersion.document.knowledgeBaseId, false)
      const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId } })
      const chapters = await tx.chapter.findMany({ where: { courseId: point.chapter.course.id }, select: { id: true, parentId: true, title: true, type: true } })
      const byId = new Map<number, any>(chapters.map((chapter: any) => [chapter.id, chapter]))
      const path: PointDetail['path'] = []
      const seen = new Set<number>()
      let chapter = byId.get(point.chapterId)
      while (chapter && !seen.has(chapter.id)) {
        seen.add(chapter.id)
        path.unshift({ id: chapter.id, title: chapter.title, type: chapter.type })
        chapter = chapter.parentId ? byId.get(chapter.parentId) : undefined
      }
      return {
        id: point.id, name: point.name, courseId: point.chapter.course.id, chapterId: point.chapterId, path,
        description: point.description, bodyState: point.description?.trim() ? 'present' : 'missing',
        sourcePrecision: bindings.length > 1 ? 'ambiguous' : source ? 'lesson_candidate' : 'missing',
        source: source ? this.publicSource(source) : null,
        canPass: Boolean(point.description?.trim() && source), review: this.effectiveReview(point, current, source),
      }
    }, { isolationLevel: 'RepeatableRead' })
  }

  async getSourceFileDocumentId(knowledgePointId: number, actorId: number): Promise<number> {
    this.positive(knowledgePointId, 'knowledgePointId')
    this.positive(actorId, 'actorId')
    return (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, point.chapter.course.defaultKnowledgeBaseId, false)
      const source = this.validSource(point, await this.bindings(tx, point.chapterId))
      if (!source) throw new NotFoundException('当前知识点没有唯一有效的原书来源')
      await this.authorize(tx, actorId, source.documentVersion.document.knowledgeBaseId, false)
      return source.documentVersion.document.id
    }, { isolationLevel: 'RepeatableRead' })
  }

  async listBooks(actorId: number, filters: { gradeId?: number; subjectId?: number; textbookId?: number; page?: number; pageSize?: number } = {}) {
    this.positive(actorId, 'actorId')
    for (const key of ['gradeId', 'subjectId', 'textbookId'] as const) if (filters[key] !== undefined) this.positive(filters[key], key)
    const page = filters.page ?? 1
    const pageSize = filters.pageSize ?? 10
    this.positive(page, 'page')
    if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) throw new BadRequestException('pageSize 必须为 1–20')
    return (this.prisma as any).$transaction(async (tx: any) => {
      const access = await this.readScope(tx, actorId)
      const where = {
        textbookId: filters.textbookId ?? { not: null },
        defaultKnowledgeBaseId: access.superAdmin ? { not: null } : { in: access.knowledgeBaseIds },
        ...(filters.gradeId ? { gradeId: filters.gradeId } : {}),
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
        chapters: { some: { type: 'lesson', knowledgePoints: { some: {} } } },
      }
      const total = await tx.course.count({ where })
      const courses = await tx.course.findMany({ where, orderBy: { id: 'asc' }, skip: (page - 1) * pageSize, take: pageSize,
        select: { id: true, name: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true,
          grade: { select: { name: true } }, subject: { select: { name: true } }, textbook: { select: { name: true } },
          chapters: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, parentId: true, title: true, type: true, sortOrder: true,
            knowledgePoints: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, parentId: true, name: true, sortOrder: true, description: true,
              textbookReview: { select: { status: true, revision: true, contentHash: true, documentVersionId: true, sectionVersionId: true, bindingId: true, reviewedAt: true } },
            } },
          } },
        } })
      const lessonIds = courses.flatMap((course: any) => course.chapters.filter((chapter: any) => chapter.type === 'lesson').map((chapter: any) => chapter.id))
      const bindings = lessonIds.length ? await tx.courseContentScopeBinding.findMany({ where: { lessonId: { in: lessonIds }, status: 'active' }, select: this.bindingSelect() }) : []
      const byLesson = new Map<number, any[]>()
      for (const binding of bindings) byLesson.set(binding.lessonId, [...(byLesson.get(binding.lessonId) ?? []), binding])
      const items = courses.map((course: any) => {
        const counts = { total: 0, pass: 0, problem: 0, pending: 0, needsReReview: 0, missingBody: 0 }
        const nodes = new Map<number, any>()
        for (const chapter of course.chapters) nodes.set(chapter.id, { id: chapter.id, parentId: chapter.parentId, title: chapter.title, type: chapter.type, sortOrder: chapter.sortOrder, knowledgePoints: [], children: [] })
        for (const chapter of course.chapters) {
          const node = nodes.get(chapter.id)
          for (const point of chapter.type === 'lesson' ? chapter.knowledgePoints : []) {
            const source = this.validSource({ ...point, chapterId: chapter.id, chapter: { course } }, byLesson.get(chapter.id) ?? [])
            const status = this.effectiveReview(point, point.textbookReview, source).status
            const bodyState = point.description?.trim() ? 'present' : 'missing'
            counts.total++
            if (bodyState === 'missing') counts.missingBody++
            if (status === 'needs_re_review') counts.needsReReview++
            else counts[status as 'pass' | 'problem' | 'pending']++
            node.knowledgePoints.push({ id: point.id, parentId: point.parentId, name: point.name, sortOrder: point.sortOrder, status, bodyState })
          }
        }
        const chapters: any[] = []
        for (const chapter of course.chapters) {
          const node = nodes.get(chapter.id)
          const parent = chapter.parentId ? nodes.get(chapter.parentId) : null
          if (parent) parent.children.push(node)
          else chapters.push(node)
        }
        return { courseId: course.id, courseName: course.name, gradeId: course.gradeId, gradeName: course.grade?.name ?? null,
          subjectId: course.subjectId, subjectName: course.subject?.name ?? null, textbookId: course.textbookId,
          textbookName: course.textbook?.name ?? null, counts, chapters }
      })
      return { page, pageSize, total, hasMore: page * pageSize < total, items }
    }, { isolationLevel: 'RepeatableRead' })
  }

  private async point(tx: any, id: number): Promise<any> {
    const point = await tx.knowledgePoint.findUnique({ where: { id }, select: { id: true, name: true, chapterId: true, description: true, chapter: { select: {
      id: true, type: true, course: { select: { id: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true } },
    } } } })
    if (!point || point.chapter?.type !== 'lesson') throw new NotFoundException('知识点不存在或未归属课时')
    return point
  }

  private bindings(tx: any, lessonId: number): Promise<any[]> {
    return tx.courseContentScopeBinding.findMany({ where: { lessonId, status: 'active' }, take: 2, select: this.bindingSelect() })
  }

  private bindingSelect(): any {
    return {
      id: true, lessonId: true, status: true, sectionVersionId: true, documentVersionId: true,
      sectionVersion: { select: { id: true, sectionRef: true, pageNumber: true } },
      documentVersion: { select: { id: true, versionRef: true, status: true, document: { select: {
        id: true, knowledgeBaseId: true, currentReadyVersionId: true,
        knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } },
      } } } },
    }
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

  private async readScope(tx: any, actorId: number): Promise<{ superAdmin: boolean; knowledgeBaseIds: number[] }> {
    const roles = await tx.userRole.findMany({ where: { userId: actorId }, include: { role: { select: { name: true, permissions: { include: { permission: { select: { code: true } } } } } } } })
    if (roles.some((membership: any) => membership.role?.name === 'admin_super')) return { superAdmin: true, knowledgeBaseIds: [] }
    const codes = new Set(roles.flatMap((membership: any) => membership.role?.permissions?.map((entry: any) => entry.permission?.code) ?? []))
    if (!roles.some((membership: any) => membership.role?.name === 'admin_authorized') || !codes.has('course:view') || !codes.has('knowledge_base:view')) throw new ForbiddenException('无权读取教材复核')
    const roleIds = roles.map((membership: any) => membership.roleId).filter((id: unknown) => Number.isSafeInteger(id))
    const grants = await tx.knowledgeBasePermission.findMany({ where: {
      OR: [{ grantType: 'user', grantId: actorId }, ...(roleIds.length ? [{ grantType: 'role', grantId: { in: roleIds } }] : [])],
      permissionLevel: { in: ['view', 'edit', 'manage', 'audit'] },
    }, select: { knowledgeBaseId: true } })
    return { superAdmin: false, knowledgeBaseIds: [...new Set<number>(grants.map((grant: any) => grant.knowledgeBaseId as number))] }
  }

  private publicSource(source: any): ReviewSource {
    return { bindingId: source.id, documentId: source.documentVersion.document.id, documentVersionId: source.documentVersionId,
      documentVersionRef: source.documentVersion.versionRef, sectionVersionRef: source.sectionVersion.sectionRef,
      pageNumber: source.sectionVersion.pageNumber ?? null }
  }

  private effectiveReview(point: any, current: any, source: any | null): ReviewResult {
    if (!current) return { status: 'pending', revision: 0, reviewedAt: null, contentHash: null,
      documentVersionRef: source?.documentVersion.versionRef ?? null, sectionVersionRef: source?.sectionVersion?.sectionRef ?? null }
    const effective = current.status !== 'pending' && (
      current.contentHash !== this.hash(point.description ?? '') ||
      (current.status === 'pass' && (!source || source.id !== current.bindingId)) ||
      (source?.documentVersionId ?? null) !== current.documentVersionId || (source?.sectionVersionId ?? null) !== current.sectionVersionId
    ) ? 'needs_re_review' : current.status
    return { ...this.result(current, source), status: effective }
  }

  private result(row: any, source: any | null): ReviewResult {
    return { status: row.status, revision: row.revision, reviewedAt: row.reviewedAt, contentHash: row.contentHash,
      documentVersionRef: source && row.documentVersionId === source.documentVersionId ? source.documentVersion.versionRef : null,
      sectionVersionRef: source && row.sectionVersionId === source.sectionVersionId ? source.sectionVersion.sectionRef : null }
  }
  private hash(value: string): string { return createHash('sha256').update(value).digest('hex') }
  private positive(value: unknown, name: string): void { if (!Number.isSafeInteger(value) || (value as number) <= 0) throw new BadRequestException(`${name} 必须是正整数`) }
}
