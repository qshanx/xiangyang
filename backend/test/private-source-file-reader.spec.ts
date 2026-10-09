import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrivateSourceFileReader, sameSourceDescriptorSnapshot, sourceDescriptorSnapshot, SourceFileReaderError } from '../src/learning-core/content/adapters/private-source-file-reader'

test('private source reader uses the configured version root only when an explicit learning root is absent', async () => {
  const root = await mkdtemp(join(tmpdir(), 'private-source-root-'))
  const previousLearning = process.env.LEARNING_SOURCE_FILE_ROOT
  const previousVersion = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  const bytes = Buffer.from('%PDF-1.7\nsynthetic source root acceptance\n')
  const input = { locator: 'sha256/source', expectedHash: createHash('sha256').update(bytes).digest('hex'), expectedSize: bytes.length,
    expectedFileType: 'pdf' as const, range: { kind: 'full' as const }, beforeFirstByte: async () => {} }
  try {
    await mkdir(join(root, 'sha256'))
    await writeFile(join(root, input.locator), bytes)
    delete process.env.LEARNING_SOURCE_FILE_ROOT
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
    const opened = await new PrivateSourceFileReader().open(input)
    const chunks: Buffer[] = []
    for await (const chunk of opened.bytes) chunks.push(Buffer.from(chunk))
    assert.deepEqual(Buffer.concat(chunks), bytes)
    const explicit = join(root, 'explicit')
    await mkdir(explicit)
    process.env.LEARNING_SOURCE_FILE_ROOT = explicit
    await assert.rejects(new PrivateSourceFileReader().open(input), SourceFileReaderError)
    process.env.LEARNING_SOURCE_FILE_ROOT = ''
    await assert.rejects(new PrivateSourceFileReader().open(input), SourceFileReaderError)
    delete process.env.LEARNING_SOURCE_FILE_ROOT
    delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    await assert.rejects(new PrivateSourceFileReader().open(input), SourceFileReaderError)
  } finally {
    if (previousLearning === undefined) delete process.env.LEARNING_SOURCE_FILE_ROOT
    else process.env.LEARNING_SOURCE_FILE_ROOT = previousLearning
    if (previousVersion === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousVersion
    await rm(root, { recursive: true, force: true })
  }
})

test('private source reader rejects a text body with a NUL beyond its signature window', async () => {
  const content = Buffer.concat([Buffer.from('eight-by'), Buffer.from([0]), Buffer.from('tes')])
  const handle = {
    read: async (target: Buffer, targetOffset: number, length: number, position: number) => {
      content.copy(target, targetOffset, position, position + length)
      return { bytesRead: length }
    },
  }

  await assert.rejects(
    () => (new PrivateSourceFileReader() as any).hashAndInspect(handle, content.length, 'txt'),
    (error: unknown) => error instanceof SourceFileReaderError && error.kind === 'unavailable',
  )
})

test('private source reader rejects a same-size descriptor timestamp drift', () => {
  const initial = sourceDescriptorSnapshot({ isFile: () => true, dev: 1, ino: 2, size: 10, mtimeMs: 100, ctimeMs: 100 })
  assert.ok(initial)
  assert.equal(sameSourceDescriptorSnapshot(initial, { isFile: () => true, dev: 1, ino: 2, size: 10, mtimeMs: 101, ctimeMs: 100 }), false)
})
