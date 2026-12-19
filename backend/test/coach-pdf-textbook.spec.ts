import { strict as assert } from 'node:assert'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { degrees, PDFDocument, rgb } from 'pdf-lib'
import { DocumentParserService } from '../src/document-parser/document-parser.service'
import sharp = require('sharp')
import { countPdfPages, pdfPageMaterial, pdfTarget, readPdfQuestion } from '../src/student/coach-pdf'
import { pdfPracticeForFollowUp } from '../src/rag/conversation-context'
import { indexPdf, pdfScanStatus } from '../src/student/coach-pdf-index'

const url = '/student/coach-pdfs/' + 'a'.repeat(32)
const file = pdfTarget(url)

test('a PDF message can only specify a canonical owner key, a valid physical page and an ordered box', () => {
  assert.deepEqual(pdfTarget(url + '#page=2&box=8,10,5000,10000').box, [8, 10, 5000, 10000])
  for (const value of ['https://example.org/x.pdf', url + '/../other', url + '#page=-1', url + '#page=0',
    url + '#page=2&box=-1,2,3,4', url + '#page=2&box=0,2,5,10001', url + '#page=2&box=5,5,5,6',
    url + '#page=99#page=1', url + '#page=1&box=12,20,3,4', url + '?mac=1']) {
    assert.throws(() => pdfTarget(value), /请重新打开/)
  }
})

test('only the same authorized PDF scope and a contiguous saved exercise can ground a post-submission follow-up', () => {
  const file = url + '#page=2&box=50,50,8000,5000'
  const card = { id: 'sum', type: 'single_choice', stem: '3 + 4 = ?', options: [{ label: 'A', text: '6' }, { label: 'B', text: '7' }] }
  const answer = { questionId: card.id, questionType: card.type, questionMessageId: '2', answer: 'B' }
  const row = (id: number, role: string, content: string) => ({ id, role, content, sequence: id,
    sessionId: 7, contentType: null, attachments: null, agentState: null, sources: null })
  const request = { ...row(1, 'user', '试一题'), attachments: [{ type: 'pdf', url: file }] }
  const source = { ...row(2, 'assistant', '[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]'),
    sources: [{ knowledgeBaseId: 3 }] }
  const submit = (change = {}) => row(3, 'user', '[AI_COACH_ANSWER]' + JSON.stringify({ ...answer, ...change }) + '[/AI_COACH_ANSWER]')
  const feedback = row(4, 'assistant', '已作答')
  const allowed = new Set([3])
  const rows = [feedback, submit(), source, request]
  const scope = pdfPracticeForFollowUp(rows, file, allowed)!
  assert.ok(scope.includes(JSON.stringify({ stem: card.stem, options: card.options, studentAnswer: 'B' })))
  assert.doesNotMatch(scope, /AI_COACH_|knowledgeBaseId|questionMessageId/)
  for (const other of [url, file.replace('50,50', '51,50'), file.replace('page=2', 'page=3'), file.replace(/a{32}/, 'b'.repeat(32))]) {
    assert.equal(pdfPracticeForFollowUp(rows, other, allowed), undefined)
  }
  assert.equal(pdfPracticeForFollowUp(rows, file, new Set()), undefined)
  for (const invalid of [{ questionId: 'other' }, { questionMessageId: '9' }, { questionType: 'true_false' }, { answer: 'C' }]) {
    assert.equal(pdfPracticeForFollowUp([feedback, submit(invalid), source, request], file, allowed), undefined)
  }
  for (const bad of [rows.slice(1), [feedback, submit(), source], [feedback, row(3, 'user', '换一题'), source, request],
    [feedback, row(3, 'user', '[AI_COACH_ANSWER]{'), source, request], [feedback, submit(), { ...source, sessionId: 8 }, request],
    [{ ...feedback, contentType: 'process_failed' }, submit(), source, request],
    [feedback, submit(), source, { ...request, sequence: 0 }]]) {
    assert.equal(pdfPracticeForFollowUp(bad, file, allowed), undefined)
  }
})

