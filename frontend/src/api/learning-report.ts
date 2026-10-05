import request from './request'
import { decodeReportJob, decodeReportList, decodeReportVersion, decodeReportVersions } from '@/modules/learning-report'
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
const parentPath = (childId: number, reportId?: string) => `/parent/children/${childId}/learning-reports${reportId ? `/${encodeURIComponent(reportId)}` : ''}`
export async function getParentReports(childId: number, from: string, to: string, cursor: string | null, signal?: AbortSignal) {
  return decodeReportList(data(await request.get(parentPath(childId), { params: { from, to, ...(cursor ? { cursor } : {}) }, signal })))
}
export async function getParentReport(childId: number, reportId: string, version: number | null, signal?: AbortSignal) {
  return decodeReportVersion(data(await request.get(`${parentPath(childId, reportId)}${version ? `/versions/${version}` : ''}`, { signal })))
}
export async function getParentReportVersions(childId: number, reportId: string, signal?: AbortSignal) {
  return decodeReportVersions(data(await request.get(`${parentPath(childId, reportId)}/versions`, { signal })))
}
export async function markParentReportRead(childId: number, reportId: string, version: number, signal?: AbortSignal) {
  await request.post(`${parentPath(childId, reportId)}/read`, { version }, { signal })
}
export async function getParentReportImage(childId: number, reportId: string, version: number, assetId: string, signal?: AbortSignal) {
  return request.get<never, Blob>(`${parentPath(childId, reportId)}/versions/${version}/images/${encodeURIComponent(assetId)}`, { signal, responseType: 'blob' })
}
export async function downloadParentReport(childId: number, reportId: string, version: number, signal?: AbortSignal) {
  const bytes = await request.get<never, Blob>(`${parentPath(childId, reportId)}/versions/${version}/file`, { signal, responseType: 'blob' })
  signal?.throwIfAborted()
  saveReportBlob(bytes, `学习报告-v${version}.docx`)
}
