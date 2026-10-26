import { textbookEmbeddingTarget } from '../rag/textbook-embedding-policy'
import { BadRequestException, ConflictException, Inject, Injectable, Optional } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { readFile, unlink } from 'node:fs/promises'
import { extname } from 'node:path'
import type { ParsedDocumentCandidate } from './document-version-artifact-compiler'
import type { OutlineEntry } from '../outline/outline.service'
import { DocumentVersionWriteCutover, type AcceptedWriteCommand } from './document-version-write-cutover.service'
import type { DocumentPromotionWork } from './document-versioning.service'
import { Grade9TeacherReviewableCourseSyncService, grade9TeacherReviewableProfile, type Grade9TeacherReviewableSource } from './grade9-teacher-reviewable-course-sync.service'
import { readGrade9MathStructureDrafts, structureDraftHash, type Grade9MathStructureDraft } from './grade9-math-structured-manifest'
import { readStructuredTextbookPackageV2 } from './structured-textbook-package-v2'
import { readStructuredTextbookPackageV3 } from './structured-textbook-package-v3'

type VerifiedPage = { pageNumber: number; text: string; title?: string; pageType?: string; sectionPath?: string[] }
type VerifiedOutline = Pick<OutlineEntry, 'chapterNo' | 'chapterLabel' | 'chapterTitle' | 'pageStart' | 'pageEnd' | 'sourceText' | 'confidence' | 'sections'>
type FormulaReview = { checkedPageNumbers: number[]; failedPageNumbers: number[] }
type VerifiedTextbookManifest = {
  schemaVersion: 1
  source: { sha256: string; pageCount: number; grade: 3 | 7 | 8 | 9; subject: 'math' | 'english'; volume: 'upper' | 'lower' | 'all-in-one'; edition?: string }
  /** This review is physical-page/OCR validation, not knowledge-point completeness approval. */
  review: { status: 'approved' | 'pending'; checkedPageNumbers: number[]; failedPageNumbers: number[]; formulaReview?: FormulaReview }
  knowledgePointReview?: { status: 'pending' }
  pages: VerifiedPage[]
  outline?: VerifiedOutline[]
  structureSections?: Grade9MathStructureDraft[]
}

type PreparedVerifiedTextbook = { receipt: AcceptedWriteCommand; candidate: ParsedDocumentCandidate; source: VerifiedTextbookManifest['source']; knowledgeBaseId: number; actorId: number }
type ImportMode = 'approved' | 'candidate' | 'teacher_reviewable'
type VerifiedTextbookImportInput = {
  knowledgeBaseId: number
  actorId: number
  source: Express.Multer.File
  manifest: Express.Multer.File
  targetDocumentId?: number
  /** Both generated files are required together and are validated server-side against the page manifest. */
  bookPackage?: Express.Multer.File
  questionCards?: Express.Multer.File
  /** Server-resolved immutable archive provenance; never received as a client file. */
  sourceBundleProvenance?: Record<string, unknown>
}

/** Narrow ingress for local page reviews. Vectors and client chunks are never accepted. */
@Injectable()
export class VerifiedTextbookImportService {
  constructor(
    @Optional() private readonly cutover?: DocumentVersionWriteCutover,
    @Optional() @Inject('PRISMA') private readonly prisma?: { knowledgeBase: { findUnique(input: unknown): Promise<{ isActive: number } | null> } },
    @Optional() private readonly grade9CourseSync?: Grade9TeacherReviewableCourseSyncService,
  ) {}

  async import(input: VerifiedTextbookImportInput) {
    return this.compilePrepared(await this.prepare(input, 'approved'))
  }

