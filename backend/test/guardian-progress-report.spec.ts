import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { guardianReportPeriod } from '../src/learning-core/projection/implementation/guardian-report-period'
import { withProgressHistory, progressHistory } from '../src/learning-core/correction/implementation/wrong-question-progress-history'
import { PrismaGuardianProgressReportSource } from '../src/learning-core/projection/adapters/prisma/prisma-guardian-progress-report-source'
import { saveUploadedCoaching } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const at = (s: string) => new Date(`${s}+08:00`)
const now = at('2026-09-13T18:00:00')
function start(date: string) { return withProgressHistory(null, { phase: 'guide', messages: [] }, { created: true, now: at(date) }) }
function change(state: any, date: string, data: any, passed?: boolean) { return withProgressHistory(state, { ...state, ...data }, { now: at(date), passed }) }
function row(id: number, created: string, state: any) { return { id, sourceType: 'student_upload', createdAt: at(created), updatedAt: now, coachingState: state, question: { subject: { name: '数学' }, knowledgePointId: 1 }, reviews: [] } }
function source(rows: any[]) {
  return new PrismaGuardianProgressReportSource({
    wrongQuestion: { findMany: async (q: any) => { assert.equal(q.where.userId, 8); assert.equal(q.select.userAnswer, undefined); return rows.filter(r => r.createdAt <= q.where.createdAt.lte) } },
    knowledgePoint: { findMany: async () => [{ id: 1, name: '分数比较' }] },
  } as any, () => now)
}
test('Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges', () => {
  assert.equal(guardianReportPeriod({}, at('2026-09-13T00:00:00')).from, '2026-09-13')
  assert.equal(guardianReportPeriod({}, now).start, at('2026-09-13T00:00:00').getTime())
  assert.doesNotThrow(() => guardianReportPeriod({ from: '2026-06-16', to: '2026-09-13' }, now))
  for (const dates of [{ from: '2026-06-15', to: '2026-09-13' }, { from: '2026-02-30', to: '2026-03-01' }, { from: '2026-09-14', to: '2026-09-14' }, { from: '2026-09-13' }, { from: '2026-09-13', to: '2026-09-12' }]) assert.throws(() => guardianReportPeriod(dates, now))
})
test('navigation does not advance evidence; practice success alone awaits reflection', () => {
  const initial = start('2026-09-13T08:00:00')
  const nav = change(initial, '2026-09-13T08:01:00', { viewPhase: 'review', phase: 'review' })
  assert.equal(progressHistory(nav)!.events.length, 1)
  const practiced = change(nav, '2026-09-13T08:02:00', {}, true)
  assert.equal(progressHistory(practiced)!.events.at(-1)!.stage, 'review')
  const completed = change(practiced, '2026-09-13T08:03:00', { reflection: 'PRIVATE reflection' })
  assert.equal(progressHistory(completed)!.events.at(-1)!.stage, 'complete')
  assert.doesNotMatch(JSON.stringify(progressHistory(completed)), /PRIVATE|reflection|messages/)
})
test('cross-day completion is not backfilled; uploads, handled questions and backlog are separate', async () => {
  let first = start('2026-09-12T09:00:00')
  first = change(first, '2026-09-12T10:00:00', { learningMap: { content: 'PRIVATE question' } })
  first = change(first, '2026-09-13T10:00:00', {}, true)
  first = change(first, '2026-09-13T10:10:00', { reflection: 'done' })
  first = change(first, '2026-09-13T10:20:00', { reflection: 'edited' })
  const db = source([row(1, '2026-09-12T09:00:00', first), row(2, '2026-09-12T09:00:00', start('2026-09-12T09:00:00')), row(3, '2026-09-13T12:00:00', start('2026-09-13T12:00:00'))])
  const yesterday = await db.read(8, { from: '2026-09-12', to: '2026-09-12' })
  assert.deepEqual(yesterday.summary, { uploaded: 2, processed: 1, completed: 0, unfinished: 2 })
  assert.equal(yesterday.items[0].stage, 'guide')
  const today = await db.read(8, { from: '2026-09-13', to: '2026-09-13' })
  assert.deepEqual(today.summary, { uploaded: 1, processed: 1, completed: 1, unfinished: 1 })
  assert.equal(today.backlog.length, 1)
  assert.equal(today.items.length, 2)
  assert.doesNotMatch(JSON.stringify(today), /PRIVATE|reflection|coachingState|userAnswer|userId|questionId/)
})
test('old mutable states cannot fabricate history or zeros; query failures propagate', async () => {
  const db = source([row(1, '2026-09-10T09:00:00', { phase: 'review', reflection: 'done', dialoguePractice: { endReason: 'passed', rounds: [] } })])
  const history = await db.read(8, { from: '2026-09-12', to: '2026-09-12' })
  assert.equal(history.coverage, 'partial'); assert.equal(history.summary.completed, null)
  assert.equal(history.unclassified[0].stage, 'unknown'); assert.equal(history.backlog.length, 0)
  const empty = await source([]).read(8)
  assert.deepEqual(empty.summary, { uploaded: 0, processed: 0, completed: 0, unfinished: 0 })
  await assert.rejects(() => new PrismaGuardianProgressReportSource({ wrongQuestion: { findMany: async () => { throw new Error('offline') } } } as any, () => now).read(8))
})
test('history and coaching state share CAS; exact stored state can be reused by pending dialogue', async () => {
  let stored: any = start('2026-09-13T08:00:00')
  const store = { wrongQuestion: { updateMany: async ({ where, data }: any) => {
    if (JSON.stringify(where.coachingState.equals) !== JSON.stringify(stored)) return { count: 0 }
    stored = structuredClone(data.coachingState); return { count: 1 }
  } } }
  const pending = await saveUploadedCoaching(store as any, { id: 1, userId: 8 }, { expected: stored, next: { ...stored, dialoguePending: { requestId: 'retry' } } })
  const next = await saveUploadedCoaching(store as any, { id: 1, userId: 8 }, { expected: pending.coachingState, next: { ...pending.coachingState, messages: [{ role: 'user', content: 'PRIVATE answer' }] } })
  assert.equal(next.count, 1)
  assert.equal(progressHistory(stored)!.events.filter(e => e.activity).length, 1)
  const conflict = await saveUploadedCoaching(store as any, { id: 1, userId: 8 }, { expected: pending.coachingState, next: pending.coachingState })
  assert.equal(conflict.count, 0)
})

