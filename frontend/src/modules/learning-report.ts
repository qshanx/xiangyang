export type ReportAttachment = { type: 'learning_report'; reportId: string; jobId: string; version: number }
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
