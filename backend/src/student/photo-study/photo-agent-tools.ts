import type { CoachAgentTool } from '../../learning-core/coach-agent/coach-agent-runner'
import { decodePhotoAssessment, decodePhotoReviewCard, PHOTO_ASSESSMENT_SCHEMA, PHOTO_REVIEW_CARD_SCHEMA, type PhotoAssessment, type PhotoReviewCard } from './photo-agent-contract'
import type { Rect } from './photo-study.types'
import { validPhotoChoiceOptions } from './photo-choice-options'

export type PhotoPageProposal = { questionKey: string; questionNo: string; card: PhotoReviewCard; assessment: PhotoAssessment; answerStatus: 'readable' | 'blank' | 'unreadable' | 'partial'; complete: boolean; missing: string[]; hasVisualMaterial?: boolean; printedStemVisible?: boolean }
type Proposal = PhotoPageProposal
const exact = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const sharedClozeGrouping = '同一连续语篇正文里的编号空位，以及共同使用一个词库完成的一道选词填空，均按一道题提交。' +
  '只转录一次完整正文或词库和全部小问，原有编号和空位都保留，不为每个空重复提交正文和单空答题行。'
const pageQuestionGrouping = sharedClozeGrouping + '仅共享栏目标题、题型说明，或共享材料但各有独立题干与作答要求的题，仍各自单列。'
export const DESKTOP_WORD_FORM_GROUPING = '同一印刷大题号下，按统一要求作答并带有连续小题编号的英语词形填空，全部放在同一张题卡。' +
  '编号跨栏接续时，先找齐该大题在各栏的小题，再按原编号顺序保留题目说明、每个小题和所有空位。一小题有多个空时，作答和参考答案按该小题内的空位顺序记录。' +
  '不同大题、独立编号的计算题和仅共用栏目标题但没有大题归属的题各自单列。'
export const DESKTOP_QUESTION_SOURCE_BOUNDARY = '逐题用印刷题号和题干确定选项归属，先读本题题干，再转录其后到下一个独立题号前的本组选项。' +
  '裁切页首在首个完整题干之前的孤立选项仍属于上一题，不能作为本题选项，也不单独生成题卡。另排的配图按印刷图号匹配本题，不能借用相邻题图。' +
  '题面被裁切或选项归属无法确认时，在 missing 说明缺失并标 complete=false，不从邻题补齐。'
export const DESKTOP_TABLE_QUESTION_GROUPING = '同一印刷题号下共用题干和数据表、后续小问会沿用前问计算量时，使用印刷大题号提交一张解答题卡。' +
  '表格只转录一次，保留全部小问和各自原作答。不同印刷题号的题即使共用一张表仍分别提交。'
const desktopPageQuestionGrouping = sharedClozeGrouping + DESKTOP_WORD_FORM_GROUPING + DESKTOP_TABLE_QUESTION_GROUPING + DESKTOP_QUESTION_SOURCE_BOUNDARY

/** A split proposal repeats the printed parent title and table above one numbered part. */
export function desktopTableQuestionPart(item: Proposal) {
  if (!item.complete || !['fill_blank', 'short_answer'].includes(item.card.type) || item.card.options.length) return null
  const number = /^(\d+)\s*\(\s*([1-9]\d*)\s*\)$/.exec(item.questionNo.normalize('NFKC').trim())
  if (!number) return null
  const [ , parent, part ] = number
  const title = item.card.title.trim()
  const printed = /^(\d+)[.、]/.exec(title.normalize('NFKC'))?.[1]
  if (printed && printed !== parent) return null
  const markers = [...title.matchAll(/\n[ \t]*[（(][ \t]*([1-9]\d*)[ \t]*[）)]/g)]
  if (markers.length !== 1 || markers[0][1] !== part) return null
  const stem = title.slice(0, markers[0].index).trim()
  if (!/^[ \t]*\|(?:[ \t]*:?-{3,}:?[ \t]*\|){2,}[ \t]*\r?$/m.test(stem)) return null
  return { parent, part: Number(part), stem, prompt: title.slice(markers[0].index).trim() }
}

