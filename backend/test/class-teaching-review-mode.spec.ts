import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ClassTeachingReviewApiHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-api'
import { ClassTeachingReviewJobHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-job'
import { classTeachingReviewMode, requireClassTeachingReviewMode } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-mode'

const actor = { actorId: 'teacher:7', role: 'teacher' as const }
const context = { requestId: 'request:mode', correlationId: 'correlation:mode', occurredAt: '2026-08-29T00:00:00.000Z' }

test('class teaching review mode fails closed, shadows only allowlisted teachers, and keeps workers from claiming while off', async () => {
  await withMode(undefined, undefined, async () => {
    assert.equal(classTeachingReviewMode(), 'off')
    assert.equal(classTeachingReviewMode('invalid'), 'off')
    assert.throws(() => requireClassTeachingReviewMode(actor.actorId), (error: any) => error?.code === 'feature_disabled')

    let dispatches = 0
    let reads = 0
    const api = new ClassTeachingReviewApiHandler(
      { async dispatch() { dispatches += 1; return { jobRef: 'class-teaching-review-job:1', status: 'pending' } } } as any,
      { async captureAuthorizedClassRoster() { reads += 1; return {} } } as any,
      { async history() { reads += 1; return [] } } as any,
    )
    await assert.rejects(() => api.generate({ actor } as any), (error: any) => error?.code === 'feature_disabled')
    await assert.rejects(() => api.history({ actor, classRef: 'class:9', context }), (error: any) => error?.code === 'feature_disabled')
    assert.equal(dispatches, 0)
    assert.equal(reads, 0)

    let claims = 0
    const jobs = new ClassTeachingReviewJobHandler({} as any, {} as any, {} as any, {} as any, {
      async findJobByRef() { return { teacherRef: actor.actorId } },
      async claim() { claims += 1; return null },
    } as any)
    await jobs.process('class-teaching-review-job:1')
    assert.equal(claims, 0)
  })

  await withMode('shadow', 'teacher:7,teacher:bad', async () => {
    assert.equal(requireClassTeachingReviewMode(actor.actorId), 'shadow')
    assert.throws(() => requireClassTeachingReviewMode('teacher:8'), (error: any) => error?.code === 'feature_disabled')
    let dispatches = 0; let reads = 0
    const api = new ClassTeachingReviewApiHandler(
      { async dispatch() { dispatches += 1; return { jobRef: 'class-teaching-review-job:1', status: 'pending' } } } as any,
      { async captureAuthorizedClassRoster() { return {} } } as any,
      { async history() { reads += 1; return [] } } as any,
    )
    await api.generate({ actor } as any)
    await api.history({ actor, classRef: 'class:9', context })
    assert.equal(dispatches, 1)
    assert.equal(reads, 1)
  })
})

async function withMode<T>(mode: string | undefined, allowlist: string | undefined, action: () => Promise<T>): Promise<T> {
  const previousMode = process.env.CLASS_TEACHING_REVIEW_MODE
  const previousAllowlist = process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST
  if (mode === undefined) delete process.env.CLASS_TEACHING_REVIEW_MODE
  else process.env.CLASS_TEACHING_REVIEW_MODE = mode
  if (allowlist === undefined) delete process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST
  else process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST = allowlist
  try { return await action() } finally {
    if (previousMode === undefined) delete process.env.CLASS_TEACHING_REVIEW_MODE
    else process.env.CLASS_TEACHING_REVIEW_MODE = previousMode
    if (previousAllowlist === undefined) delete process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST
    else process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST = previousAllowlist
  }
}
