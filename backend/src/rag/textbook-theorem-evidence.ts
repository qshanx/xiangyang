import type { OutlineEntry } from '../outline/outline.service'

type TheoremTopic = {
  topic: string
  relation: string
}

type TheoremPageSource = {
  documentId: number
  knowledgeBaseId: number
  documentVersionId?: number
  fileHash: string
  pageStart: number
}

type EvidenceTurn = { role: string; content: string; contentType?: string | null; sources?: unknown }

export type TheoremPageQuestion = TheoremTopic & (
  { mode: 'answer' } | { mode: 'sources'; previousSources?: [TheoremPageSource, TheoremPageSource] }
)

type TheoremSection = {
  chapterPath: string
  sectionPath: string
  sectionCode?: string
  pageStart: number
  pageEnd?: number
}

type TheoremPage = { pageNumber: number | null; content: string; metadata?: unknown }
type TheoremEvidence = { page: number; statement: string; sectionHeading?: string }

const geometryTopics = /等腰直角三角形|等腰三角形|等边三角形|直角三角形|全等三角形|相似三角形|平行四边形|等腰梯形|直角梯形|正方形|长方形|矩形|菱形|梯形/gu
const geometryRelations = /对角线|内角和|外角和|底角|对边|对角|邻边|斜边|直角边|中位线|中线|角平分线|垂直平分线/gu
const exerciseHeading = /随堂练习|课后练习|巩固练习|巩固与拓展|回顾与思考|本章复习|单元复习|第[一二三四五六七八九十\d]+章复习|复习题|复习与巩固|习题(?:\d|[一二三四五六七八九十])|练习[:：\d]/u
const theoremHeading = /(?:性质定理|判定定理|定理)(?:(?:\d{1,3}|[一二三四五六七八九十]{1,3})[:、.]|\d{1,3})?[:：]?/gu