test('current page grounds a numbered problem under the requested heading, a crop never adds full-page text', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'coach-pdf-page-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const doc = await PDFDocument.create()
  const page = doc.addPage([520, 700])
  const lines = ['Warm up', '(1) Wrong activity Fig 4.', 'Measuring strips', '(1) Measure the wire in Fig 9.',
    'Compare the two paths.', '(2) Private solution follows.']
  lines.forEach((line, i) => page.drawText(line, { x: 25, y: 630 - i * 31, size: 14 }))
  const rotated = doc.addPage([520, 700])
  rotated.setRotation(degrees(90))
  rotated.drawText('Inside', { x: 25, y: 630, size: 14 })
  rotated.drawText('Outside', { x: 250, y: 630, size: 14 })
  const filePath = join(dir, 'exercises.pdf')
  await writeFile(filePath, await doc.save())
  const pdf = { filePath, fileName: '练习', pages: 2 }
  const q = '“Measuring strips”第一个问题让我们做什么？'
  const { text } = await pdfPageMaterial(pdf, 1, undefined, q)
  assert.match(text, /Fig 9[\s\S]*Compare the two paths/)
  assert.doesNotMatch(text, /Fig 4|Private solution/)
  const ambiguous = await pdfPageMaterial(pdf, 1, undefined, '请讲第一个问题')
  assert.match(ambiguous.text, /多个相同题号.*框选/)
  const cropped = await pdfPageMaterial(pdf, 1, [0, 0, 9000, 1600], q)
  assert.match(cropped.text, /框内文字层[\s\S]*Warm up[\s\S]*Wrong activity/)
  assert.doesNotMatch(cropped.text, /同页文字层|Fig 9|Private solution/)
  const word = await pdfPageMaterial(pdf, 1, [850, 1250, 1720, 1540], q)
  assert.match(word.text, /\nWrong$/)
  assert.doesNotMatch(word.text, /Warm up|\(1\)|activity|Fig 4/)
  const turned = await pdfPageMaterial(pdf, 2, [8800, 300, 9400, 2000], q)
  assert.match(turned.text, /\nInside$/)
  assert.doesNotMatch(turned.text, /Outside/)
  const empty = await pdfPageMaterial(pdf, 1, [0, 8000, 10000, 10000], q)
  assert.doesNotMatch(empty.text, /文字层|Warm up|Private solution/)
})

test('a pale single-pixel trim line is blank, but a faint mark in the body or dark edge still needs recognition', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'coach-pdf-trim-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const doc = await PDFDocument.create()
  const light = rgb(.83, .91, .97)
  for (const kind of ['trim', 'body', 'dark', 'short', 'line']) {
    const page = doc.addPage([1200, 1800])
    page.drawRectangle({ x: kind === 'line' ? 520 : 1198, y: 0, width: 1, height: kind === 'short' ? 12 : 1400,
      color: kind === 'dark' ? rgb(0, 0, 0) : light })
    if (kind === 'body') page.drawRectangle({ x: 224, y: 317, width: 2, height: 1, color: rgb(.99, .99, .99) })
  }
  const path = join(dir, 'trim.pdf')
  await writeFile(path, await doc.save())
  const original = process.env.OCR_SERVICE_URL
  process.env.OCR_SERVICE_URL = 'http://127.0.0.1/empty-recognition'
  t.after(() => {
    if (original === undefined) delete process.env.OCR_SERVICE_URL
    else process.env.OCR_SERVICE_URL = original
  })
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    return Response.json({ success: true, pages: 1, text: '' })
  })
  const result = await new DocumentParserService({} as any, {} as any, {} as any, {} as any).parsePdf(path)
  assert.deepEqual(result.contents.map(p => p.metadata.pdfTextStatus), ['blank', 'unprocessed', 'unprocessed', 'unprocessed', 'unprocessed'])
  assert.deepEqual(result.pdfPageFailures?.map(p => p.pageNumber), [2, 3, 4, 5])
  assert.equal(calls, 4)
  const rows = await indexPdf({ filePath: path, pages: 5, fileName: 'trim' })
  assert.equal(rows[0].scanned, true)
  assert.equal(rows[0].text, '')
  assert.ok(rows.slice(1).every(row => !row.scanned))
})

