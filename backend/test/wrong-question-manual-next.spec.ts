import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'

function fixture(phase = 'guide') {
  const row: any = { id: 7, userId: 8, coachingState: { version: 2, phase, teachBackStartIndex: 0, messages: [{ role: 'assistant', content: '请说明理由。' }] }, isMastered: 0, correctionStatus: 'pending', userAnswer: 'B', question: { title: '分解因式', type: 'single_choice', options: [], knowledgePoints: [] } }
  let writes = 0, rejectWrite = false, calls = 0
  const prisma: any = {
    wrongQuestion: {
      findFirst: async ({ where }: any) => where.id === 7 && where.userId === 8 ? structuredClone(row) : null,
      updateMany: async ({ where, data }: any) => {
        if (rejectWrite || JSON.stringify(where.coachingState.equals) !== JSON.stringify(row.coachingState)) return { count: 0 }
        writes++; Object.assign(row, structuredClone(data)); return { count: 1 }
      },
    },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null },
    studentWrongQuestionSourceImage: { findFirst: async () => null },
  }
  const service = new StudentUploadedWrongQuestionService(prisma, { guideWrongQuestion: async () => { calls++; throw new Error('AI unavailable') } } as any)
  const command = { version: 2, fromPhase: phase, requestId: 'manual-next-001', message: '这一步我想稍后再讲' }
  return { row, service, command, next: (body: any = command, userId = 8) => (service as any).advanceCoaching(userId, 7, body), counts: () => ({ writes, calls }), conflict: () => { rejectWrite = true } }
}

for (const [from, to] of [['guide', 'explain'], ['explain', 'practice']]) test(`手动 ${from} → ${to} 保存输入而不伪造 AI 通过或掌握`, async () => {
  const f = fixture(from), view = await f.next()
  assert.equal(view.phase, to); assert.equal(view.version, 3); assert.equal(view.manualAdvance, true)
  assert.equal(view.messages[1].content, f.command.message)
  assert.match(view.messages.at(-1).content, /自主进入/)
  assert.doesNotMatch(view.messages.at(-1).content, /本次复述通过|你已讲清|已经掌握/)
  assert.deepEqual(f.counts(), { writes: 1, calls: 0 })
  assert.equal(f.row.isMastered, 0); assert.equal(f.row.correctionStatus, 'pending')
  assert.equal(f.row.coachingState.evaluations[0].verdict, 'manual')
  assert.equal('evaluations' in view, false)
  assert.equal(f.row.coachingState.teachBackStartIndex, to === 'explain' ? 2 : undefined)
  assert.deepEqual(await f.service.coaching(8, 7), view)
})

test('无须先发送内容，相同请求重放不再次推进', async () => {
  const f = fixture(), body = { ...f.command, message: '' }
  const first = await f.next(body), replay = await f.next(body)
  assert.deepEqual(replay, first); assert.equal(first.messages.length, 2)
  assert.deepEqual(f.counts(), { writes: 1, calls: 0 })
  await assert.rejects(() => f.next({ ...body, message: '变化的输入' }), /内容已变化/)
  await assert.rejects(() => f.next({ ...body, fromPhase: 'explain', version: 3 }), /内容已变化/)
})

test('后续阶段推进后重放旧请求返回当前状态，不回退或跳步', async () => {
  const f = fixture()
  await f.next()
  await f.next({ requestId: 'manual-next-002', fromPhase: 'explain', version: 3, message: '' })
  assert.equal((await f.next()).phase, 'practice'); assert.equal(f.counts().writes, 2)
})

test('版本或阶段过期、跨学生和并发冲突不能覆盖进度', async () => {
  const f = fixture()
  await assert.rejects(() => f.next(f.command, 9), /错题不存在/)
  await assert.rejects(() => f.next({ ...f.command, version: 1 }), /进度已更新/)
  await assert.rejects(() => f.next({ ...f.command, fromPhase: 'explain' }), /进度已更新/)
  f.conflict()
  await assert.rejects(() => f.next(), /进度已更新/)
  assert.equal(f.row.coachingState.phase, 'guide'); assert.deepEqual(f.counts(), { writes: 0, calls: 0 })
})

for (const phase of ['practice', 'review']) test(`不能手动从 ${phase} 跳过五题或写完成反思`, async () => {
  const f = fixture(phase)
  await assert.rejects(() => f.next(), /只支持从引导或复述进入下一步/)
  assert.equal(f.counts().writes, 0)
})

test('格式错误与和聊天共用请求号不能写入', async () => {
  const f = fixture()
  for (const body of [null, {}, { ...f.command, version: -1 }, { ...f.command, requestId: 'bad' }, { ...f.command, message: '长'.repeat(4001) }]) await assert.rejects(() => f.next(body))
  f.row.coachingState.messages.push({ role: 'user', requestId: f.command.requestId, content: f.command.message })
  await assert.rejects(() => f.next(), /请求已用于对话/)
  assert.equal(f.counts().writes, 0)
})