  /**
   * This narrow path keeps a verified source usable in the published textbook
   * and AI-coach catalog while its editorial/knowledge-point review remains
   * visibly pending.  Its supported scope is explicitly enumerated in
   * normalizeManifest; other pending manifests remain private candidates.
   */
  async importTeacherReviewable(input: VerifiedTextbookImportInput) {
    const prepared = await this.prepare(input, 'teacher_reviewable')
    const sync = this.grade9CourseSync!
    let course: Awaited<ReturnType<Grade9TeacherReviewableCourseSyncService['sync']>> | undefined
    const syncInput = { knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId, source: prepared.source as Grade9TeacherReviewableSource }
    const imported = await this.compilePrepared(prepared, async (tx, versionRef) => {
      course = await sync.syncInTransaction(tx, { ...syncInput, versionRef })
    })
    if (imported.status !== 'ready' || !imported.versionRef) throw new ConflictException('待复核教材课程接入 capability 未装配')
    // A replay of an already ready receipt has no new promotion to join.
    // A current ready replay repairs only derived KB state; never resynchronise
    // a course that may now contain teacher edits or review records.
    if (prepared.receipt.duplicate && prepared.receipt.status === 'ready') return { ...imported, course: { courseId: grade9TeacherReviewableProfile(prepared.source as Grade9TeacherReviewableSource)!.courseId, reused: true } }
    course ??= await sync.sync({ ...syncInput, versionRef: imported.versionRef })
    return { ...imported, course }
  }

  /** Candidate imports are restricted to inactive knowledge bases and can never be student-visible. */
  async importCandidate(input: VerifiedTextbookImportInput) {
    if (!this.prisma) throw new ConflictException('候选教材导入 capability 未装配')
    const knowledgeBase = await this.prisma.knowledgeBase.findUnique({ where: { id: input.knowledgeBaseId }, select: { isActive: true } })
    if (!knowledgeBase || knowledgeBase.isActive !== 0) throw new BadRequestException('候选教材只能导入未启用的知识库')
    return this.importInternal(input, 'candidate')
  }

  private async importInternal(input: VerifiedTextbookImportInput, mode: ImportMode) {
    return this.compilePrepared(await this.prepare(input, mode))
  }

  async prepare(input: VerifiedTextbookImportInput, mode: ImportMode = 'approved'): Promise<PreparedVerifiedTextbook> {
    if (!this.cutover) throw new ConflictException('已审核教材导入 capability 未装配')
    if (extname(input.source.originalname).toLowerCase() !== '.pdf') throw new BadRequestException('教材原文件必须为 PDF')
    if (input.manifest.size > 64 * 1024 * 1024) throw new BadRequestException('教材识别清单不能超过 64MB')
    if (Boolean(input.bookPackage) !== Boolean(input.questionCards)) {
      throw new BadRequestException('结构化教材包和题卡 JSON 必须同时上传')
    }
    if ((input.bookPackage && input.bookPackage.size > 64 * 1024 * 1024) || (input.questionCards && input.questionCards.size > 16 * 1024 * 1024)) {
      throw new BadRequestException('结构化教材包不能超过 64MB，题卡 JSON 不能超过 16MB')
    }
    let accepted = false
    try {
      const parsed = await this.readCandidate(input.manifest.path, mode, input.bookPackage && input.questionCards
        ? { bookPackagePath: input.bookPackage.path, questionCardsPath: input.questionCards.path }
        : undefined)
      if (input.sourceBundleProvenance) {
        parsed.candidate.artifactMetadata = {
          ...parsed.candidate.artifactMetadata,
          sourceBundle: input.sourceBundleProvenance,
        }
      }
      const scopedTarget = textbookEmbeddingTarget({ documentId: input.targetDocumentId, knowledgeBaseId: input.knowledgeBaseId, sourceHash: parsed.sourceHash, parserVersion: parsed.candidate.parserVersion })
      const contentFingerprint = this.attachRevisionFingerprint(parsed.candidate, parsed.reviewFingerprint)
      const reviewFingerprint = scopedTarget
        ? createHash('sha256').update(contentFingerprint + '|version-retrieval/v1|' + JSON.stringify(scopedTarget)).digest('hex')
        : contentFingerprint
      const acceptInput = {
        knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId, incomingPath: input.source.path,
        fileName: input.source.originalname.normalize('NFC'), fileType: 'pdf', expectedSourceHash: parsed.sourceHash,
        reviewFingerprint, targetDocumentId: input.targetDocumentId,
      }
      if (mode === 'teacher_reviewable') {
        if (!this.grade9CourseSync) throw new ConflictException('待复核教材课程接入 capability 未装配')
        const readyReplay = await this.cutover.hasReadyVerifiedTextbookReplay({ ...acceptInput, sourceSizeBytes: input.source.size })
        if (readyReplay) await this.grade9CourseSync.assertTarget(input.knowledgeBaseId, parsed.source as Grade9TeacherReviewableSource)
        else await this.grade9CourseSync.preflight(input.knowledgeBaseId, parsed.source as Grade9TeacherReviewableSource, parsed.candidate.reviewedOutline || [])
      }
      const receipt = await this.cutover.acceptVerifiedTextbook(acceptInput)
      accepted = true
      return { receipt, candidate: parsed.candidate, source: parsed.source, knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId }
    } finally {
      await unlink(input.manifest.path).catch(() => undefined)
      if (input.bookPackage) await unlink(input.bookPackage.path).catch(() => undefined)
      if (input.questionCards) await unlink(input.questionCards.path).catch(() => undefined)
      if (!accepted) await unlink(input.source.path).catch(() => undefined)
    }
  }

