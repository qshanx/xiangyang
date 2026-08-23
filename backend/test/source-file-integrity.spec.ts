import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assertSourceFileIntegrity } from '../src/student/source-file-integrity'

const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex')

test('source file integrity accepts the immutable original bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'xiangyang-source-file-'))
  const filePath = join(dir, 'book.pdf')
  const original = Buffer.from('%PDF-1.7\noriginal textbook bytes\n%%EOF')
  await writeFile(filePath, original)

  await assert.doesNotReject(() => assertSourceFileIntegrity({
    filePath,
    fileName: 'book.pdf',
    fileSizeBytes: original.length,
    fileHash: sha256(original),
  }))
})

test('source file integrity rejects a replacement even when the path is unchanged', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'xiangyang-source-file-'))
  const filePath = join(dir, 'book.pdf')
  const original = Buffer.from('%PDF-1.7\nsix page source\n%%EOF')
  const replacement = Buffer.from('%PDF-1.7\none page generated preview\n%%EOF')
  await writeFile(filePath, replacement)

  await assert.rejects(
    () => assertSourceFileIntegrity({
      filePath,
      fileName: 'book.pdf',
      fileSizeBytes: original.length,
      fileHash: sha256(original),
    }),
    /source file integrity mismatch/i,
  )
})

test('source file integrity rejects same-size bytes with the wrong hash', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'xiangyang-source-file-'))
  const filePath = join(dir, 'book.pdf')
  const original = Buffer.from('%PDF-original')
  const replacement = Buffer.from('%PDF-tampered')
  assert.equal(replacement.length, original.length)
  await writeFile(filePath, replacement)

  await assert.rejects(
    () => assertSourceFileIntegrity({
      filePath,
      fileName: 'book.pdf',
      fileSizeBytes: original.length,
      fileHash: sha256(original),
    }),
    /source file integrity mismatch/i,
  )
})
