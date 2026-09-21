import type {
  AvailableLearningMaterial,
  ContentCatalog,
  ContentCatalogQuery,
  ContentOutlineQuery,
  LearnerMaterialCatalog,
  LearnerMaterialCatalogQuery,
  LearnerKnowledgeScope,
  LearnerKnowledgeScopeQuery,
  LearningMaterialOutline,
  LearningSourceAvailability,
  LearningSourceAvailabilityQuery,
  ContentSourceFileQuery,
  LearningSourceFile,
  LearningSourcePreview,
  LearningSourcePreviewQuery,
  CursorPage,
  TeacherAssignableScope,
  TeacherAssignableScopeQuery,
} from '../public/v1'
import type { ContentAccess } from '../implementation/content-access'
import { isCanonicalContentRequesterRef } from '../implementation/canonical-content-supply'
import type { LearningAccess } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import { TeacherAssignableCursorCodec } from '../implementation/teacher-assignable-cursor'
import { TeacherAssignableContentInvalidStateError, type TeacherAssignableContentSource } from '../implementation/teacher-assignable-content-source'
import type { TeacherTaskScopeResolver } from '../implementation/teacher-task-scope-resolution'
import { PrivateSourceFileReader, SourceFileReaderError } from './private-source-file-reader'

type ContentCatalogStore = {
  subject: {
    findFirst(args: unknown): Promise<{ id: number; name: string } | null>
  }
  knowledgeBase: {
    findMany(args: unknown): Promise<Array<{
      id: number
      name: string
      description: string | null
      version: string | null
      sortOrder: number
      grade: { name: string } | null
      subject: { id: number; name: string; sortOrder: number } | null
      textbook: { name: string } | null
      _count: { documents: number }
    }>>
    findUnique(args: unknown): Promise<{
      id: number
      isActive: number
      parseStatus: number
      embeddingStatus: number
    } | null>
  }
  course: {
    findMany(args: unknown): Promise<Array<{
      id: number
      name: string
      chapters: Array<{
        id: number
        title: string
        knowledgePoints: Array<{ id: number; name: string }>
      }>
    }>>
  }
  knowledgeDocument: {
    findUnique(args: unknown): Promise<{
      id: number
      fileName: string
      fileType: string
      filePath: string
      fileSizeBytes: number
      fileHash: string
      qualityStatus: number
      chunkStatus: number
      knowledgeBase: {
        id: number
        isActive: number
        parseStatus: number
        embeddingStatus: number
        totalChunks: number
      }
    } | null>
    findMany(args: unknown): Promise<Array<{
      id: number
      fileName: string
      fileHash: string
      outlines: Array<{
        id: number
        chapterLabel: string
        chapterTitle: string
        pageStart: number | null
        pageEnd: number | null
        sections: Array<{
          id: number
          sectionNo: string
          sectionTitle: string
          pageNumber: number | null
        }>
      }>
    }>>
  }
  knowledgeChunk: {
    findFirst(args: unknown): Promise<{
      id: number
      documentId: number
      content: string
      metadata: unknown
    } | null>
  }
  knowledgeDocumentVersion?: { findFirst(args: unknown): Promise<any> }
  documentVersionChunk?: { findFirst(args: unknown): Promise<any> }
}

export class PrismaContentCatalog implements ContentCatalog {
  private readonly teacherMode: 'off' | 'shadow' | 'enabled'
  private readonly shadowAllowlist: readonly string[] | null
  constructor(
    private readonly store: ContentCatalogStore,
    private readonly access: ContentAccess,
    private readonly teacherAccess?: LearningAccess,
    private readonly teacherSource?: TeacherAssignableContentSource,
    private readonly teacherCursor = new TeacherAssignableCursorCodec(process.env.TEACHER_ASSIGNABLE_CONTENT_CURSOR_SECRET),
    teacherConfig: { mode?: string; shadowAllowlist?: string | undefined } = {},
    private readonly teacherTaskScopeResolver?: TeacherTaskScopeResolver,
    private readonly sourceFiles = new PrivateSourceFileReader(),
  ) {
    this.teacherMode = teacherConfig.mode === 'off' || teacherConfig.mode === 'shadow' ? teacherConfig.mode : 'enabled'
    const raw = teacherConfig.shadowAllowlist
    if (!raw?.trim()) this.shadowAllowlist = []
    else {
      const values = raw.split(',').map(value => value.trim())
      this.shadowAllowlist = values.some(value => !this.canonicalRef(value, 'teacher')) ? null : [...new Set(values)]
    }
    console.info(JSON.stringify({ event: 'teacher_assignable_content_shadow_allowlist_loaded', count: this.shadowAllowlist?.length ?? 0 }))
  }

