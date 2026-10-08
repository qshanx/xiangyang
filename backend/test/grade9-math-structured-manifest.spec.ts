import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readGrade9MathStructureDrafts, grade9MathSourceBody, bindGrade9MathStructureDraft, structureDraftHash, type Grade9MathStructureDraft } from '../src/knowledge-admin/grade9-math-structured-manifest'
import { TextbookKnowledgeReviewService } from '../src/courses-admin/textbook-knowledge-review.service'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'

const hash = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
const source = { sha256: hash, grade: 9, subject: 'math', volume: 'upper', pageCount: 157 }
const outline = [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '合成测试', pageStart: 1, pageEnd: 157,
  sections: Array.from({ length: 30 }, (_, index) => ({ sectionNo: String(index + 1), sectionCode: `1-${index + 1}`, sectionTitle: `合成小节${index + 1}`, pageNumber: index + 1 })) }]
const drafts: Grade9MathStructureDraft[] = outline[0].sections.map(section => ({
  schemaVersion: 1, batchId: 'synthetic-structured-math', sectionCode: section.sectionCode, title: section.sectionTitle, status: 'pending_human_review',
  blocks: [{ key: `${section.sectionCode}:block:definition`, role: 'explanation', column: '定义', pageNumber: section.pageNumber,
    text: '合成测试定义：直角三角形中，两个锐角互余。', sourceText: '合成测试原文', state: 'needs_review', figureKeys: [] }],
  knowledgePoints: [{ key: `${section.sectionCode}:kp:definition`, name: '合成定义', blockKeys: [`${section.sectionCode}:block:definition`], state: 'pending' }], figures: [], questions: [], issues: [],
}))

test('structured manifest is source-locked, complete, pending and cannot supply server version refs', () => {
  assert.equal(readGrade9MathStructureDrafts(drafts, source, outline).length, 30)
  for (const changed of [drafts.slice(1), [{ ...drafts[0], source: { bindingDocumentVersionRef: 'forged' } }, ...drafts.slice(1)], [{ ...drafts[0], title: '错书' }, ...drafts.slice(1)]]) {
    assert.throws(() => readGrade9MathStructureDrafts(changed, source, outline))
  }
  assert.throws(() => readGrade9MathStructureDrafts(drafts, { ...source, sha256: 'a'.repeat(64) }, outline))
  const wrongPage = structuredClone(drafts)
  wrongPage[0].blocks[0].pageNumber = 155
  assert.throws(() => readGrade9MathStructureDrafts(wrongPage, source, outline))
  const locatorOnly = structuredClone(drafts)
  locatorOnly[0].blocks[0].text = locatorOnly[0].title
  assert.throws(() => readGrade9MathStructureDrafts(locatorOnly, source, outline))
  const scoring = structuredClone(drafts)
  scoring[0].questions = [{ key: 'q', originalNumber: '1', column: '练习', blockKeys: [drafts[0].blocks[0].key], knowledgePointKeys: [], relationState: 'needs_review', answerState: 'missing', scoreable: true as never }]
  assert.throws(() => readGrade9MathStructureDrafts(scoring, source, outline))
})

test('pending math requires all structured sections and cannot downgrade to a page-only manifest', () => {
  const service = new VerifiedTextbookImportService({} as never)
  const manifest = { schemaVersion: 1, source, review: { status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] },
    pages: Array.from({ length: 157 }, (_, index) => ({ pageNumber: index + 1, text: 'Synthetic original comparison page.' })),
    outline: outline.map(item => ({ ...item, confidence: 'high' })), structureSections: drafts }
  assert.equal((service as any).normalizeManifest(manifest, 'teacher_reviewable').structureSections.length, 30)
  assert.throws(() => (service as any).normalizeManifest({ ...manifest, structureSections: undefined }, 'teacher_reviewable'), /必须提供完整结构正文/)
})