  async compilePrepared(prepared: PreparedVerifiedTextbook, promotionWork?: DocumentPromotionWork) {
    if (!this.cutover) throw new ConflictException('已审核教材导入 capability 未装配')
    if (prepared.receipt.duplicate && prepared.receipt.status === 'ready') {
      await this.cutover.reconcileReadyVerifiedTextbook(prepared.receipt, { knowledgeBaseId: prepared.knowledgeBaseId, actorId: prepared.actorId })
      return { ...prepared.receipt, reused: true }
    }
    return { ...(await this.cutover.compileVerifiedTextbook(prepared.receipt.commandRef, prepared.candidate, promotionWork)), reused: prepared.receipt.duplicate }
  }

  /**
   * Publishes a reviewed RAG manifest without retaining the original PDF.
   * The manifest itself is the immutable source; page metadata preserves the
   * original textbook SHA-256 for provenance.
   */
  async importRagOnly(input: { knowledgeBaseId: number; actorId: number; manifest: Express.Multer.File }) {
    if (!this.cutover) throw new ConflictException('已审核教材导入 capability 未装配')
    if (input.manifest.size > 64 * 1024 * 1024) throw new BadRequestException('教材识别清单不能超过 64MB')
    let accepted = false
    try {
      const parsed = await this.readCandidate(input.manifest.path, 'approved')
      const receipt = await this.cutover.acceptVerifiedTextbook({
        knowledgeBaseId: input.knowledgeBaseId,
        actorId: input.actorId,
        incomingPath: input.manifest.path,
        fileName: `${parsed.source.grade}年级-${parsed.source.subject}-${parsed.source.volume}-RAG识别清单.json`,
        fileType: 'json',
        expectedSourceHash: parsed.manifestHash,
        reviewFingerprint: this.attachRevisionFingerprint(parsed.candidate, parsed.reviewFingerprint),
      })
      accepted = true
      const completed = await this.compilePrepared({ receipt, candidate: parsed.candidate, source: parsed.source, knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId })
      return { ...completed, ragOnly: true }
    } finally {
      if (!accepted) await unlink(input.manifest.path).catch(() => undefined)
    }
  }

