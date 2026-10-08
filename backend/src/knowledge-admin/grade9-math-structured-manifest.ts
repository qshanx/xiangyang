import { createHash } from 'node:crypto'
import MarkdownIt = require('markdown-it')
import { readTextbookStructure, type TextbookStructure } from '../courses-admin/textbook-structured-content'

export type Grade9MathStructureDraft = Omit<TextbookStructure, 'source'>
type Outline = { chapterNo: number; pageStart?: number; pageEnd?: number; sections: { sectionNo: string; sectionCode?: string; sectionTitle: string; pageNumber?: number }[] }
const pdfHash = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
const draftSource = { pdfHash, pdfDocumentId: 1, manifestHash: '0'.repeat(64), contentDocumentVersionRef: 'draft', bindingDocumentVersionRef: 'draft', bindingSectionVersionRef: 'draft', sourceMode: 'registered_pdf' as const }
const draftBinding = { documentVersionRef: 'draft', sectionVersionRef: 'draft' }
const keys = new Set(['schemaVersion', 'batchId', 'sectionCode', 'title', 'status', 'blocks', 'figures', 'knowledgePoints', 'questions', 'issues', 'teachingThemes', 'exampleSolutions', 'pagePreviews', 'reviewReferences'])
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true })

function bodyTexts(text: string): string[] {
  const tokens = markdown.parse(text, {})
  return tokens.flatMap((token, index) => {
    if (token.type === 'fence' || token.type === 'code_block') return [token.content]
    if (token.type !== 'inline' || tokens[index - 1]?.type === 'heading_open') return []
    return [(token.children || []).map(child => ['text', 'code_inline'].includes(child.type) ? child.content
      : ['softbreak', 'hardbreak'].includes(child.type) ? '\n' : '').join('')]
  })
}

function titleText(text: string) {
  return text.replace(/<!--[^]*?-->/gu, '').replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1').replace(/[*_`]/gu, '').trim()
    .replace(/^[【〔［\[〖「『《〈（(]+|[】〕］\]〗」』》〉）)]+$/gu, '')
    .replace(/^\s*[\u2460-\u2473\u24f5-\u24ff\u3251-\u325f\u32b1-\u32bf\u3280-\u3289]\s*/u, '').normalize('NFKC')
    .replace(/^[\s#>*+\-]+/u, '').replace(/^\((?:\d+(?:[.\-–—]\d+)*|[一二三四五六七八九十百千万零〇两壹贰叁肆伍陆柒捌玖拾佰仟]+|[IVXLCDM]+)\)\s*(?=\S)/iu, '')
    .replace(/^(?:[一二三四五六七八九十百千万零〇两壹贰叁肆伍陆柒捌玖拾佰仟]+|[IVXLCDM]+)(?:[.)、:：]|\s)+(?=\S)/iu, '')
    .replace(/^\d+(?:[.\-–—]\d+)+(?:[.)、:：]|\s)+(?=\S)/u, '')
    .replace(/^\d+(?:[.)、:：]|\s)+(?=\S)/u, '')
    .replace(/^第[一二三四五六七八九十百\d]+[章节]\s*/u, '').replace(/^(?:教材小节|对应栏目)[:：]\s*/u, '').replace(/[\s:：。.!！]+/gu, '')
}

function isSourceNote(text: string) {
  const value = text.normalize('NFKC').replace(/[\s\[\]()【】]/gu, '')
  const number = '(?:[1-9][0-9]*|[一二三四五六七八九十百]+|[IVXLCDM]+)'
  const range = `${number}(?:[-–—至到](?:第)?${number})?`
  const header = '(?:来源|(?:原书|教材|原文)?(?:PDF)?(?:页码|物理页|印刷页|页))[:：]?'
  const item = `(?:(?:PDF|原书|教材|原文)?(?:页码|物理页|印刷页)?[:：]?)?第?${range}页`
  const separator = '[、,，;；。./|和与及至到\\-–—]'
  const explicitPages = new RegExp(`^(?:${header})?${item}(?:${separator}${item})*[。.!！]?$`, 'u')
  const barePages = new RegExp(`^(?:${header}|PDF|原书|教材|原文)${range}(?:[、,，;；/|和与及]${range})*[。.!！]?$`, 'u')
  const purePages = !/[²³¹\u2070-\u209f]/u.test(text) && (explicitPages.test(value) || barePages.test(value))
  const field = value.match(/^(?:(?:原书|教材|来源|原文)?(?:PDF)?(?:页码|物理页|印刷页|页)|来源(?:版本|文件|文档|页码)?|原书(?:版本|文件|链接)|教材(?:版本|文件|链接|小节)|文档版本|版本|文件|对应栏目|候选状态|复核状态|documentVersionRef|sectionVersionRef|SHA-?256)[:：](.*)$/iu)
  // A provenance label can precede real teaching. Reject only a complete
  // metadata value, rather than every sentence beginning with that label.
  const metadataValue = field?.[1].replace(/[。.!！]+$/u, '')
  return purePages
    || (metadataValue !== undefined && /^(?:|待确认|待核对|待复核|待人工复核|未确认|未核对|pending|pending_human_review|approved|rejected|ready|document[-:]version:[\w:./-]+|section[-:]version:[\w:./-]+|[a-f0-9]{64}|https?:\/\/[^，。；;！？\s]+|[^，。；;！？=≠]+\.pdf)$/iu.test(metadataValue))
    || /^(?:查看|打开|对照)(?:教材)?原书[↗↖→。.!！]*$/u.test(value)
}

