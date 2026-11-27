import { decodePhotoServerTiming } from '../../../backend/src/student/photo-study/photo-agent-contract.ts'
import type { AxiosInstance } from 'axios'

type Timing = { operation: string; elapsedMs: number; outcome: string; traceId?: string; uploadSentMs?: number; status?: number; serverTiming?: string; headersMs?: number | null; firstContentMs?: number | null; phases?: Record<string, number> }
const records: Timing[] = []
const responseTraces = new WeakMap<object, string>()
export const photoResponseTrace = (value: object) => responseTraces.get(value)
const enabled = () => { try { return sessionStorage.getItem('xy-photo-timing') === '1' } catch { return false } }
function record(value: Timing) {
  try {
    records.push(value)
    if (records.length > 200) records.shift()
    // In-memory, bounded, explicit opt-in. Never store request URLs, bodies or credentials.
    Object.assign(window, { __xiangyangPhotoTimings: records })
    console.info('[photo-timing]', JSON.stringify(value))
  } catch { /* Diagnostics must not interrupt learning. */ }
}
export const photoTraceHeaders = (traceId: string): Record<string, string> => enabled() ? { 'X-Photo-Trace': traceId } : {}
/** Resource timings use the same browser clock; absent/restricted fields remain unknown. */
export function observePhotoResource(url: string, traceId: string, started: number) {
  if (!enabled()) return
  setTimeout(() => {
    try {
      const resource = performance.getEntriesByName(url, 'resource').filter(entry => entry.startTime >= started - 1).at(-1) as PerformanceResourceTiming | undefined
      if (!resource) return
      const phases: Record<string, number> = {}
      for (const name of ['fetchStart', 'domainLookupStart', 'domainLookupEnd', 'connectStart', 'secureConnectionStart', 'connectEnd', 'requestStart', 'responseStart', 'responseEnd'] as const) {
        if (resource[name] > 0) phases[name] = Math.round(resource[name] - resource.startTime)
      }
      record({ operation: 'browser_resource', traceId, outcome: 'observed', elapsedMs: Math.round(resource.duration), phases })
    } catch { /* Resource timing may be unavailable; never fabricate a zero. */ }
  }, 0)
}
export function recordPhotoServerTiming(traceId: string, value: unknown) {
  if (!enabled()) return
  const timing = decodePhotoServerTiming(value)
  if (timing) record({ operation: 'server_recognition', traceId, outcome: 'observed', ...timing })
}
export function recordPhotoBusinessOutcome(traceId: string, outcome: string) {
  if (enabled()) record({ operation: 'recognition_business_outcome', traceId, outcome, elapsedMs: 0 })
}
export function recordPhotoStreamTiming(metric: { traceId: string; outcome: string; elapsedMs: number; headersMs: number | null; firstContentMs: number | null }, incremental: boolean) {
  const kind = incremental ? 'incremental-stream' : 'stream'
  if (enabled()) record({ operation: `POST /student/photo-study/pages/:id/transcribe/${kind}`, traceId: metric.traceId, outcome: metric.outcome, elapsedMs: metric.elapsedMs, headersMs: metric.headersMs, firstContentMs: metric.firstContentMs })
}
export function beginPhotoStep(operation: string, trace: string | (() => string | undefined) | undefined = undefined) {
  const active = enabled(), start = performance.now()
  let finished = false
  return (outcome: string) => {
    if (!active || finished) return
    finished = true
    const traceId = typeof trace === 'function' ? trace() : trace
    record({ operation, outcome, elapsedMs: Math.round(performance.now() - start), ...(traceId ? { traceId } : {}) })
  }
}
export async function timePhotoStep<T>(operation: string, work: () => Promise<T>, traces?: string | string[]): Promise<T> {
  const finish = (Array.isArray(traces) ? traces : [traces]).map(trace => beginPhotoStep(operation, trace))
  try { const result = await work(); finish.forEach(end => end('success')); return result }
  catch (error) { finish.forEach(end => end('failed')); throw error }
}

/** Installed on the photo API only; the existing auth and response unwrapping stay authoritative. */
export function installPhotoTiming(request: AxiosInstance) {
  const pending = new WeakMap<object, { start: number; metric: Timing }>()
  request.interceptors.request.use(config => {
    if (!enabled() || !config.url?.startsWith('/student/photo-study/')) return config
    try {
      const supplied = config.headers.get('X-Photo-Trace')
      const traceId = typeof supplied === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(supplied) ? supplied : crypto.randomUUID(), start = performance.now()
      const operation = `${config.method?.toUpperCase()} ${config.url.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id')}`
      const metric: Timing = { operation, traceId, elapsedMs: 0, outcome: 'pending' }
      pending.set(config, { start, metric }); config.headers.set('X-Photo-Trace', traceId)
      const original = config.onUploadProgress
      config.onUploadProgress = event => {
        if (event.total && event.loaded >= event.total && metric.uploadSentMs === undefined) metric.uploadSentMs = Math.round(performance.now() - start)
        original?.(event)
      }
      // transformResponse sees headers before the shared interceptor unwraps response.data.
      const transforms = config.transformResponse ? Array.isArray(config.transformResponse) ? config.transformResponse : [config.transformResponse] : []
      config.transformResponse = [...transforms, (data, headers, status) => {
        metric.status = status
        const value = headers['server-timing']
        if (typeof value === 'string' && /^[a-zA-Z0-9_;=., -]{1,1500}$/.test(value)) metric.serverTiming = value
        return data
      }]
      config.transformResponse.push(data => {
        if (data && typeof data === 'object') {
          responseTraces.set(data, traceId)
          if (data.data && typeof data.data === 'object') responseTraces.set(data.data, traceId)
        }
        pending.delete(config)
        try { observePhotoResource(new URL(`${config.baseURL || ''}${config.url}`, window.location.origin).href, traceId, start) } catch { /* Optional browser metric. */ }
        record({ ...metric, outcome: metric.status && metric.status >= 400 ? 'failed' : 'success', elapsedMs: Math.round(performance.now() - start) })
        return data
      })
    } catch { /* Opt-in instrumentation is best effort. */ }
    return config
  })
  request.interceptors.response.use(value => value, error => {
    const item = error?.config && pending.get(error.config)
    if (item) {
      pending.delete(error.config)
      record({ ...item.metric, outcome: error.code === 'ERR_CANCELED' ? 'cancelled' : error.code === 'ECONNABORTED' ? 'timeout' : 'failed', elapsedMs: Math.round(performance.now() - item.start) })
    }
    return Promise.reject(error)
  })
}