  private async readCandidate(
    path: string,
    mode: ImportMode,
    structured?: { bookPackagePath: string; questionCardsPath: string },
  ): Promise<{ sourceHash: string; manifestHash: string; source: VerifiedTextbookManifest['source']; reviewFingerprint: string; candidate: ParsedDocumentCandidate }> {
    let value: unknown
    let raw: Buffer
    try { raw = await readFile(path); value = JSON.parse(raw.toString('utf8')) } catch { throw new BadRequestException('教材识别清单不是有效 JSON') }
    const manifest = this.normalizeManifest(value, mode)
    const parser = mode === 'candidate' ? 'codex-candidate-textbook/v1' : 'codex-page-reviewed-textbook/v1'
    const reviewedOutline = manifest.outline || this.outlineFromSectionPaths(manifest.pages)
    if (structured && !reviewedOutline?.length) throw new BadRequestException('结构化教材包必须提供已审核章节目录')
    let structuredSchema: string | undefined
    if (structured) {
      try { structuredSchema = JSON.parse(await readFile(structured.bookPackagePath, 'utf8')).schemaVersion }
      catch { throw new BadRequestException('结构化教材包不是有效 JSON') }
    }
    const readStructured = structuredSchema === 'xiangyang.textbook-local-review/v3' ? readStructuredTextbookPackageV3 : readStructuredTextbookPackageV2
    const structuredPackage = structured
      ? await readStructured({
        ...structured,
        source: { sha256: manifest.source.sha256, pageCount: manifest.source.pageCount },
        pageTexts: manifest.pages.map(page => page.text),
        reviewedOutline,
      }).catch(error => {
        throw new BadRequestException(error instanceof Error ? error.message : '结构化教材包无效')
      })
      : undefined
    const pageContents = this.contentsFromPages(manifest.pages, manifest.outline, manifest.source, parser, Boolean(structuredPackage))
      .map(page => ({ ...page, metadata: { ...page.metadata, knowledgePointReviewStatus: 'pending', sourceReviewStatus: manifest.review.status } }))
    const manifestHash = createHash('sha256').update(raw).digest('hex')
    const contents = manifest.structureSections
      ? this.structuredContents(manifest, pageContents, manifestHash)
      : [...pageContents, ...(structuredPackage?.contents || [])]
    // A candidate remains non-student-visible, but a reviewer-supplied directory
    // is still the authoritative structural boundary for its RAG compilation.
    const parsed: ParsedDocumentCandidate = {
      fullText: contents.map(page => `--- 第 ${page.pageNumber} 页 ---\n${page.content}`).join('\n\n'),
      contents,
      pageCount: manifest.source.pageCount,
      documentType: 'textbook',
      parserVersion: structuredPackage ? (structuredSchema === 'xiangyang.textbook-local-review/v3' ? 'codex-structured-textbook-rag/v3' : 'codex-structured-textbook-rag/v2') : parser,
      ...(reviewedOutline ? { reviewedOutline } : {}),
      ...(structuredPackage ? { artifactMetadata: structuredPackage.artifactMetadata } : {}),
    }
    // The lesson module index is a derived reading projection.  It must not
    // alter the established receipt identity: submitting an already-ready
    // package after this projection is introduced must still resolve to the
    // historical immutable version rather than replace the current one.
    return { sourceHash: manifest.source.sha256, manifestHash, source: manifest.source, reviewFingerprint: this.reviewFingerprint(parsed), candidate: parsed }
  }

  private reviewFingerprint(candidate: ParsedDocumentCandidate) {
    const contents = candidate.contents.filter(content => content.type !== 'TEXTBOOK_LESSON_MODULE')
    const structuredTextbook = candidate.artifactMetadata?.structuredTextbook as Record<string, unknown> | undefined
    const counts = structuredTextbook?.counts as Record<string, unknown> | undefined
    const artifactMetadata = structuredTextbook && counts && Object.prototype.hasOwnProperty.call(counts, 'lessonModules')
      ? {
          ...candidate.artifactMetadata,
          structuredTextbook: (() => {
            const { lessonModules: _lessonModules, ...legacyCounts } = counts
            return { ...structuredTextbook, counts: legacyCounts }
          })(),
        }
      : candidate.artifactMetadata
    const receiptCandidate: ParsedDocumentCandidate = {
      ...candidate,
      fullText: contents.map(page => `--- 第 ${page.pageNumber} 页 ---\n${page.content}`).join('\n\n'),
      contents,
      ...(artifactMetadata ? { artifactMetadata } : {}),
    }
    return createHash('sha256').update(JSON.stringify(receiptCandidate)).digest('hex')
  }

  /**
   * The receipt and generation must describe the exact same revision. Preserve
   * the established receipt fingerprint, then make it server-owned immutable
   * artifact metadata for generation idempotency.
   */
  private attachRevisionFingerprint(candidate: ParsedDocumentCandidate, reviewFingerprint: string): string {
    candidate.artifactMetadata = {
      ...candidate.artifactMetadata,
      verifiedTextbook: { reviewFingerprint },
    }
    return reviewFingerprint
  }

