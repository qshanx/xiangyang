export type ReportAttachment = { type: 'learning_report'; reportId: string; jobId: string; version: number }
export type { ReportContent, ReportVersion, Inline, Block } from '../../../backend/src/learning-core/learning-report/public/v1/learning-report.interface'
import type { ReportContent, ReportVersion, Inline, Block } from '../../../backend/src/learning-core/learning-report/public/v1/learning-report.interface'
export type ReportSummary = { reportId: string; title: string; latestVersion: number; readVersion: number; publishedAt: string }
export function reportReadLabel(item: ReportSummary) { return item.readVersion === 0 ? '未读' : item.readVersion < item.latestVersion ? '已更新' : '已读' }
const positive = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0
const instant = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
export function decodeReportVersions(value: unknown): Array<{ version: number; publishedAt: string }> {
  if (!Array.isArray(value) || value.some(v => !record(v) || !positive(v.version) || !instant(v.publishedAt))) throw new Error('报告版本格式无效')
  return value.map(v => ({ version: v.version, publishedAt: v.publishedAt }))
}
export function decodeReportList(value: unknown): { items: ReportSummary[]; nextCursor: string | null } {
  if (!record(value) || !Array.isArray(value.items) || !(value.nextCursor === null || typeof value.nextCursor === 'string')) throw new Error('报告列表格式无效')
  const items = value.items.map(v => {
    if (!record(v) || !uuid(v.reportId) || typeof v.title !== 'string' || !positive(v.latestVersion) || !Number.isSafeInteger(v.readVersion) || Number(v.readVersion) < 0 || Number(v.readVersion) > Number(v.latestVersion) || !instant(v.publishedAt)) throw new Error('报告列表格式无效')
    return { reportId: v.reportId, title: v.title, latestVersion: Number(v.latestVersion), readVersion: Number(v.readVersion), publishedAt: v.publishedAt }
  })
  return { items, nextCursor: value.nextCursor }
}
export function decodeReportVersion(value: unknown): ReportVersion {
  const fail = (): never => { throw new Error('报告正文格式无效') }
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(s => typeof s === 'string')
  const inlines = (v: unknown): Inline[] => {
    if (!Array.isArray(v)) return fail()
    return v.map(i => {
      if (!record(i)) return fail()
      if (i.kind === 'text' && typeof i.text === 'string') return { kind: 'text', text: i.text }
      if (i.kind === 'math' && typeof i.latex === 'string' && i.latex.length <= 4000) return { kind: 'math', latex: i.latex }
      return fail()
    })
  }
  const blocks = (v: unknown): Block[] => {
    if (!Array.isArray(v)) return fail()
    return v.map(b => {
      if (!record(b)) return fail()
      if (b.kind === 'paragraph') return { kind: 'paragraph', content: inlines(b.content) }
      if (b.kind === 'image' && typeof b.assetId === 'string' && typeof b.alt === 'string') return { kind: 'image', assetId: b.assetId, alt: b.alt }
      if (b.kind === 'table' && strings(b.headers) && Array.isArray(b.rows)) return { kind: 'table', headers: b.headers, rows: b.rows.map(r => {
        if (!Array.isArray(r) || r.length !== (b.headers as string[]).length) return fail()
        return r.map(inlines)
      }) }
      return fail()
    })
  }
  if (!record(value) || !uuid(value.reportId) || !positive(value.version) || !instant(value.publishedAt) || typeof value.contentHash !== 'string' || !Array.isArray(value.sourceMessageIds) || !value.sourceMessageIds.every(positive) || !record(value.content)) return fail()
  const c = value.content, s = c.scope
  if (c.schemaVersion !== 1 || typeof c.title !== 'string' || typeof c.learnerName !== 'string' || !record(s) || !positive(s.sessionId) || !positive(s.cutoffSequence) || !strings(s.subjects) || !(s.from === null || instant(s.from)) || !(s.to === null || instant(s.to)) || !strings(c.limitations) || !Array.isArray(c.sections)) return fail()
  const sections: ReportContent['sections'] = c.sections.map(section => {
    if (!record(section) || typeof section.id !== 'string' || typeof section.title !== 'string' || !(section.subject === null || typeof section.subject === 'string') || !['goals', 'diagnosis', 'mistakes', 'explanation', 'practice', 'plan', 'answers', 'self_check'].includes(String(section.kind)) || !Array.isArray(section.items)) return fail()
    return { id: section.id, title: section.title, subject: section.subject, kind: section.kind as ReportContent['sections'][number]['kind'], items: section.items.map(item => {
      if (!record(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || !['observed', 'inferred', 'suggested'].includes(String(item.basis)) || !strings(item.evidenceRefs) || !strings(item.questionIds) || !strings(item.answerFor)) return fail()
      return { id: item.id, title: item.title, basis: item.basis as 'observed' | 'inferred' | 'suggested', evidenceRefs: item.evidenceRefs, questionIds: item.questionIds, answerFor: item.answerFor, blocks: blocks(item.blocks) }
    }) }
  })
  return { reportId: value.reportId, version: Number(value.version), publishedAt: value.publishedAt, contentHash: value.contentHash, sourceMessageIds: value.sourceMessageIds as number[], content: { schemaVersion: 1, title: c.title, learnerName: c.learnerName, limitations: c.limitations, scope: { sessionId: Number(s.sessionId), cutoffSequence: Number(s.cutoffSequence), subjects: s.subjects, from: s.from, to: s.to }, sections } }
}
export type ReportJob = { id: string; reportId: string; requestedVersion: number; status: 'collecting' | 'rendering' | 'completed' | 'failed'; errorCode: string | null }
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
export function decodeReportAttachment(value: unknown): ReportAttachment | null {
  if (!record(value) || Object.keys(value).some(key => !['type', 'reportId', 'jobId', 'version'].includes(key)) || value.type !== 'learning_report' || !uuid(value.reportId) || !uuid(value.jobId) || !Number.isSafeInteger(value.version) || Number(value.version) < 1) return null
  return { type: 'learning_report', reportId: value.reportId, jobId: value.jobId, version: Number(value.version) }
}
export function decodeReportJob(value: unknown): ReportJob {
  if (!record(value) || Object.keys(value).some(key => !['id', 'reportId', 'requestedVersion', 'status', 'errorCode'].includes(key)) || !uuid(value.id) || !uuid(value.reportId) || !Number.isSafeInteger(value.requestedVersion) || Number(value.requestedVersion) < 1 || !['collecting', 'rendering', 'completed', 'failed'].includes(String(value.status)) || !(value.errorCode === null || typeof value.errorCode === 'string')) throw new Error('报告任务格式无效')
  return { id: value.id, reportId: value.reportId, requestedVersion: Number(value.requestedVersion), status: value.status as ReportJob['status'], errorCode: value.errorCode as string | null }
}
export function retryAfterMs(value: unknown, now = Date.now()): number {
  if (typeof value !== 'string') return 3000
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now
  return Number.isFinite(delay) ? Math.max(3000, delay) : 3000
}
export function createReportPoller(input: {
  read(signal: AbortSignal): Promise<ReportJob>; update(job: ReportJob): void; clear(): void; error(error: unknown): void
  schedule?: (fn: () => void, ms: number) => unknown; cancel?: (timer: any) => void
}) {
  const schedule = input.schedule || setTimeout; const cancel: (timer: any) => void = input.cancel || clearTimeout
  let timer: unknown; let controller: AbortController | undefined; let active = false; let disposed = false; let blocked = false; let generation = 0
  function stop() { generation++; if (timer !== undefined) cancel(timer); timer = undefined; controller?.abort(); controller = undefined }
  async function read() {
    if (!active || disposed || blocked) return
    const own = ++generation; controller = new AbortController()
    let delay: number | null = 3000
    try {
      const job = await input.read(controller.signal)
      if (own !== generation || !active || disposed) return
      input.update(job)
      if (job.status === 'completed' || job.status === 'failed') delay = null
    } catch (error: any) {
      if (own !== generation || !active || disposed) return
      if ([401, 403, 404].includes(error?.response?.status)) { blocked = true; input.clear(); delay = null }
      else { input.error(error); if (error?.response?.status === 429) delay = retryAfterMs(error.response.headers?.['retry-after']) }
    }
    if (own === generation && active && !disposed && delay !== null) timer = schedule(() => void read(), delay)
  }
  return {
    setActive(value: boolean) { if (active === value || disposed) return; active = value; stop(); if (value) void read() },
    refresh() { stop(); if (active && !disposed && !blocked) void read() },
    dispose() { disposed = true; active = false; stop() },
  }
}