/** A declared role is not evidence of body text. Check every point's actual support. */
function hasStructuredBody(draft: Grade9MathStructureDraft) {
  return draft.knowledgePoints.length > 0 && draft.knowledgePoints.every(point => point.blockKeys.some(key => {
    const block = draft.blocks.find(item => item.key === key)
    if (!block || !['explanation', 'activity', 'example', 'solution', 'review', 'exercise'].includes(block.role)) return false
    const titles = [draft.title, point.name, block.column].flatMap(title => [titleText(title), titleText(`${draft.sectionCode} ${title}`), titleText(`${draft.sectionCode}${title}`)])
    return bodyTexts(block.text).flatMap(text => text.split('\n')).some(line => {
      const text = titleText(line)
      return !!text && !/^[=\-*_~`#>\s]+$/u.test(text) && !titles.includes(text) && !isSourceNote(line)
    }) && !/textbook-source-anchor|由教材目录生成的学习主题|教材正文已接入\s*AI\s*教练[；;]|知识点细化待教师复核/u.test(block.text)
      && typeof block.sourceText === 'string' && !!block.sourceText.trim()
  }))
}

/** Optional editorial data for the already authorised Grade 9 math source. No client version refs or chunks. */
export function readGrade9MathStructureDrafts(value: unknown, source: { sha256: string; grade: number; subject: string; volume: string; pageCount: number }, outlines: Outline[]): Grade9MathStructureDraft[] {
  if (source.sha256 !== pdfHash || source.grade !== 9 || source.subject !== 'math' || source.volume !== 'upper' || source.pageCount !== 157
    || !Array.isArray(value) || value.length !== 30) throw new Error('九上数学结构清单的原书或小节范围不匹配')
  const sections = outlines.flatMap(outline => outline.sections.map((section, index) => ({
    code: section.sectionCode || `${outline.chapterNo}-${section.sectionNo}`, title: section.sectionTitle,
    start: index === 0 ? outline.pageStart ?? section.pageNumber ?? 1 : section.pageNumber ?? outline.pageStart ?? 1,
    // Adjacent sections can share one PDF page. Their block identities and
    // source text keep the two portions separate; never drop the boundary page.
    end: Math.min(outline.pageEnd ?? 157, Math.max(section.pageNumber ?? 1, outline.sections[index + 1]?.pageNumber ?? outline.pageEnd ?? 157)),
  })))
  if (sections.length !== value.length) throw new Error('九上数学结构小节数量不匹配')
  return value.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).some(key => !keys.has(key))) throw new Error('结构清单不能指定版本、数据库引用或未知字段')
    const candidate = readTextbookStructure({ textbookStructure: { ...entry, source: draftSource } }, draftBinding)
    const section = sections[index]
    if (!candidate || candidate.sectionCode !== section.code || candidate.title !== section.title || !candidate.knowledgePoints.length
      || !hasStructuredBody(candidate)
      || Buffer.byteLength(JSON.stringify(entry)) > 10 * 1024 * 1024
      || candidate.blocks.some(block => block.pageNumber < section.start || block.pageNumber > section.end || !block.text.trim() || typeof block.sourceText !== 'string' || !block.sourceText.trim() || !block.key.startsWith(`${section.code}:block:`)
        || !['source_checked', 'needs_review'].includes(block.state) || block.sourcePages?.some(page => page < section.start || page > section.end))
      || candidate.knowledgePoints.some(point => !point.key.startsWith(`${section.code}:kp:`))
      || candidate.questions.some(question => question.sourcePages?.some(page => page < section.start || page > section.end))
      || [...candidate.figures, ...(candidate.pagePreviews || [])].some(figure => figure.pageNumber < section.start || figure.pageNumber > section.end)) throw new Error(`九上数学结构正文、知识点或原页无效：${section.code}`)
    const { source: _source, ...draft } = candidate
    return draft
  })
}

export function structureDraftHash(draft: Grade9MathStructureDraft) {
  // PostgreSQL JSONB reorders object keys. Array order still represents the
  // textbook reading order and must remain significant.
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, canonical(item)]))
      : value
  return createHash('sha256').update(JSON.stringify(canonical(draft))).digest('hex')
}

export function grade9MathSourceBody(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null
  const value = metadata as Record<string, unknown>
  const draft = value.textbookStructureDraft as Grade9MathStructureDraft | undefined
  if (!draft || value.structureDraftHash !== structureDraftHash(draft)
    || !readTextbookStructure({ textbookStructure: { ...draft, source: draftSource } }, draftBinding) || !hasStructuredBody(draft)) return null
  return draft.blocks.map(block => `${block.column ? `### ${block.column}\n\n` : ''}${block.text}`).join('\n\n').trim() || null
}

/** Construct source refs from the actual active binding; metadata never supplies authority. */
export function bindGrade9MathStructureDraft(draft: unknown, source: TextbookStructure['source'], binding: { documentVersionRef: string; sectionVersionRef: string }): TextbookStructure | null {
  if (source.pdfHash !== pdfHash || source.sourceMode !== 'registered_pdf') return null
  const structure = readTextbookStructure({ textbookStructure: { ...(draft as Grade9MathStructureDraft), source } }, binding)
  return structure && hasStructuredBody(structure) ? structure : null
}