  private normalizeManifest(value: unknown, mode: ImportMode = 'approved'): VerifiedTextbookManifest {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('教材识别清单结构不合法')
    const manifest = value as Partial<VerifiedTextbookManifest>; const source = manifest.source
    const expectedReviewStatus = mode === 'approved' ? 'approved' : 'pending'
    if (manifest.schemaVersion !== 1 || !source || typeof source !== 'object' || !manifest.review || manifest.review.status !== expectedReviewStatus) throw new BadRequestException(mode === 'approved' ? '教材识别清单必须为已审核的 schemaVersion=1' : '候选教材识别清单必须为待复核的 schemaVersion=1')
    if (manifest.knowledgePointReview && manifest.knowledgePointReview.status !== 'pending') throw new BadRequestException('页级识别验收不能替代知识点正文人工复核')
    if (!/^[a-f0-9]{64}$/.test(source.sha256 || '') || !Number.isSafeInteger(source.pageCount) || source.pageCount! < 1) throw new BadRequestException('教材识别清单缺少有效原文件哈希或页数')
    const grade9TeacherReviewable = mode === 'teacher_reviewable' && source.grade === 9
      && grade9TeacherReviewableProfile(source as Grade9TeacherReviewableSource)
    const supported = (source.grade === 3 && source.subject === 'math')
      || ([7, 8].includes(source.grade as number) && ['math', 'english'].includes(source.subject || ''))
    if ((mode === 'teacher_reviewable' && !grade9TeacherReviewable) || (mode !== 'teacher_reviewable' && (!supported || !['upper', 'lower'].includes(source.volume || '')))) throw new BadRequestException('教材识别清单的年级、学科、册别或原书身份不在本次范围内')
    if (!Array.isArray(manifest.pages) || manifest.pages.length !== source.pageCount) throw new BadRequestException('教材识别清单页数不连续')
    const review = manifest.review as Partial<VerifiedTextbookManifest['review']>
    if (!Array.isArray(review.checkedPageNumbers) || !Array.isArray(review.failedPageNumbers)
      || review.checkedPageNumbers.some(page => !Number.isSafeInteger(page) || page < 1 || page > source.pageCount!)
      || review.failedPageNumbers.some(page => !Number.isSafeInteger(page) || page < 1 || page > source.pageCount!)) {
      throw new BadRequestException('教材识别清单缺少有效的全页复核记录')
    }
    const checked = new Set(review.checkedPageNumbers)
    if (mode === 'approved' && (checked.size !== source.pageCount || review.checkedPageNumbers.length !== source.pageCount || review.failedPageNumbers.length > 0
      || Array.from({ length: source.pageCount! }, (_, index) => !checked.has(index + 1)).some(Boolean))) {
      throw new BadRequestException('教材必须完成全部物理页复核且不存在失败页才可导入')
    }
    const pages = manifest.pages.map((page, index) => {
      if (!page || typeof page !== 'object' || page.pageNumber !== index + 1 || typeof page.text !== 'string') throw new BadRequestException('教材识别清单必须按物理页 1…N 连续提供文本')
      if (page.text.length > 200_000 || (page.title !== undefined && typeof page.title !== 'string') || (page.pageType !== undefined && typeof page.pageType !== 'string') || (page.sectionPath !== undefined && (!Array.isArray(page.sectionPath) || page.sectionPath.some(item => typeof item !== 'string')))) throw new BadRequestException('教材识别清单页面字段不合法')
      return { pageNumber: page.pageNumber, text: page.text, title: page.title, pageType: page.pageType, sectionPath: page.sectionPath }
    })
    if (!pages.some(page => page.text.trim())) throw new BadRequestException('教材识别清单没有可检索正文')
    const formulaReview = this.normalizeFormulaReview(review.formulaReview, source, pages, mode !== 'approved')
    const outline = manifest.outline === undefined ? undefined : this.normalizeOutline(manifest.outline, source.pageCount!)
    if (mode === 'approved' && source.grade === 3 && !outline) throw new BadRequestException('三年级教材必须提供已审核的章节目录')
    let structureSections: Grade9MathStructureDraft[] | undefined
    if (mode === 'teacher_reviewable' && source.subject === 'math' && manifest.structureSections === undefined) {
      throw new BadRequestException('九上数学必须提供完整结构正文，不能仅导入来源占位')
    }
    if (manifest.structureSections !== undefined) {
      if (mode !== 'teacher_reviewable' || !outline) throw new BadRequestException('结构正文仅适用于本次待复核九上数学原书')
      try { structureSections = readGrade9MathStructureDrafts(manifest.structureSections, source, outline) }
      catch (error) { throw new BadRequestException(error instanceof Error ? error.message : '九上数学结构正文无效') }
    }
    return { schemaVersion: 1, source: { sha256: source.sha256!, pageCount: source.pageCount!, grade: source.grade!, subject: source.subject!, volume: source.volume!, edition: source.edition }, review: { status: expectedReviewStatus, checkedPageNumbers: review.checkedPageNumbers, failedPageNumbers: review.failedPageNumbers, ...(formulaReview ? { formulaReview } : {}) }, pages, ...(outline ? { outline } : {}), ...(structureSections ? { structureSections } : {}) }
  }

