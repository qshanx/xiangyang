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
  assert.ok(xml.indexOf('变式训练') < xml.indexOf('巩固计划'))
  for (const pattern of [/w:pageBreakBefore/, /m:f>/, /m:sSup>/, /m:oMath>/, /w:tbl>/, /w:tblHeader/]) assert.match(xml, pattern)
  assert.match(zip.readAsText('word/_rels/document.xml.rels'), /relationships\/image/)
  assert.ok(zip.getEntries().some((e: any) => e.entryName.startsWith('word/media/') && e.getData().equals(png)))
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
