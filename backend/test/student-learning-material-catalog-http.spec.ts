import { HttpException } from '@nestjs/common'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentLearningMaterialCatalogController, StudentLearningSourceAvailabilityController } from '../src/student/student-learning-material-catalog.controller'

test('student material catalogue binds the active student, returns only the canonical projection, and is no-store', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningMaterialCatalogController({
    listAvailableForLearner: async (query: unknown) => {
      calls.push(query)
      return { subjects: [{ subjectRef: 'subject:2', name: '数学' }], materials: [{ contentRef: 'knowledge-base:46', title: '五年级数学下册', description: null, subjectRef: 'subject:2', subject: '数学', grade: '五年级', textbook: null, version: '2026.1', availableDocumentCount: 3 }] }
    },
  } as any)
  const headers: Record<string, string> = {}
  const value = await controller.list({}, { user: { id: 8, roles: ['student'] }, headers: {} }, { setHeader(name, value) { headers[name] = value } })

  assert.deepEqual(calls, [{ requesterRef: 'student:8', includePreparing: true }])
  assert.deepEqual(value, { subjects: [{ subjectRef: 'subject:2', name: '数学' }], materials: [{ contentRef: 'knowledge-base:46', title: '五年级数学下册', description: null, subjectRef: 'subject:2', subject: '数学', grade: '五年级', textbook: null, version: '2026.1', availableDocumentCount: 3 }] })
  assert.equal(headers['Cache-Control'], 'private, no-store')
})

test('a single-book confirmation rechecks the selected edition for the active student without caching it', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningMaterialCatalogController({
    listAvailableForLearner: async (query: unknown) => {
      calls.push(query)
      return { subjects: [], materials: calls.length === 1 ? [{ contentRef: 'knowledge-base:11', version: '2', studentUsable: true }] : [] }
    },
  } as any)
  const query = { contentRef: 'knowledge-base:11' }
  const req = { user: { id: 8, roles: ['student'] }, headers: {} }
  const headers: Record<string, string> = {}
  const response = { setHeader(name: string, value: string) { headers[name] = value } }
  assert.deepEqual((await controller.list(query, req, response)).materials, [{ ...query, version: '2', studentUsable: true }])
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual((await controller.list(query, req, response)).materials, [])
  const expected = { requesterRef: 'student:8', includePreparing: true, ...query }
  assert.deepEqual(calls, [expected, expected])
})

test('student material catalogue rejects non-students, unknown query parameters, and a request body before reading ContentCatalog', async () => {
  const controller = new StudentLearningMaterialCatalogController({ listAvailableForLearner: async () => assert.fail('must not read') } as any)
  const response = { setHeader() {} }
  await assert.rejects(() => controller.list({}, { user: { id: 8, roles: ['parent'] }, headers: {} }, response), error => error instanceof HttpException && error.getStatus() === 403)
  await assert.rejects(() => controller.list({ subject: '数学' }, { user: { id: 8, roles: ['student'] }, headers: {} }, response), error => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.list({}, { user: { id: 8, roles: ['student'] }, headers: { 'content-length': '1' } }, response), error => error instanceof HttpException && error.getStatus() === 400)
  const ref = 'knowledge-base:11'
  for (const query of [{ contentRef: [ref, ref] }, { contentRef: 'grade:11' }, { contentRef: 'knowledge-base:0' },
    { contentRef: 'knowledge-base:011' }, { contentRef: ref, requesterRef: 'student:9' }]) {
    await assert.rejects(() => controller.list(query, { user: { id: 8, roles: ['student'] } }, response), error => error instanceof HttpException && error.getStatus() === 400)
  }
  await assert.rejects(() => controller.list({ contentRef: ref }, { user: { id: 8, roles: ['parent'] } }, response), error => error instanceof HttpException && error.getStatus() === 403)
})

