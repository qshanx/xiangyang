import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtemp, readdir, stat, utimes, symlink, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { renderReportDocx } from '../src/learning-core/learning-report/adapters/report-docx-writer'
import { PrivateReportFiles } from '../src/learning-core/learning-report/adapters/private-report-files'
import { fixture } from './learning-report-fixture'
const AdmZip = require('adm-zip')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64')
const assetId = '12345678-1234-4234-8234-123456789012'
test('real OOXML preserves every block, section order, answer page, math and original image', async () => {
  const content = fixture(); content.sections[0].items[0].blocks.push({ kind: 'image', assetId, alt: '原题图片' })
  const zip = new AdmZip(await renderReportDocx(content, new Map([[assetId, png]]))); const xml = zip.readAsText('word/document.xml')
  assert.match(zip.readAsText('[Content_Types].xml'), /wordprocessingml.document.main/)
  for (const text of ['英语数学学习报告', '回顾本次学习', '第 1 题', '3 天巩固安排', '重做错题并解释原因', '第 1 题答案', 'x = -1']) assert.ok(xml.includes(text), text)
  assert.doesNotMatch(xml, /建议内容|学习归纳|答题区/)
  assert.ok(xml.indexOf('变式训练') < xml.indexOf('巩固计划'))
  for (const pattern of [/w:pageBreakBefore/, /m:f>/, /m:sSup>/, /m:oMath>/, /w:tbl>/, /w:tblHeader/]) assert.match(xml, pattern)
  assert.match(zip.readAsText('word/_rels/document.xml.rels'), /relationships\/image/)
  assert.ok(zip.getEntries().some((e: any) => e.entryName.startsWith('word/media/') && e.getData().equals(png)))
})
test('a model-composed report renders without inserting template chapters', async () => {
  const content = fixture()
  content.sections = [{ id: 'reflection', title: '今天最需要弄懂的地方', kind: 'other', subject: '数学', items: [{
    id: 'reflection-item', title: '今天最需要弄懂的地方', basis: 'inferred', evidenceRefs: ['chat-message:1'], questionIds: [], answerFor: [],
    blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '先分清分子、分母，再独立算一次。' }] }],
  }] }]
  const xml = new AdmZip(await renderReportDocx(content, new Map())).readAsText('word/document.xml')
  assert.equal((xml.match(/今天最需要弄懂的地方/g) || []).length, 1)
  assert.doesNotMatch(xml, /学习目标|巩固计划|参考答案|答题区|建议内容/)
})
test('rejects unsupported formulas and missing image bytes', async () => {
  const r = fixture(); r.sections[1].items[0].blocks = [{ kind: 'paragraph', content: [{ kind: 'math', latex: '\\int_0^1 x dx' }] }]
  await assert.rejects(renderReportDocx(r, new Map()), /unsupported_formula/)
  r.sections[1].items[0].blocks = [{ kind: 'image', assetId, alt: '原题图片' }]
  await assert.rejects(renderReportDocx(r, new Map()), /report_asset_unavailable/)
})
test('private files are atomic, hashed, traversal-safe; cleanup retains referenced versions and active jobs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'report-files-')); const files = new PrivateReportFiles(dir)
  const job = '12345678-1234-4234-8234-123456789012'; const bytes = Buffer.from('report')
  const first = await files.writeReportFile(job, bytes); const second = await files.writeReportFile(job, bytes)
  assert.notEqual(first.fileKey, second.fileKey); assert.equal(first.sha256, createHash('sha256').update(bytes).digest('hex'))
  assert.deepEqual(await files.readReportFile(first.fileKey), bytes)
  assert.equal((await stat(join(dir, first.fileKey))).mode & 0o777, 0o600)
  await assert.rejects(files.readReportFile('../secret'), /report_file_invalid/)
  const old = new Date(Date.now() - 25 * 3600000)
  for (const key of [first.fileKey, second.fileKey]) await utimes(join(dir, key), old, old)
  assert.equal(await files.cleanup(async key => key === first.fileKey), 1)
  assert.deepEqual(await readdir(dir), [first.fileKey]); assert.equal(await files.cleanup(async () => true), 0)
  await assert.rejects(new PrivateReportFiles(join(dir, 'uploads', 'private')).writeReportFile(job, bytes), /report_directory_invalid/)
  await mkdir(join(dir, 'uploads')); await symlink(join(dir, 'uploads'), join(dir, 'linked'))
  await assert.rejects(new PrivateReportFiles(join(dir, 'linked')).writeReportFile(job, bytes), /report_directory_invalid/)
})
test('sample fractions, powers, bracket groups and inequalities keep complete OMML', async () => {
  const r = fixture()
  const formulas = ['\\frac{(2x-y)^2}{(2x-y)(2x+y)}=\\frac{2x-y}{2x+y}', 'x^2+\\frac{5}{2}x+3=(x+\\frac{5}{4})^2+\\frac{23}{16}', 'x\\neq\\pm4', '(x+1)^2+7>0', '\\frac{(x-5)^3}{(5-x)(x+5)}']
  r.sections[1].items[0].blocks = formulas.map(latex => ({ kind: 'paragraph', content: [{ kind: 'math', latex }] }))
  const xml = new AdmZip(await renderReportDocx(r, new Map())).readAsText('word/document.xml')
  assert.ok((xml.match(/<m:oMath>/g) || []).length >= formulas.length)
  for (const latex of ['\\sqrt{x}', 'x_1', '(x+1', 'x^', '\\frac{1}{}', 'x^2^3']) {
    r.sections[1].items[0].blocks = [{ kind: 'paragraph', content: [{ kind: 'math', latex }] }]
    await assert.rejects(renderReportDocx(r, new Map()), /unsupported_formula/, latex)
  }
})
test('cleanup protects active job files, fresh orphans and fails closed when reference lookup fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'report-retention-')); const files = new PrivateReportFiles(dir)
  const activeJob = '12345678-1234-4234-8234-123456789012'; const staleJob = '12345678-1234-4234-8234-123456789013'
  const active = await files.writeReportFile(activeJob, Buffer.from('active'))
  const fresh = await files.writeReportFile(staleJob, Buffer.from('fresh'))
  const old = new Date(Date.now() - 25 * 3600000); await utimes(join(dir, active.fileKey), old, old)
  assert.equal(await files.cleanup(async (_key, jobId) => jobId === activeJob), 0)
  await assert.rejects(files.cleanup(async () => { throw new Error('database_unavailable') }), /database_unavailable/)
  assert.deepEqual(new Set(await readdir(dir)), new Set([active.fileKey, fresh.fileKey]))
})

