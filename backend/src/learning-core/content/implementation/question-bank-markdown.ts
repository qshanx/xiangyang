import { LearningCoreError } from '../../public/v1/errors'

export type MarkdownImportedQuestion = {
  ordinal: number
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'
  title: string
  analysis: string
  correctAnswer: string
  difficulty: 1 | 2 | 3
  options: Array<{ label: string; content: string; isCorrect: number }>
}

/** The fixed, local-Skill export format accepted by teacher task publishing. */
export function parseQuestionBankMarkdown(markdown: unknown): MarkdownImportedQuestion[] {
  if (typeof markdown !== 'string' || markdown.length === 0 || markdown.length > 300_000) invalid('题库 Markdown 文件无效')
  const source = markdown.replace(/\r\n?/g, '\n').trim()
  if (!source.startsWith('---\nformat: xiangyang-question-bank/v1\n---\n')) invalid('题库 Markdown 缺少固定格式声明')
  const sections = [...source.matchAll(/^## Q(\d{3,})\s*$/gm)]
  if (!sections.length || sections.length > 200) invalid('题库 Markdown 至少包含 1 道且不超过 200 道题')
  const seen = new Set<number>()
  return sections.map((heading, index) => {
    const ordinal = Number(heading[1])
    if (!Number.isSafeInteger(ordinal) || ordinal < 1 || seen.has(ordinal)) invalid('题目编号必须唯一且有效')
    seen.add(ordinal)
    const start = heading.index! + heading[0].length
    const end = index + 1 < sections.length ? sections[index + 1].index! : source.length
    return parseSection(ordinal, source.slice(start, end))
  })
}

function parseSection(ordinal: number, raw: string): MarkdownImportedQuestion {
  const fields: Record<string, string> = {}
  const options: Array<{ label: string; content: string; isCorrect: number }> = []
  const lines = raw.split('\n').map(line => line.trim()).filter(line => line && line !== '---')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line === 'options:') {
      while (index + 1 < lines.length && /^[A-Z]:\s*\S/.test(lines[index + 1])) {
        const option = /^([A-Z]):\s*(.+)$/.exec(lines[++index])!
        if (options.some(value => value.label === option[1])) invalid(`第 ${ordinal} 题选项重复`)
        options.push({ label: option[1], content: option[2].trim(), isCorrect: 0 })
      }
      continue
    }
    const field = /^(type|difficulty|stem|answer|analysis):\s*(.+)$/.exec(line)
    if (!field || fields[field[1]] !== undefined) invalid(`第 ${ordinal} 题字段格式无效`)
    fields[field[1]] = field[2].trim()
  }
  const type = fields.type
  if (!['single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(type)
    || !fields.stem || !fields.answer || !fields.analysis || !/^[123]$/.test(fields.difficulty || '')) invalid(`第 ${ordinal} 题信息不完整`)
  const answers = fields.answer.split(',').map(value => value.trim()).filter(Boolean)
  if (type === 'fill_blank') {
    if (options.length) invalid(`第 ${ordinal} 题填空题不能包含选项`)
  } else if (options.length < 2 || answers.length < 1 || (type !== 'multiple_choice' && answers.length !== 1)
    || !answers.length || answers.some(answer => !options.some(option => option.label === answer))) {
    invalid(`第 ${ordinal} 题答案或选项无效`)
  }
  for (const option of options) option.isCorrect = answers.includes(option.label) ? 1 : 0
  return { ordinal, type: type as MarkdownImportedQuestion['type'], title: fields.stem, analysis: fields.analysis, correctAnswer: fields.answer, difficulty: Number(fields.difficulty) as 1 | 2 | 3, options }
}

function invalid(message: string): never { throw new LearningCoreError('invalid_command', message) }