test('student material outline uses only the active student and a canonical contentRef', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningMaterialCatalogController({
    readOutline: async (query: unknown) => {
      calls.push(query)
      return [{ documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}`, title: '五年级数学下册.pdf', chapters: [] }]
    },
  } as any)
  const headers: Record<string, string> = {}

  assert.deepEqual(
    await controller.outline({ contentRef: 'knowledge-base:12' }, { user: { id: 8, roles: ['student'] }, headers: {} }, { setHeader(name, value) { headers[name] = value } }),
    [{ documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}`, title: '五年级数学下册.pdf', chapters: [] }],
  )
  assert.deepEqual(calls, [{ requesterRef: 'student:8', contentRef: 'knowledge-base:12' }])
  assert.equal(headers['Cache-Control'], 'private, no-store')
})

test('student material outline rejects malformed or target-expanding queries before ContentCatalog', async () => {
  const controller = new StudentLearningMaterialCatalogController({ readOutline: async () => assert.fail('must not read') } as any)
  const response = { setHeader() {} }

  await assert.rejects(() => controller.outline({ contentRef: 'knowledge-base:0' }, { user: { id: 8, roles: ['student'] }, headers: {} }, response), error => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.outline({ contentRef: 'knowledge-base:12', documentRef: 'document:9' }, { user: { id: 8, roles: ['student'] }, headers: {} }, response), error => error instanceof HttpException && error.getStatus() === 400)
})

test('student source preview delegates only canonical refs from the current student and never accepts a ticket', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningSourceAvailabilityController({
    readSourcePreview: async (query: unknown) => {
      calls.push(query)
      return { documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}`, documentName: '教材.pdf', fileType: 'pdf', content: '原文', truncated: false }
    },
  } as any)
  const headers: Record<string, string> = {}
  const value = await controller.preview({ documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}` }, { user: { id: 8, roles: ['student'] }, headers: {} }, { setHeader(name, value) { headers[name] = value } })

  assert.deepEqual(calls, [{ requesterRef: 'student:8', documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}` }])
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.equal(value.content, '原文')
  await assert.rejects(() => controller.preview({ documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}`, ticket: 'forbidden' }, { user: { id: 8, roles: ['student'] }, headers: {} }, { setHeader() {} }), error => error instanceof HttpException && error.getStatus() === 400)
})

test('student source preview permits the catalog-owned default chunk without widening query input', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningSourceAvailabilityController({
    readSourcePreview: async (query: unknown) => {
      calls.push(query)
      return { documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${'a'.repeat(64)}`, documentName: '教材.pdf', fileType: 'pdf', content: '原文', truncated: false }
    },
  } as any)
  const headers: Record<string, string> = {}

  await controller.preview({ documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}` }, { user: { id: 8, roles: ['student'] }, headers: {} }, { setHeader(name, value) { headers[name] = value } })

  assert.deepEqual(calls, [{ requesterRef: 'student:8', documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}` }])
  assert.equal(headers['Cache-Control'], 'private, no-store')
  await assert.rejects(() => controller.preview({ documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}`, extra: 'forbidden' }, { user: { id: 8, roles: ['student'] }, headers: {} }, { setHeader() {} }), error => error instanceof HttpException && error.getStatus() === 400)
})

