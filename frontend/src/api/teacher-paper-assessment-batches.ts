import request from './request'

export type ReviewedWholePaperBatchCreate = {
  classRef: string
  bindingRef: string
  courseRef: string
  learnerRefs: string[]
}

function headers(requestId: string) {
  return { 'x-request-id': requestId, 'x-correlation-id': requestId, 'idempotency-key': requestId }
}

export function createReviewedWholePaperBatch(input: ReviewedWholePaperBatchCreate, requestId: string) {
  return request.post('/teacher/paper-assessment-batches/reviewed-whole-paper', input, { headers: headers(requestId) })
}

export function uploadReviewedWholePaperBatchItem(batchRef: string, itemRef: string, file: File, requestId: string) {
  const form = new FormData()
  form.append('file', file)
  return request.post(`/teacher/paper-assessment-batches/${encodeURIComponent(batchRef.slice('paper-assessment-batch:'.length))}/items/${encodeURIComponent(itemRef.slice('paper-assessment-batch-item:'.length))}/whole-paper`, form, {
    headers: { ...headers(requestId), 'Content-Type': 'multipart/form-data' },
  })
}

export function getReviewedWholePaperBatch(batchRef: string, signal?: AbortSignal) {
  return request.get(`/teacher/paper-assessment-batches/${encodeURIComponent(batchRef.slice('paper-assessment-batch:'.length))}`, { signal })
}