test('practice evidence is independent of completion, chronological and never inferred from navigation', async () => {
  let state = start('2026-09-12T08:00:00')
  state = change(state, '2026-09-12T09:00:00', {}, false)
  state = change(state, '2026-09-13T09:00:00', {}, true)
  const db = source([row(1, '2026-09-12T08:00:00', state)])
  const yesterday = await db.read(8, { from: '2026-09-12', to: '2026-09-12' })
  assert.equal(yesterday.items[0].practiceResult, 'needs_review')
  assert.equal(yesterday.items[0].practiceBasis, 'variant_failed')
  const today = await db.read(8)
  assert.equal(today.items[0].practiceResult, 'passed')
  assert.equal(today.items[0].practiceBasis, 'variant_passed')
  assert.equal(today.items[0].stage, 'review')
  assert.equal(today.summary.completed, 0)
  const nav = change(start('2026-09-13T08:00:00'), '2026-09-13T09:00:00', { phase: 'review', reflection: 'done' })
  assert.equal((await source([row(2, '2026-09-13T08:00:00', nav)]).read(8)).items[0].practiceResult, 'unverified')
})

test('dialogue requires a terminal assessment; a later failed practice can coexist with completed flow', async () => {
  let state = start('2026-09-13T08:00:00')
  state = change(state, '2026-09-13T09:00:00', { dialoguePractice: { rounds: [{ responses: [] }] } })
  assert.equal(progressHistory(state)!.events.at(-1)!.practiceResult, 'unverified')
  state = change(state, '2026-09-13T10:00:00', { dialoguePractice: { endReason: 'needs_review', rounds: [{ responses: [{ verdict: 'incorrect' }] }] } })
  assert.equal(progressHistory(state)!.events.at(-1)!.practiceResult, 'needs_review')
  assert.equal(progressHistory(state)!.events.at(-1)!.practiceBasis, 'dialogue_needs_review')
  state = change(state, '2026-09-13T11:00:00', { dialoguePractice: { endReason: 'passed', rounds: [{ responses: [{ verdict: 'incorrect' }, { verdict: 'correct' }] }] }, reflection: 'done' })
  assert.equal(progressHistory(state)!.events.at(-1)!.practiceResult, 'passed')
  assert.equal(progressHistory(state)!.events.at(-1)!.practiceBasis, 'dialogue_passed')
  state = change(state, '2026-09-13T12:00:00', {}, false)
  const item = (await source([row(1, '2026-09-13T08:00:00', state)]).read(8)).items[0]
  assert.equal(item.stage, 'complete')
  assert.equal(item.practiceResult, 'needs_review')
})

test('legacy snapshots accept explicit success, not false flags or completion alone', async () => {
  const oldState = (practicePassed: boolean) => ({ reportProgress: { version: 1, since: at('2026-09-13T08:00:00').toISOString(), events: [{ at: at('2026-09-13T09:00:00').toISOString(), stage: 'complete', activity: true, completed: true, practicePassed }] } })
  const report = await source([row(1, '2026-09-13T08:00:00', oldState(true)), row(2, '2026-09-13T08:00:00', oldState(false)), row(3, '2026-09-13T08:00:00', { phase: 'review', dialoguePractice: { endReason: 'passed' } })]).read(8)
  assert.deepEqual(report.items.map(i => i.practiceResult), ['passed', 'unverified', 'unverified'])
  assert.ok(report.items.every(i => i.practiceBasis === null))
})