/** Only adjacent, consecutive parts with the same full source can be reassembled. */
export function groupDesktopTableQuestions(questions: Proposal[]): Proposal[] {
  const sourceKey = (stem: string) => stem.normalize('NFKC').replace(/[ \t\r]+/g, '')
  const grouped: Proposal[] = []
  for (let index = 0; index < questions.length; index++) {
    const first = questions[index], source = desktopTableQuestionPart(first)
    if (source?.part !== 1) { grouped.push(first); continue }
    const prompts = [source.prompt]
    const parts = [first]
    const key = sourceKey(source.stem)
    for (const candidate of questions.slice(index + 1)) {
      const next = desktopTableQuestionPart(candidate)
      if (!next || next.parent !== source.parent || sourceKey(next.stem) !== key
        || next.part !== parts.length + 1 || candidate.card.subject !== first.card.subject) break
      prompts.push(next.prompt)
      parts.push(candidate)
    }
    if (parts.length === 1) { grouped.push(first); continue }
    const userAnswer = parts.flatMap((item, offset) => item.card.userAnswer.trim()
      ? [`（${offset + 1}）${item.card.userAnswer.trim()}`] : []).join('\n')
    const card = decodePhotoReviewCard({ ...first.card, type: 'short_answer', title: `${source.stem}\n\n${prompts.join('\n')}`, userAnswer })
    if (!card) { grouped.push(first); continue }
    const answerStatus = parts.every(item => item.answerStatus === first.answerStatus) ? first.answerStatus : 'partial'
    const group: Proposal = { ...first, questionNo: source.parent, card, answerStatus, hasVisualMaterial: true,
      assessment: { verdict: 'pending', correctAnswer: '', analysis: '' } }
    if (parts.some(item => item.printedStemVisible === false)) group.printedStemVisible = false
    else if (!parts.every(item => item.printedStemVisible === true)) delete group.printedStemVisible
    grouped.push(group)
    index += parts.length - 1
  }
  return grouped
}
const proposalSchema = (grouping: string, desktop = false) => ({
  ...exact({
    questionKey: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' },
    questionNo: { type: 'string', minLength: 1, maxLength: 80, description: '合在一起作答的一题使用原大题号，空位编号保留在题干中。' },
    card: { ...PHOTO_REVIEW_CARD_SCHEMA, description: grouping +
      '多空题的 userAnswer 按原空号列出学生实际写下的内容，保留缺答状态。全空白时填写空字符串。' },
    assessment: { ...PHOTO_ASSESSMENT_SCHEMA, description: '多空题的 correctAnswer 按原空号列出全部参考答案。' },
    answerStatus: { enum: ['readable', 'blank', 'unreadable', 'partial'], description: '学生作答状态：可读、空白、无法辨认或未完成；不影响题面是否完整。' },
    complete: { type: 'boolean', description: '仅指题干、条件、选项等题面是否完整可解；学生未作答或未写完不等于题面缺失。' },
    hasVisualMaterial: { type: 'boolean', description: '原题自带需要呈现的图、图表、数据表、插图或地图时为 true；纯文字、公式、选项、手写和装饰为 false。' },
    ...(desktop ? { printedStemVisible: { type: 'boolean', description: '只有从当前图片直接读到了 card.title 所转录的原题题干才填 true；仅有作答、解析、孤立选项或配图时不可填 true。' } } : {}),
    missing: { type: 'array', maxItems: 20, description: '仅列题面缺失或不支持的内容。complete=true 时必须为 []；学生作答问题写入 answerStatus 和 assessment.analysis。', items: { type: 'string', minLength: 1, maxLength: 500 } } }),
  required: ['questionKey', 'questionNo', 'card', 'assessment', 'answerStatus', 'complete', 'missing'],
  if: { properties: { complete: { const: true } } }, then: { properties: { missing: { maxItems: 0 } } },
})
const pageQuestionsSchema = (grouping: string, desktop: boolean) => ({
  type: 'array', maxItems: 20, description: '每项是一个独立作答任务，容量按候选题计数；一道语篇填空的多个空只占一项。' + grouping,
  items: proposalSchema(grouping, desktop),
})
function decodeQuestions(value: unknown): { questions: Proposal[] } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).join() !== 'questions') return null
  const questions = (value as { questions: Proposal[] }).questions
  if (!Array.isArray(questions) || !questions.length || questions.length > 20) return null
  for (const item of questions) {
    if (!item || typeof item !== 'object' || Object.keys(item).filter(key => key !== 'hasVisualMaterial' && key !== 'printedStemVisible').sort().join() !== ['questionKey', 'questionNo', 'card', 'assessment', 'answerStatus', 'complete', 'missing'].sort().join()) return null
    if ('hasVisualMaterial' in item && typeof item.hasVisualMaterial !== 'boolean') return null
    if ('printedStemVisible' in item && typeof item.printedStemVisible !== 'boolean') return null
    if (typeof item.questionKey !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(item.questionKey) || typeof item.questionNo !== 'string' || !item.questionNo.trim() || item.questionNo.length > 80 || !decodePhotoReviewCard(item.card) || !decodePhotoAssessment(item.assessment) || !['readable', 'blank', 'unreadable', 'partial'].includes(item.answerStatus) || typeof item.complete !== 'boolean' || !Array.isArray(item.missing) || item.missing.length > 20 || item.missing.some(reason => typeof reason !== 'string' || !reason.trim() || reason.length > 500)) return null
    if (!['short_answer', 'fill_blank', 'single_choice', 'multiple_choice', 'true_false'].includes(item.card.type) || !validPhotoChoiceOptions(item.card.options)) return null
    if (['single_choice', 'multiple_choice'].includes(item.card.type) && item.card.options.length < 2) return null
    if (item.complete && item.missing.length) return null
  }
  return new Set(questions.map(item => item.questionKey)).size === questions.length ? { questions } : null
}
function singleBlankFromClozePassage(title: string): boolean {
  const answerLine = /^[ \t]*(\d{1,2})[.)、][ \t]*_{3,}[ \t]*$/
  const lines = title.normalize('NFKC').trimEnd().split(/\r?\n/)
  const target = answerLine.exec(lines.pop() || '')
  if (!target || lines.some(line => answerLine.test(line))) return false
  const passage = lines.join('\n').trim()
  if (!/[.!?]$/.test(passage) || !/[.!?]\s+[A-Z]/.test(passage)) return false
  const slots = [...passage.matchAll(/(?:^|[\s_])(\d{1,2})(?:[ \t]*_+)?[ \t]*\([A-Za-z]+(?:[ '’-][A-Za-z]+){0,3}\)/g)]
  return slots.length >= 3 && Number(target[1]) >= 1 && Number(target[1]) <= slots.length
    && slots.every((slot, index) => Number(slot[1]) === index + 1)
}

const pageAgentTools = (grouping: string, desktop = false): CoachAgentTool[] => [
  { name: 'propose_page_questions', description: '保存整页全部题目的候选草稿，包含判对、判错和待判断题，等待学生核对。试卷中独立编号的计算小题各为一张候选卡；依赖同一题目条件的分问保留共同题干。不能创建正式错题。' + grouping, parameters: exact({ questions: { ...pageQuestionsSchema(grouping, desktop), minItems: 1 } }), decode: decodeQuestions,
    validate(value) {
      const questions = (value as { questions: Proposal[] }).questions
      for (const item of questions) {
        const title = item.card.title
        if (item.card.type === 'fill_blank' && singleBlankFromClozePassage(title)) {
          return { error: 'split_cloze_passage', questionKey: item.questionKey,
            message: '完整语篇包含连续编号的多个填空，但候选末尾只要求填写一个空。请在同一次调用中重提整页，整篇填空只保留一个候选，保留完整正文和所有编号空位，删除单独的空位答题行。其余题目保持原 questionKey 与顺序。' }
        }
        if (!/每\s*小\s*题/.test(title)) continue
        const lines = title.split(/\r?\n/)
        const numbered = lines.filter(line => /^\s*[（(]\s*\d+\s*[）)]/.test(line))
        const preamble = lines.slice(0, lines.findIndex(line => /^\s*[（(]\s*\d+\s*[）)]/.test(line))).join(' ')
        const plainCalculations = numbered.every(line => {
          const expression = line.replace(/^\s*[（(]\s*\d+\s*[）)]/, '').trim()
          return /^[\d\s.＋+\-−×÷*/()（）\[\]【】;；,，]+$/.test(expression) && /[+＋\-−×÷*/]/.test(expression) && !/[（(]\s*[1-9]\d*\s*[）)]/.test(expression)
        })
        const genericPreamble = preamble.replace(/限时|计算|有理数|的|加|减|乘|除|混合运算|每小题|分|共|[\d\s：:、，,；;（）()]/g, '') === ''
        if (numbered.length >= 2 && plainCalculations && genericPreamble) return { error: 'combined_questions', questionKey: item.questionKey,
          message: '这张计算卷的多个独立编号小题被合在一张卡中。请按小题分别提供完整题面、作答和判定，并在一次调用中提交全部候选；共享条件的分问仍需保留共同题干。' }
      }
      return null
    } },
  { name: 'report_uncertain', description: '整页无法可靠转录时记录原因，提示学生人工框选。', parameters: exact({ reason: { type: 'string', minLength: 1, maxLength: 500 } }), decode: value => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).join() !== 'reason') return null
    const reason = (value as { reason: unknown }).reason
    return typeof reason === 'string' && !!reason.trim() && reason.length <= 500 ? { reason } : null
  } },
]
export const PHOTO_PAGE_AGENT_TOOLS = pageAgentTools(pageQuestionGrouping)
const desktopPageAgentTools = pageAgentTools(desktopPageQuestionGrouping, true)

export type PhotoPageSupplement = { candidateId: string; questionNo: string; role: 'material' | 'answer'; rect: Rect; resolvedMissing: string[]; answer: string }
export type PhotoTeachingPageProposal = { questions: Proposal[]; supplements?: PhotoPageSupplement[] }

const supplementSchema = exact({
  candidateId: { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' }, questionNo: { type: 'string', minLength: 1, maxLength: 80 },
  role: { enum: ['material', 'answer'] },
  rect: exact({ x: { type: 'integer', minimum: 0, maximum: 999 }, y: { type: 'integer', minimum: 0, maximum: 999 }, width: { type: 'integer', minimum: 1, maximum: 1000 }, height: { type: 'integer', minimum: 1, maximum: 1000 } }),
  resolvedMissing: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 500 } },
  answer: { type: 'string', maxLength: 8000 },
})

