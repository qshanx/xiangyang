import { createWrongQuestionStream } from './wrong-question-stream'
import { photoTraceHeaders, recordPhotoStreamTiming, recordPhotoServerTiming, observePhotoResource } from './photo-study-timing'
import { PHOTO_TRANSCRIPTION_TIMEOUT, unwrapPhotoResponse, type BatchView } from './photo-study'

// A/B switch for the local benchmark candidate, independent of diagnostics.
export const photoStreamPreviewEnabled = () => { try { return ['1', 'combined'].includes(sessionStorage.getItem('xy-photo-stream-preview') || '') } catch { return false } }
export const photoCombinedTranscriptionEnabled = () => false

export function createPhotoTranscriptionStream() {
  let active: ReturnType<typeof createWrongQuestionStream> | undefined
  let disposed = false
  return {
    async run(pageId: string, revision: number, requestId: string, onPreview: (content: string, first?: string) => void, endAcquisition = false, traceId = crypto.randomUUID(), onCandidate?: (candidateId: string, firstBatch?: BatchView) => void, region?: { x: number; y: number; width: number; height: number }): Promise<BatchView> {
      if (disposed) throw new Error('页面已关闭，请重新进入。')
      active?.dispose()
      const incremental = Boolean(onCandidate)
      const endpoint = `${(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')}/student/photo-study/pages/${encodeURIComponent(pageId)}/transcribe/${incremental ? 'incremental-stream' : 'stream'}`
      const stream = createWrongQuestionStream(endpoint, (input, init) => {
        const headers = new Headers(init?.headers), command = JSON.parse(init!.body as string)
        for (const [name, value] of Object.entries(photoTraceHeaders(command.traceId))) headers.set(name, value)
        if (incremental) headers.set('X-Photo-First-Batch', '1')
        return fetch(input, { ...init, headers })
      }, metric => recordPhotoStreamTiming(metric, incremental), undefined, PHOTO_TRANSCRIPTION_TIMEOUT)
      active = stream
      const started = performance.now()
      try {
        const value = await stream.run(async () => ({ expectedBatchRevision: revision, requestId, stage: 'photo_transcribe', endAcquisition, ...(onCandidate && region ? { region } : {}) }), event => {
          if (event.event === 'delta') {
            const value = event.value as typeof event.value & { photoTiming?: unknown; diagnosticOnly?: boolean; candidateId?: unknown; firstBatch?: BatchView }
            if (typeof value.candidateId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.candidateId)) onCandidate?.(value.candidateId, value.firstBatch)
            if (value.photoTiming) recordPhotoServerTiming(traceId, value.photoTiming)
            if (value.diagnosticOnly !== true) onPreview(event.value.content, typeof event.value.first === 'string' ? event.value.first : undefined)
          }
        }, traceId)
        return unwrapPhotoResponse<BatchView>(value)
      } finally { try { observePhotoResource(new URL(endpoint, window.location.origin).href, traceId, started) } catch { /* Optional browser metric. */ } stream.dispose(); if (active === stream) active = undefined }
    },
    cancel() { active?.cancel() },
    dispose() { disposed = true; active?.dispose(); active = undefined },
  }
}
