/** Shared browser/server contract for whole-page photo intake (#1109). No credentials or run receipts. */
export type PhotoVerdict = 'correct' | 'wrong' | 'pending'
export type WholePageSource = { kind: 'whole_page'; pageId: string; questionKey: string; questionNo: string }
export type PhotoAssessment = { verdict: PhotoVerdict; correctAnswer: string; analysis: string }
export type PhotoReviewDecision = 'pending' | 'collect' | 'correct' | 'excluded'
export type WholePageReview = { model: PhotoAssessment; current: PhotoAssessment; decision: PhotoReviewDecision }
export type PhotoPageAgentView = {
  status: 'running' | 'ready' | 'failed' | 'uncertain' | 'cancelled'
  requestId: string; deadlineAt: string; message: string | null
  region?: { x: number; y: number; width: number; height: number }
  visibleCandidateIds?: string[]
  questionFrames?: Array<{ candidateId: string; regions: Array<{ pageId: string; rect: { x: number; y: number; width: number; height: number } }> }>
}
export type PhotoTranscribeCommand = { expectedBatchRevision: number; requestId: string }
export type PhotoTranscribeStreamCommand = PhotoTranscribeCommand & { stage: 'photo_transcribe'; traceId: string; endAcquisition?: boolean }
export type PhotoIncrementalStreamCommand = PhotoTranscribeStreamCommand & { region?: { x: number; y: number; width: number; height: number } }
/** Request-scoped provisional projection; it is never a persisted candidate. */
export type PhotoProgressCard = {
  pageId: string; requestId: string; questionKey: string; questionNo: string
  card: PhotoReviewCard; answerStatus: 'readable' | 'blank' | 'unreadable' | 'partial'
  assessment: PhotoAssessment | null
}
export type PhotoReviewCard = {
  title: string; type: string; subject: string | null
  options: Array<{ label: string; content: string }>; userAnswer: string
}
export type PhotoReviewCommand = {
  expectedRevision: number; expectedBatchRevision: number; requestId: string
  card: PhotoReviewCard; assessment: PhotoAssessment; decision: PhotoReviewDecision
}
export type PhotoSaveCommand = { expectedRevision: number; expectedBatchRevision: number; requestId: string }
export type PhotoEditAnswerCommand = PhotoSaveCommand & { answer: string; confirmProtectedRevision?: true }
export type PhotoRecordCommand = PhotoSaveCommand & { confirmCorrectedSource?: true }
export type PhotoCompleteSelectionCommand = { expectedRevision: number; requestId: string; discardRemaining?: boolean }
export type PhotoSavedResult = { candidateId: string; savedQuestionId: string }
export type PhotoSavedQuestion = {
  id: string; notebookId: number | null; createdAt: string; batchId: string; batchRevision: number
  revision: number; sessionId: string | null; card: PhotoReviewCard; assessment: PhotoAssessment
}