test('topic labels prefer curriculum, otherwise use only bounded saved AI labels', async () => {
  const make = (id: number, question: any) => ({ ...row(id, '2026-09-13T08:00:00', start('2026-09-13T08:00:00')), question })
  const aiContent = { schemaVersion: 'student-uploaded-question.v1', knowledgePoints: [' 分数比较 ', '分数比较', '小数运算', '\n', '<script>', '19900000602', 'x'.repeat(41)], answer: 'PRIVATE answer', messages: ['PRIVATE chat'] }
  const report = await source([
    make(1, { knowledgePointId: 1, content: aiContent }),
    make(2, { knowledgePointId: null, content: aiContent }),
    make(3, { knowledgePointId: null, content: { knowledgePoints: ['untrusted legacy label'] } }),
    make(4, { knowledgePointId: null, knowledgePoints: [{ knowledgePoint: { name: '教材知识点' } }], content: aiContent }),
  ]).read(8)
  assert.deepEqual(report.items.map(i => [i.knowledgePoint, i.knowledgePointSource]), [
    ['分数比较', 'curriculum'], ['分数比较、小数运算', 'ai'], [null, 'unavailable'], ['教材知识点', 'curriculum'],
  ])
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE|script|19900000602|untrusted/)
})

test('legacy terminal assessments remain visible without being backdated or hiding confirmed activity', async () => {
  const legacy = { phase: 'review', reflection: 'PRIVATE reflection', dialoguePractice: { status: 'complete', endReason: 'passed', rounds: [{ responses: [{ verdict: 'correct' }] }] } }
  let recent = start('2026-09-13T08:00:00')
  recent = change(recent, '2026-09-13T09:00:00', {}, true)
  const report = await source([row(1, '2026-09-10T09:00:00', legacy), row(2, '2026-09-13T08:00:00', recent)]).read(8)
  assert.equal(report.coverage, 'partial')
  assert.deepEqual(report.confirmedSummary, { processed: 1, completed: 0, unfinished: 1 })
  assert.equal(report.legacyItems?.[0].stage, 'complete')
  assert.equal(report.legacyItems?.[0].practiceResult, 'passed')
  assert.equal(report.legacyItems?.[0].practiceBasis, 'dialogue_passed')
  const historical = await source([row(1, '2026-09-10T09:00:00', legacy)]).read(8, { from: '2026-09-12', to: '2026-09-12' })
  assert.equal(historical.unclassified[0].stage, 'unknown')
  assert.equal(historical.confirmedSummary?.completed, 0)
  assert.equal(historical.legacyItems?.[0].stage, 'complete') // Explicitly current, never the historical period.
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE|reflection|responses|userId/)
})

test('submitted five-question sets supply dated practice evidence; navigation and empty assessments do not', async () => {
  const uploadedTrainingSets = [{ status: 'mastered', updatedAt: at('2026-09-13T10:00:00'), submittedAnswers: Array.from({ length: 5 }, () => ({ correct: true, answer: 'PRIVATE answer' })) }]
  const report = await source([
    { ...row(1, '2026-09-10T09:00:00', { reflection: 'done' }), uploadedTrainingSets },
    row(2, '2026-09-10T09:00:00', { phase: 'review', reflection: 'done' }),
    row(3, '2026-09-10T09:00:00', { dialoguePractice: { status: 'complete', endReason: 'passed', rounds: [] } }),
  ]).read(8)
  assert.equal(report.confirmedSummary?.processed, 1)
  assert.equal(report.confirmedSummary?.completed, 0)
  assert.equal(report.items[0].practiceResult, 'passed')
  assert.deepEqual(report.legacyItems?.map(i => i.practiceResult), ['passed', 'unverified', 'unverified'])
  assert.equal(report.legacyItems?.[0].stage, 'complete')
  assert.notEqual(report.legacyItems?.[1].stage, 'complete')
  assert.notEqual(report.legacyItems?.[2].stage, 'complete')
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE/)
})

test('future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified', async () => {
  const set = { status: 'retry_required', updatedAt: now, submittedAnswers: [false, true, true, true, true].map(correct => ({ correct })) }
  const state = { reflection: 'done', dialoguePractice: { status: 'complete', endReason: 'passed', rounds: [{ responses: [{ verdict: 'correct' }] }] } }
  const report = await source([{ ...row(1, '2026-09-10T09:00:00', state), uploadedTrainingSets: [set] }]).read(8, { from: '2026-09-12', to: '2026-09-12' })
  assert.equal(report.confirmedSummary?.processed, 0)
  assert.equal(report.items.length, 0)
  assert.equal(report.unclassified[0].practiceResult, 'unverified')
  assert.equal(report.legacyItems?.[0].practiceResult, 'unverified')
  assert.notEqual(report.legacyItems?.[0].stage, 'complete')
})
