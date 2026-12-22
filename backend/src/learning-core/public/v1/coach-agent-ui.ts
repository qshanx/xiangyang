/** Five-number summaries only: whiskers denote the minimum and maximum. */
export type CoachBoxPlot = { kind: 'box-plot'; groups: Array<{ label: string; values: [number, number, number, number, number] }> }

export function decodeCoachBoxPlot(value: unknown): CoachBoxPlot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  if (input.kind !== 'box-plot' || Object.keys(input).some(key => key !== 'kind' && key !== 'groups')) return null
  if (!Array.isArray(input.groups) || input.groups.length < 1 || input.groups.length > 2) return null
  for (const group of input.groups) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) return null
    const item = group as Record<string, unknown>
    if (Object.keys(item).some(key => key !== 'label' && key !== 'values') || typeof item.label !== 'string' || !item.label.trim() || item.label.length > 40) return null
    const values = item.values
    if (!Array.isArray(values) || values.length !== 5 || values.some(n => typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1000000)) return null
    if (values.some((n, i) => i > 0 && n < values[i - 1])) return null
  }
  return input as CoachBoxPlot
}

/** Portable wire contract shared by the business owner and Vue. No runtime service imports. */
export const COACH_AGENT_UI_VERSION = 2 as const
export const COACH_COMPONENT_VERSION = '03c-components-v1' as const
export const COACH_SCENE_VERSION = 'scene-v1' as const
export const COACH_COMPONENTS_WITH_FIGURES = `${COACH_COMPONENT_VERSION}+${COACH_SCENE_VERSION}` as const

export const declineGraphics = /(?<!不是|并非|没说|没有说)(?:不(?:看|画|显示|展示)(?:任何|这[种幅张])?图|(?:不要|不用|别|无需|不需要|不想要?|不必|禁止|取消)[^，。；,;!?！？\n]{0,12}(?:图|指标|卡片))/
export const onlyTable = /只(?:要|需要?|用|给我?|显示|保留|做|输出|想看)(?:一张|一个)?表/

export function declinesCoachGraphics(input: string) {
  return declineGraphics.test(input.replace(/\s+/g, ''))
}

// This only limits presentation. The server owns teaching intent and disclosure.
export function prefersPlain(input: string) {
  // A newline can start a new instruction or simply wrap a sentence. Check
  // both for standalone requests, but keep negatives and their objects together.
  const parts = input.replace(/\s+/g, '').split(/[，,。.!！?？；;：:]/)
  const plainRequest = (part: string) => {
    const form = part.replace(/^(?:请|这次|就|直接|只需|麻烦|我想|我只想|希望|可以|能否|能不能|你能|你可以)*(?:用|给我|看|使用)?/, '')
    return /^纯(?:文字|文本)(?:$|讲|说|解|回|答|写|来|就|即可)/.test(form) ||
      /^(?:文字|文本)(?:讲解|说明|解释|回复|回答)?(?:就好|就行|即可|就够了)$/.test(form)
  }
  if (parts.some(plainRequest) || /[\r\n\u2028\u2029]/.test(input) &&
    input.split(/[，,。.!！?？；;：:\r\n\u2028\u2029]/).some(line => plainRequest(line.replace(/\s+/g, '')))) return true
  for (const part of parts) {
    if (/(?<!不要|不用|别|无需|不必|不想|不)只(?:用|回|看|要|给我?)(?:纯?文字|纯?文本|一句话?)|(?:不要|不用|别|无需|不需要|不想要?)(?:再)?(?:使用|用|做|生成|给我)?(?:任何)?表格/.test(part)) return true
  }
  for (const part of parts.reverse()) {
    if (/(?:不要|不用|不需要|不想要?|不必|别|无需|不是要|没(?:有)?让|不(?=给))[^提示]{0,12}提示/.test(part)) return false
    if (/(?:不要|别|不用|无需)(?:直接)?(?:告诉|说出?|给|透露)我?(?:最终)?答案/.test(part)
      || /(?:给我[^提示]{0,20}|给(?:一?[点个些]点?)?(?:小|思路)?|只(?:需)?要(?:一[个点条])?(?:小|简短的?)?|一点|能|请|只|^)提示(?:我)?(?:一下|下|当前这?一步|这一步|下一步)?(?:吧|呀|呢|吗|就好|就行|即可|就可以了?|可以吗)?$/.test(part)) return true
  }
  return false
}