test('late chapter, continuous follow-up, mixed pages, cropped pixels and incomplete scans', async t => {
  const root = await mkdtemp(join(tmpdir(), 'coach-pdf-search-'))
  const original = process.env.OCR_SERVICE_URL
  const count = 42
  const contents = Array.from({ length: count }, (_, i) => {
    const n = i + 1
    if (n === 1) return '目录 第一章 起点 第二章 填充 第三章 木条试验 第四章 另一单元'
    if (n === 2) return '第一章 干扰项。长度 220 米。'
    if (n === 3) return '第二章 图表'
    if (n === 33) return '第三章 木条试验。第一根长 5 厘米，第二根长 8 厘米。见下一页。'
    if (n === 34) return '接上页。第三根长 13 厘米。隐藏编号 WILLOW-831。扇叶转动示意见图 2-17。'
    if (n === 35) return '第二章 木条试验。印刷页眉误标但内容仍在同一章。'
    if (n === 36) return '第三章 木条试验。汇总标记 WILLOW-834。'
    if (n === 37) return '第四章 另一个单元。错误候选 FROST-100。'
    return '本页是用于翻页检索的无关练习。'.repeat(45)
  })
  let uploads = 0
  const service = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk)
    uploads++
    const bytes = Buffer.concat(chunks)
    assert.ok(bytes.includes(Buffer.from('%PDF-')) || bytes.includes(Buffer.from('PNG')))
    const image = bytes.includes(Buffer.from('filename="page.png"'))
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ success: true, pages: image ? 1 : count, source: 'test',
      text: image ? '--- 第 1 页 ---\n图注 CEDAR-399' : contents.map((text, i) => '--- 第 ' + (i + 1) + ' 页 ---\n' + text).join('\n\n') }))
  })
  t.after(async () => {
    service.close()
    if (original === undefined) delete process.env.OCR_SERVICE_URL
    else process.env.OCR_SERVICE_URL = original
    await rm(root, { recursive: true, force: true })
  })
  await new Promise<void>(resolve => service.listen(0, '127.0.0.1', resolve))
  const address = service.address()
  assert.ok(address && typeof address === 'object')
  process.env.OCR_SERVICE_URL = 'http://127.0.0.1:' + address.port + '/ocr'
  async function book(name: string, kind: 'scan' | 'mixed' | 'text') {
    const doc = await PDFDocument.create()
    const picture = await doc.embedPng(await sharp({ create: { width: 180, height: 120, channels: 3, background: '#2266be' } }).png().toBuffer())
    for (let i = 1; i <= count; i++) {
      const page = doc.addPage([400, 600])
      if (kind === 'scan' || (kind === 'mixed' && i === 34)) page.drawImage(picture, { x: 0, y: 300, width: 400, height: 300 })
      if (kind !== 'scan') page.drawText(i === 33 ? 'Chapter 3: Measurements. First piece 5 and second piece 8.' :
        i === 34 ? 'The third piece continues here.' : i === 35 ? 'Chapter 4: Other topics.' :
        'Irrelevant exercises on paper. '.repeat(24), { x: 4, y: 280, size: 8, maxWidth: 360, lineHeight: 10 })
    }
    const filePath = join(root, name + '.pdf')
    await writeFile(filePath, await doc.save())
    return { fileName: name, filePath, pages: await countPdfPages(filePath) }
  }
  const scan = await book('scan', 'scan')
  const noVision = async () => assert.fail('No per-page vision is needed for the searchable chapter')
  const chapter = await readPdfQuestion(scan, file, '不开原页，第三章讲了什么？', noVision)
  assert.match(chapter, /第 33 页\n第三章/)
  assert.match(chapter, /第 34 页\n接上页/)
  assert.match(chapter, /第 35 页[\s\S]+WILLOW-834/)
  // The excerpt budget ends well before the next chapter. Do not tell the model
  // that the last excerpt marks the end of a chapter, even with a corrupt running header.
  const longChapter = await readPdfQuestion(scan, file, '第二章标题是什么？请标明页码。', noVision)
  assert.match(longChapter, /第 2 章首个标题在 PDF 第 3 页，下一章标题在第 33 页/)
  assert.match(longChapter, /按标题推定本章为第 3–32 页/)
  assert.doesNotMatch(longChapter, /第 32 页\n|木条试验/)
  assert.match(chapter, /按标题推定本章为第 33–36 页/)
  const lastChapter = await readPdfQuestion(scan, file, '第四章讲什么？', noVision)
  assert.match(lastChapter, /第 4 章首个标题在 PDF 第 37 页，无法确定章末/)
  assert.doesNotMatch(lastChapter, /推定本章|37–42/)
  assert.doesNotMatch(await readPdfQuestion(scan, file, '第二章讲什么？', noVision), /木条试验/)
  assert.doesNotMatch(chapter, /FROST|220 米|目录/)
  assert.equal(uploads, 1)
  const where = await readPdfQuestion(scan, file, '请查第三章的木条试验。实验编号是多少，信息在 PDF 哪两页？', noVision)
  assert.match(where, /第 33 页[\s\S]+第 34 页[\s\S]+WILLOW-831/)
  assert.doesNotMatch(where, /第 2 页|220 米/)
  const locate = await readPdfQuestion(scan, file, '第三章的扇叶转动出现在 PDF 哪一页？', noVision)
  assert.match(locate, /“扇叶转动”在 PDF 第 34 页/)
  // A reply to the previous question may name a shape before a new page lookup.
  const afterAnswer = await readPdfQuestion(scan, file, '我懂了，三根木条要围成封闭的图形。第三章哪一页提到扇叶转动？只告诉我页码。', async () => {
    assert.fail('The page lookup incorrectly transcribed images for the preceding statement')
  })
  assert.match(afterAnswer, /“扇叶转动”在 PDF 第 34 页/)
  assert.doesNotMatch(locate, /在 PDF 第 17 页/)
  assert.doesNotMatch(chapter, /关键词位置/)
  const follow = await readPdfQuestion(scan, file, '它们加起来呢？', noVision, undefined, ['第3章的木条', '第一章呢'])
  assert.match(follow, /WILLOW-831/)
  assert.doesNotMatch(follow, /220 米/)
  await assert.rejects(readPdfQuestion(scan, file, '第三章', noVision, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(uploads, 1)
  await assert.rejects(readPdfQuestion(scan, file, '第十一章', noVision), /未能定位/)
  const mixed = await book('mixed', 'mixed')
  const both = await readPdfQuestion(mixed, file, '第3章举了什么例子？', noVision)
  assert.match(both, /First piece 5/)
  assert.match(both, /第三|third piece/)
  assert.match(both, /CEDAR-399/)
  assert.equal(uploads, 2)
  const text = await readPdfQuestion(await book('text', 'text'), file, '第三章讲什么', noVision)
  assert.match(text, /Chapter 3/)
  assert.doesNotMatch(text, /Other topics/)
  const calls: number[] = []
  const vision = async (images: Array<{ data: Buffer }>) => {
    const info = await sharp(images[0].data).metadata()
    calls.push(info.width!)
    return 'visual-' + calls.length
  }
  const range = await readPdfQuestion(scan, file, '第33至34页有何联系', vision)
  assert.match(range, /第 33 页原页识别内容：\nvisual-1/)
  assert.match(range, /第 34 页原页识别内容：\nvisual-2/)
  const continued = await readPdfQuestion(scan, file, '继续', noVision, undefined, ['PDF 第 34 页', '第一章'])
  assert.match(continued, /第 34 页原页识别内容：\nvisual-2/)
  assert.doesNotMatch(continued, /visual-1|220 米/)
  const selection = pdfTarget(url + '#page=34&box=0,0,5000,5000')
  const crop = await readPdfQuestion(scan, selection, '这个图是什么意思？', vision)
  assert.match(crop, /第 34 页框选区域/)
  assert.deepEqual(calls, [1200, 1200, 600])
  await assert.rejects(readPdfQuestion(scan, pdfTarget(url + '#page=43'), '这一页呢？', vision), /页码超出/)
  delete process.env.OCR_SERVICE_URL
  const noService = await book('no-service', 'scan')
  await assert.rejects(readPdfQuestion(noService, file, '第三章？', noVision), /第 1–42 页的图文识别不完整/)
  assert.equal(pdfScanStatus(noService).incompletePages, '1–42')
  assert.match(await readPdfQuestion(noService, selection, '这段呢？', vision), /visual-4/)
  const diagram = await readPdfQuestion(mixed, file, '请看图中的标注。第三章对应哪一页？', vision)
  assert.match(diagram, /原页图像识别：visual-5/)
  assert.ok(calls.length > 4)
  const combined = await readPdfQuestion(mixed, file, '我记得了。第三章哪一页的图中有标注？', noVision)
  assert.match(combined, /原页图像识别：visual-/)
})
