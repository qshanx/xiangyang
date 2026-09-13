import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { saveUploadedCoaching } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { PrismaGuardianProgressReportSource } from '../src/learning-core/projection/adapters/prisma/prisma-guardian-progress-report-source'

const databaseUrl = process.env.PARENT_REPORT_ACCEPTANCE_DATABASE_URL
test('isolated acceptance fixture: practice outcome persists and is absent from yesterday', { skip: !databaseUrl }, async () => {
  const url = new URL(databaseUrl!)
  assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.port, '55432'); assert.equal(url.pathname, '/parent_report_acceptance')
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  try {
    const user = await db.user.findUniqueOrThrow({ where: { username: '19900000602' } })
    assert.equal(user.name, '家长报告本地验收')
    const rows = await db.wrongQuestion.findMany({ where: { userId: user.id, sourceType: 'student_upload' } })
    const row = rows.find(r => (r.coachingState as any)?.dialoguePractice)
    assert.ok(row)
    const state = row.coachingState as any
    const responses = Array.from({ length: 3 }, () => ({ verdict: 'incorrect', answer: 'PRIVATE test answer' }))
    const result = await saveUploadedCoaching(db, { id: row.id, userId: user.id }, { expected: row.coachingState, next: { ...state, dialoguePractice: { status: 'complete', endReason: 'needs_review', rounds: [...state.dialoguePractice.rounds, { responses }] } } })
    assert.equal(result.count, 1)
    await db.question.update({ where: { id: row.questionId }, data: { content: { schemaVersion: 'student-uploaded-question.v1', knowledgePoints: ['分数比较'], privateAnswer: 'PRIVATE answer' } } })
    const source = new PrismaGuardianProgressReportSource(db)
    const report = await source.read(user.id)
    assert.deepEqual(report.items.map(i => i.practiceResult).sort(), ['needs_review', 'passed', 'unverified'])
    const needsReview = report.items.find(i => i.practiceResult === 'needs_review')!
    assert.equal(needsReview.knowledgePoint, '分数比较')
    assert.equal(needsReview.knowledgePointSource, 'ai')
    assert.equal(needsReview.practiceBasis, 'dialogue_needs_review')
    assert.deepEqual(report.summary, { uploaded: 2, processed: 2, completed: 1, unfinished: 2 })
    const yesterday = new Date(Date.parse(`${report.period.from}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)
    const history = await source.read(user.id, { from: yesterday, to: yesterday })
    assert.ok(history.items.every(i => i.practiceResult === 'unverified'))
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE|answer|responses|coachingState/)
  } finally { await db.$disconnect() }
})
