import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Res, Query, UseInterceptors, UploadedFile, UploadedFiles, BadRequestException, ConflictException, ForbiddenException, HttpException, Logger, Inject, Header, HttpCode, Optional } from '@nestjs/common'
import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express'
import { KnowledgeAdminService } from './knowledge-admin.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateKnowledgeBaseDto, UpdateKnowledgeBaseDto } from './dto/knowledge-admin.dto'
import { ReviewTutorFeedbackDto } from './dto/tutor-feedback-review.dto'
import { diskStorage } from 'multer'
import { extname, join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { readFile, unlink } from 'fs/promises'
import { createHash } from 'crypto'
import { Response } from 'express'
import { DocumentVersionReaderService } from './document-version-reader.service'
import { TUTOR_QUALITY_FEEDBACK, type TutorQualityFeedback } from '../learning-core/public/v1'
import { requiredLearningCoreCommandHttpContext, learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { KnowledgeDocumentProcessingService } from './knowledge-document-processing.service'
import { DocumentVersionPilotService } from './document-version-pilot.service'
import { VerifiedTextbookImportService } from './verified-textbook-import.service'
import { CurriculumSourceBundleService } from './curriculum-source-bundle.service'
import { assertGrade3MathUpperProductionImport, GRADE3_MATH_UPPER_PRODUCTION_IMPORT } from './grade3-math-upper-production-import'
import { Public } from '../auth/decorators/public.decorator'

const uploadDir = join(__dirname, '../../uploads')
const zipTempDir = join(uploadDir, 'zip_temp')
const previewTempDir = join(uploadDir, 'preview_temp')
const curriculumSourceTempDir = join(uploadDir, 'curriculum_source_bundle_temp')
const curriculumSourceChunkTempDir = join(uploadDir, 'curriculum_source_bundle_chunk_temp')
if (!existsSync(uploadDir)) mkdirSync(uploadDir, { recursive: true })
if (!existsSync(zipTempDir)) mkdirSync(zipTempDir, { recursive: true })
if (!existsSync(previewTempDir)) mkdirSync(previewTempDir, { recursive: true })
if (!existsSync(curriculumSourceTempDir)) mkdirSync(curriculumSourceTempDir, { recursive: true })
if (!existsSync(curriculumSourceChunkTempDir)) mkdirSync(curriculumSourceChunkTempDir, { recursive: true })

const allowedFileTypes = ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']

function verifiedTextbookFileFilter(_req: any, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) {
  const ext = extname(file.originalname).toLowerCase()
  if ((file.fieldname === 'source' && ext === '.pdf') || (file.fieldname === 'manifest' && ext === '.json')) cb(null, true)
  else cb(new BadRequestException('已审核教材导入仅接受 source PDF 与 manifest JSON'), false)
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

/** Versioned textbook imports must land inside the private ingress root before
 * DocumentVersionWriteCutover can atomically accept them. */
function versionedTextbookStorage(folder: string) {
  const root = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT || uploadDir
  const destination = join(root, folder)
  if (!existsSync(destination)) mkdirSync(destination, { recursive: true })
  return diskStorage({
    destination,
    filename: (_req, file, cb) => cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + extname(file.originalname)),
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
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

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

  @Post(':id/source-bundles/chunks') @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('chunk', {
    storage: fileStorage('curriculum_source_bundle_chunk_temp'),
    fileFilter: curriculumSourceArchiveFilter,
    limits: { fileSize: 8 * 1024 * 1024 },
  }))
  retainCurriculumSourceBundleChunk(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() chunk: Express.Multer.File,
    @Body() body: { uploadRef?: string; archiveFileName?: string; totalChunks?: string | number; chunkIndex?: string | number; totalSizeBytes?: string | number },
    @Req() req: any,
  ) {
    if (!chunk) throw new BadRequestException('请上传资料包分片')
    if (!this.curriculumSourceBundles) throw new HttpException({ code: 'dependency_unavailable', message: '原始资料归档 capability 未装配' }, 503)
    return this.curriculumSourceBundles.retainChunk({
      knowledgeBaseId: id,
      actorId: req.user.id,
      uploadRef: body.uploadRef,
      archiveFileName: body.archiveFileName,
      totalChunks: body.totalChunks,
      chunkIndex: body.chunkIndex,
      totalSizeBytes: body.totalSizeBytes,
      chunk,
    })
  }

  @Post(':id/source-bundles/:bundleRef/verified-textbook-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('manifest', {
    storage: fileStorage(),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 64 * 1024 * 1024 },
  }))
  async importVerifiedTextbookFromSourceBundle(
    @Param('id', ParseIntPipe) id: number,
    @Param('bundleRef') bundleRef: string,
    @UploadedFile() manifest: Express.Multer.File,
    @Req() req: any,
  ) {
    if (!manifest) throw new BadRequestException('请上传教材识别清单 JSON')
    if (!this.curriculumSourceBundles || !this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '教材资料包导入 capability 未装配' }, 503)
    const source = await this.curriculumSourceBundles.extractVerifiedTextbookSource({ knowledgeBaseId: id, bundleRef, manifestPath: manifest.path })
    const prepared = await this.verifiedTextbookImport.prepare({ knowledgeBaseId: id, actorId: req.user.id, source: source as Express.Multer.File, manifest }, false)
    void this.verifiedTextbookImport.compilePrepared(prepared).catch(error => {
      this.logger.error(`教材 RAG 编译失败：${error instanceof Error ? error.message : 'unknown_error'}`)
    })
    return { status: 'building', knowledgeBaseId: id, bundleRef, documentId: prepared.receipt.documentId }
  }

  /**
   * One narrowly scoped production ingress for the already-retained Grade 3 archive.
   * It accepts only the reviewed manifest digest and a one-time capability token;
  * no user-selected KB, source file, or archive path reaches this route.
  */
  @Post('production-imports/grade3-math-upper')
  @Public()
  @UseInterceptors(FileInterceptor('manifest', {
    storage: versionedTextbookStorage('verified_textbook'),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 64 * 1024 * 1024 },
  }))
  async importGrade3MathUpperProduction(
    @UploadedFile() manifest: Express.Multer.File,
    @Req() req: any,
  ) {
    if (!manifest) throw new BadRequestException('请提供教材识别清单 JSON')
    if (!this.curriculumSourceBundles || !this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '教材资料包导入 capability 未装配' }, 503)
    try {
      const manifestSha256 = createHash('sha256').update(await readFile(manifest.path)).digest('hex')
      assertGrade3MathUpperProductionImport({ token: req.header('x-grade3-import-token'), manifestSha256 })
      const bundle = await this.curriculumSourceBundles.findGrade3MathUpperProductionBundle({
        knowledgeBaseId: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId,
        sourceTextbookSha256: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.sourceTextbookSha256,
      })
      const source = await this.curriculumSourceBundles.extractVerifiedTextbookSource({
        knowledgeBaseId: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId,
        bundleRef: bundle.bundleRef,
        manifestPath: manifest.path,
      })
      const prepared = await this.verifiedTextbookImport.prepare({
        knowledgeBaseId: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId,
        actorId: bundle.createdById,
        source: source as Express.Multer.File,
        manifest,
      }, false)
      void this.verifiedTextbookImport.compilePrepared(prepared).catch(error => {
        this.logger.error(`三年级教材生产 RAG 编译失败：${error instanceof Error ? error.message : 'unknown_error'}`)
      })
      return {
        status: 'building',
        knowledgeBaseId: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId,
        bundleRef: bundle.bundleRef,
        documentId: prepared.receipt.documentId,
      }
    } catch (error) {
      await unlink(manifest.path).catch(() => undefined)
      throw error
    }
  }

  @Post(':id/source-bundles/:bundleRef/lesson-plans/import') @Permission('knowledge_base:edit')
  importGrade3MathUpperLessonPlans(@Param('id', ParseIntPipe) id: number, @Param('bundleRef') bundleRef: string, @Req() req: any) {
    if (!this.curriculumSourceBundles) throw new HttpException({ code: 'dependency_unavailable', message: '教案导入 capability 未装配' }, 503)
    return this.curriculumSourceBundles.importGrade3MathUpperLessonPlans({ knowledgeBaseId: id, bundleRef, actorId: req.user.id })
  }

  @Post(':id/documents/verified-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'source', maxCount: 1 },
    { name: 'manifest', maxCount: 1 },
  ], {
    storage: versionedTextbookStorage('verified_textbook'),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 2000 * 1024 * 1024, files: 2 },
  }))
  importVerifiedTextbook(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: { source?: Express.Multer.File[]; manifest?: Express.Multer.File[] },
    @Req() req: any,
  ) {
    const source = files?.source?.[0]
    const manifest = files?.manifest?.[0]
    if (!source || !manifest) throw new BadRequestException('请同时上传 source PDF 与 manifest JSON')
    if (!this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '已审核教材导入 capability 未装配' }, 503)
    return this.verifiedTextbookImport.import({ knowledgeBaseId: id, actorId: req.user.id, source, manifest })
  }

  /** Publishes reviewed page text, chapter paths and vectors without retaining the source PDF. */
  @Post(':id/documents/verified-rag-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileInterceptor('manifest', {
    storage: versionedTextbookStorage('verified_textbook'),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 64 * 1024 * 1024, files: 1 },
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

  @Post(':id/documents/candidate-import') @Permission('knowledge_base:edit')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'source', maxCount: 1 },
    { name: 'manifest', maxCount: 1 },
  ], {
    storage: versionedTextbookStorage('candidate_textbook'),
    fileFilter: verifiedTextbookFileFilter,
    limits: { fileSize: 2000 * 1024 * 1024, files: 2 },
  }))
  importCandidateTextbook(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: { source?: Express.Multer.File[]; manifest?: Express.Multer.File[] },
    @Req() req: any,
  ) {
    const source = files?.source?.[0]
    const manifest = files?.manifest?.[0]
    if (!source || !manifest) throw new BadRequestException('请同时上传 source PDF 与 manifest JSON')
    if (!this.verifiedTextbookImport) throw new HttpException({ code: 'dependency_unavailable', message: '候选教材导入 capability 未装配' }, 503)
    return this.verifiedTextbookImport.importCandidate({ knowledgeBaseId: id, actorId: req.user.id, source, manifest })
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
      actorId: this.versionReaderActor(req), documentId: this.versionReaderDocumentId(documentId), cursor: this.versionReaderCursor(cursor), limit: this.versionReaderLimit(limit),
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
      actorId: this.versionReaderActor(req), documentId: normalizedDocumentId, versionRef: normalizedVersionRef, cursor: this.versionReaderCursor(cursor), limit: this.versionReaderLimit(limit),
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
      actorId: this.versionReaderActor(req), documentId: normalizedDocumentId, leftVersionRef: normalizedLeftVersionRef, rightVersionRef: normalizedRightVersionRef,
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
  processingStatus(@Param('docId', ParseIntPipe) docId: number) {
    if (!this.processing) throw new HttpException('教材后台处理 capability 未装配', 503)
    return this.processing.latest(docId)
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
  getDocumentContent(@Param('docId', ParseIntPipe) docId: number, @Query('format') format?: string) {
    return this.service.getDocumentContent(docId, format)
  }

  @Get('documents/:docId/file') @Permission('knowledge_base:view')
  async getDocumentFile(@Param('docId', ParseIntPipe) docId: number, @Res() res: Response) {
    const file = await this.service.getDocumentFile(docId)
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`)
    if (file.fileType.toLowerCase() === 'pdf') res.type('application/pdf')
    if ('stream' in file) {
      file.stream.on('error', () => res.destroy())
      return file.stream.pipe(res)
    }
    if (!existsSync(file.filePath)) throw new BadRequestException('文档原文件不存在')
    return res.sendFile(file.filePath)
  }

  @Put('documents/:docId/content') @Permission('knowledge_base:edit')
  saveDocumentContent(@Param('docId', ParseIntPipe) docId: number, @Body() body: { text: string }) {
    if (!body.text) throw new BadRequestException('内容不能为空')
    return this.service.saveDocumentContent(docId, body.text)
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
