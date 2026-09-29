import { Body, Controller, Get, HttpException, Inject, Param, ParseIntPipe, Post, Req, Res, Headers } from '@nestjs/common'
import type { Response } from 'express'
import { randomUUID, createHash } from 'node:crypto'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { REPORT_COMMANDS, REPORT_VERSION_READER, REPORT_FILE_READER, type ReportCommands, type ReportVersionReader, type ReportFileReader } from '../learning-core/learning-report/public/v1/report-ports'

export function reportHttpError(error: unknown): never {
  const message = error instanceof Error ? error.message : ''
  const code = /^(?:report_[a-z_]+|idempotency_conflict)$/.test(message) ? message : 'report_unavailable'
  const status = code === 'report_not_found' ? 404 : code.includes('forbidden') ? 403
    : ['report_busy', 'report_version_conflict', 'idempotency_conflict', 'report_retry_invalid'].includes(code) ? 409
    : code.includes('invalid') ? 400 : 503
  throw new HttpException({ code, message: status === 409 ? '报告状态已变化，请刷新后重试。' : status === 404 ? '报告不存在或无权访问。' : '报告暂不可用，请稍后重试。' }, status)
}
@ActiveRole('student')
@Controller('student')
export class StudentReportController {
  constructor(@Inject(REPORT_COMMANDS) private readonly reports: ReportCommands,
    @Inject(REPORT_VERSION_READER) private readonly store: ReportVersionReader,
    @Inject(REPORT_FILE_READER) private readonly files: ReportFileReader) {}
  @Get('learning-report-jobs/:jobId')
  async job(@Param('jobId') jobId: string, @Req() req: any, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'private, no-store')
    try { this.uuid(jobId); return await this.reports.job({ userId: this.learner(req), role: 'student' }, jobId) } catch (error) { reportHttpError(error) }
  }
  @Post('learning-report-jobs/:jobId/retry')
  async retry(@Param('jobId') jobId: string, @Req() req: any, @Headers('idempotency-key') key: string, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'private, no-store')
    try {
      this.uuid(jobId)
      if (body && (typeof body !== 'object' || Object.keys(body).length)) throw new Error('report_request_invalid')
      return await this.reports.retry({ userId: this.learner(req), role: 'student' }, jobId, key || randomUUID())
    } catch (error) { reportHttpError(error) }
  }
  @Get('learning-reports/:reportId/versions/:version/file')
  async download(@Param('reportId') reportId: string, @Param('version', ParseIntPipe) version: number, @Req() req: any, @Res() res: Response) {
    try {
      this.uuid(reportId)
      if (version < 1) throw new Error('report_request_invalid')
      const published = await this.store.published(this.learner(req), reportId, version)
      const bytes = await this.files.readReportFile(published.fileKey)
      if (createHash('sha256').update(bytes).digest('hex') !== published.contentHash) throw new Error('report_file_integrity_failed')
      res.setHeader('Cache-Control', 'private, no-store')
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      res.setHeader('Content-Disposition', `attachment; filename="learning-report-v${version}.docx"; filename*=UTF-8''${encodeURIComponent(`${published.content.title}-v${version}.docx`)}`)
      res.send(bytes)
    } catch (error) { reportHttpError(error) }
  }
  private learner(req: any): number { const id = req.user?.id; if (!Number.isSafeInteger(id) || id <= 0) throw new Error('report_forbidden'); return id }
  private uuid(value: string) { if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('report_request_invalid') }
}
