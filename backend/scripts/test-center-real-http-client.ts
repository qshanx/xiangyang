/** Real-model HTTP acceptance: original image/PDF → reviewed paper → student → teacher release. */
import * as assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'

async function main() {
  if (process.env.TEST_CENTER_REAL_AI_ACCEPTANCE !== '1' || !process.argv[2]) throw new Error('explicit opt-in and the four-question fixture path required')
  const database = new URL(process.env.TEST_CENTER_DATABASE_URL || '')
  assert.equal(database.hostname, '127.0.0.1'); assert.equal(database.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url: database.toString() } } })
  const baseUrl = process.env.TEST_CENTER_REAL_HTTP_URL || 'http://127.0.0.1:55440'
  const steps: string[] = []
  function passed(stage: string) { steps.push(stage); console.log(JSON.stringify({ stage, passed: true, file: basename(process.argv[2]) })) }
  async function api(role: 'teacher' | 'student', path: string, method = 'GET', body?: unknown): Promise<any> {
    const form = body instanceof FormData
    const response = await fetch(`${baseUrl}/api/${role}/test-center${path}`, { method, headers: { Authorization: `Bearer ${role}-fixture`, ...(!form && body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: form ? body as FormData : JSON.stringify(body) } : {}) })
    const result = await response.json() as any
    assert.ok(response.ok, `${method} ${path}: HTTP ${response.status} ${result.message}`)
    return result.data
  }
  try {
    const extension = extname(process.argv[2])
    const paper = await api('teacher', '/papers', 'POST', { title: `四题实际联测 ${extension}`, subject: '数学' })
    const bytes = await readFile(process.argv[2])
    const form = new FormData()
    form.set('kind', 'questions')
    form.append('files', new Blob([bytes], { type: extension === '.pdf' ? 'application/pdf' : 'image/png' }), basename(process.argv[2]))
    const assets = await api('teacher', `/papers/${paper.id}/assets`, 'POST', form)
    assert.equal(assets.length, 1)
    passed('upload')
    const recognized = await api('teacher', `/papers/${paper.id}/recognize`, 'POST', { revision: paper.revision, assetIds: [assets[0].id], mode: 'continuous' })
    const questions = recognized.draft.questions as any[]
    assert.equal(questions.length, 4, 'must recognize all four separate questions')
    assert.deepEqual(questions.map(q => q.type), ['blank', 'single', 'blank', 'written'])
    const markers = [['36', '25'], ['正方形', '6'], ['3.5'], ['练习本', '4.5']]
    questions.forEach((q, i) => {
      for (const marker of markers[i]) assert.ok(q.stem.includes(marker), `question ${i + 1} missing ${marker}`)
      assert.equal(q.source?.assetId, assets[0].id)
      assert.equal(q.source?.page, 1)
      assert.equal(q.answer, '', 'no answer sheet: AI must not invent a standard answer')
    })
    // Numeric choices may use valid inline LaTeX; compare their displayed value.
    assert.deepEqual(questions[1].options.map(o => [o.label, o.content.trim().replace(/^\$(\d+)\$$/, '$1')]), [['A', '12'], ['B', '24'], ['C', '36']])
    const persisted = await api('teacher', `/papers/${paper.id}`)
    assert.deepEqual(persisted.draft.questions, questions)
    passed('real_recognition_and_reload')
    // Emulate the teacher reviewing the actual recognized questions. Preserve their
    // IDs, text, options and provenance; never replace them with handmade questions.
    const keys = ['900', 'B', '350', '3 × 4.5 = 13.5 元']
    const reviewed = questions.map((q, i) => ({ ...q, answer: keys[i], warnings: [], maxCenti: 500 }))
    const saved = await api('teacher', `/papers/${paper.id}`, 'PATCH', { revision: persisted.revision, title: persisted.title, draft: { questions: reviewed } })
    const version = await api('teacher', `/papers/${paper.id}/confirm`, 'POST', { revision: saved.revision })
    assert.equal(version.snapshot.questions.length, 4)
    const ready = await api('teacher', `/papers/${paper.id}`)
    assert.equal(ready.state, 'ready')
    const bankQuestions = await db.question.findMany({ where: { id: { in: version.snapshot.questions.map(q => q.questionId) } } })
    assert.equal(bankQuestions.length, 4)
    assert.ok(bankQuestions.every(q => q.authoringState === 'published_unbound' && q.placementVersion === 0 && q.knowledgePointId === null))
    passed('teacher_save_and_confirm')
    const classes = await api('teacher', '/classes')
    const cls = classes[0]
    const studentId = cls.students.find(s => s.student.name === '验收学生').student.id
    const excludedId = cls.students.find(s => s.student.name === '不派发学生').student.id
    const task = await api('teacher', `/papers/${paper.id}/dispatch`, 'POST', { revision: ready.revision, classId: cls.id, studentIds: [studentId], deadline: null, requestKey: randomUUID() })
    assert.equal(await db.testCenterAttempt.count({ where: { taskId: task.id, studentId: excludedId } }), 0)
    const attempts = await api('student', '/tasks')
    const attempt = attempts.find(a => a.title === ready.title)
    assert.ok(attempt, 'dispatched test must be visible to its student')
    const initial = await api('student', `/attempts/${attempt.id}`)
    assert.ok(initial.snapshot.questions.every(q => q.answer === undefined))
    const answers = reviewed.map((q, i) => ({ questionId: q.id, text: ['900', 'A', '350', '3 × 4.5'][i], imageIds: [] }))
    const answered = await api('student', `/attempts/${attempt.id}`, 'PATCH', { revision: initial.revision, answers })
    assert.deepEqual((await api('student', `/attempts/${attempt.id}`)).answers, answers)
    await api('student', `/attempts/${attempt.id}/submit`, 'POST', { revision: answered.revision, answers })
    const submitted = await api('student', `/attempts/${attempt.id}`)
    assert.equal(submitted.state, 'submitted'); assert.equal(submitted.totalCenti, undefined)
    assert.equal(await db.wrongQuestion.count({ where: { userId: studentId, sourceContextRef: `test-attempt:${attempt.id}` } }), 0)
    passed('dispatch_and_student_submit')
    const graded = await api('teacher', `/attempts/${attempt.id}/grade`, 'POST')
    assert.equal(graded.gradingState, 'done')
    assert.equal(graded.preliminary.length, 4)
    assert.equal((await api('student', `/attempts/${attempt.id}`)).totalCenti, undefined)
    passed('real_ai_preliminary_grade')
    const grades = reviewed.map((q, i) => ({ questionId: q.id, earnedCenti: [500, 0, 500, 250][i], comment: '联测教师复核' }))
    await api('teacher', `/attempts/${attempt.id}/publish`, 'POST', { revision: graded.revision, grades })
    const result = await api('student', `/attempts/${attempt.id}`)
    assert.equal(result.state, 'published'); assert.equal(result.totalCenti, 1250)
    assert.deepEqual(result.snapshot.questions.map(q => q.answer), keys)
    assert.equal(await db.wrongQuestion.count({ where: { userId: studentId, sourceContextRef: `test-attempt:${attempt.id}` } }), 2)
    await api('teacher', `/attempts/${attempt.id}/publish`, 'POST', { revision: graded.revision, grades })
    assert.equal(await db.wrongQuestion.count({ where: { userId: studentId, sourceContextRef: `test-attempt:${attempt.id}` } }), 2)
    passed('teacher_publish_student_result_wrongbook')
    console.log(JSON.stringify({ success: true, format: extension, questionCount: 4, totalCenti: result.totalCenti, steps }))
  } finally { await db.$disconnect() }
}

void main().catch((error: any) => { console.log(JSON.stringify({ success: false, failure: error?.message || 'unknown' })); process.exitCode = 1 })
