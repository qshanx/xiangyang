import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

type Args = { ocr?: string; chunks?: string; outline?: string; golden?: string; metadata?: string; review?: string; corrections?: string; output?: string }
type VisionCorrection = { pageNumber: number; appendText?: string; replaceText?: string }
type Page = { pageNumber: number; text: string; title?: string; pageType?: 'blank' | 'body'; sectionPath?: string[] }
type Section = { sectionNo: string; sectionTitle: string; pageNumber?: number; sectionCode?: string }
type Outline = { chapterNo: number; chapterLabel: string; chapterTitle: string; pageStart: number; pageEnd: number; confidence: 'high' | 'medium' | 'low'; sourceText?: string; sections: Section[] }
type Metadata = { grade: 3 | 7 | 8 | 9; subject: 'math' | 'english'; volume: 'upper' | 'lower' | 'all-in-one'; edition: string }

function args(): Args {
  const result: Args = {}
  for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index]
    const value = process.argv[index + 1]
    if (!key?.startsWith('--') || !value) throw new Error('用法: --ocr <ocr.json> --metadata <metadata.json> --output <manifest.json> [--outline <outline.json> | --golden <golden.json> | --chunks <chunks.jsonl>] [--review <review.json>] [--corrections <corrections.json>]')
    const normalized = key.slice(2) as keyof Args
    if (!['ocr', 'chunks', 'outline', 'golden', 'metadata', 'review', 'corrections', 'output'].includes(normalized)) throw new Error(`不支持的参数: ${key}`)
    result[normalized] = value
  }
  if (!result.ocr || !result.metadata || !result.output || (!result.chunks && !result.outline && !result.golden)) throw new Error('缺少 --ocr、--metadata、--outline/--golden/--chunks 或 --output')
  return result
}

function chapterNo(label: string, index: number) {
  const arabic = label.match(/\d+/)?.[0]
  if (arabic) return Number(arabic)
  const chinese = label.match(/第([一二三四五六七八九十])章/)?.[1]
  const values: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
  return chinese ? values[chinese] : 1000 + index + 1
}

function goldenOutline(value: unknown, sourceSha256: string, pageCount: number) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('金标准目录报告必须为 JSON object')
  const results = (value as { results?: unknown }).results
  if (!Array.isArray(results)) throw new Error('金标准目录报告缺少 results')
  const matches = results.filter((result: any) => result?.fileHash === sourceSha256)
  if (matches.length !== 1 || matches[0].status !== 'GOLDEN_READY' || matches[0].totalPages !== pageCount || !Array.isArray(matches[0].outline)) {
    throw new Error('金标准目录与原文件哈希、页数不唯一匹配，或尚未就绪')
  }
  return matches[0].outline.map((item: any, index: number) => {
    const chapterLabel = String(item?.chapterLabel || '').trim()
    const chapterTitle = String(item?.chapterTitle || '').trim() || chapterLabel
    const pageStart = item?.pageStart
    const sections = Array.isArray(item?.sections) && item.sections.length > 0
      ? item.sections
      : [{ sectionNo: '内容', sectionTitle: chapterTitle, pageNumber: pageStart }]
    return { ...item, chapterNo: chapterNo(chapterLabel, index), chapterLabel, chapterTitle, sections, confidence: 'high', sourceText: '已审核金标准目录 + 本地页级复核' }
  })
}

function pagesFromOcr(text: string, expectedPages: number): Page[] {
  const marker = /^--- 第 (\d+) 页 ---(?:\n|$)/gm
  const matches = [...text.matchAll(marker)]
  if (matches.length !== expectedPages) throw new Error(`OCR 页标记数量错误: 期望 ${expectedPages}，实际 ${matches.length}`)
  return matches.map((match, index) => {
    const pageNumber = Number(match[1])
    if (pageNumber !== index + 1) throw new Error('OCR 页标记必须按物理页 1…N 连续')
    const start = match.index! + match[0].length
    const end = matches[index + 1]?.index ?? text.length
    return { pageNumber, text: text.slice(start, end).trim() }
  })
}

function normalizeMetadata(value: unknown): Metadata {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('教材元数据必须为 JSON object')
  const source = value as Partial<Metadata>
  const grade9AllInOneEnglish = source.grade === 9 && source.subject === 'english' && source.volume === 'all-in-one'
  const establishedScope = [3, 7, 8].includes(source.grade || 0) && ['math', 'english'].includes(source.subject || '') && ['upper', 'lower'].includes(source.volume || '')
  if ((!establishedScope && !grade9AllInOneEnglish) || typeof source.edition !== 'string' || !source.edition.trim()) {
    throw new Error('教材元数据必须包含 grade、subject、volume 和 edition')
  }
  if (source.grade === 3 && source.subject !== 'math') throw new Error('本次三年级教材仅支持数学')
  return { grade: source.grade as 3 | 7 | 8 | 9, subject: source.subject as 'math' | 'english', volume: source.volume as 'upper' | 'lower' | 'all-in-one', edition: source.edition.trim() }
}

