import { Body, Controller, Get, Header, Inject, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { Response } from 'express'
import { createHash } from 'node:crypto'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { LEARNING_ACCESS, type LearningAccess } from '../learning-core/public/v1'
import { learningCoreHttpContext } from '../common/learning-core-http'
import { REPORT_VERSION_READER, REPORT_FILE_READER, type ReportVersionReader, type ReportFileReader } from '../learning-core/learning-report/public/v1/report-ports'
import { LearningAssetOwner } from '../learning-core/learning-asset/learning-asset-owner'
import { reportHttpError } from '../student/student-report.controller'

const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
@ActiveRole('parent')
@Controller('parent/children/:childId/learning-reports')
export class ParentReportController {
  constructor(@Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
    @Inject(REPORT_VERSION_READER) private readonly store: ReportVersionReader,
    @Inject(REPORT_FILE_READER) private readonly files: ReportFileReader, private readonly assets: LearningAssetOwner) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Param('childId') childId: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      const { learnerId, parentId } = await this.authorize(childId, req)
      if (Object.keys(query).some(k => !['from', 'to', 'cursor'].includes(k))) throw new Error('report_request_invalid')
      const from = this.day(query.from, false), to = this.day(query.to, true)
      if (from > to) throw new Error('report_request_invalid')
      let cursor: { at: string; id: string } | null = null
      if (query.cursor !== undefined) {
        try { cursor = JSON.parse(Buffer.from(String(query.cursor), 'base64url').toString()) } catch { throw new Error('report_request_invalid') }
        if (!cursor || !uuid(cursor.id) || typeof cursor.at !== 'string' || !Number.isFinite(Date.parse(cursor.at))) throw new Error('report_request_invalid')
      }
      return await this.store.listPublished(learnerId, parentId, from, to, cursor)
    } catch (error) { reportHttpError(error) }
  }
  @Get(':reportId')
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('childId') childId: string, @Param('reportId') reportId: string, @Req() req: any) { return this.readVersion(childId, reportId, null, req) }
  @Get(':reportId/versions')
  @Header('Cache-Control', 'private, no-store')
  async versions(@Param('childId') childId: string, @Param('reportId') reportId: string, @Req() req: any) {
    try { const { learnerId } = await this.authorize(childId, req); this.reportId(reportId); return await this.store.versions(learnerId, reportId) } catch (error) { reportHttpError(error) }
  }
  @Get(':reportId/versions/:version')
  @Header('Cache-Control', 'private, no-store')
  async readVersion(@Param('childId') childId: string, @Param('reportId') reportId: string, @Param('version') version: string | null, @Req() req: any) {
    try {
      const { learnerId } = await this.authorize(childId, req); this.reportId(reportId)
      const { fileKey, ...result } = await this.store.published(learnerId, reportId, version === null ? null : this.version(version))
      return result
    } catch (error) { reportHttpError(error) }
  }
  @Post(':reportId/read')
  @Header('Cache-Control', 'private, no-store')
  async markRead(@Param('childId') childId: string, @Param('reportId') reportId: string, @Body() body: any, @Req() req: any) {
    try {
      const { learnerId, parentId } = await this.authorize(childId, req); this.reportId(reportId)
      if (!body || Object.keys(body).length !== 1 || !Number.isSafeInteger(body.version)) throw new Error('report_request_invalid')
      await this.store.markRead(learnerId, parentId, reportId, this.version(String(body.version))); return { ok: true }
    } catch (error) { reportHttpError(error) }
  }
  @Get(':reportId/versions/:version/file')
  async download(@Param('childId') childId: string, @Param('reportId') reportId: string, @Param('version') version: string, @Req() req: any, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, no-store')
    try {
      const { learnerId } = await this.authorize(childId, req); this.reportId(reportId)
      const published = await this.store.published(learnerId, reportId, this.version(version))
      const bytes = await this.files.readReportFile(published.fileKey)
      if (createHash('sha256').update(bytes).digest('hex') !== published.contentHash) throw new Error('report_file_integrity_failed')
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      res.setHeader('Content-Disposition', `attachment; filename="learning-report-v${published.version}.docx"; filename*=UTF-8''${encodeURIComponent(`${published.content.title}-v${published.version}.docx`)}`)
      res.send(bytes)
    } catch (error) { reportHttpError(error) }
  }
  @Get(':reportId/versions/:version/images/:assetId')
  async image(@Param('childId') childId: string, @Param('reportId') reportId: string, @Param('version') version: string, @Param('assetId') assetId: string, @Req() req: any, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, no-store')
    try {
      const { learnerId } = await this.authorize(childId, req); this.reportId(reportId)
      const published = await this.store.published(learnerId, reportId, this.version(version))
      if (!published.content.sections.some(section => section.items.some(item => item.blocks.some(block => block.kind === 'image' && block.assetId === assetId)))) throw new Error('report_forbidden')
      // Only a member of this authorized report can be resolved as its learner's private asset.
      const image = await this.assets.withOwnerTransaction(scope => this.assets.readReportImage(scope, { actor: { role: 'student', actorId: `student:${learnerId}` }, assetRef: assetId }))
      res.setHeader('Content-Type', image.mimeType); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(image.bytes)
    } catch (error) { reportHttpError(error) }
  }
  private async authorize(childId: string, req: any) {
    const parentId = req.user?.id, learnerId = Number(childId)
    if (req.user?.activeRole !== 'parent' || !Number.isSafeInteger(parentId) || parentId < 1 || !/^[1-9]\d*$/.test(childId) || !Number.isSafeInteger(learnerId)) throw new Error('report_forbidden')
    const decision = await this.access.authorize({ actor: { role: 'parent', actorId: `parent:${parentId}` }, capability: 'learning_report.read', learnerRef: `student:${learnerId}`, context: learningCoreHttpContext(req) })
    if (decision.decision !== 'allow' || !('parentRef' in decision) || decision.parentRef !== `parent:${parentId}` || decision.learnerRef !== `student:${learnerId}`) throw new Error('report_forbidden')
    return { learnerId, parentId }
  }
  private reportId(id: string) { if (!uuid(id)) throw new Error('report_request_invalid') }
  private version(value: string) { const n = Number(value); if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(n)) throw new Error('report_request_invalid'); return n }
  private day(value: unknown, end: boolean) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error('report_request_invalid')
    return new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}+08:00`)
  }
}