const teachingPageTools = (pageTools: CoachAgentTool[], grouping: string, desktop = false): CoachAgentTool[] => [{
  ...pageTools[0],
  description: '提交本页的新题和明确属于先前题目的续页配图/作答。没有独立新题时 questions 可为空。' + grouping,
  parameters: { ...exact({ questions: pageQuestionsSchema(grouping, desktop), supplements: { type: 'array', maxItems: 20, items: supplementSchema } }), required: ['questions'] },
  decode(value): PhotoTeachingPageProposal | null {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => key !== 'questions' && key !== 'supplements')) return null
    const { questions, supplements = [] } = value as PhotoTeachingPageProposal
    if (!Array.isArray(questions) || !Array.isArray(supplements) || supplements.length > 20 || !questions.length && !supplements.length || questions.length && !decodeQuestions({ questions })) return null
    for (const item of supplements) {
      if (!item || typeof item !== 'object' || Object.keys(item).sort().join() !== 'answer,candidateId,questionNo,rect,resolvedMissing,role' || typeof item.candidateId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item.candidateId)
        || typeof item.questionNo !== 'string' || !item.questionNo.trim() || item.questionNo.length > 80 || !['material', 'answer'].includes(item.role)
        || typeof item.answer !== 'string' || item.answer.length > 8000 || (item.role === 'answer' ? !item.answer.trim() : !!item.answer.trim())
        || !Array.isArray(item.resolvedMissing) || item.resolvedMissing.length > 20 || item.resolvedMissing.some(reason => typeof reason !== 'string' || !reason.trim() || reason.length > 500)
        || item.role === 'answer' && item.resolvedMissing.length || !item.rect || Object.keys(item.rect).sort().join() !== 'height,width,x,y') return null
      const { x, y, width, height } = item.rect
      if (![x, y, width, height].every(Number.isSafeInteger) || x < 0 || y < 0 || width < 1 || height < 1 || x + width > 1000 || y + height > 1000) return null
    }
    return { questions, supplements }
  },
}, pageTools[1]]
export const PHOTO_TEACHING_PAGE_TOOLS = teachingPageTools(PHOTO_PAGE_AGENT_TOOLS, pageQuestionGrouping)
const desktopTeachingPageTools = teachingPageTools(desktopPageAgentTools, desktopPageQuestionGrouping, true)

