import type { PrismaClient } from '@prisma/client'
import type { ClaimTeacherTaskScopeResolutionCommand, ResolveTeacherTaskScopeCommand, ResolvedTeacherTaskScope } from '../public/v1/content-catalog.interface'
import {
  TeacherTaskScopeResolutionService,
  type TeacherTaskLegacyContent,
  type TeacherTaskScopeBinding,
  type TeacherTaskScopeResolutionRecord,
  type TeacherTaskScopeResolutionStore,
  type TeacherTaskScopeResolver,
  type TeacherTaskVersionedContent,
} from '../implementation/teacher-task-scope-resolution'

/** Prisma remains private: ContentCatalog exposes only the issued resolution receipt. */
export class PrismaTeacherTaskScopeResolver implements TeacherTaskScopeResolver {
  constructor(private readonly prisma: PrismaClient, private readonly now: () => Date = () => new Date()) {}

  async resolve(command: ResolveTeacherTaskScopeCommand): Promise<ResolvedTeacherTaskScope> {
    return (this.prisma as any).$transaction(async (tx: any) => new TeacherTaskScopeResolutionService(
      new PrismaTeacherTaskScopeResolutionStore(tx, owner(command.actor.actorId, command.classRef)), this.now,
    ).resolve(command), { isolationLevel: 'RepeatableRead' })
  }

  async claim(command: ClaimTeacherTaskScopeResolutionCommand): Promise<ResolvedTeacherTaskScope> {
    return (this.prisma as any).$transaction(async (tx: any) => new TeacherTaskScopeResolutionService(
      new PrismaTeacherTaskScopeResolutionStore(tx), this.now,
    ).claim(command), { isolationLevel: 'RepeatableRead' })
  }
}

class PrismaTeacherTaskScopeResolutionStore implements TeacherTaskScopeResolutionStore {
  constructor(private readonly tx: any, private resolutionOwner?: { teacherId: number; classId: number }) {}

