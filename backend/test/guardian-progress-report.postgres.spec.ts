import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { withProgressHistory } from '../src/learning-core/correction/implementation/wrong-question-progress-history'
import { saveUploadedCoaching } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { PrismaGuardianProgressReportSource } from '../src/learning-core/projection/adapters/prisma/prisma-guardian-progress-report-source'

const databaseUrl = process.env.PARENT_REPORT_ACCEPTANCE_DATABASE_URL
test('isolated PostgreSQL: durable progress, cross-day report and learner isolation', { skip: !databaseUrl }, async () => {
  const url = new URL(databaseUrl!)
  assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.pathname, '/parent_report_acceptance')
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  const midnight = Date.parse(`${today}T00:00:00+08:00`)
  const yesterday = new Date(midnight - 1).toISOString().slice(0, 10)
  const time = (n: number) => new Date(midnight + n)
  try {
    const roles = await Promise.all(['student', 'parent'].map(name => db.role.upsert({ where: { name }, create: { name, displayName: name }, update: {} })))
    const user = await db.user.create({ data: { username: '19900000602', phone: '19900000602', name: '家长报告本地验收', password: bcrypt.hashSync('ParentReport602!', 10), roles: { create: roles.map(role => ({ roleId: role.id })) } } })
    const subject = await db.subject.create({ data: { code: 'parent-report-math', name: '数学' } })
    const bank = await db.questionBank.create({ data: { name: '本地报告验收题库', createdById: user.id, subjectId: subject.id } })
    const start = (date: Date) => withProgressHistory(null, { version: 0, phase: 'guide', messages: [] }, { created: true, now: date })
    const add = async (created: Date, state: any) => {
      const q = await db.question.create({ data: { questionBankId: bank.id, createdById: user.id, subjectId: subject.id, type: 'open', title: 'PRIVATE 原题', correctAnswer: 'PRIVATE 答案', content: state.dialoguePractice ? { schemaVersion: 'student-uploaded-question.v1', knowledgePoints: ['分数比较'] } : {} } })
      return db.wrongQuestion.create({ data: { userId: user.id, questionId: q.id, sourceType: 'student_upload', userAnswer: 'PRIVATE 作答', correctAnswer: 'PRIVATE 答案', createdAt: created, updatedAt: created, coachingState: state } })
    }
    let old = start(time(-86400000))
    old = withProgressHistory(old, { ...old, learningMap: { content: 'PRIVATE 讲解' } }, { now: time(-3600000) })
    old = withProgressHistory(old, { ...old }, { passed: true, now: time(1000) })
    const completedRow = await add(time(-86400000), old)
    // Commit reflection through the real optimistic writer, not a mock database.
    await db.$transaction(async tx => {
      const result = await saveUploadedCoaching(tx, { id: completedRow.id, userId: user.id }, { expected: completedRow.coachingState, next: { ...old, reflection: 'PRIVATE 反思', version: 1 } })
      assert.equal(result.count, 1)
    })
    await add(time(-86400000), start(time(-86400000)))
    const initial = start(time(2000))
    await add(time(2000), initial)
    await add(time(3000), withProgressHistory(start(time(3000)), { ...start(time(3000)), dialoguePractice: { status: 'complete', endReason: 'needs_review', rounds: [{ responses: [{ verdict: 'incorrect' }, { verdict: 'incorrect' }, { verdict: 'incorrect' }] }] } }, { now: time(4000) }))
    const source = new PrismaGuardianProgressReportSource(db)
    const current = await source.read(user.id)
    assert.deepEqual(current.summary, { uploaded: 2, processed: 2, completed: 1, unfinished: 2 })
    assert.equal(current.backlog.length, 1)
    assert.deepEqual(current.items.map(i => i.practiceResult).sort(), ['needs_review', 'passed', 'unverified'])
    assert.doesNotMatch(JSON.stringify(current), /PRIVATE|reflection|userAnswer/)
    const history = await source.read(user.id, { from: yesterday, to: yesterday })
    assert.equal(history.summary.completed, 0)
    assert.equal(history.items.find(i => i.processedInPeriod)?.stage, 'guide')
    assert.equal((await source.read(user.id + 10000)).items.length, 0)
    console.log('Verified: local PostgreSQL writes, historical snapshot, deduplication, backlog, learner isolation. Test account retained for local UI acceptance only.')
  } finally { await db.$disconnect() }
})