// Negative intent can remove a capability. No keywords grant a drawing.
export function coachReplyVersion(version: string | undefined, input: string, suppress = false) {
  if (version !== COACH_COMPONENTS_WITH_FIGURES) return version
  return suppress || prefersPlain(input) || declinesCoachGraphics(input) || onlyTable.test(input)
    ? COACH_COMPONENT_VERSION : version
}

// Reserved scene definitions are single-line metadata. An Agent can split
// even the marker itself. Keep original offsets while hiding only the broken
// definition and its JSON continuation. Speech skips every declaration,
// including complete ones with English captions.
export function maskSceneDeclarations(content: string, target: readonly number[] | 'speech') {
  if (!content.includes('[xy1-scene-inline]')) return content
  const jsonLine = /^\s*(?:["'{}\[\],]|(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)\s*(?:[,\]}]|$))/
  let fence = '', continuation = false
  return content.replace(/[^\n]+/g, (line, start: number) => {
    if (fence) {
      if (line.trim().length >= fence.length && [...line.trim()].every(c => c === fence[0])) fence = ''
      return line
    }
    fence = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1] || ''
    if (/^ {0,3}\[xy1-scene-inline\]:\s*#xy/.test(line)) {
      continuation = !/}\s*'\s*$/.test(line)
      if (target !== 'speech' && !continuation && !target.some(i => i > start && i < start + line.length)) return line
    } else {
      continuation = continuation && jsonLine.test(line)
      if (!continuation) return line
      if (/'\s*$/.test(line)) continuation = false
    }
    return ' '.repeat(line.length)
  })
}

export const COACH_COMPONENT_REFRESH_MS = 60_000 as const

/** Eligibility for ordinary coach pages. Both timestamps are server Unix milliseconds. */
export type CoachComponentAccess =
  | { learning: false; wrong: false }
  | { version: typeof COACH_COMPONENT_VERSION; learning: boolean; wrong: boolean; serverTime: number; expiresAt: number; refreshAfterMs?: typeof COACH_COMPONENT_REFRESH_MS }

export function coachComponentLifetime(value: unknown, coach: 'learning' | 'wrong'): number {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 0
  const grant = value as Record<string, unknown>
  const renewable = 'refreshAfterMs' in grant
  if (Object.keys(grant).length !== (renewable ? 6 : 5) || grant.version !== COACH_COMPONENT_VERSION ||
    typeof grant.learning !== 'boolean' || typeof grant.wrong !== 'boolean' || !grant[coach] ||
    !Number.isSafeInteger(grant.serverTime) || !Number.isSafeInteger(grant.expiresAt)) return 0
  const start = Number(grant.serverTime), end = Number(grant.expiresAt)
  if (renewable && (grant.refreshAfterMs !== COACH_COMPONENT_REFRESH_MS || end - start !== 2 * COACH_COMPONENT_REFRESH_MS)) return 0
  return start > 0 && end > start ? end - start : 0
}

/** Student-only synthetic acceptance receipts. No account fields or provider balance. */
export type CoachCheckKind = 'learning' | 'wrong'
export type CoachCheckTurn = { question: string; claimed: boolean; answer: string | null }
export type CoachPresentationCheck =
  | { state: 'inactive' | 'expired' | 'revoked' }
  | { state: 'active'; expiresAt: string; wrongQuestionId: number; learning: CoachCheckTurn; wrong: CoachCheckTurn }
export type CoachUiVersion = 1 | 2
export type CoachUiBlock =
  | { id: string; type: 'choice'; purpose: 'diagnostic' | 'practice'; prompt: string; options: Array<{ id: string; label: string }>; allowNotes?: boolean }
  | { id: string; type: 'fill_blank'; purpose: 'diagnostic' | 'practice'; prompt: string; fields: Array<{ id: string; label: string }>; allowNotes?: boolean }
  | { id: string; type: 'flow'; title: string; nodes: Array<{ id: string; label: string }>; edges: Array<{ from: string; to: string; label?: string }> }
  | { id: string; type: 'steps'; title: string; items: Array<{ title: string; description: string }> }
  | { id: string; type: 'math'; title: string; format: 'geometry' | 'math-diagram'; source: string }

export type CoachUiInput = { layout: 'stack' | 'grid'; blocks: CoachUiBlock[]; replaces?: string }
export type CoachUiAnswer = {
  blockId: string
  optionId?: string; values?: Record<string, string>; notes?: string
}
export type CoachUiSubmission =
  | (CoachUiAnswer & { presentationId: string; version: 1; requestId: string; answers?: never })
  | { presentationId: string; version: 2; requestId: string; answers: CoachUiAnswer[]; blockId?: never; optionId?: never; values?: never; notes?: never }
export type CoachUiReceipt = CoachUiSubmission & { savedAt: string }
export type CoachUiPresentation = CoachUiInput & {
  id: string; version: CoachUiVersion; afterTextOffset: number; status: 'active' | 'superseded'
  submissions: CoachUiReceipt[]
}
export type CoachAgentUi = { version: CoachUiVersion; presentations: CoachUiPresentation[]; illustration?: string }
export type CoachAgentUiUpdate = { messageId: number | string; agentUi: CoachAgentUi }

type Schema = Record<string, any>
const text = (maxLength = 2000): Schema => ({ type: 'string', minLength: 1, maxLength })
const id: Schema = { ...text(100), pattern: '^(?!(?:__proto__|constructor|prototype)$)[A-Za-z0-9_.:-]+$' }
const object = (properties: Record<string, Schema>, required = Object.keys(properties)): Schema => ({ type: 'object', properties, required, additionalProperties: false })
const array = (items: Schema, minItems: number, maxItems: number): Schema => ({ type: 'array', items, minItems, maxItems })
const literal = (value: string | number): Schema => ({ const: value })
const purpose: Schema = { enum: ['diagnostic', 'practice'] }
const labelled = object({ id, label: text(500) })
const blockSchema: Schema = { anyOf: [
  object({ id, type: literal('choice'), purpose, prompt: text(), options: array(labelled, 2, 8), allowNotes: { type: 'boolean' } }, ['id', 'type', 'purpose', 'prompt', 'options']),
  object({ id, type: literal('fill_blank'), purpose, prompt: text(), fields: array(labelled, 1, 8), allowNotes: { type: 'boolean' } }, ['id', 'type', 'purpose', 'prompt', 'fields']),
  object({ id, type: literal('flow'), title: text(200), nodes: array(labelled, 1, 12), edges: array(object({ from: id, to: id, label: text(100) }, ['from', 'to']), 0, 24) }),
  object({ id, type: literal('steps'), title: text(200), items: array(object({ title: text(200), description: text() }), 1, 12) }),
  object({ id, type: literal('math'), title: text(200), format: { enum: ['geometry', 'math-diagram'] }, source: text(8000) }),
] }

/** Standard JSON Schema; the model tool parameters and both wire decoders consume this definition. */
export const coachUiInputSchema: Schema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  ...object({ layout: { type: 'string', enum: ['stack', 'grid'] }, blocks: array(blockSchema, 1, 8), replaces: id }, ['layout', 'blocks']),
}
const answerProperties = {
  blockId: id, optionId: id, values: { type: 'object', maxProperties: 8, propertyNames: id, additionalProperties: text(2000) }, notes: { type: 'string', maxLength: 2000 },
}
const answerSchema = object(answerProperties, ['blockId'])
const blockSubmissionSchema: Schema = object({
  presentationId: id, version: literal(1), requestId: id,
  ...answerProperties,
}, ['presentationId', 'blockId', 'version', 'requestId'])
const groupSubmissionSchema = object({ presentationId: id, version: literal(2), requestId: id, answers: array(answerSchema, 1, 8) })
export const coachUiSubmissionSchema: Schema = { anyOf: [blockSubmissionSchema, groupSubmissionSchema] }
const receiptSchema = { anyOf: [blockSubmissionSchema, groupSubmissionSchema].map(schema => object({ ...schema.properties, savedAt: text(50) }, [...schema.required, 'savedAt'])) }
export const coachAgentUiSchema: Schema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  ...object({ version: { enum: [1, 2] },
    illustration: { ...text(85), pattern: '^(learning|wrong)[.][1-9][0-9]{0,9}[.][a-f0-9]{64}$' },
    presentations: array(object({
    ...coachUiInputSchema.properties, id, version: { enum: [1, 2] }, afterTextOffset: { type: 'integer', minimum: 0, maximum: 200000 },
    status: { enum: ['active', 'superseded'] }, submissions: array(receiptSchema, 0, 8),
  }, ['layout', 'blocks', 'id', 'version', 'afterTextOffset', 'status', 'submissions']), 0, 16) }, ['version', 'presentations']),
}

