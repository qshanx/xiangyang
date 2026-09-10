import { HttpException } from '@nestjs/common'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentController } from '../src/student/student.controller'
import { StudentService } from '../src/student/student.service'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('legacy source chunk preview delegates canonical references to ContentCatalog without calling StudentService', async () => {
  const calls: unknown[] = []
  const controller = new StudentController(
    { getSourcePreview: async () => assert.fail('legacy adapter must not read StudentService') } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {
      readSourcePreview: async (query: unknown) => {
        calls.push(query)
        return { documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}`, documentName: '教材.pdf', fileType: 'pdf', content: '授权原文', truncated: false }
      },
    } as any,
  )
  const headers: Record<string, string> = {}

  const result = await controller.getSourcePreview(46, 8, { fileHash: 'a'.repeat(64) }, { user: { id: 8 }, headers: {} }, { setHeader(name, value) { headers[name] = value } })

  assert.deepEqual(calls, [{ requesterRef: 'student:8', documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}` }])
  assert.deepEqual(result, { source: null, content: '授权原文' })
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.equal(Object.prototype.hasOwnProperty.call(StudentService.prototype, 'getSourcePreview'), false)
})

test('legacy source chunk preview rejects unknown query keys and bodies before ContentCatalog', async () => {
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    { readSourcePreview: async () => assert.fail('must not read ContentCatalog') } as any,
  )
  const response = { setHeader() {} }
  const req = { user: { id: 8 }, headers: {} }

  await assert.rejects(() => controller.getSourcePreview(46, 8, { fileHash: 'a'.repeat(64), ticket: 'forbidden' }, req, response), error => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getSourcePreview(46, 8, { fileHash: 'a'.repeat(64) }, { ...req, body: {} }, response), error => error instanceof HttpException && error.getStatus() === 400)
})

test('legacy source chunk preview preserves ContentCatalog error mapping', async () => {
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    { readSourcePreview: async () => { throw new LearningCoreError('not_found', '来源不存在') } } as any,
  )

  const headers: Record<string, string> = {}
  await assert.rejects(() => controller.getSourcePreview(46, 8, { fileHash: 'a'.repeat(64) }, { user: { id: 8 }, headers: {} }, { setHeader(name, value) { headers[name] = value } }), error => error instanceof HttpException && error.getStatus() === 404)
  assert.equal(headers['Cache-Control'], 'private, no-store')
})
