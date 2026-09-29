import request from './request'
import { decodeReportJob } from '@/modules/learning-report'
const data = (value: any) => value && typeof value === 'object' && 'data' in value ? value.data : value
export async function getStudentReportJob(jobId: string, signal?: AbortSignal) {
  return decodeReportJob(data(await request.get(`/student/learning-report-jobs/${encodeURIComponent(jobId)}`, { signal })))
}
export async function retryStudentReportJob(jobId: string, requestKey: string, signal?: AbortSignal) {
  return decodeReportJob(data(await request.post(`/student/learning-report-jobs/${encodeURIComponent(jobId)}/retry`, {}, { signal, headers: { 'Idempotency-Key': requestKey } })))
}
export async function downloadStudentReport(reportId: string, version: number, signal?: AbortSignal) {
  const bytes = await request.get<never, Blob>(`/student/learning-reports/${encodeURIComponent(reportId)}/versions/${version}/file`, { signal, responseType: 'blob' })
  signal?.throwIfAborted()
  saveReportBlob(bytes, `学习报告-v${version}.docx`)
}
export function saveReportBlob(bytes: Blob, fileName: string) {
  if (!(bytes instanceof Blob) || !bytes.size) throw new Error('下载文件为空')
  const url = URL.createObjectURL(bytes); const anchor = document.createElement('a')
  anchor.href = url; anchor.download = fileName; document.body.append(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