const text = (maxLength: number, minLength = 0) => ({ type: 'string', minLength, maxLength })
const exact = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const revision = { type: 'integer', minimum: 1 }
const requestId = { type: 'string', pattern: '^[a-zA-Z0-9-]{1,80}$' }
const photoQuestionTypes = ['short_answer', 'fill_blank', 'single_choice', 'multiple_choice', 'true_false']
export const PHOTO_ASSESSMENT_SCHEMA = exact({ analysis: text(8000), correctAnswer: text(4000), verdict: { enum: ['correct', 'wrong', 'pending'] } })
export const PHOTO_REVIEW_CARD_SCHEMA = exact({ title: text(16000, 1), type: { type: 'string', enum: photoQuestionTypes }, subject: { anyOf: [text(80), { type: 'null' }] }, options: { type: 'array', maxItems: 8, items: exact({ label: text(10, 1), content: text(4000, 1) }) }, userAnswer: text(8000) })
export const PHOTO_TRANSCRIBE_COMMAND_SCHEMA = exact({ expectedBatchRevision: revision, requestId })
const uuid = { type: 'string', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' }
export const PHOTO_TRANSCRIBE_STREAM_COMMAND_SCHEMA = { ...exact({ expectedBatchRevision: revision, requestId, stage: { const: 'photo_transcribe' }, traceId: uuid }), properties: { expectedBatchRevision: revision, requestId, stage: { const: 'photo_transcribe' }, traceId: uuid, endAcquisition: { type: 'boolean' } } }
export const PHOTO_INCREMENTAL_STREAM_COMMAND_SCHEMA = { ...PHOTO_TRANSCRIBE_STREAM_COMMAND_SCHEMA, properties: { ...PHOTO_TRANSCRIBE_STREAM_COMMAND_SCHEMA.properties, region: exact({ x: { type: 'integer', minimum: 0 }, y: { type: 'integer', minimum: 0 }, width: revision, height: revision }) } }
const nullableUuid = { anyOf: [uuid, { type: 'null' }] }
export const PHOTO_PROGRESS_CARD_SCHEMA = exact({
  pageId: uuid, requestId, questionKey: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' }, questionNo: text(80, 1),
  card: { ...PHOTO_REVIEW_CARD_SCHEMA, if: { properties: { type: { enum: ['single_choice', 'multiple_choice'] } } }, then: { properties: { options: { minItems: 2 } } } },
  answerStatus: { enum: ['readable', 'blank', 'unreadable', 'partial'] },
  assessment: { anyOf: [PHOTO_ASSESSMENT_SCHEMA, { type: 'null' }] },
})
const candidateDelta = exact({ content: { const: '' }, candidateId: uuid })
export const PHOTO_INCREMENTAL_DELTA_SCHEMA = {
  ...candidateDelta,
  properties: { ...candidateDelta.properties, firstBatch: { type: 'object', required: ['id', 'revision', 'pages', 'candidates'],
    properties: { id: uuid, revision, pages: { type: 'array' }, candidates: { type: 'array' } } } },
}
const photoEditAnswerFields = { expectedRevision: revision, expectedBatchRevision: revision, requestId, answer: text(8000) }
export const PHOTO_EDIT_ANSWER_COMMAND_SCHEMA = { ...exact(photoEditAnswerFields), properties: { ...photoEditAnswerFields, confirmProtectedRevision: { const: true } } }
const photoSaveFields = { expectedRevision: revision, expectedBatchRevision: revision, requestId }
export const PHOTO_SAVE_COMMAND_SCHEMA = exact(photoSaveFields)
export const PHOTO_RECORD_COMMAND_SCHEMA = { ...PHOTO_SAVE_COMMAND_SCHEMA, properties: { ...photoSaveFields, confirmCorrectedSource: { const: true } } }
export const PHOTO_COMPLETE_SELECTION_SCHEMA = { ...exact({ expectedRevision: revision, requestId }), properties: { expectedRevision: revision, requestId, discardRemaining: { type: 'boolean' } } }
export const PHOTO_SAVED_RESULT_SCHEMA = exact({ candidateId: uuid, savedQuestionId: uuid })
export const PHOTO_SAVED_QUESTION_SCHEMA = exact({ id: uuid, notebookId: { anyOf: [revision, { type: 'null' }] }, createdAt: text(40, 1), batchId: uuid, batchRevision: revision, revision, sessionId: nullableUuid, card: PHOTO_REVIEW_CARD_SCHEMA, assessment: PHOTO_ASSESSMENT_SCHEMA })
export const PHOTO_SAVED_LIST_SCHEMA = { type: 'array', items: PHOTO_SAVED_QUESTION_SCHEMA }
export const PHOTO_REVIEW_COMMAND_SCHEMA = exact({ expectedRevision: revision, expectedBatchRevision: revision, requestId, card: PHOTO_REVIEW_CARD_SCHEMA, assessment: PHOTO_ASSESSMENT_SCHEMA, decision: { enum: ['pending', 'collect', 'correct', 'excluded'] } })
export const PHOTO_SOURCE_SCHEMA = exact({ kind: { const: 'whole_page' }, pageId: text(36, 36), questionKey: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' }, questionNo: text(80, 1) })
export const PHOTO_REVIEW_SCHEMA = exact({ model: PHOTO_ASSESSMENT_SCHEMA, current: PHOTO_ASSESSMENT_SCHEMA, decision: { enum: ['pending', 'collect', 'correct', 'excluded'] } })
const pageAgentFields = { status: { enum: ['running', 'ready', 'failed', 'uncertain', 'cancelled'] }, requestId, deadlineAt: text(40, 1), message: { anyOf: [text(1000), { type: 'null' }] } }
export const PHOTO_PAGE_AGENT_SCHEMA = { ...exact(pageAgentFields), properties: { ...pageAgentFields, region: exact({ x: { type: 'integer', minimum: 0 }, y: { type: 'integer', minimum: 0 }, width: revision, height: revision }), visibleCandidateIds: { type: 'array', items: uuid, maxItems: 20, uniqueItems: true }, questionFrames: { type: 'array', maxItems: 20, items: exact({ candidateId: uuid, regions: { type: 'array', minItems: 1, maxItems: 21, items: exact({ pageId: uuid, rect: exact({ x: { type: 'integer', minimum: 0 }, y: { type: 'integer', minimum: 0 }, width: revision, height: revision }) }) } }) } } }

/** Schema for the new serialized fields, composed with the existing BatchView by providers. */
export const PHOTO_AGENT_VIEW_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#', type: 'object', required: ['pages', 'candidates'],
  properties: {
    pages: { type: 'array', items: { type: 'object', properties: { agent: { anyOf: [PHOTO_PAGE_AGENT_SCHEMA, { type: 'null' }] } } } },
    candidates: { type: 'array', items: { type: 'object', properties: { possibleDuplicate: { type: 'boolean' }, revisionNeedsReview: { const: true }, savedQuestionId: nullableUuid, displayRegions: { type: 'array', maxItems: 20, items: exact({ pageId: uuid, rect: exact({ x: { type: 'integer', minimum: 0 }, y: { type: 'integer', minimum: 0 }, width: revision, height: revision }) }) }, source: { anyOf: [PHOTO_SOURCE_SCHEMA, { type: 'null' }] }, review: { anyOf: [PHOTO_REVIEW_SCHEMA, { type: 'null' }] } } } },
  },
} as const

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const keys = (value: Record<string, unknown>, names: string[]) => Object.keys(value).length === names.length && names.every(key => Object.prototype.hasOwnProperty.call(value, key))
const string = (value: unknown, max: number, nonempty = false): value is string => typeof value === 'string' && value.length <= max && (!nonempty || !!value.trim())
const positive = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0
const isUuid = (value: unknown): value is string => typeof value === 'string' && new RegExp(uuid.pattern).test(value)
export function decodePhotoEditAnswerCommand(value: unknown): PhotoEditAnswerCommand | null {
  if (!object(value)) return null
  const { answer, confirmProtectedRevision, ...fields } = value
  if (!string(answer, 8000) || (confirmProtectedRevision !== undefined && confirmProtectedRevision !== true)) return null
  const command = decodePhotoSaveCommand(fields)
  return command ? { ...command, answer, ...(confirmProtectedRevision ? { confirmProtectedRevision } : {}) } : null
}
export function decodePhotoRecordCommand(value: unknown): PhotoRecordCommand | null {
  if (!object(value)) return null
  const { confirmCorrectedSource, ...fields } = value
  if (confirmCorrectedSource !== undefined && confirmCorrectedSource !== true) return null
  const command = decodePhotoSaveCommand(fields)
  return command ? { ...command, ...(confirmCorrectedSource ? { confirmCorrectedSource } : {}) } : null
}
export function decodePhotoSaveCommand(value: unknown): PhotoSaveCommand | null {
  if (!object(value) || !keys(value, ['expectedRevision', 'expectedBatchRevision', 'requestId']) || !positive(value.expectedRevision) || !decodePhotoTranscribeCommand({ expectedBatchRevision: value.expectedBatchRevision, requestId: value.requestId })) return null
  return value as PhotoSaveCommand
}
export function decodePhotoCompleteSelection(value: unknown): PhotoCompleteSelectionCommand | null {
  if (!object(value)) return null
  const fields = Object.prototype.hasOwnProperty.call(value, 'discardRemaining') ? ['expectedRevision', 'requestId', 'discardRemaining'] : ['expectedRevision', 'requestId']
  if (!keys(value, fields) || fields.length === 3 && typeof value.discardRemaining !== 'boolean' || !decodePhotoTranscribeCommand({ expectedBatchRevision: value.expectedRevision, requestId: value.requestId })) return null
  return value as PhotoCompleteSelectionCommand
}
export function decodePhotoSavedResult(value: unknown): PhotoSavedResult | null {
  return object(value) && keys(value, ['candidateId', 'savedQuestionId']) && isUuid(value.candidateId) && isUuid(value.savedQuestionId) ? value as PhotoSavedResult : null
}
export function decodePhotoSavedList(value: unknown): PhotoSavedQuestion[] | null {
  if (!Array.isArray(value) || !value.every(item => object(item) && keys(item, ['id', 'notebookId', 'createdAt', 'batchId', 'batchRevision', 'revision', 'sessionId', 'card', 'assessment']) && isUuid(item.id) && (item.notebookId === null || positive(item.notebookId)) && string(item.createdAt, 40, true) && isUuid(item.batchId) && positive(item.batchRevision) && positive(item.revision) && (item.sessionId === null || isUuid(item.sessionId)) && decodePhotoReviewCard(item.card) && decodePhotoAssessment(item.assessment))) return null
  return value as PhotoSavedQuestion[]
}
export function decodePhotoTranscribeCommand(value: unknown): PhotoTranscribeCommand | null {
  if (!object(value) || !keys(value, ['expectedBatchRevision', 'requestId']) || !positive(value.expectedBatchRevision) || typeof value.requestId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.requestId)) return null
  return value as PhotoTranscribeCommand
}
export function decodePhotoTranscribeStreamCommand(value: unknown): PhotoTranscribeStreamCommand | null {
  if (!object(value)) return null
  const fields = Object.prototype.hasOwnProperty.call(value, 'endAcquisition') ? ['expectedBatchRevision', 'requestId', 'stage', 'traceId', 'endAcquisition'] : ['expectedBatchRevision', 'requestId', 'stage', 'traceId']
  if (!keys(value, fields) || fields.length === 5 && typeof value.endAcquisition !== 'boolean' || value.stage !== 'photo_transcribe' || !isUuid(value.traceId) || !decodePhotoTranscribeCommand({ expectedBatchRevision: value.expectedBatchRevision, requestId: value.requestId })) return null
  return value as PhotoTranscribeStreamCommand
}
export function decodePhotoIncrementalStreamCommand(value: unknown): PhotoIncrementalStreamCommand | null {
  if (!object(value)) return null
  const { region, ...rest } = value
  const command = decodePhotoTranscribeStreamCommand(rest)
  if (!command) return null
  if (region === undefined) return command
  if (!object(region) || !keys(region, ['x', 'y', 'width', 'height']) || !Number.isSafeInteger(region.x) || Number(region.x) < 0 || !Number.isSafeInteger(region.y) || Number(region.y) < 0 || !positive(region.width) || !positive(region.height)) return null
  return { ...command, region: region as PhotoIncrementalStreamCommand['region'] }
}
export function decodePhotoAssessment(value: unknown): PhotoAssessment | null {
  if (!object(value) || !keys(value, ['verdict', 'correctAnswer', 'analysis']) || typeof value.verdict !== 'string' || !['correct', 'wrong', 'pending'].includes(value.verdict) || !string(value.correctAnswer, 4000) || !string(value.analysis, 8000)) return null
  return value as PhotoAssessment
}
export function decodePhotoReviewCard(value: unknown): PhotoReviewCard | null {
  if (!object(value) || !keys(value, ['title', 'type', 'subject', 'options', 'userAnswer']) || !string(value.title, 16000, true) || typeof value.type !== 'string' || !photoQuestionTypes.includes(value.type) || !(value.subject === null || string(value.subject, 80)) || !string(value.userAnswer, 8000) || !Array.isArray(value.options) || value.options.length > 8) return null
  if (!value.options.every(option => object(option) && keys(option, ['label', 'content']) && string(option.label, 10, true) && string(option.content, 4000, true))) return null
  return value as PhotoReviewCard
}
export function decodePhotoProgressCard(value: unknown): PhotoProgressCard | null {
  if (!object(value) || !keys(value, ['pageId', 'requestId', 'questionKey', 'questionNo', 'card', 'answerStatus', 'assessment'])
    || !isUuid(value.pageId) || typeof value.requestId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.requestId)
    || typeof value.questionKey !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(value.questionKey)
    || !string(value.questionNo, 80, true) || !decodePhotoReviewCard(value.card)
    || typeof value.answerStatus !== 'string' || !['readable', 'blank', 'unreadable', 'partial'].includes(value.answerStatus)
    || !(value.assessment === null || decodePhotoAssessment(value.assessment))) return null
  const card = decodePhotoReviewCard(value.card)!
  if (['single_choice', 'multiple_choice'].includes(card.type) && card.options.length < 2) return null
  return value as PhotoProgressCard
}
export function decodePhotoReviewCommand(value: unknown): PhotoReviewCommand | null {
  if (!object(value) || !keys(value, ['expectedRevision', 'expectedBatchRevision', 'requestId', 'card', 'assessment', 'decision']) || !positive(value.expectedRevision) || !decodePhotoTranscribeCommand({ expectedBatchRevision: value.expectedBatchRevision, requestId: value.requestId }) || !decodePhotoReviewCard(value.card) || !decodePhotoAssessment(value.assessment) || typeof value.decision !== 'string' || !['pending', 'collect', 'correct', 'excluded'].includes(value.decision)) return null
  const assessment = decodePhotoAssessment(value.assessment)!, card = decodePhotoReviewCard(value.card)!
  if (value.decision === 'collect' && (assessment.verdict !== 'wrong' || !assessment.correctAnswer.trim() || !assessment.analysis.trim() || !card.userAnswer.trim())) return null
  if (value.decision === 'correct' && assessment.verdict !== 'correct') return null
  return value as PhotoReviewCommand
}

