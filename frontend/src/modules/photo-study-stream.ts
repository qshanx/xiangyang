import { createWrongQuestionStream } from './wrong-question-stream'
import { photoTraceHeaders, recordPhotoStreamTiming } from './photo-study-timing'
import { unwrapPhotoResponse, type BatchView } from './photo-study'

// A/B switch for the local benchmark candidate, independent of diagnostics.
export const photoStreamPreviewEnabled = () => { try { return ['1', 'combined'].includes(sessionStorage.getItem('xy-photo-stream-preview') || '') } catch { return false } }
export const photoCombinedTranscriptionEnabled = () => { try { return sessionStorage.getItem('xy-photo-stream-preview') === 'combined' } catch { return false } }

export function createPhotoTranscriptionStream() {
  let active: ReturnType<typeof createWrongQuestionStream> | undefined
  let disposed = false
  return {
    async run(pageId: string, revision: number, requestId: string, onPreview: (content: string, first?: string) => void, endAcquisition = false, traceId = crypto.randomUUID()): Promise<BatchView> {
      if (disposed) throw new Error('页面已关闭，请重新进入。')
      active?.dispose()
      const endpoint = `${(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')}/student/photo-study/pages/${encodeURIComponent(pageId)}/transcribe/stream`
      const stream = createWrongQuestionStream(endpoint, (input, init) => {
        const headers = new Headers(init?.headers), command = JSON.parse(init!.body as string)
        for (const [name, value] of Object.entries(photoTraceHeaders(command.traceId))) headers.set(name, value)
        return fetch(input, { ...init, headers })
      }, recordPhotoStreamTiming)
      active = stream
      try {
        const value = await stream.run(async () => ({ expectedBatchRevision: revision, requestId, stage: 'photo_transcribe', endAcquisition }), event => {
          if (event.event === 'delta') onPreview(event.value.content, typeof event.value.first === 'string' ? event.value.first : undefined)
        }, traceId)
        return unwrapPhotoResponse<BatchView>(value)
      } finally { stream.dispose(); if (active === stream) active = undefined }
    },
    cancel() { active?.cancel() },
    dispose() { disposed = true; active?.dispose(); active = undefined },
  }
}
