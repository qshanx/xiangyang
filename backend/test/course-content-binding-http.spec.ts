import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException } from '@nestjs/common'
import { CoursesAdminController } from '../src/courses-admin/courses-admin.controller'

const req = { user: { id: 9 } }
const trace = ['request-108', 'correlation-108']
const bindingRef = 'course-content-binding:11111111-1111-4111-8111-111111111111'
const dto = { lessonId: 7, documentVersionRef: 'document-version:11:2', outlineVersionRef: 'document-outline-version:document-version:11:2:12', sectionVersionRef: 'document-section-version:document-outline-version:document-version:11:2:12:1' }

test('HTTP uses refs, passes trace context, and cannot expose a deep service internal shape', async () => {
  const calls: any[] = []
  const controller = new CoursesAdminController({} as any, {
    list: async () => [{ bindingRef, lessonRef: 'lesson:7', documentVersionRef: 'document-version:11:2', generation: 1, status: 'active', stateVersion: 1, createdAt: 'now' }],
    create: async (...value: any[]) => { calls.push(value); return { bindingRef, lessonRef: 'lesson:7', documentVersionRef: 'document-version:11:2', generation: 1, status: 'active', stateVersion: 1, createdAt: 'now' } },
  } as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any)
  const created: any = await controller.createContentBinding(dto, 'key-108', trace[0], trace[1], req)
  assert.deepEqual(calls[0], [{ ...dto, idempotencyKey: 'key-108', context: { requestId: trace[0], correlationId: trace[1] } }, 9])
  assert.deepEqual(Object.keys(created).sort(), ['bindingRef', 'createdAt', 'documentVersionRef', 'generation', 'lessonRef', 'stateVersion', 'status'])
  assert.equal('id' in created || 'documentVersionId' in created || 'scopeFingerprint' in created, false)
})

test('write HTTP rejects absent or malformed trace and Idempotency-Key before service access', async () => {
  let calls = 0
  const controller = new CoursesAdminController({} as any, { create: async () => { calls += 1 } } as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any)
  await assert.rejects(() => controller.createContentBinding(dto, 'key', undefined as any, trace[1], req), BadRequestException)
  await assert.rejects(() => controller.createContentBinding(dto, 'key', 'bad trace', trace[1], req), BadRequestException)
  await assert.rejects(() => controller.createContentBinding(dto, undefined as any, trace[0], trace[1], req), BadRequestException)
  assert.equal(calls, 0)
})

test('grade 8 course bootstrap derives its audit actor from the authenticated request', async () => {
  const calls: any[] = []
  const controller = new CoursesAdminController({} as any, {} as any, { run: async (...value: any[]) => { calls.push(value); return { courseId: 12 } } } as any, {} as any, {} as any, {} as any, {} as any, {} as any)
  assert.deepEqual(await controller.bootstrapGrade8MathCourse({ knowledgeBaseId: 80, courseName: '【教材】八年级上册数学鲁教版' }, req), { courseId: 12 })
  assert.deepEqual(calls, [[80, '【教材】八年级上册数学鲁教版', 9]])
})

test('verified textbook bootstrap derives its audit actor from the authenticated request', async () => {
  const calls: any[] = []
  const controller = new CoursesAdminController({} as any, {} as any, {} as any, {} as any, { run: async (...value: any[]) => { calls.push(value); return { courseId: 13 } } } as any, {} as any, {} as any, {} as any)
  assert.deepEqual(await controller.bootstrapVerifiedTextbookCourse({ knowledgeBaseId: 81, courseName: '【教材】七年级上册英语鲁教版（五·四学制）' }, req), { courseId: 13 })
  assert.deepEqual(calls, [[81, '【教材】七年级上册英语鲁教版（五·四学制）', 9]])
})

test('controller is transport-only and preserves static list routing before :id', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'src/courses-admin/courses-admin.controller.ts'), 'utf8')
  assert.doesNotMatch(source, /PrismaClient|@Inject\(['"]PRISMA['"]\)/)
  assert.ok(source.indexOf("@Get('content-bindings')") < source.indexOf("@Get(':id')"))
})