function namesOtherScope(text: string): boolean {
  return /《[^》]+》|「[^」]+」|『[^』]+』|[“"][^”"]+[”"]|第[一二三四五六七八九十百零〇\d]+(?:章|节|单元|课)|\b(?:chapter|section|unit)\d+\b|(?<!\d)\d{1,3}[.\-]\d{1,3}(?!\d)|教辅|练习册|习题册|题册|作业本|同步训练|校本|补充资料|试卷|教师用书|另一本|另一册|其他版本|改用|(?:人教|鲁教|北师大|教科|华师大|苏科|浙教|湘教|沪教|冀教)版/iu.test(text)
}

function dualTheoremQuestion(text: string): TheoremTopic | undefined {
  if (!text.includes('性质') || !text.includes('判定') || /教材外|课本外|书外|编题|出题|习题|练习题/u.test(text)) return
  if (namesOtherScope(text)) return
  const topics = new Set(text.match(geometryTopics))
  if (topics.size !== 1) return
  const relations = new Set(text.match(geometryRelations))
  if (relations.size !== 1) return
  return { topic: [...topics][0], relation: [...relations][0] }
}

function completedPageReferences(turn: EvidenceTurn | undefined): [TheoremPageSource, TheoremPageSource] | undefined {
  if (turn?.role !== 'assistant' || !turn.content.trim() || turn.contentType?.startsWith('process_')
    || !Array.isArray(turn.sources) || turn.sources.length !== 2) return
  const [property, criterion] = turn.sources
  if (![property, criterion].every((source, index) => source && source.verifiedPdfPage === true
    && source.citationLabel === `S${index + 1}` && Number.isSafeInteger(source.documentId) && source.documentId > 0
    && Number.isSafeInteger(source.knowledgeBaseId) && source.knowledgeBaseId > 0
    && (source.documentVersionId == null || (Number.isSafeInteger(source.documentVersionId) && source.documentVersionId > 0))
    && typeof source.fileHash === 'string' && /^[a-f\d]{64}$/iu.test(source.fileHash)
    && Number.isSafeInteger(source.pageStart) && source.pageStart > 0 && source.pageEnd === source.pageStart)) return
  return [property, criterion]
}

export function theoremPageQuestion(question: string, articleHistory: EvidenceTurn[], history = articleHistory): TheoremPageQuestion | undefined {
  const current = question.normalize('NFKC').replace(/\s/gu, '')
  if (namesOtherScope(current)) return
  const direct = dualTheoremQuestion(current)
  if (direct) return { ...direct, mode: 'answer' }
  // A request about "these conclusions" can reuse only the immediately preceding user question.
  const refersBack = /^(?:请问)?(?:(?:刚才|上一轮|上面|前面|上述)(?:提到|说到|说的|的)?(?:这(?:两条|两个|两项|些)?(?:结论|性质|判定)|(?:两条|两个|两项)?结论|原页|出处)|(?:这|那)(?:两条|两个|两项|些)(?:结论|性质|判定))/u
  if (!refersBack.test(current) || !/小节|原页|原文|物理页|页码|出处|来源/u.test(current)
    || /换(?:个|成|到|一)|改讲|改问|另一个|另一种|另外|顺便|新题|教材外|课本外|书外|怎么证明|如何证明|能用在|也成立|有何区别|有什么区别/u.test(current)
    || (current.match(geometryTopics)?.length ?? 0) > 0) return
  const previous = articleHistory.filter(turn => turn.role === 'user').at(-1)
  const previousQuestion = previous?.content ?? history.filter(turn => turn.role === 'user').at(-1)?.content
  const prior = previousQuestion && dualTheoremQuestion(previousQuestion.normalize('NFKC').replace(/\s/gu, ''))
  if (!prior) return
  const previousSources = previous && previous === articleHistory.at(-2) ? completedPageReferences(articleHistory.at(-1)) : undefined
  return { ...prior, mode: 'sources', previousSources }
}

export function theoremSectionScope(outline: OutlineEntry[], topic: string): TheoremSection | null | undefined {
  const matches = outline.flatMap((chapter, chapterIndex) => chapter.sections.flatMap((section, sectionIndex) => {
    if (!section.sectionTitle?.includes(topic) || section.sectionTitle.match(geometryTopics)?.[0] !== topic
      || !/性质|判定/u.test(section.sectionTitle)) return []
    const pageStart = section.pageNumber
    if (!pageStart || !Number.isSafeInteger(pageStart) || pageStart < 1) return []
    const nextPage = chapter.sections[sectionIndex + 1]?.pageNumber ?? outline[chapterIndex + 1]?.pageStart
    const lastPage = section.pageEnd ?? (nextPage && nextPage >= pageStart ? Math.max(pageStart, nextPage - 1) : chapter.pageEnd)
    return [{
      chapterPath: `${chapter.chapterLabel} ${chapter.chapterTitle}`.trim(), sectionPath: section.sectionTitle,
      sectionCode: section.sectionCode, pageStart,
      ...(lastPage && lastPage >= pageStart ? { pageEnd: lastPage } : {}),
    }]
  }))
  if (matches.length > 1) return null
  return matches[0]
}

function propertyPageSectionHeading(text: string, topic: string): string | undefined {
  // Accept a stand-alone title before the first theorem on the qualified original page.
  const beforeTheorem = text.slice(0, 600).split(exerciseHeading, 1)[0].split(theoremHeading, 1)[0]
  const opening = beforeTheorem.slice(0, beforeTheorem.lastIndexOf('\n') + 1)
  if (/^[ \t#]*(?:目\s*录|附\s*录|索\s*引)/mu.test(opening)) return
  const heading = new RegExp(
    `^[ \\t#]*(?:(?:第[一二三四五六七八九十\\d]+节|§?\\d{1,3}(?:[.\\-]\\d{1,3})*\\.?)\\s+)?((?:${geometryTopics.source})[ \\t]*的?[ \\t]*性质[ \\t]*(?:与|和|及|、)[ \\t]*判定)[ \\t]*$`,
    'gmu',
  )
  const titles = new Set([...opening.matchAll(heading)].map(([, title]) => title.replace(/\s/gu, '')))
  if (titles.size !== 1) return
  const [title] = titles
  return title.match(geometryTopics)?.[0] === topic ? title : undefined
}

function nearbyBisection(body: string, start: number, end: number, topic: string, relation: string): string | undefined {
  const boundary = /(?:性质|判定)?定理|例\d+|例题|想一想|做一做|议一议|探究活动/u
  const beforeStart = Math.max(0, start - 160)
  const priorText = body.slice(beforeStart, start).split(boundary).at(-1) || ''
  const before = beforeStart ? priorText.replace(/^[^。.!;；:：]*(?:[。.!;；:：]|$)/u, '') : priorText
  const after = body.slice(end, end + 160).split(boundary, 1)[0]
  const directRelation = new RegExp(`${relation}(?:也|一定|总是|都|既(?:互相|相互)?垂直又)?(?:互相|相互|彼此)平分`, 'u')
  const completeSentences = (text: string) => [...text.matchAll(/(?:^|[。.!;；:：])([^。.!?！？;；:：]{5,80})(?=[。.!;；])/gu)]
    .map(([, statement]) => statement)
  return [...completeSentences(after), ...completeSentences(before).reverse()].find(statement => {
    if (!directRelation.test(statement) || /(?:不|未)[^,，]{0,8}(?:互相|相互|彼此)平分|是否|能否|是不是/u.test(statement)) return false
    const shapes = statement.match(geometryTopics)
    return !shapes || shapes.includes(topic)
  })
}

export function findTheoremPages(pages: TheoremPage[], { topic, relation }: TheoremPageQuestion, section?: TheoremSection): [TheoremEvidence, TheoremEvidence] | undefined {
  const property = new RegExp(`^(?:(?:如果|若|在)(?:一个)?|一个)?${topic}(?:的|中|是|有|[,，])`, 'u')
  const criterion = new RegExp(`(?:是|为|构成)(?:一个)?${topic}$`, 'u')
  const bodyByPage = new Map<number, { body: string; originalText?: string }>()
  const ambiguousPages = new Set<number>()
  for (const { pageNumber, content, metadata } of pages) {
    if (!pageNumber || !Number.isSafeInteger(pageNumber) || pageNumber < 1) continue
    if (section && (pageNumber < section.pageStart || (section.pageEnd && pageNumber > section.pageEnd))) continue
    const flags = metadata as { sourceOnly?: boolean; ragEligible?: boolean } | null | undefined
    if (flags?.sourceOnly === true || flags?.ragEligible === false) continue
    const text = content.normalize('NFKC')
    const body = text.replace(/\s/gu, '').split(exerciseHeading, 1)[0]
    const prior = bodyByPage.get(pageNumber)
    if (prior && prior.body !== body) ambiguousPages.add(pageNumber)
    const originalText = prior && prior.originalText !== text ? undefined : text
    bodyByPage.set(pageNumber, { body, originalText })
  }
  const matchedProperties = new Map<number, { statement: string; nearby?: string }>()
  const matchedCriteria = new Map<number, string>()
  for (const [pageNumber, { body }] of bodyByPage) {
    if (ambiguousPages.has(pageNumber)) continue
    for (const match of body.matchAll(theoremHeading)) {
      const start = match.index + match[0].length
      const prefix = body.slice(Math.max(0, match.index - 15), match.index)
      if (/(?:证明|使用|根据|利用|应用|回顾|写出|叙述|验证|该|上述|这个|下面的|下列的)[:：]?$/u.test(prefix)) continue
      const statement = body.slice(start).split(/[。.!?！？;；]|证明[:：]?|证法|(?:性质|判定)?定理|例\d/u, 1)[0]
      if (statement.length < 5 || statement.length > 180 || /是否|能否|是不是/u.test(statement) || !statement.includes(relation)) continue
      const appliesToTopic = property.test(statement), concludesTopic = criterion.test(statement)
      if (appliesToTopic === concludesTopic) continue
      if (appliesToTopic && !matchedProperties.has(pageNumber)) {
        const nearby = nearbyBisection(body, match.index, start + statement.length, topic, relation)
        matchedProperties.set(pageNumber, { statement, ...(nearby ? { nearby } : {}) })
      } else if (concludesTopic && !matchedCriteria.has(pageNumber)) matchedCriteria.set(pageNumber, statement)
    }
  }
  if (matchedProperties.size !== 1 || matchedCriteria.size !== 1) return
  const [[propertyPage, { statement: propertyStatement, nearby }]] = matchedProperties
  const [[criterionPage, criterionStatement]] = matchedCriteria
  const propertyText = bodyByPage.get(propertyPage)?.originalText
  const sectionHeading = !section && propertyText ? propertyPageSectionHeading(propertyText, topic) : undefined
  return [
    { page: propertyPage, statement: `性质定理：${propertyStatement}。${nearby ? `同页补充说明：${nearby}。` : ''}`,
      ...(sectionHeading ? { sectionHeading } : {}) },
    { page: criterionPage, statement: `判定定理：${criterionStatement}。` },
  ]
}