/** Additive fields on the existing send command; the legacy DTO still owns other fields. */
export const coachAgentRequestExtensionSchema: Schema = { anyOf: [
  object({ agentUiVersion: literal(1), agentSubmission: blockSubmissionSchema }, ['agentUiVersion']),
  object({ agentUiVersion: literal(2), agentSubmission: coachUiSubmissionSchema }, ['agentUiVersion']),
] }
export const coachAgentUiUpdateSchema: Schema = object({
  messageId: { anyOf: [{ type: 'integer', minimum: 1 }, id] }, agentUi: coachAgentUiSchema,
})
export const coachAgentUiEventSchema: Schema = object({
  agentUi: coachAgentUiSchema, agentUiUpdates: array(coachAgentUiUpdateSchema, 0, 16),
}, ['agentUi'])

/** Evaluates only the JSON Schema keywords used above; schemas never come from the client. */
function matches(schema: Schema, value: unknown, depth = 0): boolean {
  if (depth > 24) return false
  if ('const' in schema && value !== schema.const) return false
  if (schema.enum && !schema.enum.includes(value)) return false
  if (schema.anyOf && !schema.anyOf.some((child: Schema) => matches(child, value, depth + 1))) return false
  if (schema.type === 'string') {
    if (typeof value !== 'string' || value.length < (schema.minLength ?? 0) || value.length > (schema.maxLength ?? Infinity)) return false
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) return false
  }
  if (schema.type === 'boolean' && typeof value !== 'boolean') return false
  if (schema.type === 'integer' && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity))) return false
  if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < (schema.minItems ?? 0) || value.length > (schema.maxItems ?? Infinity)) return false
    if (!value.every(item => matches(schema.items, item, depth + 1))) return false
  }
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const row = value as Record<string, unknown>, keys = Object.keys(row)
    if (keys.length > (schema.maxProperties ?? Infinity) || (schema.required || []).some((key: string) => !Object.prototype.hasOwnProperty.call(row, key))) return false
    for (const key of keys) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) return false
      if (schema.propertyNames && !matches(schema.propertyNames, key, depth + 1)) return false
      const child = schema.properties && Object.prototype.hasOwnProperty.call(schema.properties, key) ? schema.properties[key] : undefined
      if (child ? !matches(child, row[key], depth + 1) : schema.additionalProperties === false) return false
      if (!child && typeof schema.additionalProperties === 'object' && !matches(schema.additionalProperties, row[key], depth + 1)) return false
    }
  }
  return true
}