export function photoPageTools(options: { desktop: boolean; withSupplements: boolean }): CoachAgentTool[] {
  if (options.desktop) return options.withSupplements ? desktopTeachingPageTools : desktopPageAgentTools
  return options.withSupplements ? PHOTO_TEACHING_PAGE_TOOLS : PHOTO_PAGE_AGENT_TOOLS
}

/** Transcription only: references and collection remain with their existing owners. */
export type PhotoQuestionSourceProposal = Pick<PhotoPageProposal, 'card' | 'answerStatus' | 'complete' | 'missing'> & { diagramDescription?: string }
function decodeQuestionSource(value: unknown): PhotoQuestionSourceProposal | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).filter(key => key !== 'diagramDescription').sort().join() !== 'answerStatus,card,complete,missing') return null
  const source = value as PhotoQuestionSourceProposal
  if (source.diagramDescription !== undefined && (typeof source.diagramDescription !== 'string' || source.diagramDescription.length > 8000)) return null
  const { diagramDescription, ...question } = source
  return decodeQuestions({ questions: [{ ...question, questionKey: 'source', questionNo: 'source', assessment: { verdict: 'pending', correctAnswer: '', analysis: '' } }] }) ? source : null
}
const proposalFields = proposalSchema(pageQuestionGrouping).properties
export const PHOTO_SOURCE_AGENT_TOOLS: CoachAgentTool[] = [
  { name: 'propose_question_source', description: '提交当前框选题的原始题干、选项和学生作答。必要图形关系填写diagramDescription，无法准确转录则报告不确定；不填写参考答案，不正式收录。',
    parameters: { ...exact({ card: PHOTO_REVIEW_CARD_SCHEMA, answerStatus: proposalFields.answerStatus, complete: proposalFields.complete, missing: proposalFields.missing, diagramDescription: { type: 'string', maxLength: 8000 } }), required: ['card', 'answerStatus', 'complete', 'missing'] }, decode: decodeQuestionSource },
  { ...PHOTO_PAGE_AGENT_TOOLS[1], description: '当前框选题无法可靠转录时报告不确定之处，不猜造缺失条件或学生答案。' },
]
