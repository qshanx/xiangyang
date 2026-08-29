import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryClassReviewAutomationEligibilitySource } from '../src/learning-core/access/adapters/in-memory/in-memory-class-review-automation-eligibility-source'
import { PrismaClassReviewAutomationEligibilitySource } from '../src/learning-core/access/adapters/prisma/prisma-class-review-automation-eligibility-source'

test('class-review automation eligibility is sorted, paged, and versioned by its authorized head-teacher set', async () => {
  const source = new InMemoryClassReviewAutomationEligibilitySource([
    { classRef: 'class:11', eligibility: true, authorizedHeadTeacherRefs: ['teacher:8'] },
    { classRef: 'class:2', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7', 'teacher:3'] },
    { classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:4'] },
  ])
  const first = await source.list({ limit: 2 })
  assert.deepEqual(first.items.map(item => [item.classRef, item.authorizedHeadTeacherRefs]), [['class:2', ['teacher:3', 'teacher:7']], ['class:9', ['teacher:4']]])
  assert.match(first.sourceVersion, /^[a-f0-9]{64}$/)
  assert.ok(first.nextCursor)
  const second = await source.list({ cursor: first.nextCursor!, limit: 2 })
  assert.deepEqual(second.items.map(item => item.classRef), ['class:11'])
  assert.equal(second.nextCursor, null)
  const changed = new InMemoryClassReviewAutomationEligibilitySource([
    { classRef: 'class:11', eligibility: true, authorizedHeadTeacherRefs: ['teacher:8'] },
    { classRef: 'class:2', eligibility: true, authorizedHeadTeacherRefs: ['teacher:3'] },
    { classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:4'] },
  ])
  assert.notEqual((await changed.list()).sourceVersion, first.sourceVersion)
  await assert.rejects(() => changed.list({ cursor: first.nextCursor! }), (error: any) => error?.code === 'invalid_state')
})

test('class-review automation eligibility rejects malformed cursors and source rows instead of returning an empty page', async () => {
  const source = new InMemoryClassReviewAutomationEligibilitySource([
    { classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7'] },
  ])
  await assert.rejects(() => source.list({ cursor: 'not-a-cursor' }), (error: any) => error?.code === 'invalid_command')
  const malformed = new InMemoryClassReviewAutomationEligibilitySource([
    { classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: [] },
  ])
  await assert.rejects(() => malformed.list(), (error: any) => error?.code === 'dependency_unavailable')
})

test('Prisma eligibility source reads only active classes and active head-teacher identities', async () => {
  let query: any
  const source = new PrismaClassReviewAutomationEligibilitySource({
    class: { async findMany(input: any) { query = input; return [{ id: 9, teachers: [{ teacherId: 7 }, { teacherId: 3 }] }] } },
  })
  const page = await source.list()
  assert.deepEqual(page.items, [{ classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:3', 'teacher:7'], sourceVersion: page.sourceVersion }])
  assert.deepEqual(query.where, {
    status: 1,
    teachers: { some: { role: 'head_teacher', teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } } } },
  })
  assert.deepEqual(query.select, {
    id: true,
    teachers: {
      where: { role: 'head_teacher', teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } } },
      select: { teacherId: true }, orderBy: { teacherId: 'asc' },
    },
  })
  assert.deepEqual(query.orderBy, { id: 'asc' })
  assert.equal(query.take, 1001)
  assert.equal(JSON.stringify(page).match(/name|student|roster/i), null)
})

test('Prisma eligibility query failures fail closed instead of looking like an empty eligible page', async () => {
  const source = new PrismaClassReviewAutomationEligibilitySource({
    class: { async findMany() { throw new Error('database unavailable') } },
  })
  await assert.rejects(() => source.list(), (error: any) => error?.code === 'dependency_unavailable')
})