/** Opt-in diagnostic metadata; offsets are relative to this server request, never wall-clock times. */
export const PHOTO_TIMING_PHASES = ['before_handler', 'request_read_at', 'run_claimed_at', 'model_prepare', 'model_image', 'model_request_at', 'model_headers_at', 'model_first_chunk_at', 'model_first_delta_at', 'model_first_arguments_at', 'model_first_card_at', 'preview_sent_at', 'first_candidate_validated_at', 'first_candidate_committed_at', 'model_stream_end_at', 'agent_total', 'agent_checks', 'tool_database', 'result_read_at'] as const
export type PhotoServerTiming = { elapsedMs: number; phases: Partial<Record<typeof PHOTO_TIMING_PHASES[number], number>> }
export const PHOTO_SERVER_TIMING_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['elapsedMs', 'phases'],
  properties: { elapsedMs: { type: 'integer', minimum: 0, maximum: 600000 }, phases: {
    type: 'object', additionalProperties: false,
    properties: Object.fromEntries(PHOTO_TIMING_PHASES.map(name => [name, { type: 'integer', minimum: 0, maximum: 600000 }])),
  } },
}
export const PHOTO_TIMING_DELTA_SCHEMA = exact({ content: { const: '' }, diagnosticOnly: { const: true }, photoTiming: PHOTO_SERVER_TIMING_SCHEMA })
export function decodePhotoServerTiming(value: unknown): PhotoServerTiming | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const item = value as PhotoServerTiming
  const valid = (n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 600000
  if (Object.keys(item).sort().join() !== 'elapsedMs,phases' || !valid(item.elapsedMs) || !item.phases || typeof item.phases !== 'object' || Array.isArray(item.phases)) return null
  if (Object.entries(item.phases).some(([key, n]) => !(PHOTO_TIMING_PHASES as readonly string[]).includes(key) || !valid(n))) return null
  return { elapsedMs: item.elapsedMs, phases: { ...item.phases } }
}