  private structuredContents(manifest: VerifiedTextbookManifest, pages: ParsedDocumentCandidate['contents'], manifestHash: string): ParsedDocumentCandidate['contents'] {
    const scopes = manifest.outline!.flatMap(outline => outline.sections.map(section => ({ chapterNo: outline.chapterNo, chapterPath: `${outline.chapterLabel} ${outline.chapterTitle}`.trim(), ...section })))
    const bodies = manifest.structureSections!.flatMap((draft, sectionIndex) => draft.blocks.map((block, blockIndex) => {
      const scope = scopes[sectionIndex]
      return {
        type: 'PAGE', pageNumber: block.pageNumber, title: draft.title, content: block.text,
        metadata: {
          sectionCode: draft.sectionCode, sectionPath: `${scope.chapterPath} / ${draft.title}`, chapterPath: scope.chapterPath,
          textbookChapterNo: scope.chapterNo, textbookSectionNo: scope.sectionNo,
          textbookBlockKey: block.key, knowledgePointKeys: draft.knowledgePoints.filter(point => point.blockKeys.includes(block.key)).map(point => point.key), contentRole: block.role,
          ...(block.sourcePages ? { sourcePages: block.sourcePages } : {}),
          sourceSha256: manifest.source.sha256, sourceReviewStatus: 'pending', knowledgePointReviewStatus: 'pending',
          ...(blockIndex === 0 ? { textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft), structureManifestHash: manifestHash } : {}),
        },
      }
    }))
    // Preserve every original page for source comparison; the mapped editorial
    // blocks alone enter RAG so raw OCR and normalised explanations do not mix.
    return [...pages.map(page => ({ ...page, metadata: { ...page.metadata, sourceOnly: true } })), ...bodies]
  }

  /**
   * A complete page count is not evidence that a mathematical expression
   * survived OCR.  Formal math imports therefore need an independent check of
   * every page which contains an expression or a known OCR formula surrogate.
   * Pending candidate manifests remain inspectable without this evidence.
   */
  private normalizeFormulaReview(value: unknown, source: Partial<VerifiedTextbookManifest['source']>, pages: VerifiedPage[], candidate: boolean): FormulaReview | undefined {
    if (source.subject !== 'math') return undefined
    const riskPages = pages.filter(page => /[√∛∜π²³⁴⁵⁶⁷⁸⁹⁰]|(?:^|[\s（(；;，,])[-−]?[vVYJ]\s*(?:\(|\d)/u.test(page.text)).map(page => page.pageNumber)
    if (candidate) return undefined
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      if (riskPages.length) throw new BadRequestException('数学教材公式风险页尚未完成独立复核')
      return undefined
    }
    const review = value as Partial<FormulaReview>
    const validPageNumbers = (input: unknown) => Array.isArray(input)
      && input.every(page => Number.isSafeInteger(page) && page >= 1 && page <= source.pageCount!)
      && new Set(input).size === input.length
    if (!validPageNumbers(review.checkedPageNumbers) || !validPageNumbers(review.failedPageNumbers)) {
      throw new BadRequestException('数学公式复核页码不合法')
    }
    const checkedPageNumbers = review.checkedPageNumbers as number[]
    const failedPageNumbers = review.failedPageNumbers as number[]
    const checked = new Set(checkedPageNumbers)
    if (failedPageNumbers.length || riskPages.some(page => !checked.has(page))) {
      throw new BadRequestException('数学教材公式风险页存在失败项或未完成独立复核')
    }
    return { checkedPageNumbers, failedPageNumbers }
  }

  /**
   * A physical PDF page may contain multiple directory sections. Keep one
   * provenance page number, but emit separate content candidates at the
   * reviewed in-page headings so RAG never labels "回顾与思考" as "复习题".
   */
  private contentsFromPages(
    pages: VerifiedPage[],
    outline: VerifiedOutline[] | undefined,
    source: VerifiedTextbookManifest['source'],
    parser: string,
    sourceOnly = false,
  ): ParsedDocumentCandidate['contents'] {
    const baseMetadata = { grade: source.grade, subject: source.subject, volume: source.volume, edition: source.edition || null, sourceSha256: source.sha256, parser }
    if (!outline) return pages.map(page => ({ type: 'PAGE', pageNumber: page.pageNumber, title: page.title, content: page.text, metadata: { pageType: page.pageType || 'body', sectionPath: page.sectionPath || [], ...baseMetadata, ...(sourceOnly ? { sourceOnly: true } : {}) } }))

    const bindings = new Map<number, Array<{ chapterPath: string; sectionPath: string; sectionCode: string; sectionTitle: string }>>()
    const fallback = new Map<number, { chapterPath: string; sectionPath: string; sectionCode: string; sectionTitle: string }>()
    for (const chapter of outline) {
      const chapterPath = `${chapter.chapterLabel} ${chapter.chapterTitle}`.trim()
      const sections = [...chapter.sections].sort((left, right) => (left.pageNumber || chapter.pageStart || 0) - (right.pageNumber || chapter.pageStart || 0))
      let active: { chapterPath: string; sectionPath: string; sectionCode: string; sectionTitle: string } | undefined
      for (let pageNumber = chapter.pageStart || 1; pageNumber <= (chapter.pageEnd || 0); pageNumber += 1) {
        const starts = sections.filter(section => (section.pageNumber || chapter.pageStart) === pageNumber).map(section => ({
          chapterPath,
          sectionPath: `${chapterPath} / ${section.sectionNo} ${section.sectionTitle}`.trim(),
          sectionCode: section.sectionCode || section.sectionNo,
          sectionTitle: section.sectionTitle,
        }))
        if (starts.length) {
          bindings.set(pageNumber, starts)
          active = starts.at(-1)
        }
        if (active) fallback.set(pageNumber, active)
      }
    }

    const result: ParsedDocumentCandidate['contents'] = []
    for (const page of pages) {
      const starts = bindings.get(page.pageNumber) || []
      const metadata = (binding?: { chapterPath: string; sectionPath: string; sectionCode: string }) => ({
        pageType: page.pageType || 'body',
        ...(binding ? { chapterPath: binding.chapterPath, sectionPath: binding.sectionPath, sectionCode: binding.sectionCode } : { sectionPath: page.sectionPath || [] }),
        ...baseMetadata,
        ...(sourceOnly ? { sourceOnly: true } : {}),
      })
      if (starts.length <= 1) {
        const binding = starts[0] || fallback.get(page.pageNumber)
        result.push({ type: 'PAGE', pageNumber: page.pageNumber, sectionIndex: 0, title: binding?.sectionTitle || page.title, content: page.text, metadata: metadata(binding) })
        continue
      }

      const offsets: Array<{ start: number; binding: (typeof starts)[number] }> = []
      let cursor = 0
      for (const binding of starts) {
        const start = page.text.indexOf(binding.sectionTitle, cursor)
        if (start < 0) throw new BadRequestException(`第 ${page.pageNumber} 页无法按已审核标题拆分小节：${binding.sectionTitle}`)
        offsets.push({ start, binding })
        cursor = start + binding.sectionTitle.length
      }
      const previous = fallback.get(page.pageNumber - 1)
      if (offsets[0].start > 0) result.push({ type: 'PAGE', pageNumber: page.pageNumber, sectionIndex: 0, title: previous?.sectionTitle || page.title, content: page.text.slice(0, offsets[0].start), metadata: metadata(previous) })
      offsets.forEach(({ start, binding }, index) => {
        const end = offsets[index + 1]?.start ?? page.text.length
        result.push({ type: 'PAGE', pageNumber: page.pageNumber, sectionIndex: index + 1, title: binding.sectionTitle, content: page.text.slice(start, end), metadata: metadata(binding) })
      })
    }
    return result
  }

  private normalizeOutline(value: unknown, pageCount: number): VerifiedOutline[] {
    if (!Array.isArray(value) || value.length === 0) throw new BadRequestException('教材章节目录不能为空')
    const seenChapters = new Set<number>()
    let previousEnd = 0
    return value.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new BadRequestException('教材章节目录字段不合法')
      const entry = item as Partial<VerifiedOutline>
      if (!Number.isSafeInteger(entry.chapterNo) || entry.chapterNo! < 1 || seenChapters.has(entry.chapterNo!)
        || typeof entry.chapterLabel !== 'string' || !entry.chapterLabel.trim() || entry.chapterLabel.length > 200
        || typeof entry.chapterTitle !== 'string' || !entry.chapterTitle.trim() || entry.chapterTitle.length > 200
        || !Number.isSafeInteger(entry.pageStart) || !Number.isSafeInteger(entry.pageEnd)
        || entry.pageStart! < 1 || entry.pageEnd! < entry.pageStart! || entry.pageEnd! > pageCount
        || entry.pageStart! <= previousEnd || !['high', 'medium', 'low'].includes(entry.confidence || '')
        || !Array.isArray(entry.sections) || entry.sections.length === 0) throw new BadRequestException('教材章节目录不连续或字段不完整')
      seenChapters.add(entry.chapterNo!)
      previousEnd = entry.pageEnd!
      const seenSections = new Set<string>()
      const sections = entry.sections.map(section => {
        if (!section || typeof section !== 'object' || Array.isArray(section)) throw new BadRequestException('教材小节字段不合法')
        const value = section as Partial<OutlineEntry['sections'][number]>
        if (typeof value.sectionNo !== 'string' || !value.sectionNo.trim() || seenSections.has(value.sectionNo)
          || typeof value.sectionTitle !== 'string' || !value.sectionTitle.trim() || value.sectionTitle.length > 200
          || (value.pageNumber !== undefined && (!Number.isSafeInteger(value.pageNumber) || value.pageNumber < entry.pageStart! || value.pageNumber > entry.pageEnd!))) throw new BadRequestException('教材小节目录字段不合法')
        seenSections.add(value.sectionNo)
        return { sectionNo: value.sectionNo.trim(), sectionTitle: value.sectionTitle.trim(), ...(value.pageNumber === undefined ? {} : { pageNumber: value.pageNumber }), ...(value.sectionCode ? { sectionCode: value.sectionCode } : {}) }
      })
      return { chapterNo: entry.chapterNo!, chapterLabel: entry.chapterLabel.trim(), chapterTitle: entry.chapterTitle.trim(), pageStart: entry.pageStart!, pageEnd: entry.pageEnd!, confidence: entry.confidence!, sections, ...(typeof entry.sourceText === 'string' && entry.sourceText.trim() ? { sourceText: entry.sourceText.trim() } : {}) }
    })
  }

  /** Local review manifests keep a page-level section path. Turn that stable
   * structure into the compiler's reviewed outline when a separate outline is
   * absent; blank pages remain provenance-only and are never a chapter. */
  private outlineFromSectionPaths(pages: VerifiedPage[]): VerifiedOutline[] | undefined {
    const chapters = new Map<string, { pageStart: number; pageEnd: number; sections: Map<string, number> }>()
    for (const page of pages) {
      const [chapter, section] = page.sectionPath || []
      if (!chapter || chapter === '空白页') continue
      const entry = chapters.get(chapter) || { pageStart: page.pageNumber, pageEnd: page.pageNumber, sections: new Map<string, number>() }
      entry.pageStart = Math.min(entry.pageStart, page.pageNumber)
      entry.pageEnd = Math.max(entry.pageEnd, page.pageNumber)
      entry.sections.set(section || chapter, entry.sections.get(section || chapter) || page.pageNumber)
      chapters.set(chapter, entry)
    }
    if (chapters.size === 0) return undefined
    return [...chapters.entries()]
      .sort((left, right) => left[1].pageStart - right[1].pageStart)
      .map(([chapter, entry], index) => {
        const matched = chapter.match(/^(第[一二三四五六七八九十百]+章)\s*(.+)$/)
        const unit = chapter.match(/^(UNIT\s*\d+)\s+(.+)$/i)
        const chapterLabel = matched?.[1] || unit?.[1] || chapter
        const chapterTitle = matched?.[2] || unit?.[2] || chapter
        return {
          chapterNo: index + 1,
          chapterLabel,
          chapterTitle,
          pageStart: entry.pageStart,
          pageEnd: entry.pageEnd,
          sourceText: chapter,
          confidence: 'high' as const,
          sections: [...entry.sections.entries()]
            .sort((left, right) => left[1] - right[1])
            .map(([sectionTitle, pageNumber], sectionIndex) => ({ sectionNo: String(sectionIndex + 1), sectionTitle, pageNumber })),
        }
      })
  }
}
