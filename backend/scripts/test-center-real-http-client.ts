/** Explicit real-model HTTP acceptance: upload → persisted asset → recognition → persisted draft. */
import { readFile } from 'node:fs/promises'

async function json(response: Response) {
  const body = await response.json() as { data?: unknown; message?: unknown }
  if (!response.ok) throw new Error(`http_${response.status}:${typeof body.message === 'string' ? body.message : 'request_failed'}`)
  return body.data
}

async function main() {
  if (process.env.TEST_CENTER_REAL_AI_ACCEPTANCE !== '1' || !process.argv[2]) throw new Error('explicit opt-in and a synthetic image path required')
  const baseUrl = process.env.TEST_CENTER_REAL_HTTP_URL || 'http://127.0.0.1:55440'
  const headers = { Authorization: 'Bearer teacher-fixture' }
  const paper = await json(await fetch(`${baseUrl}/api/teacher/test-center/papers`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ title: '真实图片验收卷', subject: '数学' }) })) as any
  const bytes = await readFile(process.argv[2])
  const form = new FormData()
  form.set('kind', 'questions')
  form.append('files', new Blob([bytes], { type: 'image/png' }), 'real-exam.png')
  const assets = await json(await fetch(`${baseUrl}/api/teacher/test-center/papers/${paper.id}/assets`, { method: 'POST', headers, body: form })) as any[]
  if (assets.length !== 1) throw new Error('asset_not_persisted')
  const recognized = await json(await fetch(`${baseUrl}/api/teacher/test-center/papers/${paper.id}/recognize`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ revision: paper.revision, assetIds: [assets[0].id], mode: 'continuous' }) })) as any
  const questions = recognized?.draft?.questions
  const sourceText = Array.isArray(questions) ? questions.map((question: any) => `${question.number || ''} ${question.stem || ''}`).join('\n') : ''
  const recognizedMarkers = ['36', '3.5', '练习本'].filter(marker => sourceText.includes(marker))
  if (!Array.isArray(questions) || questions.length < 1 || recognizedMarkers.length < 2 || questions.some((question: any) => question.source?.assetId !== assets[0].id)) throw new Error('draft_not_recognized_or_persisted')
  const persisted = await json(await fetch(`${baseUrl}/api/teacher/test-center/papers/${paper.id}`, { headers })) as any
  const saved = persisted?.draft?.questions || []
  if (saved.length !== questions.length || saved.some((question: any) => question.source?.assetId !== assets[0].id)) throw new Error('recognized_draft_not_persisted')
  console.log(JSON.stringify({ success: true, assetCount: assets.length, questionCount: saved.length, recognizedMarkers }))
}

void main().catch((error: any) => { console.log(JSON.stringify({ success: false, failure: error?.message || 'unknown' })); process.exitCode = 1 })
