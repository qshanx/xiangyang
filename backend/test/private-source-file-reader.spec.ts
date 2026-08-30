import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrivateSourceFileReader, sameSourceDescriptorSnapshot, sourceDescriptorSnapshot, SourceFileReaderError } from '../src/learning-core/content/adapters/private-source-file-reader'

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