test('student source file delegates canonical refs and sends the catalog-owned byte stream', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningSourceAvailabilityController({
    openSourceFile: async (query: unknown) => {
      calls.push(query)
      return {
        documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}`, documentName: '教材.pdf', fileType: 'pdf', mediaType: 'application/pdf',
        sizeBytes: 3, rangeStart: 0, rangeEndInclusive: 2, contentLength: 3, partial: false,
        bytes: (async function* () { yield new Uint8Array([1, 2, 3]) })(),
      }
    },
  } as any)
  const headers: Record<string, string> = {}
  const chunks: Uint8Array[] = []
  let status = 0
  let ended = false
  await controller.file(
    { documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}` },
    { user: { id: 8, roles: ['student'] }, headers: {} },
    { setHeader(name, value) { headers[name] = value }, status(code) { status = code; return this }, write(chunk) { chunks.push(chunk); return true }, end() { ended = true }, destroy() {} },
  )

  assert.deepEqual(calls, [{ requesterRef: 'student:8', documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}`, range: { kind: 'full' } }])
  assert.equal(status, 200)
  assert.equal(headers['Content-Type'], 'application/pdf')
  assert.equal(headers['Content-Length'], '3')
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(chunks, [new Uint8Array([1, 2, 3])])
  assert.equal(ended, true)
})

test('student source file rejects a zero suffix range with the stable 416 contract', async () => {
  const controller = new StudentLearningSourceAvailabilityController({ openSourceFile: async () => assert.fail('invalid range must not reach ContentCatalog') } as any)
  await assert.rejects(
    () => controller.file(
      { documentRef: 'document:46', revisionRef: `sha256:${'a'.repeat(64)}` },
      { user: { id: 8, roles: ['student'] }, headers: { range: 'bytes=-0' } },
      { setHeader() {}, status() { return this }, write() { return true }, end() {}, destroy() {} },
    ),
    error => error instanceof HttpException && error.getStatus() === 416,
  )
})

test('student source file performs the final catalog check before returning a matching ETag as 304', async () => {
  const hash = 'a'.repeat(64)
  const calls: unknown[] = []
  let iteratorClosed = false
  const controller = new StudentLearningSourceAvailabilityController({
    openSourceFile: async (query: unknown) => {
      calls.push(query)
      return {
        documentRef: 'document:46', revisionRef: `sha256:${hash}`, documentName: '教材.pdf', fileType: 'pdf', mediaType: 'application/pdf',
        sizeBytes: 3, rangeStart: 0, rangeEndInclusive: 2, contentLength: 3, partial: false,
        bytes: (async function* () {
          try { yield new Uint8Array([1, 2, 3]) } finally { iteratorClosed = true }
        })(),
      }
    },
  } as any)
  const headers: Record<string, string> = {}
  const chunks: Uint8Array[] = []
  let status = 0
  let ended = false

  await controller.file(
    { documentRef: 'document:46', revisionRef: `sha256:${hash}` },
    { user: { id: 8, roles: ['student'] }, headers: { 'if-none-match': `\"sha256-${hash}\"` } },
    { setHeader(name, value) { headers[name] = value }, status(code) { status = code; return this }, write(chunk) { chunks.push(chunk); return true }, end() { ended = true }, destroy() {} },
  )

  assert.deepEqual(calls, [{ requesterRef: 'student:8', documentRef: 'document:46', revisionRef: `sha256:${hash}`, range: { kind: 'full' } }])
  assert.equal(status, 304)
  assert.equal(headers.ETag, `\"sha256-${hash}\"`)
  assert.deepEqual(chunks, [])
  assert.equal(iteratorClosed, true)
  assert.equal(ended, true)
})

test('student source file ignores Range when If-Range does not match the authorized revision', async () => {
  const hash = 'a'.repeat(64)
  const calls: unknown[] = []
  const controller = new StudentLearningSourceAvailabilityController({
    openSourceFile: async (query: unknown) => {
      calls.push(query)
      return {
        documentRef: 'document:46', revisionRef: `sha256:${hash}`, documentName: '教材.pdf', fileType: 'pdf', mediaType: 'application/pdf',
        sizeBytes: 3, rangeStart: 0, rangeEndInclusive: 2, contentLength: 3, partial: false,
        bytes: (async function* () { yield new Uint8Array([1, 2, 3]) })(),
      }
    },
  } as any)
  const headers: Record<string, string> = {}
  let status = 0

  await controller.file(
    { documentRef: 'document:46', revisionRef: `sha256:${hash}` },
    { user: { id: 8, roles: ['student'] }, headers: { range: 'bytes=1-2', 'if-range': '\"sha256-stale\"' } },
    { setHeader(name, value) { headers[name] = value }, status(code) { status = code; return this }, write() { return true }, end() {}, destroy() {} },
  )

  assert.deepEqual(calls, [{ requesterRef: 'student:8', documentRef: 'document:46', revisionRef: `sha256:${hash}`, range: { kind: 'full' } }])
  assert.equal(status, 200)
  assert.equal(headers['Content-Range'], undefined)
})