function unique(values: string[]): boolean { return new Set(values).size === values.length }
export function decodeCoachUiInput(value: unknown): CoachUiInput | null {
  if (!matches(coachUiInputSchema, value)) return null
  const input = value as CoachUiInput
  if (!unique(input.blocks.map(block => block.id))) return null
  for (const block of input.blocks) {
    if (block.type === 'math' && block.format === 'math-diagram') {
      try {
        const source = JSON.parse(block.source)
        if (source && typeof source === 'object' && source.kind === 'box-plot' && !decodeCoachBoxPlot(source)) return null
      } catch { /* Existing math-diagram sources retain their previous behavior. */ }
    }
    if (block.type === 'choice' && !unique(block.options.map(option => option.id))) return null
    if (block.type === 'fill_blank' && !unique(block.fields.map(field => field.id))) return null
    if (block.type === 'flow' && (!unique(block.nodes.map(node => node.id)) || block.edges.some(edge => !block.nodes.some(node => node.id === edge.from) || !block.nodes.some(node => node.id === edge.to)))) return null
  }
  return input
}
export function decodeCoachUiSubmission(value: unknown): CoachUiSubmission | null {
  if (!matches(coachUiSubmissionSchema, value)) return null
  const submission = value as CoachUiSubmission
  return submission.version === 2 && !unique(submission.answers.map(answer => answer.blockId)) ? null : submission
}
export function isCoachUiVersion(value: unknown): value is CoachUiVersion { return value === 1 || value === 2 }
export function coachUiSubmissionAnswers(value: CoachUiSubmission): CoachUiAnswer[] {
  if (value.version === 2) return value.answers
  return [{ blockId: value.blockId, ...(value.optionId !== undefined ? { optionId: value.optionId } : {}), ...(value.values !== undefined ? { values: value.values } : {}), ...(value.notes !== undefined ? { notes: value.notes } : {}) }]
}
export function coachUiAnswerableBlocks(input: CoachUiInput) {
  return input.blocks.filter((block): block is Extract<CoachUiBlock, { type: 'choice' | 'fill_blank' }> => block.type === 'choice' || block.type === 'fill_blank')
}
export function decodeCoachAgentUi(value: unknown): CoachAgentUi | null {
  if (!matches(coachAgentUiSchema, value)) return null
  const ui = value as CoachAgentUi
  if (ui.illustration && (ui.version !== 2 || ui.presentations.length)) return null
  if (!unique(ui.presentations.map(item => item.id))) return null
  for (const item of ui.presentations) {
    if (item.version > ui.version) return null
    if (!decodeCoachUiInput({ layout: item.layout, blocks: item.blocks, ...(item.replaces ? { replaces: item.replaces } : {}) })) return null
    if (item.version === 1 && !unique(item.submissions.map(receipt => receipt.blockId!))) return null
    if (item.version === 2 && item.submissions.length > 1) return null
    if (item.submissions.some(receipt => receipt.presentationId !== item.id || receipt.version !== item.version || !validateCoachUiSubmission(item, receipt, true))) return null
  }
  return ui
}

