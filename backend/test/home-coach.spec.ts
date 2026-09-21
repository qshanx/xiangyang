import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HomeCoachService } from '../src/home-coach/home-coach.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { validate } from 'class-validator'
import { HomeCoachDto } from '../src/home-coach/home-coach.dto'
process.env.JWT_SECRET = 'unit-test-only-secret'
const dto = { question: '解释分数', requestId: 'b4632b51-974b-4dce-b1e3-d293b407094e', role: 'student' as const, grade: '四年级', subject: '数学' }
function fixture(fail = false) {
  let row: any = null; let calls = 0
  const trial = {
    deleteMany: async () => ({count:0}),
    upsert: async ({ create }: any) => { row ||= { ...create, used: 0, messages: [], lease: null, lockedUntil: null }; return row },
    findUnique: async () => row,
    findUniqueOrThrow: async () => ({ ...row }),
    updateMany: async ({ where, data }: any) => {
      if (where.lease && where.lease !== row.lease) return { count: 0 }
      if (where.OR && row.lockedUntil && row.lockedUntil > new Date()) return { count: 0 }
      row = { ...row, ...data, used: data.used ? row.used + data.used.increment : row.used }; return { count: 1 }
    },
  }
  const db: any = { homeCoachTrial: trial, homeCoachBudget: { deleteMany: async () => ({count:0}), upsert: async () => ({}), updateMany: async () => ({ count: 1 }) }, aiModel: { findFirst: async () => ({ id: 1 }) } }
  db.$transaction = async (fn: any) => { const snapshot = row ? { ...row } : null; try { return await fn(db) } catch (e) { row = snapshot; throw e } }
  const llm: any = { completeWithModelMessages: async () => { calls++; if (fail) throw new Error('provider failure'); return '平均分成几份，再取其中几份。' } }
  const service = new HomeCoachService(db, llm, {} as any, ChatGatewayRouting.disabled())
  return { service, calls: () => calls }
}
test('signed visitor identity survives refresh and rejects a forged signature', () => {
  const { service } = fixture(); const first = service.identity()
  assert.equal(service.identity('xy_trial=' + first.cookie).id, first.id)
  assert.notEqual(service.identity('xy_trial=' + first.id + '.' + '0'.repeat(64)).id, first.id)
})
test('three real replies exhaust trial; role changes do not reset it; retries are idempotent', async () => {
  const f = fixture();
  for (let i = 0; i < 3; i++) { const result = await f.service.reply('visitor', 'ip', { ...dto, requestId: String(i), role: i === 1 ? 'teacher' : 'student' }); assert.equal(result.remaining, 2 - i) }
  await f.service.reply('visitor', 'ip', { ...dto, requestId: '2' }); assert.equal(f.calls(), 3)
  await assert.rejects(f.service.reply('visitor', 'ip', { ...dto, requestId: '4' }), (e: any) => e.getStatus() === 403)
  assert.equal(f.calls(), 3)
})
test('provider failure releases lease and does not consume successful reply allowance', async () => {
  const f = fixture(true); await assert.rejects(f.service.reply('visitor', 'ip', dto))
  assert.equal((await f.service.status('visitor')).remaining, 3)
  await assert.rejects(f.service.reply('visitor', 'ip', dto)); assert.equal(f.calls(), 2)
})
test('authenticated continuation keeps trial history and may answer after trial quota', async () => {
  const f = fixture(); for (let i=0;i<3;i++) await f.service.reply('visitor','ip',{...dto,requestId:String(i)})
  const result = await f.service.reply('visitor','ip',{...dto,requestId:'4'},true)
  assert.equal((result.messages as any[]).length, 8)
})
test('input boundary rejects arbitrary roles, long prompts and invalid request ids', async () => {
  const errors = await validate(Object.assign(new HomeCoachDto(), { ...dto, role:'admin', question:'x'.repeat(1201), requestId:'bad' }))
  assert.equal(errors.length, 3)
})