test('formatted section or point titles and source anchors cannot masquerade as supported body', () => {
  for (const text of ['1-1 合成小节1', '1-1合成小节1', '## **1-1 合成小节1**', '- `合成小节1`', '第一节 合成小节1', '１－１ 合成小节１', '### 合成定义', '### 定义',
    '（1）合成小节1', '## [合成小节1](https://example.test/source)', '## 合成小节1\n### 合成定义\n原书物理页：1',
    '合成小节1\n===', '合成小节1\n---', '## 合成小节1\n\n---', '## 任意标题', '合成小节1\n\n合成定义',
    '![合成定义](https://example.test/figure.png)', '```markdown\n合成小节1\n===\n```',
    '## 1-1 合成小节1\n\nPDF 第 9 页', '## 合成小节1\n\n原书 PDF 页：9',
    '## 合成小节1\n\n原书页码：PDF 第9–11页\n来源版本：document-version:519:3',
    '## 合成小节1\n\n[对照教材原书 ↗](https://example.test/source)', '## 合成小节1\n\n版本：document-version:519:3',
    '## 合成小节1\n\n【PDF 第9页】', '## 合成小节1\n\n原书页码：待确认', '## 合成小节1\n\n候选状态：待人工复核', '教材小节：合成小节1', '对应栏目：合成定义', '来源文件：原书.pdf', '来源：https://example.test/book.pdf', 'SHA256：' + 'a'.repeat(64), '## 合成小节1\n\n第9页',
    '一、合成小节1', '壹、合成小节1', '（一）合成小节1', '①合成小节1', '㊀合成小节1', 'Ⅰ. 合成小节1', 'Ⅱ、合成小节1', '(IV) 合成小节1',
    '（合成小节1）', '(合成小节1)', '（定义）', '（一、合成小节1）', '【合成小节1】', '〔合成小节1〕', '［合成小节1］', '【一、合成小节1】', '【①合成小节1】',
    '<!-- textbook-source-anchor -->\n教材正文已接入 AI 教练；知识点细化待教师复核。\n原书物理页：1']) {
    const changed = structuredClone(drafts)
    changed[0].blocks[0].text = text
    changed[0].blocks[0].sourceText = text
    assert.throws(() => readGrade9MathStructureDrafts(changed, source, outline), /结构正文/, text)
    const metadata = { textbookStructureDraft: changed[0], structureDraftHash: structureDraftHash(changed[0]) }
    assert.equal(grade9MathSourceBody(metadata), null, text)
    assert.equal(bindGrade9MathStructureDraft(changed[0], { pdfHash: hash, pdfDocumentId: 519, manifestHash: 'b'.repeat(64), sourceMode: 'registered_pdf',
      contentDocumentVersionRef: 'actual', bindingDocumentVersionRef: 'actual', bindingSectionVersionRef: 'section' }, { documentVersionRef: 'actual', sectionVersionRef: 'section' }), null)
  }
  const partlyEmpty = structuredClone(drafts)
  partlyEmpty[0].blocks.push({ ...partlyEmpty[0].blocks[0], key: '1-1:block:title', text: '## 未展开概念' })
  partlyEmpty[0].knowledgePoints.push({ key: '1-1:kp:title', name: '未展开概念', blockKeys: ['1-1:block:title'], state: 'pending' })
  assert.throws(() => readGrade9MathStructureDrafts(partlyEmpty, source, outline), /结构正文/)
})

test('short definitions and formulas remain valid supported body', () => {
  for (const text of ['y=k/x', '0.5', '1.2', '0.5x', '二', 'IV', '三角形内角和为180°。', '图2-22中，直角三角形的两锐角互余。', '合成小节1\n===\n\n三角形内角和为180°。', '```math\ny=k/x\n```', 'PDF 第9页中，直角三角形的两锐角互余。', '一、合成小节1：三角形内角和为180°。', '来源：PDF 第9页，三角形内角和为180°。', '原书页码：第9页。一般地，形如 y=k/x（k≠0）的函数叫做反比例函数。', '来源：三角形内角和为180°。', '教材小节：y=k/x（k≠0）', '对应栏目：三角形内角和为180°。', '来源：PDF 第10页，x≠0。', 'PDF 第10页：x=1。', '原书第10页，X=1。', '来源：PDF 第10页，x²。', 'PDF第10页：1+2=3。', 'PDF第10页，IV。', '来源：PDF第10页，1/2。', 'PDF第10页：0.5。']) {
    const changed = structuredClone(drafts)
    changed[0].blocks[0].text = text
    assert.equal(readGrade9MathStructureDrafts(changed, source, outline).length, 30)
    assert.equal(grade9MathSourceBody({ textbookStructureDraft: changed[0], structureDraftHash: structureDraftHash(changed[0]) }), `### 定义\n\n${text}`)
    assert.ok(bindGrade9MathStructureDraft(changed[0], { pdfHash: hash, pdfDocumentId: 519, manifestHash: 'b'.repeat(64), sourceMode: 'registered_pdf', contentDocumentVersionRef: 'actual', bindingDocumentVersionRef: 'actual', bindingSectionVersionRef: 'section' }, { documentVersionRef: 'actual', sectionVersionRef: 'section' }))
  }
})

test('provenance page lists with repeated labels are never knowledge point body', () => {
  for (const note of ['PDF 第9页、第10页', 'PDF 第9页；PDF 第10页', '原书 第9页和第10页', 'PDF第9页|第10页', '【PDF第9页/第10页】',
    'PDF 第9至第11页', '第九页、第十页', '原书物理页：第9页，第10页', 'PDF 第9页与第10页', '来源 9-11', 'PDF第IX页、第X页']) {
    const changed = structuredClone(drafts)
    changed[0].blocks[0].text = `## 1-1 合成小节1\n\n${note}`
    changed[0].blocks[0].sourceText = changed[0].blocks[0].text
    assert.throws(() => readGrade9MathStructureDrafts(changed, source, outline), /结构正文/, note)
    assert.equal(grade9MathSourceBody({ textbookStructureDraft: changed[0], structureDraftHash: structureDraftHash(changed[0]) }), null, note)
  }
  const changed = structuredClone(drafts)
  changed[0].blocks[0].text = 'PDF 第9页与第10页说明：直角三角形的两锐角互余。'
  assert.equal(readGrade9MathStructureDrafts(changed, source, outline).length, 30)
})

