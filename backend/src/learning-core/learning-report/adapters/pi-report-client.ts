import { createHash } from 'node:crypto'
import type { ClaimedReportJob } from './prisma-report-store'
import type { ReportContent } from '../public/v1/learning-report.interface'
import type { ReportSource } from '../implementation/report-source-reader'
import type { ReportGenerationContext } from '../implementation/report-generator'
import { canonicalJson, canonicalReportHash } from '../implementation/report-candidate'
import { validateReportArtifact } from './report-artifact-validator'

/** Internal execution only; business permissions and publication remain in PostgreSQL. */
export class PiReportClient {
  private readonly base: string
  constructor(base: string, private readonly secret: string, private readonly transport: typeof fetch = fetch) {
    const url = new URL(base)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/' || secret.length < 32) throw new Error('pi_report_config_invalid')
    this.base = url.origin
  }
  private async request(path: string, input?: unknown): Promise<Response> {
    const response = await this.transport(this.base + path, { method: input ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${this.secret}`, ...(input ? { 'content-type': 'application/json' } : {}) },
      ...(input ? { body: JSON.stringify(input) } : {}), redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (!response.ok) throw new Error('pi_report_request_failed')
    return response
  }
  private async json(response: Response) { return JSON.parse((await this.bytes(response, 8 * 1024 * 1024)).toString('utf8')) }
  private async bytes(response: Response, limit: number): Promise<Buffer> {
    if (!response.body) throw new Error('pi_report_response_invalid')
    const chunks: Buffer[] = []; let size = 0
    const reader = response.body.getReader()
    try { for (;;) { const next = await reader.read(); if (next.done) break; size += next.value.length; if (size > limit) throw new Error('pi_report_response_invalid'); chunks.push(Buffer.from(next.value)) } }
    finally { await reader.cancel() }
    return Buffer.concat(chunks)
  }
  private async execute(job: ClaimedReportJob, phase: 'content' | 'layout', input: object) {
    const created = await this.json(await this.request('/v1/report-jobs', { taskId: `${job.id}:attempt-${job.attempt}:${phase}`, phase,
      reportId: job.reportId, reportVersion: job.requestedVersion, attempt: job.attempt, ...input }))
    if (!/^[a-f0-9-]{36}$/i.test(created.jobId)) throw new Error('pi_report_response_invalid')
    const path = `/v1/report-jobs/${created.jobId}`, deadline = Date.now() + 190000
    while (Date.now() < deadline) {
      const state = await this.json(await this.request(path))
      if (state.status === 'failed') throw new Error('pi_report_execution_failed')
      if (state.status === 'succeeded') return { path, execution: state.result }
      if (!['queued', 'running'].includes(state.status)) throw new Error('pi_report_response_invalid')
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    throw new Error('pi_report_timeout')
  }
  async generate(job: ClaimedReportJob, source: ReportSource, context: ReportGenerationContext, previous: ReportContent | null) {
    const { path, execution } = await this.execute(job, 'content', { sourceSnapshotHash: createHash('sha256').update(canonicalJson(source)).digest('hex'),
      instruction: job.input.instruction, source, context, previous })
    await this.request(path + '/ack', {})
    return execution.result
  }
  async export(job: ClaimedReportJob, content: ReportContent, assets: Map<string, Buffer>): Promise<Buffer> {
    const hash = canonicalReportHash(content)
    const { path, execution } = await this.execute(job, 'layout', { canonicalContentHash: hash, content,
      assets: [...assets].map(([assetId, bytes]) => ({ assetId, exportHash: createHash('sha256').update(bytes).digest('hex'), base64: bytes.toString('base64') })) })
    if (execution.result?.canonicalContentHash !== hash) throw new Error('pi_report_content_changed')
    const bytes = await this.bytes(await this.request(path + '/artifact'), 20 * 1024 * 1024)
    const verified = await validateReportArtifact(content, assets, bytes, execution.result.layout)
    if (verified.docxHash !== execution.result.docxHash) throw new Error('pi_report_artifact_changed')
    await this.request(path + '/ack', {})
    return bytes
  }
}
