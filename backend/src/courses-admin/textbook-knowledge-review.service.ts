import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { open, readFile } from 'node:fs/promises'
import { structuredSourceIdentityMatches, type TextbookStructure } from './textbook-structured-content'
import {
  offlineRecapCodes,
  offlineStructureCodes,
  readPrivateGrade7RecapStructureCandidates,
  readPrivateOfflineStructureCandidate,
  readPrivateOtherOfflineStructureCandidates,
  readPrivateStructureCandidate,
  type PrivateOfflineStructureCandidate,
} from './textbook-structure-candidate-storage'
import type { PrismaClient } from '@prisma/client'
import { bindGrade9MathStructureDraft, structureDraftHash } from '../knowledge-admin/grade9-math-structured-manifest'
import { DOCUMENT_VERSION_SOURCE_STORAGE, type DocumentVersionSourceStorage } from '../knowledge-admin/document-versioning.ports'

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
export type SourceReason = 'no_binding' | 'multiple_bindings' | 'stale_version' | 'wrong_knowledge_base' | 'no_section' | 'source_file_missing' | null
export type PointDetail = {
  id: number; name: string; courseId: number; chapterId: number; path: { id: number; title: string; type: string }[]
  description: string | null; bodyState: 'present' | 'missing'; sourcePrecision: 'lesson_candidate' | 'ambiguous' | 'missing'; sourceReason: SourceReason
  source: ReviewSource | null; canPass: boolean; review: ReviewResult; structure: TextbookStructure | null
}
type ReviewInput = { actorId: number; activeRole: string; knowledgePointId: number; expectedRevision: number; decision: ReviewDecision; note: string; confirmedBindingId?: number }

