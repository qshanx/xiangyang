import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException, HttpStatus } from '@nestjs/common'
import { StudentPeriodicLearningSummaryController } from '../src/student/student-periodic-learning-summary.controller'
import type { SummaryGenerationReceipt } from '../src/learning-core/periodic-summary/public/v1/periodic-learning-summary.interface'

const request = (id = 7) => ({
  user: { id, roles: ['student'] },
  headers: { 'idempotency-key': 'summary-request-1', 'x-request-id': 'request-1' },
})

const response = () => ({ value: undefined as number | undefined, status(code: number) { this.value = code; return this } })

test('student periodic-summary five HTTP routes forward only the current student and use stable receipts', async () => {
  const calls: unknown[] = []
  let receipt: SummaryGenerationReceipt = { jobRef: 'periodic-summary-job:1', status: 'pending', correlationId: 'request-1' }
  const controller = new StudentPeriodicLearningSummaryController(
    {
      dispatch: async (command) => { calls.push(command); return receipt },
      readJob: async (query) => { calls.push(query); return receipt },
    } as any,
    {
      read: async (query) => {
        calls.push(query)
        if (query.view === 'periodic_learning_summary_history') return { view: query.view, items: [], nextCursor: undefined }
        if (query.view === 'periodic_learning_summary_detail') return { view: query.view, summary: { summaryRef: query.summaryRef } }
        return { view: query.view, revisions: [] }
      },
    } as any,
  )
  const queued = response()
  await controller.stage({ startDate: '2026-08-01', endDate: '2026-08-07' }, request(), queued as any)
  assert.equal(queued.value, HttpStatus.ACCEPTED)
  receipt = { ...receipt, status: 'completed' }
  const completed = response()
  await controller.stage({ startDate: '2026-08-01', endDate: '2026-08-07' }, request(), completed as any)
  assert.equal(completed.value, HttpStatus.OK)
  receipt = { ...receipt, status: 'failed', retryCode: 'new_idempotency_key_required' }
  const failed = response()
  assert.deepEqual(await controller.job('periodic-summary-job:1', request(),), receipt)
  await controller.stage({ startDate: '2026-08-01', endDate: '2026-08-07' }, request(), failed as any)
  assert.equal(failed.value, HttpStatus.OK)
  assert.deepEqual(await controller.history('stage', undefined, '20', request()), { items: [], nextCursor: undefined })
  assert.deepEqual(await controller.history('week', undefined, '20', request()), { items: [], nextCursor: undefined })
  assert.deepEqual(await controller.detail({ ...request(), params: { summaryRef: 'periodic-summary:1' } }), { summaryRef: 'periodic-summary:1' })
  assert.deepEqual(await controller.revisions({ ...request(), params: { summaryRef: 'periodic-summary:1' } }), { revisions: [] })
  assert.ok(calls.every((call: any) => call.actor?.actorId === 'student:7'))
})

test('student periodic-summary history accepts each supported type and rejects invalid values before projection', async () => {
  const controller = new StudentPeriodicLearningSummaryController({ dispatch: async () => { throw new Error('not used') }, readJob: async () => { throw new Error('not used') } } as any, { read: async () => { throw new Error('must not read') } } as any)
  for (const args of [['quarter', undefined], [undefined, undefined], ['stage', '01'], ['stage', '0']]) {
    await assert.rejects(() => controller.history(args[0], undefined, args[1], request()), (error: unknown) => error instanceof HttpException && error.getStatus() === HttpStatus.BAD_REQUEST)
  }
})

test('student periodic-summary never permits a different student identity', async () => {
  const controller = new StudentPeriodicLearningSummaryController({ dispatch: async () => ({ jobRef: 'x', status: 'pending', correlationId: 'x' }), readJob: async () => ({ jobRef: 'x', status: 'pending', correlationId: 'x' }) } as any, { read: async () => ({ view: 'periodic_learning_summary_history', items: [], nextCursor: undefined }) } as any)
  await assert.rejects(() => controller.history('stage', undefined, undefined, { ...request(8), user: { id: 8, roles: ['guardian'] } }), (error: unknown) => error instanceof HttpException && error.getStatus() === HttpStatus.FORBIDDEN)
})