function normalizeReview(value: unknown, pageCount: number) {
  const fallback = { status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] as number[] }
  if (value === undefined) return fallback
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('复核记录必须为 JSON object')
  const review = value as { status?: unknown; checkedPageNumbers?: unknown; failedPageNumbers?: unknown; notes?: unknown }
  if (review.status !== 'pending' && review.status !== 'approved') throw new Error('复核状态只能是 pending 或 approved')
  const numbers = (input: unknown, field: string) => {
    if (!Array.isArray(input) || input.some(item => !Number.isSafeInteger(item) || item < 1 || item > pageCount)) throw new Error(`${field} 必须是范围内的页码数组`)
    if (new Set(input).size !== input.length) throw new Error(`${field} 不可重复`)
    return input as number[]
  }
  const checkedPageNumbers = numbers(review.checkedPageNumbers ?? [], 'checkedPageNumbers')
  const failedPageNumbers = numbers(review.failedPageNumbers ?? [], 'failedPageNumbers')
  if (review.status === 'approved' && (failedPageNumbers.length || checkedPageNumbers.length !== pageCount)) throw new Error('批准导入前必须完成全部物理页复核且无失败页')
  if (review.notes !== undefined && typeof review.notes !== 'string') throw new Error('notes 必须是字符串')
  return { status: review.status, checkedPageNumbers, failedPageNumbers, ...(typeof review.notes === 'string' ? { notes: review.notes } : {}) }
}

function normalizeCorrections(value: unknown, sourceSha256: string, pageCount: number): VisionCorrection[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('视觉复核更正必须为 JSON object')
  const corrections = value as { schemaVersion?: unknown; sourceSha256?: unknown; pages?: unknown }
  if (corrections.schemaVersion !== 1 || corrections.sourceSha256 !== sourceSha256 || !Array.isArray(corrections.pages)) throw new Error('视觉复核更正缺少 schemaVersion=1、匹配的 sourceSha256 或 pages')
  const normalized = corrections.pages.map((page): VisionCorrection => {
    if (!page || typeof page !== 'object' || Array.isArray(page)) throw new Error('视觉复核更正页面字段不合法')
    const value = page as Partial<VisionCorrection>
    const appendText = typeof value.appendText === 'string' ? value.appendText.trim() : undefined
    const replaceText = typeof value.replaceText === 'string' ? value.replaceText.trim() : undefined
    if (!Number.isSafeInteger(value.pageNumber) || value.pageNumber! < 1 || value.pageNumber! > pageCount
      || Boolean(appendText) === Boolean(replaceText)
      || (appendText?.length || replaceText?.length || 0) > 20_000) {
      throw new Error('视觉复核更正必须有页码，并且只能提供非空 appendText 或 replaceText')
    }
    return { pageNumber: value.pageNumber!, ...(appendText ? { appendText } : { replaceText: replaceText! }) }
  })
  if (new Set(normalized.map(page => page.pageNumber)).size !== normalized.length) throw new Error('同一物理页只能有一条视觉复核更正')
  return normalized
}

function normalizeOutline(value: unknown, pageCount: number): Outline[] {
  const raw = Array.isArray(value) ? value : value && typeof value === 'object' && !Array.isArray(value) ? (value as any).outline : undefined
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('已审核教材目录不能为空')
  let previousEnd = 0
  const seen = new Set<number>()
  return raw.map((entry: unknown, index: number) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('教材目录条目不合法')
    const item = entry as Partial<Outline>
    if (!Number.isSafeInteger(item.chapterNo) || item.chapterNo! < 1 || seen.has(item.chapterNo!) || typeof item.chapterLabel !== 'string' || !item.chapterLabel.trim() || typeof item.chapterTitle !== 'string' || !item.chapterTitle.trim() || !Number.isSafeInteger(item.pageStart) || !Number.isSafeInteger(item.pageEnd) || item.pageStart! < 1 || item.pageEnd! < item.pageStart! || item.pageEnd! > pageCount || item.pageStart! <= previousEnd || !['high', 'medium', 'low'].includes(item.confidence || '') || !Array.isArray(item.sections) || item.sections.length === 0) throw new Error(`教材目录第 ${index + 1} 项不合法`)
    seen.add(item.chapterNo!)
    previousEnd = item.pageEnd!
    const sectionNos = new Set<string>()
    const sections = item.sections.map((section: unknown) => {
      if (!section || typeof section !== 'object' || Array.isArray(section)) throw new Error('教材小节不合法')
      const value = section as Partial<Section>
      if (typeof value.sectionNo !== 'string' || !value.sectionNo.trim() || sectionNos.has(value.sectionNo) || typeof value.sectionTitle !== 'string' || !value.sectionTitle.trim() || (value.pageNumber !== undefined && (!Number.isSafeInteger(value.pageNumber) || value.pageNumber < item.pageStart! || value.pageNumber > item.pageEnd!))) throw new Error('教材小节页码或名称不合法')
      sectionNos.add(value.sectionNo)
      return { sectionNo: value.sectionNo.trim(), sectionTitle: value.sectionTitle.trim(), ...(value.pageNumber === undefined ? {} : { pageNumber: value.pageNumber }), ...(typeof value.sectionCode === 'string' && value.sectionCode.trim() ? { sectionCode: value.sectionCode.trim() } : {}) }
    })
    return { chapterNo: item.chapterNo!, chapterLabel: item.chapterLabel.trim(), chapterTitle: item.chapterTitle.trim(), pageStart: item.pageStart!, pageEnd: item.pageEnd!, confidence: item.confidence!, sections, ...(typeof item.sourceText === 'string' && item.sourceText.trim() ? { sourceText: item.sourceText.trim() } : {}) }
  })
}