@Injectable()
export class TextbookKnowledgeReviewService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(DOCUMENT_VERSION_SOURCE_STORAGE) private readonly sourceStorage: Pick<DocumentVersionSourceStorage, 'resolveImmutablePath'>) {}

  async reviewKnowledgePoint(input: ReviewInput): Promise<ReviewResult> {
    this.positive(input.actorId, 'actorId')
    this.positive(input.knowledgePointId, 'knowledgePointId')
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw new BadRequestException('expectedRevision 必须是非负整数')
    if (!['pass', 'problem', 'pending'].includes(input.decision)) throw new BadRequestException('复核结论不合法')
    if (typeof input.note !== 'string' || input.note.trim().length > 2000) throw new BadRequestException('复核备注不合法')
    const note = input.note.trim()
    if (input.decision === 'problem' && !note) throw new BadRequestException('有问题时必须填写原因')
    if (input.decision === 'pass') this.positive(input.confirmedBindingId, 'confirmedBindingId')
    let verifiedSource: { contentHash: string; identity: string } | null = null
    if (input.decision === 'pass') {
      const candidate = await (this.prisma as any).$transaction(async (tx: any) => {
        const point = await this.point(tx, input.knowledgePointId)
        await this.authorize(tx, input.actorId, input.activeRole, point.chapter.course.defaultKnowledgeBaseId, true)
        const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId: point.id } })
        if ((current?.revision ?? 0) !== input.expectedRevision) throw new ConflictException('复核记录已更新，请刷新后重试')
        const source = this.validSource(point, await this.bindings(tx, point.sourceLessonId))
        if (!this.hasReviewableBody(point.description)) throw new BadRequestException('正文缺失或仅有占位说明，不能通过')
        if (!source || source.id !== input.confirmedBindingId) throw new BadRequestException('必须显式确认当前唯一有效的教材小节绑定')
        return { source, contentHash: this.hash(point.description), identity: this.sourceIdentity(point, source) }
      }, { isolationLevel: 'RepeatableRead' })
      if (!await this.sourceAvailable(candidate.source)) throw new BadRequestException('原书源文件不可用，不能通过')
      verifiedSource = candidate
    }
    try {
      return await (this.prisma as any).$transaction(async (tx: any) => {
        await tx.$queryRawUnsafe('SELECT id FROM public.knowledge_points WHERE id = $1 FOR UPDATE', input.knowledgePointId)
        const point = await this.point(tx, input.knowledgePointId)
        await this.authorize(tx, input.actorId, input.activeRole, point.chapter.course.defaultKnowledgeBaseId, true)
        const bindings = await this.bindings(tx, point.sourceLessonId)
        const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId: point.id } })
        const revision = current?.revision ?? 0
        if (revision !== input.expectedRevision) throw new ConflictException('复核记录已更新，请刷新后重试')

        const source = this.validSource(point, bindings)
        if (input.decision === 'pass') {
          if (!this.hasReviewableBody(point.description)) throw new BadRequestException('正文缺失或仅有占位说明，不能通过')
          if (!source || source.id !== input.confirmedBindingId) throw new BadRequestException('必须显式确认当前唯一有效的教材小节绑定')
          if (!verifiedSource || this.hash(point.description) !== verifiedSource.contentHash
            || this.sourceIdentity(point, source) !== verifiedSource.identity) throw new ConflictException('正文或原书来源已变化，请刷新后重试')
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

  async getReviewStatus(knowledgePointId: number, actorId: number, activeRole: string): Promise<ReviewResult> {
    this.positive(knowledgePointId, 'knowledgePointId')
    this.positive(actorId, 'actorId')
    const snapshot = await (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, activeRole, point.chapter.course.defaultKnowledgeBaseId, false)
      const bindings = await this.bindings(tx, point.sourceLessonId)
      const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId } })
      return { point, current, source: this.validSource(point, bindings) }
    }, { isolationLevel: 'RepeatableRead' })
    let { source } = snapshot
    if (source && !await this.sourceAvailable(source)) source = null
    return this.effectiveReview(snapshot.point, snapshot.current, source)
  }

  async getPointDetail(knowledgePointId: number, actorId: number, activeRole: string): Promise<PointDetail> {
    this.positive(knowledgePointId, 'knowledgePointId')
    this.positive(actorId, 'actorId')
    const snapshot = await (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, activeRole, point.chapter.course.defaultKnowledgeBaseId, false)
      const bindings = await this.bindings(tx, point.sourceLessonId)
      const { source, reason } = this.sourceStatus(point, bindings)
      const candidateBinding = this.sourceStatus(point, bindings, true).source
      const versionStructure = await this.readVersionStructure(tx, candidateBinding)
      let structure = versionStructure || await readPrivateStructureCandidate(point.chapter.course.id, point.sourceLessonId, candidateBinding ? this.publicSource(candidateBinding) : null)
      if (structure && !await this.structureIdentity(tx, structure, candidateBinding.documentVersion.document.knowledgeBaseId)) structure = null
      if (source) await this.authorize(tx, actorId, activeRole, source.documentVersion.document.knowledgeBaseId, false)
      const current = await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId } })
      const chapters = await tx.chapter.findMany({ where: { courseId: point.chapter.course.id }, select: { id: true, parentId: true, title: true, type: true } })
      return { point, source, reason, current, chapters, structure, versionStructure: Boolean(versionStructure), versionBinding: versionStructure ? candidateBinding : null }
    }, { isolationLevel: 'RepeatableRead' })
    const { point, current, chapters } = snapshot
    let { source, reason } = snapshot
    let { structure } = snapshot
    if (source && !await this.sourceAvailable(source)) { source = null; reason = 'source_file_missing' }
    if (structure && !(snapshot.versionStructure
      ? await this.versionStructureSourceAvailable(structure, snapshot.versionBinding)
      : await this.structuredCandidateSourceAvailable(structure))) structure = null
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
      description: point.description, bodyState: this.hasReviewableBody(point.description) ? 'present' : 'missing',
      sourcePrecision: reason === 'multiple_bindings' ? 'ambiguous' : source ? 'lesson_candidate' : 'missing', sourceReason: reason,
      source: source ? this.publicSource(source) : null,
      canPass: Boolean(this.hasReviewableBody(point.description) && source), review: this.effectiveReview(point, current, source), structure,
    }
  }

  async getOfflineSection(courseId: number, sectionCode: string, actorId: number, activeRole: string) {
    this.positive(courseId,'courseId');this.positive(actorId,'actorId')
    if(!offlineStructureCodes().includes(sectionCode))throw new NotFoundException('未建课时的原书独立节点不存在')
    await this.authorizeOfflineCourse(courseId,actorId,activeRole)
    const stored = await readPrivateOfflineStructureCandidate(courseId,sectionCode)
    if (!stored) throw new NotFoundException('独立原书候选不存在或已损坏')
    return (await this.validateOfflineSections(courseId,actorId,activeRole,[[sectionCode,stored]]))[0]
  }

  private async authorizeOfflineCourse(courseId: number, actorId: number, activeRole: string) {
    await (this.prisma as any).$transaction(async (tx: any) => {
      const course = await tx.course.findUnique({ where: { id: courseId } })
      if (!course) throw new NotFoundException('教材不存在')
      await this.authorize(tx,actorId,activeRole,course.defaultKnowledgeBaseId,false)
    }, { isolationLevel: 'RepeatableRead' })
  }

  /**
   * Validate candidates that were read from the same private sidecar snapshot.
   * Callers decide whether a set is an all-or-hidden package; this method keeps
   * the database identity check and immutable source check on that same set.
   */
  private async validateOfflineSections(courseId: number, actorId: number, activeRole: string, entries: readonly (readonly [string, PrivateOfflineStructureCandidate])[]) {
    const snapshot = await (this.prisma as any).$transaction(async(tx:any)=>{
      const course=await tx.course.findUnique({where:{id:courseId}})
      if(!course)throw new NotFoundException('教材不存在')
      await this.authorize(tx,actorId,activeRole,course.defaultKnowledgeBaseId,false)
      const sections: any[] = []
      for (const [sectionCode, stored] of entries) {
        const lesson=await tx.chapter.findUnique({where:{id:stored.anchorLessonId}})
        if(!lesson||lesson.courseId!==courseId||lesson.type!=='lesson')throw new NotFoundException('教材来源锚已失效')
        const binding=this.sourceStatus({sourceLessonId:lesson.id,chapter:{course}},await this.bindings(tx,lesson.id),true).source
        const candidate=stored.candidate
        if(!binding||candidate.source.bindingDocumentVersionRef!==binding.documentVersion.versionRef||candidate.source.bindingSectionVersionRef!==binding.sectionVersion.sectionRef||!await this.structureIdentity(tx,candidate,course.defaultKnowledgeBaseId))throw new NotFoundException('教材来源版本已变化')
        sections.push({courseId,sectionCode,title:candidate.title,bindingState:'unbound_course_source_anchor' as const,structure:candidate})
      }
      return sections
    },{isolationLevel:'RepeatableRead'})
    if (!(await Promise.all(snapshot.map((section: any) => this.structuredCandidateSourceAvailable(section.structure)))).every(Boolean)) {
      throw new NotFoundException('独立原书候选来源文件不可用或已损坏')
    }
    return snapshot
  }

  async getStructuredSourceFile(knowledgePointId: number, actorId: number, activeRole: string, expectedBatchId: unknown, offlineSectionCode?: string) {
    this.positive(knowledgePointId, 'knowledgePointId'); this.positive(actorId, 'actorId')
    const resolved = offlineSectionCode ? { structure: (await this.getOfflineSection(knowledgePointId,offlineSectionCode,actorId,activeRole)).structure, versionStructure: false, versionBinding: null } : await (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, activeRole, point.chapter.course.defaultKnowledgeBaseId, false)
      const binding = this.sourceStatus(point, await this.bindings(tx, point.sourceLessonId), true).source
      const versionStructure = await this.readVersionStructure(tx, binding)
      const candidate = versionStructure || await readPrivateStructureCandidate(point.chapter.course.id, point.sourceLessonId, binding ? this.publicSource(binding) : null)
      if (!candidate) throw new NotFoundException('当前没有有效结构候选原书')
      if (!await this.structureIdentity(tx, candidate, binding.documentVersion.document.knowledgeBaseId)) throw new NotFoundException('候选原书与知识库登记不匹配')
      if (candidate.batchId !== expectedBatchId) throw new ConflictException('结构候选已变化，请刷新')
      if (!/^[a-f0-9]{64}$/.test(candidate.source.pdfHash)) throw new NotFoundException('候选原书哈希缺失')
      return { structure: candidate, versionStructure: Boolean(versionStructure), versionBinding: versionStructure ? binding : null }
    }, { isolationLevel: 'RepeatableRead' })
    const { structure } = resolved
    if(structure.batchId!==expectedBatchId)throw new ConflictException('结构候选已变化，请刷新')
    const source = resolved.versionStructure
      ? await this.versionStructureSourceAvailable(structure, resolved.versionBinding)
      : await this.structuredCandidateSourceAvailable(structure)
    if (!source) throw new NotFoundException('候选原书文件不可用或已损坏')
    return { versionRef: structure.source.bindingDocumentVersionRef, storageObjectRef: source.storageObjectRef, sizeBytes: source.sizeBytes, fileName: `${structure.title}.pdf`, mediaType: 'application/pdf' }
  }

  async getSourceFile(knowledgePointId: number, actorId: number, activeRole: string, expectedVersionRef: unknown): Promise<{ versionRef: string; storageObjectRef: string; fileName: string; mediaType: string; sizeBytes: number }> {
    this.positive(knowledgePointId, 'knowledgePointId')
    this.positive(actorId, 'actorId')
    if (typeof expectedVersionRef !== 'string' || !expectedVersionRef.trim()) throw new BadRequestException('expectedVersionRef 必须是非空版本引用')
    return (this.prisma as any).$transaction(async (tx: any) => {
      const point = await this.point(tx, knowledgePointId)
      await this.authorize(tx, actorId, activeRole, point.chapter.course.defaultKnowledgeBaseId, false)
      const source = this.validSource(point, await this.bindings(tx, point.sourceLessonId))
      if (!source) throw new NotFoundException('当前知识点没有唯一有效的原书来源')
      await this.authorize(tx, actorId, activeRole, source.documentVersion.document.knowledgeBaseId, false)
      if (expectedVersionRef !== source.documentVersion.versionRef) throw new ConflictException('原书版本已变化，请刷新后重试')
      return { versionRef: source.documentVersion.versionRef, storageObjectRef: source.documentVersion.source.storageObjectRef,
        fileName: source.documentVersion.source.fileNameSnapshot, mediaType: source.documentVersion.source.mediaType,
        sizeBytes: source.documentVersion.source.sizeBytes }
    }, { isolationLevel: 'RepeatableRead' })
  }

  async listBooks(actorId: number, activeRole: string, filters: { gradeId?: number; subjectId?: number; textbookId?: number; page?: number; pageSize?: number } = {}) {
    this.positive(actorId, 'actorId')
    for (const key of ['gradeId', 'subjectId', 'textbookId'] as const) if (filters[key] !== undefined) this.positive(filters[key], key)
    const page = filters.page ?? 1
    const pageSize = filters.pageSize ?? 10
    this.positive(page, 'page')
    if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) throw new BadRequestException('pageSize 必须为 1–20')
    const snapshot = await (this.prisma as any).$transaction(async (tx: any) => {
      const access = await this.readScope(tx, actorId, activeRole)
      const where = {
        textbookId: filters.textbookId ?? { not: null },
        ...(access.superAdmin ? {} : { defaultKnowledgeBaseId: { in: access.knowledgeBaseIds } }),
        ...(filters.gradeId ? { gradeId: filters.gradeId } : {}),
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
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
      return { total, courses, bindings }
    }, { isolationLevel: 'RepeatableRead' })
    const { total, courses, bindings } = snapshot
    const byLesson = new Map<number, any[]>()
    for (const binding of bindings) byLesson.set(binding.lessonId, [...(byLesson.get(binding.lessonId) ?? []), binding])
    const inspectedSources = new Map<string, Promise<number | null>>()
    const items = await Promise.all(courses.map(async (course: any) => {
      const counts = { total: 0, pass: 0, problem: 0, pending: 0, needsReReview: 0, missingBody: 0 }
      const nodes = new Map<number, any>()
      for (const chapter of course.chapters) nodes.set(chapter.id, { id: chapter.id, parentId: chapter.parentId, title: chapter.title, type: chapter.type, sortOrder: chapter.sortOrder, knowledgePoints: [], children: [] })
      const lessonFor = (chapter: any): number | null => {
        const seen = new Set<number>()
        let cursor = chapter
        while (cursor && !seen.has(cursor.id)) {
          seen.add(cursor.id)
          if (cursor.type === 'lesson') return cursor.id
          cursor = cursor.parentId ? course.chapters.find((item: any) => item.id === cursor.parentId) : null
        }
        return null
      }
      for (const chapter of course.chapters) {
        const node = nodes.get(chapter.id)
        const sourceLessonId = lessonFor(chapter)
        for (const point of chapter.knowledgePoints) {
          let source = this.validSource({ ...point, sourceLessonId, chapter: { course } }, sourceLessonId ? byLesson.get(sourceLessonId) ?? [] : [])
          if (source && point.textbookReview && point.textbookReview.status !== 'pending'
            && !await this.sourceAvailable(source, inspectedSources)) source = null
          const status = this.effectiveReview(point, point.textbookReview, source).status
          const bodyState = this.hasReviewableBody(point.description) ? 'present' : 'missing'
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
        textbookName: course.textbook?.name ?? null, counts, chapters, offlineSections: await this.listOfflineSections(course.id,actorId,activeRole) }
    }))
    return { page, pageSize, total, hasMore: page * pageSize < total, items }
  }

  private async listOfflineSections(courseId: number, actorId: number, activeRole: string) {
    try { await this.authorizeOfflineCourse(courseId,actorId,activeRole) }
    catch { return [] }
    const recaps = await readPrivateGrade7RecapStructureCandidates(courseId)
    const otherCandidates = await readPrivateOtherOfflineStructureCandidates(courseId,!recaps)
    const visible = new Map<string, { sectionCode: string; title: string }>()
    // The four recaps must be validated as one package. A storage race, one bad
    // sidecar, one stale source, or one failed source object suppresses all four.
    if (recaps && offlineRecapCodes.every(code => recaps.has(code))) {
      try {
        const sections = await this.validateOfflineSections(courseId,actorId,activeRole,offlineRecapCodes.map(code => [code,recaps.get(code)!] as const))
        for (const section of sections) visible.set(section.sectionCode,{sectionCode:section.sectionCode,title:section.title})
      } catch { /* the group remains hidden until it can be read and validated together */ }
    }
    const others = await Promise.all([...otherCandidates].map(async ([sectionCode, stored]) => {
      try { return (await this.validateOfflineSections(courseId,actorId,activeRole,[[sectionCode,stored]]))[0] } catch { return null }
    }))
    for (const section of others) if (section) visible.set(section.sectionCode,{sectionCode:section.sectionCode,title:section.title})
    return offlineStructureCodes().flatMap(sectionCode => visible.has(sectionCode) ? [visible.get(sectionCode)!] : [])
  }

  private async structureIdentity(tx: any, candidate: TextbookStructure, knowledgeBaseId: number): Promise<boolean> {
    const original = await tx.knowledgeDocument.findUnique({ where: { id: candidate.source.pdfDocumentId } })
    const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: candidate.source.contentDocumentVersionRef }, include: { document: true } })
    return structuredSourceIdentityMatches(candidate, knowledgeBaseId, original, version)
  }

  private async point(tx: any, id: number): Promise<any> {
    const point = await tx.knowledgePoint.findUnique({ where: { id }, select: { id: true, name: true, chapterId: true, description: true, chapter: { select: {
      id: true, parentId: true, type: true, course: { select: { id: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true } },
    } } } })
    if (!point?.chapter?.course) throw new NotFoundException('知识点不存在')
    let chapter = point.chapter
    const seen = new Set<number>()
    while (chapter && !seen.has(chapter.id)) {
      seen.add(chapter.id)
      if (chapter.type === 'lesson') return { ...point, sourceLessonId: chapter.id }
      if (!chapter.parentId) break
      chapter = await tx.chapter.findUnique({ where: { id: chapter.parentId }, select: { id: true, parentId: true, type: true, courseId: true } })
      if (chapter?.courseId !== point.chapter.course.id) break
    }
    return { ...point, sourceLessonId: null }
  }

  private bindings(tx: any, lessonId: number | null): Promise<any[]> {
    if (!lessonId) return Promise.resolve([])
    return tx.courseContentScopeBinding.findMany({ where: { lessonId, status: 'active' }, take: 2, select: this.bindingSelect() })
  }

  private async readVersionStructure(tx: any, binding: any): Promise<TextbookStructure | null> {
    if (!binding || binding.documentVersion.sourceFileHash !== '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
      || binding.documentVersion.document.knowledgeBaseId !== 70) return null
    const content = await tx.documentVersionContent.findFirst({
      where: { documentVersionId: binding.documentVersionId, AND: [
        { metadata: { path: ['textbookChapterNo'], equals: binding.outlineVersion.chapterNo } },
        { metadata: { path: ['textbookSectionNo'], equals: binding.sectionVersion.sectionNo } },
      ] }, orderBy: { sortOrder: 'asc' }, select: { metadata: true },
    })
    const metadata = content?.metadata
    const draft = metadata?.textbookStructureDraft
    if (!draft || metadata.structureDraftHash !== structureDraftHash(draft)
      || !/^[a-f0-9]{64}$/.test(metadata.structureManifestHash) || draft.title !== binding.sectionVersion.sectionTitle) return null
    const versionRef = binding.documentVersion.versionRef
    return bindGrade9MathStructureDraft(draft, {
      pdfHash: binding.documentVersion.sourceFileHash, pdfDocumentId: binding.documentVersion.document.id,
      manifestHash: metadata.structureManifestHash, sourceMode: 'registered_pdf',
      contentDocumentVersionRef: versionRef, bindingDocumentVersionRef: versionRef,
      bindingSectionVersionRef: binding.sectionVersion.sectionRef,
    }, { documentVersionRef: versionRef, sectionVersionRef: binding.sectionVersion.sectionRef })
  }

  private bindingSelect(): any {
    return {
      id: true, lessonId: true, status: true, sectionVersionId: true, documentVersionId: true,
      sectionVersion: { select: { id: true, sectionNo: true, sectionTitle: true, sectionRef: true, pageNumber: true } },
      outlineVersion: { select: { chapterNo: true } },
      documentVersion: { select: { id: true, versionRef: true, status: true, sourceFileHash: true, source: { select: { storageObjectRef: true, fileNameSnapshot: true, mediaType: true, sizeBytes: true, sha256: true } }, document: { select: {
        id: true, knowledgeBaseId: true, currentReadyVersionId: true,
        knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } },
      } } } },
    }
  }

  private validSource(point: any, bindings: any[]): any | null {
    return this.sourceStatus(point, bindings).source
  }

  private sourceStatus(point: any, bindings: any[], allowManifest = false): { source: any | null; reason: SourceReason } {
    if (!bindings.length) return { source: null, reason: 'no_binding' }
    if (bindings.length !== 1) return { source: null, reason: 'multiple_bindings' }
    const binding = bindings[0]
    const version = binding.documentVersion
    const document = version?.document
    const course = point.chapter.course
    const base = document?.knowledgeBase
    if (binding.status !== 'active' || !point.sourceLessonId || binding.lessonId !== point.sourceLessonId) return { source: null, reason: 'no_binding' }
    if (!binding.sectionVersionId || binding.sectionVersion?.id !== binding.sectionVersionId) return { source: null, reason: 'no_section' }
    if (version?.status !== 'ready' || version.id !== binding.documentVersionId || version.id !== document?.currentReadyVersionId) return { source: null, reason: 'stale_version' }
    if (!course.textbookId || !course.defaultKnowledgeBaseId || document.knowledgeBaseId !== course.defaultKnowledgeBaseId
      || base?.gradeId !== course.gradeId || base?.subjectId !== course.subjectId || base?.textbookId !== course.textbookId) return { source: null, reason: 'wrong_knowledge_base' }
    if (!version.source?.storageObjectRef || !version.source?.fileNameSnapshot || !(allowManifest ? ['pdf', 'application/pdf', 'json', 'application/json'] : ['pdf', 'application/pdf']).includes(version.source?.mediaType?.toLowerCase())
      || !Number.isSafeInteger(version.source?.sizeBytes) || version.source.sizeBytes < 1) return { source: null, reason: 'source_file_missing' }
    const digest = version.source.sha256
    if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest) || version.sourceFileHash !== digest
      || version.source.storageObjectRef !== `sha256/${digest.slice(0, 2)}/${digest}`) return { source: null, reason: 'source_file_missing' }
    return { source: binding, reason: null }
  }

  private async sourceAvailable(binding: any, cache?: Map<string, Promise<number | null>>): Promise<boolean> {
    const source = binding.documentVersion.source
    let inspected = cache?.get(source.storageObjectRef)
    if (!inspected) {
      inspected = this.sourceStorage.resolveImmutablePath(source.storageObjectRef).then(value => value.sizeBytes).catch(() => null)
      cache?.set(source.storageObjectRef, inspected)
    }
    return (await inspected) === source.sizeBytes
  }

  /**
   * The candidate sidecar is never enough to expose textbook content. Both
   * immutable ingress objects are re-checked before any candidate leaves this
   * service. `resolveImmutablePath` is the private storage boundary: the local
   * adapter rejects a missing, escaped, symlinked, size-invalid, or SHA-mismatched
   * object before returning its trusted path.
   */
  private async structuredCandidateSourceAvailable(structure: TextbookStructure): Promise<{ storageObjectRef: string; sizeBytes: number } | null> {
    const pdfHash = structure.source?.pdfHash
    const manifestHash = structure.source?.manifestHash
    if (!/^[a-f0-9]{64}$/.test(pdfHash) || !/^[a-f0-9]{64}$/.test(manifestHash)) return null
    const storageObjectRef = `sha256/${pdfHash.slice(0, 2)}/${pdfHash}`
    const manifestObjectRef = `sha256/${manifestHash.slice(0, 2)}/${manifestHash}`
    try {
      const [pdf, manifest] = await Promise.all([
        this.sourceStorage.resolveImmutablePath(storageObjectRef),
        this.sourceStorage.resolveImmutablePath(manifestObjectRef),
      ])
      const [isPdf, manifestValue] = await Promise.all([
        this.isPdfFile(pdf.trustedPath),
        readFile(manifest.trustedPath, 'utf8').then(JSON.parse).catch(() => null),
      ])
      if (!isPdf || manifestValue?.source?.sha256 !== pdfHash) return null
      return { storageObjectRef, sizeBytes: pdf.sizeBytes }
    } catch {
      return null
    }
  }

  /**
   * Grade 9 structures persisted on a ready document version carry their
   * canonical body and draft hash in that version's JSONB metadata. The
   * manifest hash is an audit fingerprint, not a second stored object: import
   * deliberately removes the uploaded manifest after writing the version.
   * Callers select this path only after structureIdentity verified the active
   * version and retain that transaction's current PDF binding for this check.
   */
  private async versionStructureSourceAvailable(structure: TextbookStructure, binding: any): Promise<{ storageObjectRef: string; sizeBytes: number } | null> {
    const pdfHash = structure.source?.pdfHash
    const source = binding?.documentVersion?.source
    if (structure.source?.sourceMode !== 'registered_pdf' || !/^[a-f0-9]{64}$/.test(pdfHash)
      || source?.storageObjectRef !== `sha256/${pdfHash.slice(0, 2)}/${pdfHash}` || source?.sha256 !== pdfHash
      || !['pdf', 'application/pdf'].includes(source?.mediaType?.toLowerCase())
      || !Number.isSafeInteger(source?.sizeBytes) || source.sizeBytes < 1) return null
    const storageObjectRef = `sha256/${pdfHash.slice(0, 2)}/${pdfHash}`
    try {
      const pdf = await this.sourceStorage.resolveImmutablePath(storageObjectRef)
      if (pdf.sizeBytes !== source.sizeBytes || !await this.isPdfFile(pdf.trustedPath)) return null
      return { storageObjectRef, sizeBytes: pdf.sizeBytes }
    } catch {
      return null
    }
  }

  private async isPdfFile(trustedPath: string): Promise<boolean> {
    let handle: Awaited<ReturnType<typeof open>> | null = null
    try {
      handle = await open(trustedPath, 'r')
      const header = Buffer.alloc(1024)
      const { bytesRead } = await handle.read(header, 0, header.length, 0)
      return header.subarray(0, bytesRead).includes(Buffer.from('%PDF-'))
    } catch {
      return false
    } finally {
      await handle?.close().catch(() => undefined)
    }
  }

  private sourceIdentity(point: any, source: any): string {
    const course = point.chapter.course
    const version = source.documentVersion
    return JSON.stringify([point.chapterId, point.sourceLessonId, course.id, course.gradeId, course.subjectId,
      course.textbookId, course.defaultKnowledgeBaseId, source.id, source.lessonId, source.sectionVersionId,
      source.sectionVersion.sectionRef, source.sectionVersion.pageNumber, source.documentVersionId,
      version.versionRef, version.document.id, version.document.currentReadyVersionId, version.document.knowledgeBaseId,
      version.sourceFileHash, version.source.storageObjectRef, version.source.sha256, version.source.sizeBytes,
      version.source.fileNameSnapshot, version.source.mediaType])
  }

  private async authorize(tx: any, actorId: number, activeRole: string, knowledgeBaseId: number | null, write: boolean): Promise<void> {
    const membership = await this.activeMembership(tx, actorId, activeRole)
    const roleName = membership.role?.name
    if (roleName === 'admin_super') return
    const codes = new Set(membership.role?.permissions?.map((entry: any) => entry.permission?.code) ?? [])
    if (!((write ? roleName === 'admin_authorized' : roleName === 'admin_authorized' || roleName === 'teacher')
      && codes.has('course:view') && (!write || codes.has('course:edit')) && codes.has('knowledge_base:view') && knowledgeBaseId)) throw new ForbiddenException('无权复核该知识点')
    const grants = await tx.knowledgeBasePermission.findMany({ where: {
      knowledgeBaseId, OR: this.knowledgeBaseGrants(actorId, membership.roleId),
      permissionLevel: { in: ['view', 'edit', 'manage', 'audit'] },
    }, select: { id: true }, take: 1 })
    if (!grants.length) throw new ForbiddenException('无权读取该知识库的文档版本')
  }

  private async readScope(tx: any, actorId: number, activeRole: string): Promise<{ superAdmin: boolean; knowledgeBaseIds: number[] }> {
    const membership = await this.activeMembership(tx, actorId, activeRole)
    if (membership.role?.name === 'admin_super') return { superAdmin: true, knowledgeBaseIds: [] }
    const codes = new Set(membership.role?.permissions?.map((entry: any) => entry.permission?.code) ?? [])
    if (!(['admin_authorized', 'teacher'].includes(membership.role?.name)
      && codes.has('course:view') && codes.has('knowledge_base:view'))) throw new ForbiddenException('无权读取教材复核')
    const grants = await tx.knowledgeBasePermission.findMany({ where: {
      OR: this.knowledgeBaseGrants(actorId, membership.roleId),
      permissionLevel: { in: ['view', 'edit', 'manage', 'audit'] },
    }, select: { knowledgeBaseId: true } })
    return { superAdmin: false, knowledgeBaseIds: [...new Set<number>(grants.map((grant: any) => grant.knowledgeBaseId as number))] }
  }

  private async activeMembership(tx: any, actorId: number, activeRole: string): Promise<any> {
    if (!['admin_super', 'admin_authorized', 'teacher'].includes(activeRole)) throw new ForbiddenException('无权读取教材复核')
    const memberships = await tx.userRole.findMany({ where: { userId: actorId, role: { name: activeRole } }, include: {
      role: { select: { name: true, permissions: { include: { permission: { select: { code: true } } } } } },
    } })
    const membership = memberships.find((candidate: any) => candidate.role?.name === activeRole)
    if (!membership) throw new ForbiddenException('无权读取教材复核')
    return membership
  }

  private knowledgeBaseGrants(actorId: number, roleId: unknown) {
    return [{ grantType: 'user', grantId: actorId }, ...(Number.isSafeInteger(roleId) ? [{ grantType: 'role', grantId: roleId }] : [])]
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
      (current.status === 'pass' && (!this.hasReviewableBody(point.description) || !source || source.id !== current.bindingId)) ||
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
  private hasReviewableBody(value: string | null | undefined): boolean {
    // Reject the exact legacy bootstrap placeholder, not arbitrary short teaching text.
    const text = (value ?? '').replace(/\s+/gu, '')
    return Boolean(text && text !== '本课历史教材RAG的学习主题，用于定位学习轮次和可保存答题卡。')
  }
  private positive(value: unknown, name: string): void { if (!Number.isSafeInteger(value) || (value as number) <= 0) throw new BadRequestException(`${name} 必须是正整数`) }
}