test('actual alphanumeric review, practice and total-review codes cannot turn titles into body', () => {
  for (const [code, role] of [['1-review', 'review'], ['2-project', 'activity'], ['5-total-review', 'review']] as const) {
    const changedOutline = structuredClone(outline)
    changedOutline[0].sections[0].sectionCode = code
    for (const text of [`${code} 合成小节1`, `## **${code}:合成小节1**`, `- \`${code}\` 合成小节1`, `[${code} 合成小节1](https://example.test/source)`, `${code}合成小节1\n### 合成定义`]) {
      const changed = structuredClone(drafts)
      const draft = changed[0]
      draft.sectionCode = code
      draft.blocks[0] = { ...draft.blocks[0], key: `${code}:block:definition`, role, text, sourceText: text }
      draft.knowledgePoints[0] = { ...draft.knowledgePoints[0], key: `${code}:kp:definition`, blockKeys: [draft.blocks[0].key] }
      assert.throws(() => readGrade9MathStructureDrafts(changed, source, changedOutline), /结构正文/, text)
      assert.equal(grade9MathSourceBody({ textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft) }), null, text)
      draft.blocks[0].text = `${code} 合成小节1：回顾定义，直角三角形的两个锐角互余。`
      assert.equal(readGrade9MathStructureDrafts(changed, source, changedOutline).length, 30)
    }
  }
})

test('original OCR stays in immutable contents but only canonical semantic blocks supply RAG', () => {
  const service = new VerifiedTextbookImportService({} as never)
  const contents = (service as any).structuredContents({ source, outline, structureSections: drafts }, [{ type: 'PAGE', pageNumber: 1, content: 'raw OCR 993', metadata: {} }], 'b'.repeat(64))
  assert.equal(contents[0].metadata.sourceOnly, true)
  assert.equal(contents.length, 31)
  assert.deepEqual(contents[1].metadata.knowledgePointKeys, [drafts[0].knowledgePoints[0].key])
  assert.equal(contents[1].metadata.textbookBlockKey, drafts[0].blocks[0].key)
  assert.equal(grade9MathSourceBody(contents[1].metadata), `### 定义\n\n${drafts[0].blocks[0].text}`)
  contents[1].metadata.textbookStructureDraft = { ...drafts[0], title: 'tampered' }
  assert.equal(grade9MathSourceBody(contents[1].metadata), null)
})

test('JSONB key order does not hide the stored body, while textbook array order remains significant', () => {
  const reorder = (value: any): any => Array.isArray(value) ? value.map(reorder)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reorder(item)])) : value
  const draft = drafts[0]
  const roundTrip = reorder(draft)
  assert.notEqual(JSON.stringify(roundTrip), JSON.stringify(draft))
  assert.equal(structureDraftHash(roundTrip), structureDraftHash(draft))
  assert.equal(grade9MathSourceBody({ textbookStructureDraft: roundTrip, structureDraftHash: structureDraftHash(draft) }), `### 定义\n\n${draft.blocks[0].text}`)
  const ordered = { ...draft, blocks: [draft.blocks[0], { ...draft.blocks[0], key: '1-1:block:second', text: '第二段' }] }
  assert.notEqual(structureDraftHash(ordered), structureDraftHash({ ...ordered, blocks: [...ordered.blocks].reverse() }))
})

test('teacher structure is read from the active version and receives server-owned PDF and section refs', async () => {
  const draft = drafts[0]
  let read: any
  const tx = { documentVersionContent: { findFirst: async (input: any) => {
    read = input
    return { metadata: { textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft), structureManifestHash: 'b'.repeat(64) } }
  } } }
  const binding = { documentVersionId: 10, outlineVersion: { chapterNo: 1 }, sectionVersion: { sectionNo: '1', sectionTitle: draft.title, sectionRef: 'section:actual' },
    documentVersion: { versionRef: 'version:actual', sourceFileHash: hash, document: { id: 519, knowledgeBaseId: 70 } } }
  const service = new TextbookKnowledgeReviewService({} as never, {} as never)
  const structure = await (service as any).readVersionStructure(tx, binding)
  assert.equal(read.where.documentVersionId, 10)
  assert.deepEqual(structure.source, { pdfHash: hash, pdfDocumentId: 519, manifestHash: 'b'.repeat(64), sourceMode: 'registered_pdf',
    contentDocumentVersionRef: 'version:actual', bindingDocumentVersionRef: 'version:actual', bindingSectionVersionRef: 'section:actual' })
  assert.equal(structure.status, 'pending_human_review')
  assert.equal(await (service as any).readVersionStructure(tx, { ...binding, sectionVersion: { ...binding.sectionVersion, sectionTitle: 'other section' } }), null)
  assert.equal(bindGrade9MathStructureDraft(draft, structure.source, { documentVersionRef: 'stale', sectionVersionRef: 'section:actual' }), null)
})
