import type { CoachAgentTool } from '../../learning-core/coach-agent/coach-agent-runner'
import { decodePhotoAssessment, decodePhotoReviewCard, PHOTO_ASSESSMENT_SCHEMA, PHOTO_REVIEW_CARD_SCHEMA, type PhotoAssessment, type PhotoReviewCard } from './photo-agent-contract'
import type { Rect } from './photo-study.types'
import { validPhotoChoiceOptions } from './photo-choice-options'

export type PhotoPageProposal = { questionKey: string; questionNo: string; card: PhotoReviewCard; assessment: PhotoAssessment; answerStatus: 'readable' | 'blank' | 'unreadable' | 'partial'; complete: boolean; missing: string[]; hasVisualMaterial?: boolean }
type Proposal = PhotoPageProposal
const exact = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const proposalSchema = {
  ...exact({ questionKey: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' }, questionNo: { type: 'string', minLength: 1, maxLength: 80 }, card: PHOTO_REVIEW_CARD_SCHEMA, assessment: PHOTO_ASSESSMENT_SCHEMA,
    answerStatus: { enum: ['readable', 'blank', 'unreadable', 'partial'], description: '学生作答状态：可读、空白、无法辨认或未完成；不影响题面是否完整。' },
    complete: { type: 'boolean', description: '仅指题干、条件、选项等题面是否完整可解；学生未作答或未写完不等于题面缺失。' },
    hasVisualMaterial: { type: 'boolean', description: '原题自带需要呈现的图、图表、数据表、插图或地图时为 true；纯文字、公式、选项、手写和装饰为 false。' },
    missing: { type: 'array', maxItems: 20, description: '仅列题面缺失或不支持的内容。complete=true 时必须为 []；学生作答问题写入 answerStatus 和 assessment.analysis。', items: { type: 'string', minLength: 1, maxLength: 500 } } }),
  required: ['questionKey', 'questionNo', 'card', 'assessment', 'answerStatus', 'complete', 'missing'],
  if: { properties: { complete: { const: true } } }, then: { properties: { missing: { maxItems: 0 } } },
}
function decodeQuestions(value: unknown): { questions: Proposal[] } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).join() !== 'questions') return null
  const questions = (value as { questions: Proposal[] }).questions
  if (!Array.isArray(questions) || !questions.length || questions.length > 20) return null
  for (const item of questions) {
    if (!item || typeof item !== 'object' || Object.keys(item).filter(key => key !== 'hasVisualMaterial').sort().join() !== ['questionKey', 'questionNo', 'card', 'assessment', 'answerStatus', 'complete', 'missing'].sort().join()) return null
    if ('hasVisualMaterial' in item && typeof item.hasVisualMaterial !== 'boolean') return null
    if (typeof item.questionKey !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(item.questionKey) || typeof item.questionNo !== 'string' || !item.questionNo.trim() || item.questionNo.length > 80 || !decodePhotoReviewCard(item.card) || !decodePhotoAssessment(item.assessment) || !['readable', 'blank', 'unreadable', 'partial'].includes(item.answerStatus) || typeof item.complete !== 'boolean' || !Array.isArray(item.missing) || item.missing.length > 20 || item.missing.some(reason => typeof reason !== 'string' || !reason.trim() || reason.length > 500)) return null
    if (!['short_answer', 'fill_blank', 'single_choice', 'multiple_choice', 'true_false'].includes(item.card.type) || !validPhotoChoiceOptions(item.card.options)) return null
    if (['single_choice', 'multiple_choice'].includes(item.card.type) && item.card.options.length < 2) return null
    if (item.complete && item.missing.length) return null
  }
  return new Set(questions.map(item => item.questionKey)).size === questions.length ? { questions } : null
}
export const PHOTO_PAGE_AGENT_TOOLS: CoachAgentTool[] = [
  { name: 'propose_page_questions', description: '保存整页全部题目的候选草稿，包含判对、判错和待判断题，等待学生核对。试卷中独立编号的计算小题各为一张候选卡；依赖同一题目条件的分问保留共同题干。不能创建正式错题。', parameters: exact({ questions: { type: 'array', minItems: 1, maxItems: 20, items: proposalSchema } }), decode: decodeQuestions,
    validate(value) {
      const questions = (value as { questions: Proposal[] }).questions
      for (const item of questions) {
        const title = item.card.title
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


export type PhotoPageSupplement = { candidateId: string; questionNo: string; role: 'material' | 'answer'; rect: Rect; resolvedMissing: string[]; answer: string }
export type PhotoTeachingPageProposal = { questions: Proposal[]; supplements?: PhotoPageSupplement[] }

const supplementSchema = exact({
  candidateId: { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' }, questionNo: { type: 'string', minLength: 1, maxLength: 80 },
  role: { enum: ['material', 'answer'] },
  rect: exact({ x: { type: 'integer', minimum: 0, maximum: 999 }, y: { type: 'integer', minimum: 0, maximum: 999 }, width: { type: 'integer', minimum: 1, maximum: 1000 }, height: { type: 'integer', minimum: 1, maximum: 1000 } }),
  resolvedMissing: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 500 } },
  answer: { type: 'string', maxLength: 8000 },
})

export const PHOTO_TEACHING_PAGE_TOOLS: CoachAgentTool[] = [{
  ...PHOTO_PAGE_AGENT_TOOLS[0],
  description: '提交本页的新题和明确属于先前题目的续页配图/作答。没有独立新题时 questions 可为空。',
  parameters: { ...exact({ questions: { type: 'array', maxItems: 20, items: proposalSchema }, supplements: { type: 'array', maxItems: 20, items: supplementSchema } }), required: ['questions'] },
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
}, PHOTO_PAGE_AGENT_TOOLS[1]]

/** Transcription only: references and collection remain with their existing owners. */
export type PhotoQuestionSourceProposal = Pick<PhotoPageProposal, 'card' | 'answerStatus' | 'complete' | 'missing'> & { diagramDescription?: string }
function decodeQuestionSource(value: unknown): PhotoQuestionSourceProposal | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).filter(key => key !== 'diagramDescription').sort().join() !== 'answerStatus,card,complete,missing') return null
  const source = value as PhotoQuestionSourceProposal
  if (source.diagramDescription !== undefined && (typeof source.diagramDescription !== 'string' || source.diagramDescription.length > 8000)) return null
  const { diagramDescription, ...question } = source
  return decodeQuestions({ questions: [{ ...question, questionKey: 'source', questionNo: 'source', assessment: { verdict: 'pending', correctAnswer: '', analysis: '' } }] }) ? source : null
}
export const PHOTO_SOURCE_AGENT_TOOLS: CoachAgentTool[] = [
  { name: 'propose_question_source', description: '提交当前框选题的原始题干、选项和学生作答。必要图形关系填写diagramDescription，无法准确转录则报告不确定；不填写参考答案，不正式收录。',
    parameters: { ...exact({ card: PHOTO_REVIEW_CARD_SCHEMA, answerStatus: proposalSchema.properties.answerStatus, complete: proposalSchema.properties.complete, missing: proposalSchema.properties.missing, diagramDescription: { type: 'string', maxLength: 8000 } }), required: ['card', 'answerStatus', 'complete', 'missing'] }, decode: decodeQuestionSource },
  { ...PHOTO_PAGE_AGENT_TOOLS[1], description: '当前框选题无法可靠转录时报告不确定之处，不猜造缺失条件或学生答案。' },
]
