import * as assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { CurriculumSourceBundleService } from '../src/knowledge-admin/curriculum-source-bundle.service'

test('purchased curriculum bundle scanner records each non-directory member with its own hash', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-source-bundle-'))
  const archivePath = join(root, 'source.zip')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const zip = new (require('adm-zip'))()
  zip.addFile('资料/教材.pdf', Buffer.from('textbook'))
  zip.addFile('资料/题库.docx', Buffer.from('questions'))
  zip.writeZip(archivePath)
  const result = await (new CurriculumSourceBundleService({}) as any).scan(archivePath)
  assert.equal(result.files.length, 2)
  assert.equal(result.totalSizeBytes, Buffer.byteLength('textbook') + Buffer.byteLength('questions'))
  assert.match(result.archiveSha256, /^[a-f0-9]{64}$/)
  assert.match(result.contentFingerprint, /^[a-f0-9]{64}$/)
  assert.deepEqual(result.files.map((item: any) => item.path).sort(), ['资料/教材.pdf', '资料/题库.docx'])
})

test('purchased curriculum bundle scanner preserves UTF-8 paths when a ZIP omits the language-encoding flag', async () => {
  const root = await mkdtemp(join(tmpdir(), 'curriculum-source-bundle-'))
  const archivePath = join(root, 'source.zip')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const zip = new (require('adm-zip'))()
  zip.addFile('资料/高清教材.pdf', Buffer.from('textbook'))
  zip.writeZip(archivePath)
  const bytes = await readFile(archivePath)
  for (let offset = 0; offset < bytes.length - 4; offset += 1) {
    const signature = bytes.readUInt32LE(offset)
    if (signature === 0x04034b50) bytes.writeUInt16LE(0, offset + 6)
    if (signature === 0x02014b50) bytes.writeUInt16LE(0, offset + 8)
  }
  await writeFile(archivePath, bytes)

  const result = await (new CurriculumSourceBundleService({}) as any).scan(archivePath)
  assert.deepEqual(result.files.map((item: any) => item.path), ['资料/高清教材.pdf'])
})

test('curriculum question manifest rejects a missing answer analysis before it can write a question', async () => {
  const service = new (require('../src/courses-admin/curriculum-question-bank-import.service').CurriculumQuestionBankImportService)({}) as any
  assert.throws(() => service.manifest({
    schemaVersion: 1,
    sourceBundleRef: 'curriculum-source-bundle:11111111-1111-4111-8111-111111111111',
    questions: [{
      externalId: 'unit-1-q-1', chapterNo: 1, sectionNo: '1.1', type: 'fill_blank', title: '题干', options: [], correctAnswer: '答案', analysis: '', difficulty: 1, provenance: 'original',
      source: { relativePath: '资料/练习.pdf', sha256: 'a'.repeat(64), pageStart: 1, pageEnd: 1, paperName: '课时练习', originalQuestionNo: '1', originalOrder: 1 },
    }],
  }))
})
