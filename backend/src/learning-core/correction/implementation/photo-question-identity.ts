import { createHash } from 'node:crypto'

const types = new Set(['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer'])
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown) => typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : ''

/** Exact text identity only. Unknown/necessary visual material is not safely comparable. */
export function photoQuestionIdentity(value: unknown): string | null {
  if (!plain(value)) return null
  const title = text(value.title), type = text(value.type), subject = text(value.subject)
  if (!title || !subject || !types.has(type)) return null
  if (value.requiresDiagram === true || value.diagram != null || text(value.diagramDescription)
    || ['image', 'images', 'imageUrl', 'image_url', 'attachments', 'material', 'materials'].some(key => value[key] != null)
    || /如图|下图|上图|见图|图示|图中|下表|上表|表中|!\[|<img\b|data:image\//i.test(title)) return null
  if (plain(value.recognitionEvidence) && value.recognitionEvidence.complete === false) return null
  if (!Array.isArray(value.options)) return null
  const options: Array<{ label: string; content: string }> = []
  for (const option of value.options) {
    if (!plain(option)) return null
    const label = text(option.label), content = text(option.content)
    if (!label || !content || options.some(item => item.label === label)
      || /!\[|<img\b|data:image\//i.test(content)) return null
    options.push({ label, content })
  }
  if (['choice', 'single_choice', 'multiple_choice'].includes(type) && (options.length < 2 || options.length > 8)) return null
  return createHash('sha256').update(JSON.stringify({ title, type, subject, options })).digest('hex')
}

/** Historical catalog questions can participate only when their complete material is textual. */
export function photoStoredQuestionIdentity(row: {
  uploadCoachCard: unknown
  question: { title: string; type: string; content: unknown; subject: { name: string } | null; options: Array<{ label: string; content: string }> }
}): string | null {
  const content = row.question.content
  if (!plain(content) || Object.keys(content).some(key => !['schemaVersion', 'publicAttribution', 'knowledgePoints', 'format'].includes(key))) return null
  if (row.uploadCoachCard != null) return photoQuestionIdentity(row.uploadCoachCard)
  return photoQuestionIdentity({ ...row.question, subject: row.question.subject?.name })
}