import { readReportDocxImage, REPORT_IMAGE_MAX_BYTES } from '../src/learning-core/learning-report/adapters/report-docx-images'
import sharp = require('sharp')
test('published image snapshot preserves PNG/JPEG and converted WebP bytes with private-file integrity', async () => {
  const content = fixture(); content.sections[0].items[0].blocks.push({ kind: 'image', assetId, alt: '原图' }, { kind: 'image', assetId, alt: '同图再次出现' })
  const dir = await mkdtemp(join(tmpdir(), 'report-image-')), files = new PrivateReportFiles(dir)
  try {
    const base = sharp({ create: { width: 16, height: 12, channels: 3, background: '#449988' } })
    for (const [image, mimeType] of [[await base.clone().png().toBuffer(), 'image/png'], [await base.clone().jpeg().toBuffer(), 'image/jpeg'],
      [await sharp(await base.clone().webp().toBuffer()).png().toBuffer(), 'image/png']] as const) {
      const bytes = await renderReportDocx(content, new Map([[assetId, image]]))
      const file = await files.writeReportFile(assetId, bytes)
      const snapshot = await files.readReportImage(file.fileKey, file.sha256, assetId)
      assert.deepEqual(snapshot.bytes, image); assert.equal(snapshot.mimeType, mimeType)
      await assert.rejects(files.readReportImage(file.fileKey, '0'.repeat(64), assetId), /report_file_integrity_failed/)
    }
  } finally { await (await import('node:fs/promises')).rm(dir, { recursive: true, force: true }) }
})
test('DOCX image extraction rejects absent IDs, external/traversing or ambiguous relationships, formats and oversized media', async () => {
  const content = fixture(); content.sections[0].items[0].blocks.push({ kind: 'image', assetId, alt: '原图' })
  const bytes = await renderReportDocx(content, new Map([[assetId, png]]))
  await assert.rejects(readReportDocxImage(bytes, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), /report_image_invalid/)
  const edit = async (mutate: (zip: any) => void) => { const zip = new AdmZip(bytes); mutate(zip); await assert.rejects(readReportDocxImage(zip.toBuffer(), assetId)) }
  const rels = 'word/_rels/document.xml.rels'
  for (const target of ['../secret.png', '/secret.png', 'https://example.invalid/image.png', 'media/../secret.png', 'media/%2e%2e/secret.png']) {
    await edit(zip => zip.updateFile(rels, Buffer.from(zip.readAsText(rels).replace(/Target="media\/[^"]+"/, `Target="${target}"`))))
  }
  await edit(zip => zip.updateFile(rels, Buffer.from(zip.readAsText(rels).replace('Target="media/', 'TargetMode="External" Target="media/'))))
  await edit(zip => { const xml = zip.readAsText(rels); const relationship = xml.match(/<Relationship [^>]+relationships\/image[^>]+\/>/)![0]; zip.updateFile(rels, Buffer.from(xml.replace('</Relationships>', `${relationship}</Relationships>`))) })
  await edit(zip => zip.updateFile('word/document.xml', Buffer.from(zip.readAsText('word/document.xml').replace(/r:embed="rId\d+"/, 'r:embed="rId999999"'))))
  await edit(zip => zip.updateFile('word/document.xml', Buffer.from('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///private">]>' + zip.readAsText('word/document.xml'))))
  await edit(zip => { const entry = zip.getEntries().find((entry: any) => entry.entryName.startsWith('word/media/') && !entry.isDirectory); zip.updateFile(entry.entryName, Buffer.from('<svg/>')) })
  await edit(zip => { const entry = zip.getEntries().find((entry: any) => entry.entryName.startsWith('word/media/') && !entry.isDirectory); zip.updateFile(entry.entryName, Buffer.alloc(REPORT_IMAGE_MAX_BYTES + 1)) })
  await assert.rejects(renderReportDocx(content, new Map([[assetId, Buffer.alloc(REPORT_IMAGE_MAX_BYTES + 1)]])), /report_image_unsupported/)
})