/** Checks an answer against the stored card, never the client-supplied question/labels. */
export function validateCoachUiSubmission(presentation: CoachUiPresentation, value: CoachUiSubmission, reading = false): boolean {
  if (!reading && presentation.status !== 'active') return false
  if (value.presentationId !== presentation.id || value.version !== presentation.version) return false
  if (value.version === 2) {
    if (!Array.isArray(value.answers) || (!reading && presentation.submissions.length)) return false
    const blocks = coachUiAnswerableBlocks(presentation)
    if (!value.answers.every(answer => matches(answerSchema, answer))) return false
    if (!blocks.length || value.answers.length !== blocks.length || !unique(value.answers.map(answer => answer.blockId))) return false
    return value.answers.every(answer => validateBlockAnswer(presentation, answer))
  }
  if (!reading && presentation.submissions.some(receipt => receipt.blockId === value.blockId)) return false
  return validateBlockAnswer(presentation, value)
}
function validateBlockAnswer(presentation: CoachUiPresentation, answer: CoachUiAnswer): boolean {
  const block = presentation.blocks.find(item => item.id === answer.blockId)
  if (!block || (block.type !== 'choice' && block.type !== 'fill_blank') || (!block.allowNotes && answer.notes)) return false
  if (block.type === 'choice') return !answer.values && block.options.some(option => option.id === answer.optionId)
  return !answer.optionId && !!answer.values && Object.keys(answer.values).length === block.fields.length && block.fields.every(field => typeof answer.values?.[field.id] === 'string' && !!answer.values[field.id].trim())
}

// Neutralize Markdown image openers in text projections; raw cards and receipts stay unchanged.
const coachUiMarkdownText = (value: string): string => value.replace(/!\[/g, '&#33;[')

export function coachUiAnswerText(presentation: CoachUiPresentation, value: CoachUiSubmission): string {
  const answers = coachUiSubmissionAnswers(value)
  return coachUiMarkdownText(presentation.blocks.flatMap(block => {
    const value = answers.find(answer => answer.blockId === block.id)
    if (!value || (block.type !== 'choice' && block.type !== 'fill_blank')) return []
    const answer = block.type === 'choice' ? block.options.find(option => option.id === value.optionId)?.label : block.fields.map(field => `${field.label}：${value.values?.[field.id] || ''}`).join('；')
    return [`${block.prompt}\n我的回答：${answer || ''}${value.notes ? `\n补充：${value.notes}` : ''}`]
  }).join('\n\n'))
}

/** For clients without the versioned renderer. Text never activates model-authored images. */
export function coachUiText(input: CoachUiInput): string {
  return coachUiMarkdownText(input.blocks.map(block => {
    if (block.type === 'choice') return `${block.prompt}\n${block.options.map(option => `• ${option.label}`).join('\n')}`
    if (block.type === 'fill_blank') return `${block.prompt}\n${block.fields.map(field => `${field.label}：____`).join('\n')}`
    if (block.type === 'steps') return `${block.title}\n${block.items.map((item, index) => `${index + 1}. ${item.title}：${item.description}`).join('\n')}`
    if (block.type === 'flow') return `${block.title}\n${block.nodes.map(node => node.label).join('；')}\n${block.edges.map(edge => `${block.nodes.find(node => node.id === edge.from)?.label} → ${block.nodes.find(node => node.id === edge.to)?.label}${edge.label ? `（${edge.label}）` : ''}`).join('\n')}`
    if (block.format === 'math-diagram') {
      try {
        const plot = decodeCoachBoxPlot(JSON.parse(block.source))
        if (plot) return `${block.title}\n${plot.groups.map(group => `${group.label}：最小值、Q1、中位数、Q3、最大值分别为 ${group.values.join('、')}`).join('\n')}`
      } catch { /* Preserve existing fallback. */ }
    }
    return `${block.title}（图形请使用新版页面查看）`
  }).join('\n\n'))
}