  async resolveTeacherTaskScope(command: Parameters<ContentCatalog['resolveTeacherTaskScope']>[0]) {
    if (!this.teacherTaskScopeResolver) throw new LearningCoreError('dependency_unavailable', 'Teacher task scope resolution is unavailable')
    return this.teacherTaskScopeResolver.resolve(command)
  }

  async claimTeacherTaskScopeResolution(command: Parameters<ContentCatalog['claimTeacherTaskScopeResolution']>[0]) {
    if (!this.teacherTaskScopeResolver) throw new LearningCoreError('dependency_unavailable', 'Teacher task scope resolution is unavailable')
    return this.teacherTaskScopeResolver.claim(command)
  }

  async resolveTeacherPaperScope(query: Parameters<ContentCatalog['resolveTeacherPaperScope']>[0]) {
    if (!query || query.actor?.role !== 'teacher' || !this.canonicalRef(query.actor.actorId, 'teacher')
      || !this.canonicalRef(query.classRef, 'class') || !this.canonicalRef(query.learnerRef, 'student')
      || !this.canonicalRef(query.lessonRef, 'lesson') || !this.trace(query.context)) {
      throw new LearningCoreError('invalid_command', 'Teacher paper scope query is invalid')
    }
    if (!this.teacherAccess || !this.teacherSource) throw new LearningCoreError('dependency_unavailable', 'Teacher paper scope is unavailable')
    const [classes, learners] = await Promise.all([
      this.teacherAccess.listAuthorizedClasses({ actor: query.actor, capability: 'teacher_class_context.read', context: query.context }),
      this.teacherAccess.listAuthorizedLearners({ actor: query.actor, capability: 'teacher_task.assign', context: query.context }),
    ])
    if (!classes.classes.some(item => item.classRef === query.classRef)
      || !learners.learners.some(item => item.learnerRef === query.learnerRef && item.assignments.some(assignment => assignment.classRef === query.classRef))) {
      throw new LearningCoreError('forbidden', 'Teacher paper scope is not authorized')
    }
    if (this.teacherMode === 'off') throw new LearningCoreError('dependency_unavailable', 'Teacher paper scope is unavailable')
    if (this.teacherMode === 'shadow') this.requireShadowAllowlist(query.actor.actorId)
    let scopes: TeacherAssignableScope[]
    try {
      // The scope source remains the single owner of class/course/lesson visibility.
      scopes = await this.teacherSource.list({ classRef: query.classRef, normalizedQuery: '', limit: 100 })
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'Teacher paper scope is unavailable')
    }
    const scope = scopes.find(item => item.lessonRef === query.lessonRef)
    if (!scope) throw new LearningCoreError('forbidden', 'Teacher paper lesson is not authorized')
    return { classRef: query.classRef, learnerRef: query.learnerRef, lessonRef: query.lessonRef, teachingScopeRef: scope.bindingRef, teachingScopeVersion: scope.bindingVersion }
  }

  async listTeacherAssignableScopes(query: TeacherAssignableScopeQuery): Promise<CursorPage<TeacherAssignableScope>> {
    const normalized = this.teacherQuery(query)
    if (!this.teacherAccess) throw new LearningCoreError('dependency_unavailable', 'Teacher assignable content is unavailable')
    const authorized = await this.teacherAccess.listAuthorizedClasses({
      actor: normalized.actor,
      capability: 'teacher_class_context.read',
      context: normalized.context,
    })
    if (!authorized.classes.some(item => item.classRef === normalized.classRef)) {
      throw new LearningCoreError('forbidden', 'Teacher class context is not authorized')
    }
    if (this.teacherMode === 'off') {
      throw new LearningCoreError('dependency_unavailable', 'Teacher assignable content is unavailable')
    }
    if (this.teacherMode === 'shadow') this.requireShadowAllowlist(normalized.actor.actorId)
    if (!this.teacherSource) throw new LearningCoreError('dependency_unavailable', 'Teacher assignable content is unavailable')
    const after = normalized.cursor ? this.teacherCursor.open(normalized.cursor, normalized) : undefined
    let rows: TeacherAssignableScope[]
    try {
      rows = await this.teacherSource.list({ classRef: normalized.classRef, normalizedQuery: normalized.normalizedQuery, after, limit: normalized.limit })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof TeacherAssignableContentInvalidStateError) {
        throw new LearningCoreError('invalid_state', 'Teacher assignable content is invalid')
      }
      throw new LearningCoreError('dependency_unavailable', 'Teacher assignable content is unavailable')
    }
    const items = rows.slice(0, normalized.limit)
    const last = items[items.length - 1]
    return {
      items,
      ...(rows.length > normalized.limit && last ? { nextCursor: this.teacherCursor.seal({ classRef: normalized.classRef, normalizedQuery: normalized.normalizedQuery, courseRef: last.courseRef, lessonRef: last.lessonRef, bindingRef: last.bindingRef }) } : {}),
    }
  }

  async listAvailable(query: ContentCatalogQuery): Promise<AvailableLearningMaterial[]> {
    const subjectName = query.subject.trim()
    if (!subjectName || !isCanonicalContentRequesterRef(query.requesterRef)) return []
    try {
      const subject = await this.store.subject.findFirst({
        where: { name: subjectName, isActive: 1 },
        select: { id: true, name: true },
      })
      if (!subject) return []
      const candidates = await this.store.knowledgeBase.findMany({
        where: {
          subjectId: subject.id,
          isActive: 1,
          parseStatus: 2,
          embeddingStatus: 2,
          totalChunks: { gt: 0 },
        },
        select: {
          id: true,
          name: true,
          description: true,
          version: true,
          sortOrder: true,
          grade: { select: { name: true } },
          textbook: { select: { name: true } },
          _count: { select: { documents: { where: { qualityStatus: { not: 3 } } } } },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      })
      const visible = await Promise.all(candidates.map(async candidate => {
        if (candidate._count.documents === 0) return null
        const allowed = await this.access.canAccess({
          actorRef: query.requesterRef,
          action: 'content.read',
          targetRef: `knowledge-base:${candidate.id}`,
        })
        if (!allowed) return null
        return {
          contentRef: `knowledge-base:${candidate.id}`,
          title: candidate.name,
          description: candidate.description,
          subject: subject.name,
          grade: candidate.grade?.name ?? null,
          textbook: candidate.textbook?.name ?? null,
          version: candidate.version,
          availableDocumentCount: candidate._count.documents,
        }
      }))
      return visible.filter((item): item is AvailableLearningMaterial => item !== null)
    } catch {
      return []
    }
  }

  async listAvailableForLearner(query: LearnerMaterialCatalogQuery): Promise<LearnerMaterialCatalog> {
    if (!isCanonicalContentRequesterRef(query?.requesterRef)) {
      throw new LearningCoreError('invalid_command', 'Learner material catalogue query is invalid')
    }
    let candidates: Awaited<ReturnType<ContentCatalogStore['knowledgeBase']['findMany']>>
    try {
      candidates = await this.store.knowledgeBase.findMany({
        where: {
          isActive: 1,
          parseStatus: 2,
          embeddingStatus: 2,
          totalChunks: { gt: 0 },
          subjectId: { not: null },
        },
        select: {
          id: true,
          name: true,
          description: true,
          version: true,
          sortOrder: true,
          subject: { select: { id: true, name: true, sortOrder: true } },
          grade: { select: { name: true } },
          textbook: { select: { name: true } },
          _count: { select: { documents: { where: { qualityStatus: { not: 3 } } } } },
        },
        orderBy: [{ subject: { sortOrder: 'asc' } }, { subjectId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'Learner material catalogue is unavailable')
    }

    const subjects = new Map<string, LearnerMaterialCatalog['subjects'][number]>()
    const materials: LearnerMaterialCatalog['materials'] = []
    for (const candidate of candidates) {
      if (!candidate.subject || candidate._count.documents === 0) continue
      let allowed: boolean
      try {
        allowed = await this.access.canAccess({
          actorRef: query.requesterRef,
          action: 'content.read',
          targetRef: `knowledge-base:${candidate.id}`,
        })
      } catch {
        throw new LearningCoreError('dependency_unavailable', 'Learner material catalogue is unavailable')
      }
      if (!allowed) continue
      const subjectRef = `subject:${candidate.subject.id}`
      subjects.set(subjectRef, { subjectRef, name: candidate.subject.name })
      materials.push({
        contentRef: `knowledge-base:${candidate.id}`,
        title: candidate.name,
        description: candidate.description,
        subjectRef,
        subject: candidate.subject.name,
        grade: candidate.grade?.name ?? null,
        textbook: candidate.textbook?.name ?? null,
        version: candidate.version,
        availableDocumentCount: candidate._count.documents,
      })
    }
    return { subjects: [...subjects.values()], materials }
  }

  async listLearnerKnowledgeScopes(query: LearnerKnowledgeScopeQuery): Promise<LearnerKnowledgeScope[]> {
    if (!isCanonicalContentRequesterRef(query?.requesterRef)) {
      throw new LearningCoreError('invalid_command', 'Learner knowledge scope query is invalid')
    }
    const contentId = this.readContentId(query?.contentRef)
    if (contentId === null) {
      throw new LearningCoreError('invalid_command', 'Learner knowledge scope query is invalid')
    }
    try {
      const [content, allowed] = await Promise.all([
        this.store.knowledgeBase.findUnique({
          where: { id: contentId },
          select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true },
        }),
        this.access.canAccess({
          actorRef: query.requesterRef,
          action: 'content.read',
          targetRef: query.contentRef,
        }),
      ])
      if (!allowed || !content || content.isActive !== 1 || content.parseStatus !== 2 || content.embeddingStatus !== 2) return []
      const courses = await this.store.course.findMany({
        where: { defaultKnowledgeBaseId: contentId, status: 1 },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          chapters: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              title: true,
              knowledgePoints: {
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                select: { id: true, name: true },
              },
            },
          },
        },
      })
      return courses.flatMap(course => course.chapters.flatMap(lesson => lesson.knowledgePoints.map(point => ({
        courseRef: `course:${course.id}`,
        courseTitle: course.name,
        lessonRef: `lesson:${lesson.id}`,
        lessonTitle: lesson.title,
        knowledgePointRef: `knowledge-point:${point.id}`,
        displayName: point.name,
      }))))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', 'Learner knowledge scope is unavailable')
    }
  }

  async readOutline(query: ContentOutlineQuery): Promise<LearningMaterialOutline[]> {
    if (!isCanonicalContentRequesterRef(query.requesterRef)) return []
    const contentId = this.readContentId(query.contentRef)
    if (contentId === null) return []
    try {
      const [content, allowed] = await Promise.all([
        this.store.knowledgeBase.findUnique({
          where: { id: contentId },
          select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true },
        }),
        this.access.canAccess({
          actorRef: query.requesterRef,
          action: 'content.read',
          targetRef: query.contentRef,
        }),
      ])
      if (!allowed || !content || content.isActive !== 1 || content.parseStatus !== 2) return []
      const documents = await this.store.knowledgeDocument.findMany({
        where: { knowledgeBaseId: contentId, qualityStatus: { not: 3 } },
        select: {
          id: true,
          fileName: true,
          fileHash: true,
          outlines: {
            select: {
              id: true,
              chapterLabel: true,
              chapterTitle: true,
              pageStart: true,
              pageEnd: true,
              sections: {
                select: { id: true, sectionNo: true, sectionTitle: true, pageNumber: true },
                orderBy: { sortOrder: 'asc' },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: { id: 'asc' },
      })
      if (documents.some(document => !/^[a-f0-9]{64}$/.test(document.fileHash))) return []
      return documents.map(document => ({
        documentRef: `document:${document.id}`,
        revisionRef: `sha256:${document.fileHash}`,
        title: document.fileName,
        chapters: document.outlines.map(chapter => ({
          chapterRef: `document-outline:${chapter.id}`,
          label: chapter.chapterLabel,
          title: chapter.chapterTitle,
          pageStart: chapter.pageStart,
          pageEnd: chapter.pageEnd,
          sections: chapter.sections.map(section => ({
            sectionRef: `document-section:${section.id}`,
            label: section.sectionNo,
            title: section.sectionTitle,
            page: section.pageNumber,
          })),
        })),
      }))
    } catch {
      return []
    }
  }

  async readSourceAvailability(query: LearningSourceAvailabilityQuery): Promise<LearningSourceAvailability> {
    if (!isCanonicalContentRequesterRef(query?.requesterRef) || this.readDocumentId(query?.documentRef) === null) {
      throw new LearningCoreError('invalid_command', 'Learning source availability query is invalid')
    }
    const documentId = this.readDocumentId(query.documentRef)!
    let document: Awaited<ReturnType<ContentCatalogStore['knowledgeDocument']['findUnique']>>
    try {
      document = await this.store.knowledgeDocument.findUnique({
        where: { id: documentId },
        select: {
          id: true,
          fileName: true,
          fileType: true,
          fileHash: true,
          qualityStatus: true,
          chunkStatus: true,
          knowledgeBase: { select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true, totalChunks: true } },
        },
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'Learning source availability is unavailable')
    }
    if (!document || document.qualityStatus === 3 || document.knowledgeBase.isActive !== 1 || document.knowledgeBase.parseStatus !== 2 || document.knowledgeBase.embeddingStatus !== 2 || document.knowledgeBase.totalChunks < 1) {
      throw new LearningCoreError('not_found', 'Learning source is not available')
    }
    let allowed: boolean
    try {
      allowed = await this.access.canAccess({
        actorRef: query.requesterRef,
        action: 'content.read',
        targetRef: `knowledge-base:${document.knowledgeBase.id}`,
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'Learning source availability is unavailable')
    }
    if (!allowed) throw new LearningCoreError('not_found', 'Learning source is not available')
    if (!/^[a-f0-9]{64}$/.test(document.fileHash)) {
      throw new LearningCoreError('dependency_unavailable', 'Learning source availability is unavailable')
    }
    return {
      documentRef: query.documentRef,
      revisionRef: `sha256:${document.fileHash}`,
      documentName: this.safeDocumentName(document.fileName),
      fileType: this.safeFileType(document.fileType),
      bodyAvailability: 'available',
    }
  }

  async readSourcePreview(query: LearningSourcePreviewQuery): Promise<LearningSourcePreview> {
    if (!isCanonicalContentRequesterRef(query?.requesterRef)
      || this.readDocumentId(query?.documentRef) === null
      || (query?.documentVersionId !== undefined && (!Number.isSafeInteger(query.documentVersionId) || query.documentVersionId < 1))
      || (query?.chunkRef !== undefined && this.readChunkId(query.chunkRef) === null)
      || !this.isRevisionRef(query?.revisionRef)) {
      throw new LearningCoreError('invalid_command', 'Learning source preview query is invalid')
    }
    const documentId = this.readDocumentId(query.documentRef)!
    const chunkId = query.chunkRef === undefined ? undefined : this.readChunkId(query.chunkRef)!
    const versioned = query.documentVersionId === undefined
      ? null
      : await this.readVersionedSource(documentId, query.documentVersionId, 'preview')
    const document = versioned || await this.readPreviewableDocument(documentId)
    await this.requireSourceAccess(query.requesterRef, document.knowledgeBase.id)
    this.requireRevision(query.revisionRef, document.fileHash)

    let chunk: any
    try {
      chunk = versioned
        ? await (this.store as any).documentVersionChunk?.findFirst({
          where: { documentVersionId: versioned.id, ...(chunkId === undefined ? {} : { id: chunkId }) },
          orderBy: { chunkIndex: 'asc' }, select: { id: true, documentVersionId: true, content: true, metadata: true },
        })
        : await this.store.knowledgeChunk.findFirst({
          where: { documentId, ...(chunkId === undefined ? {} : { id: chunkId }) },
          orderBy: { chunkIndex: 'asc' }, select: { id: true, documentId: true, content: true, metadata: true },
        })
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'Learning source preview is unavailable')
    }
    if (!chunk) {
      throw new LearningCoreError('not_found', 'Learning source is not available')
    }
    if (!Number.isSafeInteger(chunk.id) || chunk.id < 1
      || (versioned ? chunk.documentVersionId !== versioned.id : (!Number.isSafeInteger(chunk.documentId) || chunk.documentId !== documentId))) {
      throw new LearningCoreError('dependency_unavailable', 'Learning source preview is unavailable')
    }
    if (chunkId !== undefined && chunk.id !== chunkId) {
      throw new LearningCoreError('not_found', 'Learning source is not available')
    }
    if (typeof chunk.content !== 'string') {
      throw new LearningCoreError('dependency_unavailable', 'Learning source preview is unavailable')
    }
    if (!chunk.content.trim()) {
      throw new LearningCoreError('source_preview_unavailable', 'Learning source preview is unavailable')
    }

    // Do not reuse the earlier authorization/document snapshot after content read.
    const current = versioned
      ? await this.readVersionedSource(documentId, versioned.id, 'preview')
      : await this.readPreviewableDocument(documentId)
    await this.requireSourceAccess(query.requesterRef, current.knowledgeBase.id)
    this.requireRevision(query.revisionRef, current.fileHash)
    if (current.knowledgeBase.id !== document.knowledgeBase.id) {
      throw new LearningCoreError('not_found', 'Learning source is not available')
    }

    const bounded = this.truncateCodePoints(chunk.content, 20_000)
    const pageStart = this.readMetadataPage(chunk.metadata, 'pageStart') ?? this.readMetadataPage(chunk.metadata, 'page')
    const pageEnd = this.readMetadataPage(chunk.metadata, 'pageEnd')
    return {
      documentRef: query.documentRef,
      chunkRef: chunkId === undefined ? `chunk:${chunk.id}` : query.chunkRef!,
      revisionRef: query.revisionRef,
      documentName: this.safeDocumentName(current.fileName),
      fileType: this.safeFileType(current.fileType),
      ...(pageStart ? { pageStart } : {}),
      ...(pageEnd && (!pageStart || pageEnd >= pageStart) ? { pageEnd } : {}),
      content: bounded.content,
      truncated: bounded.truncated,
    }
  }

  async openSourceFile(query: ContentSourceFileQuery): Promise<LearningSourceFile> {
    if (!isCanonicalContentRequesterRef(query?.requesterRef)
      || this.readDocumentId(query?.documentRef) === null
      || (query?.documentVersionId !== undefined && (!Number.isSafeInteger(query.documentVersionId) || query.documentVersionId < 1))
      || !this.isRevisionRef(query?.revisionRef)
      || !this.isSourceRange(query?.range)) {
      throw new LearningCoreError('invalid_command', 'Learning source file query is invalid')
    }
    const documentId = this.readDocumentId(query.documentRef)!
    const versioned = query.documentVersionId === undefined
      ? null
      : await this.readVersionedSource(documentId, query.documentVersionId, 'file')
    const document = versioned || await this.readFileSourceDocument(documentId)
    const persistedFileType = this.safeFileType(document.fileType)
    if (persistedFileType === 'unknown') {
      throw new LearningCoreError('dependency_unavailable', 'Learning source file is unavailable')
    }
    await this.requireSourceAccess(query.requesterRef, document.knowledgeBase.id)
    this.requireRevision(query.revisionRef, document.fileHash)
    try {
      const file = await this.sourceFiles.open({
        locator: document.filePath,
        expectedHash: document.fileHash,
        expectedSize: document.fileSizeBytes,
        expectedFileType: persistedFileType,
        range: query.range,
        beforeFirstByte: async () => {
          const current = versioned
            ? await this.readVersionedSource(documentId, versioned.id, 'file')
            : await this.readFileSourceDocument(documentId)
          await this.requireSourceAccess(query.requesterRef, current.knowledgeBase.id)
          this.requireRevision(query.revisionRef, current.fileHash)
          if (current.knowledgeBase.id !== document.knowledgeBase.id
            || current.filePath !== document.filePath
            || current.fileSizeBytes !== document.fileSizeBytes) {
            throw new LearningCoreError('source_version_changed', 'Learning source version changed')
          }
        },
      })
      return {
        documentRef: query.documentRef,
        revisionRef: query.revisionRef,
        documentName: this.safeDocumentName(document.fileName),
        fileType: file.fileType,
        mediaType: file.mediaType,
        sizeBytes: file.sizeBytes,
        rangeStart: file.rangeStart,
        rangeEndInclusive: file.rangeEndInclusive,
        contentLength: file.contentLength,
        partial: file.partial,
        bytes: file.bytes,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof SourceFileReaderError) {
        if (error.kind === 'version_changed') throw new LearningCoreError('source_version_changed', 'Learning source version changed')
        if (error.kind === 'invalid_range') throw new LearningCoreError('invalid_range', 'Learning source range is invalid', { sizeBytes: error.sizeBytes ?? 0 })
      }
      throw new LearningCoreError('dependency_unavailable', 'Learning source file is unavailable')
    }
  }

  private async readPreviewableDocument(documentId: number) {
    let document: Awaited<ReturnType<ContentCatalogStore['knowledgeDocument']['findUnique']>>
    try {
      document = await this.store.knowledgeDocument.findUnique({
        where: { id: documentId },
        select: {
          id: true,
          fileName: true,
          fileType: true,
          filePath: true,
          fileSizeBytes: true,
          fileHash: true,
          qualityStatus: true,
          chunkStatus: true,
          knowledgeBase: { select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true, totalChunks: true } },
        },
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', 'Learning source preview is unavailable')
    }
    if (!this.isPreviewableDocument(document)) {
      throw new LearningCoreError('not_found', 'Learning source is not available')
    }
    if (!/^[a-f0-9]{64}$/.test(document.fileHash)) {
      throw new LearningCoreError('dependency_unavailable', 'Learning source preview is unavailable')
    }
    return document
  }

  private async requireSourceAccess(requesterRef: string, knowledgeBaseId: number) {
    try {
      const allowed = await this.access.canAccess({
        actorRef: requesterRef,
        action: 'content.read',
        targetRef: `knowledge-base:${knowledgeBaseId}`,
      })
      if (!allowed) throw new LearningCoreError('not_found', 'Learning source is not available')
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', 'Learning source preview is unavailable')
    }
  }

  private isPreviewableDocument(document: Awaited<ReturnType<ContentCatalogStore['knowledgeDocument']['findUnique']>>): document is NonNullable<Awaited<ReturnType<ContentCatalogStore['knowledgeDocument']['findUnique']>>> {
    return Boolean(document && document.qualityStatus !== 3 && document.chunkStatus === 2
      && document.knowledgeBase.isActive === 1 && document.knowledgeBase.parseStatus === 2
      && document.knowledgeBase.embeddingStatus === 2 && document.knowledgeBase.totalChunks > 0)
  }

  private async readFileSourceDocument(documentId: number) {
    const document = await this.readPreviewableDocument(documentId)
    if (!document.filePath.trim() || !Number.isSafeInteger(document.fileSizeBytes) || document.fileSizeBytes < 0 || this.safeFileType(document.fileType) === 'unknown') {
      throw new LearningCoreError('dependency_unavailable', 'Learning source file is unavailable')
    }
    return document
  }

  private async readVersionedSource(documentId: number, documentVersionId: number, purpose: 'preview' | 'file') {
    const versions = (this.store as any).knowledgeDocumentVersion
    if (!versions?.findFirst) throw new LearningCoreError('dependency_unavailable', `Learning source ${purpose} is unavailable`)
    let version: any
    try {
      version = await versions.findFirst({
        where: { id: documentVersionId, documentId, status: 'ready' },
        select: {
          id: true, documentId: true, sourceFileNameSnapshot: true, sourceFileType: true,
          sourceFileSizeBytes: true, sourceFileHash: true,
          source: { select: { storageObjectRef: true } },
          document: { select: {
            qualityStatus: true, chunkStatus: true,
            knowledgeBase: { select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true, totalChunks: true } },
          } },
        },
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', `Learning source ${purpose} is unavailable`)
    }
    if (!version?.source?.storageObjectRef || !version.document || !this.isPreviewableDocument({
      id: documentId, fileName: version.sourceFileNameSnapshot, fileType: version.sourceFileType,
      filePath: version.source.storageObjectRef, fileSizeBytes: version.sourceFileSizeBytes,
      fileHash: version.sourceFileHash, qualityStatus: version.document.qualityStatus,
      chunkStatus: version.document.chunkStatus, knowledgeBase: version.document.knowledgeBase,
    } as any) || !/^[a-f0-9]{64}$/.test(version.sourceFileHash)) {
      throw new LearningCoreError('not_found', 'Learning source is not available')
    }
    if (purpose === 'file' && (!Number.isSafeInteger(version.sourceFileSizeBytes) || version.sourceFileSizeBytes < 0 || this.safeFileType(version.sourceFileType) === 'unknown')) {
      throw new LearningCoreError('dependency_unavailable', 'Learning source file is unavailable')
    }
    return {
      id: version.id,
      fileName: version.sourceFileNameSnapshot,
      fileType: version.sourceFileType,
      filePath: version.source.storageObjectRef,
      fileSizeBytes: version.sourceFileSizeBytes,
      fileHash: version.sourceFileHash,
      qualityStatus: version.document.qualityStatus,
      chunkStatus: version.document.chunkStatus,
      knowledgeBase: version.document.knowledgeBase,
    }
  }

  private requireRevision(revisionRef: string, fileHash: string) {
    if (revisionRef !== `sha256:${fileHash}`) {
      throw new LearningCoreError('source_version_changed', 'Learning source version changed')
    }
  }

  private isRevisionRef(value: unknown): value is string { return typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value) }
  private isSourceRange(value: unknown): value is ContentSourceFileQuery['range'] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const range = value as Record<string, unknown>
    if (range.kind === 'full') return Object.keys(range).length === 1
    if (range.kind === 'suffix') return Object.keys(range).length === 2 && Number.isSafeInteger(range.length) && (range.length as number) > 0
    return range.kind === 'absolute' && (Object.keys(range).length === 2 || Object.keys(range).length === 3)
      && Number.isSafeInteger(range.start) && (range.start as number) >= 0
      && (range.endInclusive === undefined || (Number.isSafeInteger(range.endInclusive) && (range.endInclusive as number) >= (range.start as number)))
  }
  private readChunkId(ref: unknown): number | null {
    if (typeof ref !== 'string') return null
    const match = /^chunk:([1-9]\d*)$/.exec(ref)
    if (!match) return null
    const id = Number(match[1])
    return Number.isSafeInteger(id) ? id : null
  }
  private readMetadataPage(value: unknown, field: string): number | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
    const page = (value as Record<string, unknown>)[field]
    return typeof page === 'number' && Number.isSafeInteger(page) && page > 0 ? page : undefined
  }
  private truncateCodePoints(value: string, maximum: number) {
    const codePoints = Array.from(value)
    return codePoints.length > maximum
      ? { content: codePoints.slice(0, maximum).join(''), truncated: true }
      : { content: value, truncated: false }
  }

  private readContentId(ref: string): number | null {
    const match = /^knowledge-base:([1-9]\d*)$/.exec(ref)
    if (!match) return null
    const id = Number(match[1])
    return Number.isSafeInteger(id) ? id : null
  }

  private readDocumentId(ref: unknown): number | null {
    if (typeof ref !== 'string') return null
    const match = /^document:([1-9]\d*)$/.exec(ref)
    if (!match) return null
    const id = Number(match[1])
    return Number.isSafeInteger(id) ? id : null
  }

  private safeDocumentName(value: string): string {
    const segments = value.replace(/\\/g, '/').split('/')
    const name = segments[segments.length - 1]?.replace(/[\u0000-\u001F\u007F]/g, '').trim()
    return name || '教材来源'
  }

  private safeFileType(value: string): LearningSourceAvailability['fileType'] {
    const type = value.trim().toLowerCase()
    return ['pdf', 'doc', 'docx', 'txt', 'md', 'xls', 'xlsx', 'csv'].includes(type)
      ? type as LearningSourceAvailability['fileType']
      : 'unknown'
  }

  private teacherQuery(query: TeacherAssignableScopeQuery) {
    if (!query || query.actor?.role !== 'teacher' || !this.canonicalRef(query.actor.actorId, 'teacher') || !this.canonicalRef(query.classRef, 'class')
      || !this.trace(query.context) || (query.limit !== undefined && (!Number.isSafeInteger(query.limit) || query.limit < 1 || query.limit > 100))
      || (query.cursor !== undefined && (typeof query.cursor !== 'string' || !query.cursor)) || (query.query !== undefined && typeof query.query !== 'string')) {
      throw new LearningCoreError('invalid_command', 'Teacher assignable scope query is invalid')
    }
    return { ...query, limit: query.limit ?? 20, normalizedQuery: (query.query ?? '').trim().toLocaleLowerCase() }
  }

  private requireShadowAllowlist(actorRef: string) {
    if (this.shadowAllowlist === null) {
      throw new LearningCoreError('dependency_unavailable', 'Teacher assignable content is unavailable')
    }
    if (!this.shadowAllowlist.includes(actorRef)) throw new LearningCoreError('forbidden', 'Teacher assignable content is not authorized')
  }

  private canonicalRef(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
  private trace(value: unknown): boolean {
    const context = value as { requestId?: unknown; correlationId?: unknown; occurredAt?: unknown }
    return [context?.requestId, context?.correlationId].every(item => typeof item === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(item))
      && typeof context?.occurredAt === 'string' && new Date(context.occurredAt).toISOString() === context.occurredAt
  }
}
