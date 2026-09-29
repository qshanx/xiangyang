import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { fixture } from './learning-report-fixture'
import { renderReportDocx } from '../src/learning-core/learning-report/adapters/report-docx-writer'
import { validateReportArtifact } from '../src/learning-core/learning-report/adapters/report-artifact-validator'
const Zip = require('adm-zip')

test('artifact validator accepts supported content and rejects changed text, math and hidden text', async () => {
  const content = fixture(), assets = new Map<string, Buffer>()
  const bytes = await renderReportDocx(content, assets)
  assert.match((await validateReportArtifact(content, assets, bytes)).docxHash, /^[a-f0-9]{64}$/)
  for (const mutate of [
    (xml: string) => xml.replace('已阅读讲解', '已独立掌握'),
    (xml: string) => xml.replace('<m:t>2</m:t>', '<m:t>3</m:t>'),
    (xml: string) => xml.replace('<w:r>', '<w:r><w:rPr><w:vanish/></w:rPr>'),
    (xml: string) => xml.replace('</w:body>', '<w:p><w:r><w:t>新增建议</w:t></w:r></w:p></w:body>'),
  ]) {
    const zip = new Zip(bytes); zip.updateFile('word/document.xml', Buffer.from(mutate(zip.readAsText('word/document.xml'))))
    await assert.rejects(validateReportArtifact(content, assets, zip.toBuffer()))
  }
  const external = new Zip(bytes)
  external.updateFile('word/_rels/document.xml.rels', Buffer.from(external.readAsText('word/_rels/document.xml.rels').replace('</Relationships>', '<Relationship Id="evil" Type="image" Target="https://example.invalid/x" TargetMode="External"/></Relationships>')))
  await assert.rejects(validateReportArtifact(content, assets, external.toBuffer()))
  const unknown = new Zip(bytes); unknown.addFile('word/vbaProject.bin', Buffer.from('macro'))
  await assert.rejects(validateReportArtifact(content, assets, unknown.toBuffer()))
})


test('different bounded layouts keep frozen content; layout cannot add text or repeat blocks', async () => {
  const content = fixture(), assets = new Map<string, Buffer>()
  const layout = { bodyFontPt: 12, tableWidthTwips: 8000, marginTwips: 1400, pageBreakBefore: ['plan/plan1/0'] }
  const one = await renderReportDocx(content, assets), two = await renderReportDocx(content, assets, layout)
  const original = await validateReportArtifact(content, assets, one)
  const changed = await validateReportArtifact(content, assets, two, layout)
  assert.notEqual(original.docxHash, changed.docxHash)
  await assert.rejects(validateReportArtifact(content, assets, two))
  for (const invalid of [{ bodyFontPt: 0 }, { text: 'new text' }, { pageBreakBefore: ['missing'] }, { pageBreakBefore: ['plan/plan1/0', 'plan/plan1/0'] }])
    await assert.rejects(renderReportDocx(content, assets, invalid), /report_layout_invalid/)
})

test('omitted table width fits selected margins; an explicit overflowing width is rejected', async () => {
  const content = fixture(), assets = new Map<string, Buffer>()
  const bytes = await renderReportDocx(content, assets, { marginTwips: 1800 })
  await validateReportArtifact(content, assets, bytes, { marginTwips: 1800 })
  await assert.rejects(renderReportDocx(content, assets, { marginTwips: 1800, tableWidthTwips: 9360 }))
})