function pathsFromOutline(outline: Outline[], pageCount: number) {
  const paths = new Map<number, string[]>()
  for (const chapter of outline) {
    const chapterPath = [chapter.chapterLabel, chapter.chapterTitle].filter(Boolean)
    const ordered = [...chapter.sections].sort((left, right) => (left.pageNumber || chapter.pageStart) - (right.pageNumber || chapter.pageStart))
    for (let page = chapter.pageStart; page <= chapter.pageEnd; page += 1) {
      const active = ordered.filter(section => (section.pageNumber || chapter.pageStart) <= page).at(-1)
      paths.set(page, active ? [...chapterPath, `${active.sectionNo} ${active.sectionTitle}`] : chapterPath)
    }
  }
  for (let page = 1; page <= pageCount; page += 1) if (!paths.has(page)) paths.set(page, ['教材前置或附录页'])
  return paths
}

async function pathsFromChunks(path: string, sha256: string) {
  const sections = new Map<number, string[]>()
  for (const line of (await readFile(resolve(path), 'utf8')).split('\n')) {
    if (!line.trim()) continue
    const chunk = JSON.parse(line) as { source?: { sha256?: string; pageStart?: number; pageEnd?: number }; sectionPath?: unknown }
    const source = chunk.source
    if (!source || source.sha256 !== sha256 || typeof chunk.sectionPath !== 'string') continue
    for (let page = source.pageStart || 0; page <= (source.pageEnd || 0); page += 1) if (!sections.has(page)) sections.set(page, chunk.sectionPath.split(' / ').map(item => item.trim()).filter(Boolean))
  }
  return sections
}

async function main() {
  const input = args()
  const ocr = JSON.parse(await readFile(resolve(input.ocr!), 'utf8')) as { source?: { sha256?: string }; ocr?: { pages?: number; text?: string } }
  const sourceHash = ocr.source?.sha256
  const pageCount = ocr.ocr?.pages
  if (!/^[a-f0-9]{64}$/.test(sourceHash || '') || !Number.isSafeInteger(pageCount) || pageCount! < 1 || typeof ocr.ocr?.text !== 'string') throw new Error('OCR 候选缺少来源哈希、页数或页级文本')
  const metadata = normalizeMetadata(JSON.parse(await readFile(resolve(input.metadata!), 'utf8')))
  const pages = pagesFromOcr(ocr.ocr.text, pageCount!)
  const corrections = input.corrections === undefined ? [] : normalizeCorrections(JSON.parse(await readFile(resolve(input.corrections), 'utf8')), sourceHash!, pageCount!)
  for (const correction of corrections) {
    const page = pages[correction.pageNumber - 1]
    page.text = correction.replaceText
      ? correction.replaceText
      : `${page.text.trim()}\n\n视觉复核标注：${correction.appendText}`.trim()
  }
  const outlineSource = input.outline === undefined
    ? (input.golden === undefined ? undefined : goldenOutline(JSON.parse(await readFile(resolve(input.golden), 'utf8')), sourceHash!, pageCount!))
    : JSON.parse(await readFile(resolve(input.outline), 'utf8'))
  const outline = outlineSource === undefined ? undefined : normalizeOutline(outlineSource, pageCount!)
  if (metadata.grade === 3 && !outline) throw new Error('三年级教材必须传入 --outline 已审核目录')
  const paths = outline ? pathsFromOutline(outline, pageCount!) : await pathsFromChunks(input.chunks!, sourceHash!)
  for (const page of pages) {
    page.pageType = page.text.trim() ? 'body' : 'blank'
    const sectionPath = paths.get(page.pageNumber)
    if (!sectionPath && page.pageType === 'body') throw new Error(`第 ${page.pageNumber} 页正文缺少已审核章节路径`)
    page.sectionPath = sectionPath || ['空白页']
    page.title = page.sectionPath.at(-1)
  }
  const review = input.review === undefined ? undefined : JSON.parse(await readFile(resolve(input.review), 'utf8'))
  const manifest = { schemaVersion: 1, source: { sha256: sourceHash, pageCount, ...metadata }, review: normalizeReview(review, pageCount!), pages, ...(outline ? { outline } : {}) }
  await writeFile(resolve(input.output!), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  console.log(JSON.stringify({ output: resolve(input.output!), sha256: sourceHash, pageCount, chapters: outline?.length || 0, corrections: corrections.length, review: manifest.review.status }, null, 2))
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