  async findByIdempotencyKey(key: string) {
    await this.tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `teacher-task-scope-resolution:v2:${key}`)
    return this.record(await this.tx.teacherTaskScopeResolution.findUnique({ where: { idempotencyKey: key } }))
  }

  async findByResolutionRef(ref: string) {
    await this.tx.$queryRawUnsafe('SELECT id FROM teacher_task_scope_resolutions WHERE resolution_ref = $1 FOR UPDATE', ref)
    return this.record(await this.tx.teacherTaskScopeResolution.findUnique({ where: { resolutionRef: ref } }))
  }

  async save(record: TeacherTaskScopeResolutionRecord) {
    const existing = await this.tx.teacherTaskScopeResolution.findUnique({ where: { resolutionRef: record.resolutionRef }, select: { id: true } })
    const data = {
      requestFingerprintV2: record.requestFingerprintV2, resolvedFingerprint: record.resolvedFingerprint,
      contentHash: record.contentHash, resolvedScope: this.scope(record), status: record.status,
      resolvedAt: new Date(record.resolvedAt), expiresAt: new Date(record.expiresAt),
      claimedAt: record.claimedAt ? new Date(record.claimedAt) : null, claimFingerprint: record.claimFingerprint ?? null,
    }
    if (existing) return this.tx.teacherTaskScopeResolution.update({ where: { resolutionRef: record.resolutionRef }, data })
    if (!this.resolutionOwner) throw new Error('Teacher task scope resolution owner is unavailable')
    return this.tx.teacherTaskScopeResolution.create({ data: {
      resolutionRef: record.resolutionRef, teacherId: this.resolutionOwner.teacherId, classId: this.resolutionOwner.classId,
      idempotencyKey: record.idempotencyKey, ...data,
    } })
  }

  async resolveVersionedContent(selection: Extract<ResolveTeacherTaskScopeCommand['contentSelection'], { kind: 'versioned' }>): Promise<TeacherTaskVersionedContent | undefined> {
    const version = await this.tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: selection.documentVersionRef }, select: { id: true, versionRef: true, status: true, sourceFileNameSnapshot: true, document: { select: { id: true } } } })
    if (!version || version.status !== 'ready') return undefined
    await this.tx.$queryRawUnsafe('SELECT id FROM rag.knowledge_document_versions WHERE id = $1 FOR SHARE', version.id)
    const outline = selection.outlineVersionRef ? await this.tx.documentOutlineVersion.findUnique({ where: { outlineRef: selection.outlineVersionRef }, select: { id: true, outlineRef: true, documentVersionId: true } }) : undefined
    if (selection.outlineVersionRef && (!outline || outline.documentVersionId !== version.id)) return undefined
    const section = selection.sectionVersionRef ? await this.tx.documentSectionVersion.findUnique({ where: { sectionRef: selection.sectionVersionRef }, select: { sectionRef: true, documentVersionId: true, outlineVersionId: true } }) : undefined
    if (selection.sectionVersionRef && (!section || !outline || section.documentVersionId !== version.id || section.outlineVersionId !== outline.id)) return undefined
    return { documentRef: `document:${version.document.id}`, documentVersionRef: version.versionRef, documentTitle: version.sourceFileNameSnapshot, ...(outline ? { outlineVersionRef: outline.outlineRef } : {}), ...(section ? { sectionVersionRef: section.sectionRef } : {}) }
  }

  async resolveLegacyContent(selection: Extract<ResolveTeacherTaskScopeCommand['contentSelection'], { kind: 'legacy' }>): Promise<TeacherTaskLegacyContent | undefined> {
    const documentId = numberRef(selection.documentRef, 'document')
    if (!documentId) return undefined
    const document = await this.tx.knowledgeDocument.findUnique({ where: { id: documentId }, select: { id: true, currentReadyVersion: { select: { id: true, versionRef: true, status: true, sourceFileNameSnapshot: true } } } })
    const version = document?.currentReadyVersion
    if (!document || !version || version.status !== 'ready') return undefined
    await this.tx.$queryRawUnsafe('SELECT id FROM rag.knowledge_document_versions WHERE id = $1 FOR SHARE', version.id)
    const oldOutline = selection.outlineRef ? await this.tx.documentOutline.findUnique({ where: { id: numberRef(selection.outlineRef, 'document-outline') }, select: { documentId: true, chapterNo: true } }) : undefined
    const oldSection = selection.sectionRef ? await this.tx.documentSection.findUnique({ where: { id: numberRef(selection.sectionRef, 'document-section') }, select: { sectionNo: true, outline: { select: { documentId: true, chapterNo: true } } } }) : undefined
    const legacyOutline = oldOutline ?? oldSection?.outline
    if ((oldOutline && oldOutline.documentId !== document.id) || (oldSection && oldSection.outline.documentId !== document.id)) return undefined
    const outline = legacyOutline ? await this.tx.documentOutlineVersion.findUnique({ where: { documentVersionId_chapterNo: { documentVersionId: version.id, chapterNo: legacyOutline.chapterNo } }, select: { id: true, outlineRef: true } }) : undefined
    if (legacyOutline && !outline) return undefined
    const section = oldSection && outline ? await this.tx.documentSectionVersion.findUnique({ where: { outlineVersionId_sectionNo: { outlineVersionId: outline.id, sectionNo: oldSection.sectionNo } }, select: { sectionRef: true } }) : undefined
    if (oldSection && !section) return undefined
    return { documentRef: `document:${document.id}`, documentVersionRef: version.versionRef, documentTitle: version.sourceFileNameSnapshot, ...(oldOutline ? { outlineRef: selection.outlineRef, outlineVersionRef: outline!.outlineRef } : {}), ...(oldSection ? { sectionRef: selection.sectionRef, sectionVersionRef: section!.sectionRef, outlineVersionRef: outline!.outlineRef } : {}) }
  }

  async findBinding(ref: string): Promise<TeacherTaskScopeBinding | undefined> {
    const owner = this.resolutionOwner
    if (!owner) return undefined
    const row = await this.tx.courseContentScopeBinding.findUnique({ where: { bindingRef: ref }, select: {
      id: true, bindingRef: true, stateVersion: true, status: true,
      lesson: { select: { id: true, courseId: true, title: true, type: true, knowledgePoints: { select: { id: true, name: true, chapterId: true } } } },
      documentVersion: { select: { versionRef: true, status: true, sourceFileNameSnapshot: true, document: { select: { id: true, knowledgeBaseId: true } } } },
      outlineVersion: { select: { outlineRef: true } }, sectionVersion: { select: { sectionRef: true } },
    } })
    if (!row || row.lesson.type !== 'lesson' || row.documentVersion.status !== 'ready') return undefined
    await this.tx.$queryRawUnsafe('SELECT id FROM course_content_scope_bindings WHERE id = $1 FOR SHARE', row.id)
    const permitted = await this.tx.projectCourse.findFirst({ where: {
      courseId: row.lesson.courseId,
      course: { status: 1 },
      project: {
        status: 1,
        classes: { some: { classId: owner.classId, status: 1 } },
        knowledgeBases: { some: { knowledgeBaseId: row.documentVersion.document.knowledgeBaseId, knowledgeBase: { isActive: 1 } } },
      },
    }, select: { id: true } })
    if (!permitted) return undefined
    return {
      bindingRef: row.bindingRef, bindingVersion: row.stateVersion, status: row.status === 'active' ? 'active' : 'retired',
      documentRef: `document:${row.documentVersion.document.id}`, documentVersionRef: row.documentVersion.versionRef, documentTitle: row.documentVersion.sourceFileNameSnapshot,
      ...(row.outlineVersion ? { outlineVersionRef: row.outlineVersion.outlineRef } : {}), ...(row.sectionVersion ? { sectionVersionRef: row.sectionVersion.sectionRef } : {}),
      lessonRef: `lesson:${row.lesson.id}`, lessonTitle: row.lesson.title,
      knowledgePoints: row.lesson.knowledgePoints.filter((point: any) => point.chapterId === row.lesson.id).map((point: any) => ({ knowledgePointRef: `knowledge-point:${point.id}`, displayName: point.name })),
    }
  }

  private scope(record: TeacherTaskScopeResolutionRecord) { return { kind: record.kind, classRef: record.classRef, contentSnapshot: record.contentSnapshot, targets: record.targets, resolvedAt: record.resolvedAt, expiresAt: record.expiresAt } }
  private record(row: any): TeacherTaskScopeResolutionRecord | undefined {
    if (!row) return undefined
    if (Number.isSafeInteger(row.teacherId) && row.teacherId > 0 && Number.isSafeInteger(row.classId) && row.classId > 0) {
      this.resolutionOwner = { teacherId: row.teacherId, classId: row.classId }
    }
    const scope = row.resolvedScope as any
    if (!scope || typeof scope !== 'object' || !Array.isArray(scope.targets) || typeof scope.classRef !== 'string' || !scope.contentSnapshot) throw new Error('Teacher task scope resolution is invalid')
    return { resolutionRef: row.resolutionRef, idempotencyKey: row.idempotencyKey, requestFingerprintV2: row.requestFingerprintV2, resolvedFingerprint: row.resolvedFingerprint, status: row.status === 'claimed' ? 'claimed' : 'issued', classRef: scope.classRef, kind: scope.kind, contentSnapshot: scope.contentSnapshot, targets: scope.targets, resolvedAt: new Date(row.resolvedAt).toISOString(), expiresAt: new Date(row.expiresAt).toISOString(), contentHash: row.contentHash, ...(row.claimedAt ? { claimedAt: new Date(row.claimedAt).toISOString() } : {}), ...(row.claimFingerprint ? { claimFingerprint: row.claimFingerprint } : {}) }
  }
}

function owner(teacherRef: string, classRef: string) {
  const teacherId = numberRef(teacherRef, 'teacher'); const classId = numberRef(classRef, 'class')
  if (!teacherId || !classId) throw new Error('Teacher task scope owner is invalid')
  return { teacherId, classId }
}
function numberRef(value: string | undefined, prefix: string) { const id = typeof value === 'string' && value.startsWith(`${prefix}:`) ? Number(value.slice(prefix.length + 1)) : NaN; return Number.isSafeInteger(id) && id > 0 ? id : undefined }
