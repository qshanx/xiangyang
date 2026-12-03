import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Res, Query, UseInterceptors, UploadedFile, UploadedFiles, BadRequestException, ConflictException, ForbiddenException, HttpException, Logger, Inject, Header, HttpCode, Optional } from '@nestjs/common'
import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express'
import { KnowledgeAdminService, normalizeFileName } from './knowledge-admin.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateKnowledgeBaseDto, UpdateKnowledgeBaseDto } from './dto/knowledge-admin.dto'
import { ReviewTutorFeedbackDto } from './dto/tutor-feedback-review.dto'
import { diskStorage } from 'multer'
import { extname, join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { unlink } from 'node:fs/promises'
import { Response } from 'express'
import { DocumentVersionReaderService } from './document-version-reader.service'
import { TUTOR_QUALITY_FEEDBACK, type TutorQualityFeedback } from '../learning-core/public/v1'
import { requiredLearningCoreCommandHttpContext, learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { KnowledgeDocumentProcessingService } from './knowledge-document-processing.service'
import { DocumentVersionPilotService } from './document-version-pilot.service'
import { VerifiedTextbookImportService } from './verified-textbook-import.service'
import { CurriculumSourceBundleService } from './curriculum-source-bundle.service'

const uploadDir = join(__dirname, '../../uploads')
const zipTempDir = join(uploadDir, 'zip_temp')
const previewTempDir = join(uploadDir, 'preview_temp')
const curriculumSourceTempDir = join(uploadDir, 'curriculum_source_bundle_temp')
if (!existsSync(uploadDir)) mkdirSync(uploadDir, { recursive: true })
if (!existsSync(zipTempDir)) mkdirSync(zipTempDir, { recursive: true })
if (!existsSync(previewTempDir)) mkdirSync(previewTempDir, { recursive: true })
if (!existsSync(curriculumSourceTempDir)) mkdirSync(curriculumSourceTempDir, { recursive: true })

const allowedFileTypes = ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']

function verifiedTextbookFileFilter(_req: any, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) {
  const ext = extname(file.originalname).toLowerCase()
  if ((file.fieldname === 'source' && ext === '.pdf')
    || (['manifest', 'bookPackage', 'questionCards'].includes(file.fieldname) && ext === '.json')) cb(null, true)
  else cb(new BadRequestException('已审核教材导入仅接受 source PDF，以及 manifest、结构包和题卡 JSON'), false)
}

function curriculumSourceArchiveFilter(_req: any, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) {
  if (extname(file.originalname).toLowerCase() === '.zip') cb(null, true)
  else cb(new BadRequestException('原始资料归档仅接受 ZIP 文件'), false)
}

function fileFilter(_req: any, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) {
  const ext = extname(file.originalname).toLowerCase()
  if (allowedFileTypes.includes(ext)) cb(null, true)
  else cb(new BadRequestException(`不支持的文件类型: ${ext}`), false)
}

function fileStorage(folder: string = '') {
  return diskStorage({
    destination: folder ? join(uploadDir, folder) : uploadDir,
    filename: (_req, file, cb) => {
      const name = Date.now() + '-' + Math.round(Math.random() * 1E9) + extname(file.originalname)
      cb(null, name)
    },
  })
}

export function verifiedTextbookStorage() {
  return diskStorage({
    // Controllers load before ConfigModule reads .env. Resolve this on each
    // upload instead of at decorator construction so production uses the
    // configured versioned incoming root rather than the application uploads.
    destination: (_req, _file, cb) => {
      try {
        const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT || uploadDir
        const destination = join(incomingRoot, 'verified_textbook')
        if (!existsSync(destination)) mkdirSync(destination, { recursive: true })
        cb(null, destination)
      } catch (error) {
        cb(error instanceof Error ? error : new Error('教材可信暂存目录不可用'), '')
      }
    },
    filename: (_req, file, cb) => {
      const name = Date.now() + '-' + Math.round(Math.random() * 1E9) + extname(file.originalname)
      cb(null, name)
    },
  })
}

@Controller('knowledge-admin')
export class KnowledgeAdminController {
  private readonly logger = new Logger(KnowledgeAdminController.name)
  constructor(
    private readonly service: KnowledgeAdminService,
    private readonly documentVersionReader: DocumentVersionReaderService,
    @Inject(TUTOR_QUALITY_FEEDBACK) private readonly tutorQualityFeedback?: TutorQualityFeedback,
    @Optional() private readonly processing?: KnowledgeDocumentProcessingService,
    @Optional() private readonly versionedPilot?: DocumentVersionPilotService,
    @Optional() private readonly verifiedTextbookImport?: VerifiedTextbookImportService,
    @Optional() private readonly curriculumSourceBundles?: CurriculumSourceBundleService,
  ) {}

  @Get() @Permission('knowledge_base:view')
  findAll(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('keyword') keyword?: string,
    @Query('isActive') isActive?: string,
    @Query('status') status?: string,
    @Query('subjectId') subjectId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('textbookId') textbookId?: string,
  ) {
    const q = { page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, isActive, status, subjectId, gradeId, textbookId }
    return this.service.findAll(q)
  }

  @Get('available-for-instruction') @Permission('knowledge_base:view')
  getAvailableForInstruction(@Query('instructionId') instructionId?: string) {
    return this.service.getAvailableForInstruction(instructionId ? Number(instructionId) : undefined)
  }

  @Get('versioned-pilot/dry-run') @Permission('knowledge_base:edit')
  getVersionedPilotDryRun() {
    if (!this.versionedPilot) throw new HttpException({ code: 'dependency_unavailable', message: '版本化试运行暂不可用' }, 503)
    return this.versionedPilot.dryRun()
  }

  @Post('versioned-pilot/execute') @HttpCode(202) @Permission('knowledge_base:edit')
  executeVersionedPilot(@Req() req: any) {
    if (!this.versionedPilot) throw new HttpException({ code: 'dependency_unavailable', message: '版本化试运行暂不可用' }, 503)
    return this.versionedPilot.enqueue(req.user.id)
  }

  /** Legacy path is retained only as the canonical, privacy-safe review projection. */
  @Get('benchmark/feedback') @Permission('tutor_feedback:review') @Header('Cache-Control', 'private, no-store')
  async getBenchmarkFeedback(@Query('pageSize') pageSize: string | undefined, @Req() req: any) {
    return this.listTutorFeedback(pageSize, req)
  }

  /** Canonical #56 reviewer route. The feedback owner, not this controller, re-reads exact role/permission and audits. */
  @Get('tutor-feedback') @Permission('tutor_feedback:review') @Header('Cache-Control', 'private, no-store')
  async listTutorFeedback(@Query('limit') limit: string | undefined, @Req() req: any) {
    if (!this.tutorQualityFeedback) throw new HttpException({ code: 'dependency_unavailable', message: '质量复核暂不可用' }, 503)
    try {
      const items = await this.tutorQualityFeedback.listPending({
        type: 'list_pending_tutor_quality_feedback',
        actor: { actorId: `user:${req.user?.id}`, role: 'admin' },
        context: learningCoreHttpContext(req),
        ...(limit === undefined ? {} : { limit: Number(limit) }),
      })
      return { items }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('tutor-feedback/:feedbackRef') @Permission('tutor_feedback:review') @Header('Cache-Control', 'private, no-store')
  async getTutorFeedback(@Param('feedbackRef') feedbackRef: string, @Req() req: any) {
    if (!this.tutorQualityFeedback) throw new HttpException({ code: 'dependency_unavailable', message: '质量复核暂不可用' }, 503)
    try {
      return await this.tutorQualityFeedback.getPending({
        type: 'list_pending_tutor_quality_feedback',
        actor: { actorId: `user:${req.user?.id}`, role: 'admin' },
        context: learningCoreHttpContext(req), feedbackRef,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('tutor-feedback/:feedbackRef/review') @Permission('tutor_feedback:review') @Header('Cache-Control', 'private, no-store')
  async reviewTutorFeedback(@Param('feedbackRef') feedbackRef: string, @Body() body: ReviewTutorFeedbackDto, @Req() req: any) {
    if (!this.tutorQualityFeedback) throw new HttpException({ code: 'dependency_unavailable', message: '质量复核暂不可用' }, 503)
    try {
      return await this.tutorQualityFeedback.review({
        type: 'review_tutor_quality_feedback',
        actor: { actorId: `user:${req.user?.id}`, role: 'admin' },
        context: requiredLearningCoreCommandHttpContext(req), feedbackRef,
        revisionRef: body.revisionRef,
        decision: body.decision,
        expectedStateVersion: body.expectedStateVersion,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get(':id') @Permission('knowledge_base:view')
  findOne(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.service.findOne(id, req.user?.id, req.user?.activeRole) }

  @Post() @Permission('knowledge_base:create')
  create(@Body() dto: CreateKnowledgeBaseDto, @Req() req: any) {
    return this.service.create(dto, req.user.id)
  }

  @Put(':id') @Permission('knowledge_base:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateKnowledgeBaseDto) {
    return this.service.update(id, dto)
  }

  @Get(':id/delete-preview') @Permission('knowledge_base:delete')
  getDeletePreview(@Param('id', ParseIntPipe) id: number) {
    return this.service.getDeletePreview(id)
  }

  @Delete(':id') @Permission('knowledge_base:delete')
  remove(@Param('id', ParseIntPipe) id: number) { return this.service.remove(id) }

  @Get(':id/documents') @Permission('knowledge_base:view')
  getDocuments(@Param('id', ParseIntPipe) id: number) { return this.service.getDocuments(id) }

  @Post(':id/documents/preview') @Permission('knowledge_base:edit')
  @UseInterceptors(FilesInterceptor('files', 1, {
    storage: fileStorage('preview_temp'),
    fileFilter,
    limits: { fileSize: 2000 * 1024 * 1024 },
  }))
  async previewUpload(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Express.Multer.File[], @Req() req: any) {
    if (!files || files.length === 0) throw new BadRequestException('请上传文件')
    return this.service.previewUpload(id, files[0], req.user.id)
  }

  @Post(':id/documents/confirm') @Permission('knowledge_base:edit')
  async confirmUpload(@Param('id', ParseIntPipe) id: number, @Body() body: { previewToken: string; fileName: string }, @Req() req: any) {
    if (!body.previewToken) throw new BadRequestException('缺少 previewToken')
    return this.service.confirmUpload(id, body.previewToken, body.fileName, req.user.id)
  }

  /**
   * Batch upload documents (supports multiple files, drag & drop)
   */
  @Post(':id/documents') @Permission('knowledge_base:edit')
  @UseInterceptors(FilesInterceptor('files', 50, {
    storage: fileStorage(),
    fileFilter,
    limits: { fileSize: 2000 * 1024 * 1024 }, // 2000MB
  }))
  uploadDocuments(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Express.Multer.File[], @Req() req: any) {
    if (!files || files.length === 0) throw new BadRequestException('请上传文件')
    return this.service.uploadDocuments(id, files, req.user.id)
  }

  @Get(':id/source-bundles') @Permission('knowledge_base:view')
  listCurriculumSourceBundles(@Param('id', ParseIntPipe) id: number) {
    if (!this.curriculumSourceBundles) throw new HttpException({ code: 'dependency_unavailable', message: '原始资料归档 capability 未装配' }, 503)
    return this.curriculumSourceBundles.list(id)
  }

  @Post(':id/source-bundles') @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('archive', {
    storage: fileStorage('curriculum_source_bundle_temp'),
    fileFilter: curriculumSourceArchiveFilter,
    limits: { fileSize: 2_000 * 1024 * 1024 },
  }))
  retainCurriculumSourceBundle(@Param('id', ParseIntPipe) id: number, @UploadedFile() archive: Express.Multer.File, @Req() req: any) {
    if (!archive) throw new BadRequestException('请上传原始资料 ZIP 压缩包')
    if (!this.curriculumSourceBundles) throw new HttpException({ code: 'dependency_unavailable', message: '原始资料归档 capability 未装配' }, 503)
    return this.curriculumSourceBundles.retain({ knowledgeBaseId: id, actorId: req.user.id, archive })
  }

  @Post(':id/source-bundles/:bundleRef/verified-textbook-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'manifest', maxCount: 1 },
    { name: 'bookPackage', maxCount: 1 },
    { name: 'questionCards', maxCount: 1 },
  ], {
    storage: verifiedTextbookStorage(),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 64 * 1024 * 1024, files: 3 },
  }))
  async importVerifiedTextbookFromSourceBundle(
    @Param('id', ParseIntPipe) id: number,
    @Param('bundleRef') bundleRef: string,
    @UploadedFiles() files: { manifest?: Express.Multer.File[]; bookPackage?: Express.Multer.File[]; questionCards?: Express.Multer.File[] },
    @Req() req: any,
  ) {
    const manifest = files?.manifest?.[0]
    const bookPackage = files?.bookPackage?.[0]
    const questionCards = files?.questionCards?.[0]
    if (!manifest) throw new BadRequestException('请上传教材识别清单 JSON')
    if (!this.curriculumSourceBundles || !this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '教材资料包导入 capability 未装配' }, 503)
    const rawSourceKnowledgeBaseId = req.body?.sourceKnowledgeBaseId
    const sourceKnowledgeBaseId = rawSourceKnowledgeBaseId === undefined || rawSourceKnowledgeBaseId === ''
      ? undefined
      : Number(rawSourceKnowledgeBaseId)
    if (sourceKnowledgeBaseId !== undefined && (!Number.isSafeInteger(sourceKnowledgeBaseId) || sourceKnowledgeBaseId < 1)) {
      throw new BadRequestException('sourceKnowledgeBaseId 必须是正整数')
    }
    const source = await this.curriculumSourceBundles.extractVerifiedTextbookSource({
      knowledgeBaseId: id, bundleRef, manifestPath: manifest.path,
      ...(sourceKnowledgeBaseId === undefined ? {} : { sourceKnowledgeBaseId }),
    })
    const prepared = await this.verifiedTextbookImport.prepare({
      knowledgeBaseId: id, actorId: req.user.id, source: source as unknown as Express.Multer.File, manifest,
      ...(bookPackage ? { bookPackage } : {}), ...(questionCards ? { questionCards } : {}),
      ...(source.sourceBundleProvenance ? { sourceBundleProvenance: source.sourceBundleProvenance } : {}),
    }, 'approved')
    if (prepared.receipt.duplicate && prepared.receipt.status === 'ready') {
      const completed = await this.verifiedTextbookImport.compilePrepared(prepared)
      return {
        status: completed.status,
        knowledgeBaseId: id,
        bundleRef,
        documentId: prepared.receipt.documentId,
        versionRef: completed.versionRef,
        reused: completed.reused,
      }
    }
    void this.verifiedTextbookImport.compilePrepared(prepared).catch(error => this.logger.error(`教材 RAG 编译失败：${error instanceof Error ? error.message : 'unknown_error'}`))
    return { status: 'building', knowledgeBaseId: id, bundleRef, documentId: prepared.receipt.documentId }
  }

  @Post(':id/documents/textbook-pdf') @HttpCode(202) @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('source', {
    storage: verifiedTextbookStorage(), fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 2000 * 1024 * 1024, files: 1, fields: 1, fieldSize: 512 * 1024 },
  }))
  async importTextbookPdf(@Param('id', ParseIntPipe) id: number, @UploadedFile() source: Express.Multer.File, @Req() req: any) {
    if (!source) throw new BadRequestException('请上传教材 PDF')
    try {
      await this.documentVersionReader.authorizeKnowledgeBase(id, this.versionReaderActor(req), this.versionReaderRole(req), 'edit')
      if (!this.processing) throw new HttpException('教材后台处理服务不可用', 503)
      let toc: unknown
      if (req.body?.toc !== undefined) {
        try { toc = JSON.parse(req.body.toc) } catch { throw new BadRequestException('PDF_TOC_INVALID') }
      }
      return await this.processing.enqueueTextbookPdf({ knowledgeBaseId: id, requestedById: req.user.id,
        source: { ...source, originalname: normalizeFileName(source.originalname) }, toc })
    } finally { await unlink(source.path).catch(() => undefined) }
  }

  @Post(':id/documents/verified-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'source', maxCount: 1 },
    { name: 'manifest', maxCount: 1 },
    { name: 'bookPackage', maxCount: 1 },
    { name: 'questionCards', maxCount: 1 },
  ], {
    storage: verifiedTextbookStorage(),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 2000 * 1024 * 1024, files: 4 },
  }))
  importVerifiedTextbook(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: { source?: Express.Multer.File[]; manifest?: Express.Multer.File[]; bookPackage?: Express.Multer.File[]; questionCards?: Express.Multer.File[] },
    @Req() req: any,
  ) {
    const source = files?.source?.[0]
    const manifest = files?.manifest?.[0]
    const bookPackage = files?.bookPackage?.[0]
    const questionCards = files?.questionCards?.[0]
    if (!source || !manifest) throw new BadRequestException('请同时上传 source PDF 与 manifest JSON')
    if (!this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '已审核教材导入 capability 未装配' }, 503)
    const targetDocumentId = req.body?.targetDocumentId as string | undefined
    const targetId = targetDocumentId === undefined || targetDocumentId === '' ? undefined : Number(targetDocumentId)
    if (targetId !== undefined && (!Number.isSafeInteger(targetId) || targetId < 1)) throw new BadRequestException('targetDocumentId 必须是正整数')
    const mode = req.body?.reviewMode
    if (mode !== undefined && mode !== 'teacher_reviewable') throw new BadRequestException('reviewMode 不支持')
    if (mode === 'teacher_reviewable' && !(req.user?.roles || []).includes('admin_super') && !(req.user?.permissions || []).includes('course:edit')) {
      throw new ForbiddenException('待复核教材同步课程需要课程编辑权限')
    }
    const input = {
      knowledgeBaseId: id, actorId: req.user.id, source, manifest,
      ...(bookPackage ? { bookPackage } : {}), ...(questionCards ? { questionCards } : {}),
      ...(targetId === undefined ? {} : { targetDocumentId: targetId }),
    }
    return mode === 'teacher_reviewable'
      ? this.verifiedTextbookImport.importTeacherReviewable(input)
      : this.verifiedTextbookImport.import(input)
  }

  @Post(':id/documents/verified-rag-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('manifest', {
    // The versioned cutover only accepts files under its configured incoming
    // root. Keep RAG-only manifests in the same trusted staging location as
    // the regular verified textbook import.
    storage: verifiedTextbookStorage(),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 64 * 1024 * 1024 },
  }))
  importVerifiedTextbookRag(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() manifest: Express.Multer.File,
    @Req() req: any,
  ) {
    if (!manifest) throw new BadRequestException('请上传教材识别清单 JSON')
    if (!this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '已审核教材导入 capability 未装配' }, 503)
    return this.verifiedTextbookImport.importRagOnly({ knowledgeBaseId: id, actorId: req.user.id, manifest })
  }

  /**
   * ZIP batch import - upload ZIP, auto-extract, recursive read, write to DB
   */
  @Post(':id/documents/zip') @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('file', {
    storage: fileStorage('zip_temp'),
    fileFilter: (_req, file, cb) => {
      const ext = extname(file.originalname).toLowerCase()
      if (ext === '.zip') cb(null, true)
      else cb(new BadRequestException('仅支持ZIP文件'), false)
    },
    limits: { fileSize: 2000 * 1024 * 1024 }, // 2000MB
  }))
  async uploadZip(@Param('id', ParseIntPipe) id: number, @UploadedFile() file: Express.Multer.File, @Req() req: any) {
    if (!file) throw new BadRequestException('请上传ZIP文件')
    try {
      const result = await this.service.uploadZip(id, file, req.user.id)
      return result
    } catch (e: any) {
      const errMsg = e?.message || '未知错误'
      const errName = e?.name || 'Error'
      this.logger.error(`[ZIP ERROR] name=${errName} msg=${errMsg}`)
      this.logger.error(`[ZIP ERROR] stack=${(e?.stack || '').split('\n').slice(0, 4).join('\n')}`)
      this.logger.error(`[ZIP ERROR] file=${file?.originalname || '?'} path=${file?.path || '?'} size=${file?.size || 0}`)
      // If already an HttpException, let it propagate; otherwise wrap as 400
      if (e instanceof HttpException) throw e
      throw new BadRequestException('ZIP导入失败: ' + errMsg)
    }
  }

  @Delete('documents/:docId') @Permission('knowledge_base:delete')
  deleteDocument(@Param('docId', ParseIntPipe) docId: number) { return this.service.deleteDocument(docId) }

  @Get('documents/:documentId/versions') @Permission('knowledge_base:view')
  listDocumentVersions(
    @Param('documentId') documentId: string,
    @Query('cursor') cursor: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: any,
  ) {
    this.assertVersionReaderQuery(req, ['cursor', 'limit'])
    return this.documentVersionReader.listVersions({
      actorId: this.versionReaderActor(req), activeRole: this.versionReaderRole(req), documentId: this.versionReaderDocumentId(documentId), cursor: this.versionReaderCursor(cursor), limit: this.versionReaderLimit(limit),
    })
  }

  @Get('documents/:documentId/versions/:versionRef/outline') @Permission('knowledge_base:view')
  listDocumentVersionOutline(
    @Param('documentId') documentId: string,
    @Param('versionRef') versionRef: string,
    @Query('cursor') cursor: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: any,
  ) {
    this.assertVersionReaderQuery(req, ['cursor', 'limit'])
    const normalizedDocumentId = this.versionReaderDocumentId(documentId)
    const normalizedVersionRef = this.versionReaderVersionRef(versionRef)
    this.assertVersionBelongsToDocument(normalizedVersionRef, normalizedDocumentId)
    return this.documentVersionReader.listOutline({
      actorId: this.versionReaderActor(req), activeRole: this.versionReaderRole(req), documentId: normalizedDocumentId, versionRef: normalizedVersionRef, cursor: this.versionReaderCursor(cursor), limit: this.versionReaderLimit(limit),
    })
  }

  @Get('documents/:documentId/versions/compare') @Permission('knowledge_base:view')
  compareDocumentVersions(
    @Param('documentId') documentId: string,
    @Query('leftVersionRef') leftVersionRef: string,
    @Query('rightVersionRef') rightVersionRef: string,
    @Req() req: any,
  ) {
    this.assertVersionReaderQuery(req, ['leftVersionRef', 'rightVersionRef'])
    const normalizedDocumentId = this.versionReaderDocumentId(documentId)
    const normalizedLeftVersionRef = this.versionReaderVersionRef(leftVersionRef)
    const normalizedRightVersionRef = this.versionReaderVersionRef(rightVersionRef)
    this.assertVersionBelongsToDocument(normalizedLeftVersionRef, normalizedDocumentId)
    this.assertVersionBelongsToDocument(normalizedRightVersionRef, normalizedDocumentId)
    return this.documentVersionReader.compareReadyVersions({
      actorId: this.versionReaderActor(req), activeRole: this.versionReaderRole(req), documentId: normalizedDocumentId, leftVersionRef: normalizedLeftVersionRef, rightVersionRef: normalizedRightVersionRef,
    })
  }

  @Post(':id/documents/batch-delete') @Permission('knowledge_base:delete')
  batchDeleteDocuments(@Param('id', ParseIntPipe) id: number, @Body() body: { docIds: number[] }) {
    if (!body.docIds || body.docIds.length === 0) throw new BadRequestException('请选择要删除的文档')
    return this.service.batchDeleteDocuments(id, body.docIds)
  }

  @Post(':id/embed') @Permission('knowledge_base:edit')
  embedKnowledgeBase(@Param('id', ParseIntPipe) id: number) {
    return this.service.embedKnowledgeBase(id)
  }

  @Post(':id/parse') @Permission('knowledge_base:edit')
  parseKnowledgeBase(@Param('id', ParseIntPipe) id: number) {
    return this.service.parseKnowledgeBase(id)
  }

  @Post('reorder') @Permission('knowledge_base:edit')
  reorder() {
    return this.service.reorder()
  }

  @Post(':id/reparse-all') @Permission('knowledge_base:edit')
  reparseAll(@Param('id', ParseIntPipe) id: number) {
    return this.service.reparseAll(id)
  }

  // ─── 单文档操作 ───

  @Post('documents/:docId/reparse') @Permission('knowledge_base:edit')
  @HttpCode(202)
  reparseDocument(@Param('docId', ParseIntPipe) docId: number, @Req() req: any) {
    return this.enqueueDocumentProcessing({ documentId: docId, requestedById: req.user.id, strategy: 'automatic' })
  }

  @Post('documents/:docId/reembed') @Permission('knowledge_base:edit')
  @HttpCode(202)
  reembedDocument(@Param('docId', ParseIntPipe) docId: number, @Req() req: any) {
    return this.enqueueDocumentProcessing({ documentId: docId, requestedById: req.user.id, strategy: 'reembed' })
  }

  @Post('documents/:docId/reoutline') @Permission('knowledge_base:edit')
  reoutlineDocument(@Param('docId', ParseIntPipe) docId: number) {
    return this.service.reoutlineDocument(docId)
  }

  @Post('documents/:docId/ocr') @Permission('knowledge_base:edit')
  @HttpCode(202)
  ocrDocument(@Param('docId', ParseIntPipe) docId: number, @Req() req: any) {
    return this.enqueueDocumentProcessing({ documentId: docId, requestedById: req.user.id, strategy: 'ocr' })
  }

  @Get('documents/:docId/processing') @Permission('knowledge_base:view')
  async processingStatus(@Param('docId', ParseIntPipe) docId: number, @Query('jobRef') jobRef?: string, @Req() req?: any) {
    if (!this.processing) throw new HttpException('教材后台处理 capability 未装配', 503)
    await this.documentVersionReader.authorizeDocument(docId, this.versionReaderActor(req), this.versionReaderRole(req))
    if (jobRef !== undefined && (typeof jobRef !== 'string' || !jobRef || jobRef.length > 120)) throw new BadRequestException('处理任务编号不合法')
    return this.processing.latest(docId, jobRef)
  }

  private enqueueDocumentProcessing(input: { documentId: number; requestedById: number; strategy: 'automatic' | 'ocr' | 'reembed' }) {
    if (!this.processing) throw new HttpException('教材后台处理 capability 未装配', 503)
    return this.processing.enqueue(input)
  }

  @Post('documents/:docId/replace')
  @Permission('knowledge_base:edit')
  @UseInterceptors(FilesInterceptor('files', 1, {
    storage: fileStorage(),
    fileFilter,
    limits: { fileSize: 2000 * 1024 * 1024 },
  }))
  async replaceDocument(@Param('docId', ParseIntPipe) docId: number, @UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0) throw new BadRequestException('请上传替换文件')
    return this.service.replaceDocument(docId, files[0])
  }

  @Get('documents/:docId/content') @Permission('knowledge_base:view')
  getDocumentContent(@Param('docId', ParseIntPipe) docId: number, @Query('format') format?: string, @Req() req?: any) {
    return this.service.getDocumentContent(docId, format, req?.user?.id, req?.user?.activeRole)
  }

  @Get('documents/:docId/file') @Permission('knowledge_base:view')
  async getDocumentFile(@Param('docId', ParseIntPipe) docId: number, @Res() res: Response, @Req() req?: any) {
    const file = await this.service.getDocumentFile(docId, req?.user?.id, req?.user?.activeRole)
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`)
    if (file.fileType.toLowerCase() === 'pdf') res.type('application/pdf')
    if ('stream' in file) {
      file.stream.on('error', () => res.destroy())
      return file.stream.pipe(res)
    }
    if (!existsSync(file.filePath)) throw new BadRequestException('文档原文件不存在')
    return res.sendFile(file.filePath)
  }

  @Get('documents/:docId/pages/:page') @Permission('knowledge_base:view')
  async getDocumentPage(@Param('docId') docId: string, @Param('page', ParseIntPipe) page: number,
    @Query('versionRef') versionRef: string | undefined, @Req() req: any, @Res() res: Response) {
    this.assertVersionReaderQuery(req, ['versionRef'])
    const documentId = this.versionReaderDocumentId(docId)
    const expectedVersionRef = versionRef === undefined ? undefined : this.versionReaderVersionRef(versionRef)
    if (expectedVersionRef) this.assertVersionBelongsToDocument(expectedVersionRef, documentId)
    const preview = await this.service.getDocumentPage(documentId, page, expectedVersionRef, req?.user?.id, req?.user?.activeRole)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Textbook-Document-Version', preview.versionRef)
    res.setHeader('X-Textbook-PDF-Page', String(preview.page))
    return res.type('image/png').send(preview.png)
  }

  @Put('documents/:docId/content') @Permission('knowledge_base:edit')
  saveDocumentContent(@Param('docId', ParseIntPipe) docId: number, @Body() body: { text: string }) {
    if (!body.text) throw new BadRequestException('内容不能为空')
    return this.service.saveDocumentContent(docId, body.text)
  }

  private versionReaderRole(req: any): string {
    if (typeof req?.user?.activeRole !== 'string' || !req.user.activeRole) throw new ForbiddenException('缺少当前角色')
    return req.user.activeRole
  }

  private versionReaderActor(req: any): string {
    if (!Number.isSafeInteger(req?.user?.id) || req.user.id < 1) throw new ForbiddenException('未登录')
    return `user:${req.user.id}`
  }

  private versionReaderDocumentId(value: string): number {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw new BadRequestException('文档编号不合法')
    const documentId = Number(value)
    if (!Number.isSafeInteger(documentId)) throw new BadRequestException('文档编号不合法')
    return documentId
  }

  private versionReaderVersionRef(value: string): string {
    if (typeof value !== 'string' || !/^document-version:[1-9]\d*:[1-9]\d*$/.test(value)) throw new BadRequestException('文档版本引用不合法')
    const [, documentId, generation] = value.split(':')
    if (!Number.isSafeInteger(Number(documentId)) || !Number.isSafeInteger(Number(generation))) throw new BadRequestException('文档版本引用不合法')
    return value
  }

  private assertVersionBelongsToDocument(versionRef: string, documentId: number): void {
    if (Number(versionRef.split(':')[1]) !== documentId) throw new ConflictException('文档版本不属于该逻辑文档')
  }

  private versionReaderCursor(value: unknown): string | undefined {
    if (value === undefined) return undefined
    if (typeof value !== 'string' || !value.trim()) throw new BadRequestException('版本分页游标不合法')
    return value
  }

  private versionReaderLimit(value: unknown): number {
    if (value === undefined) return 20
    if (typeof value !== 'string' || !/^(?:[1-9]\d*)$/.test(value)) throw new BadRequestException('版本分页大小不合法')
    const limit = Number(value)
    if (!Number.isSafeInteger(limit) || limit > 100) throw new BadRequestException('版本分页大小不合法')
    return limit
  }

  private assertVersionReaderQuery(req: any, allowed: readonly string[]): void {
    const query = req?.query
    if (query === undefined) return
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).some(key => !allowed.includes(key))) {
      throw new BadRequestException('版本查询参数不合法')
    }
  }
}
