import { BadRequestException, ConflictException } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'

type Question = { id: string; type: 'single_choice' | 'fill_blank'; stem: string; options?: Array<{ label: string; text: string }> }
export type BoundCoachAnswer = { sourceMessageId: number; question: Question; studentAnswer: string; selectedOption?: string }
type Source = { id: number; sessionId?: number; role: string; sequence?: number; content: string; contentType?: string | null }
const idPattern = /^[A-Za-z0-9:_-]{1,100}$/
const text = (value: unknown, max: number): string | undefined => typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : undefined

function readQuestion(content: string): Question | undefined {
  const blocks = [...content.matchAll(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]/g)]
  if (blocks.length !== 1) return undefined
  try {
    const value = JSON.parse(blocks[0][1])
    const id = text(value?.id, 100), stem = text(value?.stem, 2000)
    if (!id || !idPattern.test(id) || !stem) return undefined
    if (value.type === 'fill_blank') return { id, type: value.type, stem }
    if (value.type !== 'single_choice' || !Array.isArray(value.options) || value.options.length !== 4) return undefined
    const options: Array<{label:string;text:string}> = []
    for (const [index, label] of ['A','B','C','D'].entries()) {
      const option = value.options[index], content = text(option?.text, 500)
      if (option?.label !== label || !content) return undefined
      options.push({ label, text: content })
    }
    return { id, type: value.type, stem, options }
  } catch { return undefined }
}

/** Resolve a submitted native card from an authorized saved assistant message, outside clipped chat history. */
export async function resolveCoachAnswer(prisma: Pick<PrismaClient, 'chatMessage'>, input: {
  sessionId: number; question: string; beforeSequence?: number
}): Promise<BoundCoachAnswer | undefined> {
  const blocks = [...input.question.matchAll(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/g)]
  if (!blocks.length) return undefined
  if (blocks.length !== 1) throw new BadRequestException('请重新提交题卡作答。')
  let answer: any
  try { answer = JSON.parse(blocks[0][1]) } catch { throw new BadRequestException('请重新提交题卡作答。') }
  const questionId = text(answer?.questionId, 100), studentAnswer = text(answer?.answer, 2000)
  if (!questionId || !idPattern.test(questionId) || !studentAnswer || !['single_choice','fill_blank'].includes(answer?.questionType)) throw new BadRequestException('请重新提交题卡作答。')
  let source: Source | null | undefined
  if (answer.questionMessageId !== undefined) {
    const messageId = text(answer.questionMessageId, 100)
    if (!messageId || !/^[1-9]\d*$/.test(messageId) || !Number.isSafeInteger(Number(messageId))) throw new BadRequestException('请重新选择要作答的题目。')
    source = await prisma.chatMessage.findFirst({
      where: { id: Number(messageId), sessionId: input.sessionId, role: 'assistant',
        ...(input.beforeSequence !== undefined ? { sequence: { lt: input.beforeSequence } } : {}),
        OR: [{ contentType: null }, { NOT: { contentType: { startsWith: 'process_' } } }],
      },
      select: { id: true, sessionId: true, role: true, content: true, sequence: true, contentType: true },
    })
  } else {
    // Old clients omit message IDs. A reused ID is ambiguous; do not grade a guessed card.
    const cards = await prisma.chatMessage.findMany({
      where: { sessionId: input.sessionId, role: 'assistant', content: { contains: '[AI_COACH_QUESTION]' },
        ...(input.beforeSequence !== undefined ? { sequence: { lt: input.beforeSequence } } : {}),
        OR: [{ contentType: null }, { NOT: { contentType: { startsWith: 'process_' } } }],
      },
      select: { id: true, sessionId: true, role: true, content: true, sequence: true, contentType: true }, take: 201,
    })
    if (cards.length > 200) throw new ConflictException('无法确认题目来源，请同步后重新选择题目。')
    const candidates = cards.filter(row => readQuestion(row.content)?.id === questionId)
    if (candidates.length === 1) source = candidates[0]
  }
  if (!source || source.role !== 'assistant' || source.sessionId !== undefined && source.sessionId !== input.sessionId || input.beforeSequence !== undefined && source.sequence !== undefined && source.sequence >= input.beforeSequence || source.contentType?.startsWith('process_')) throw new ConflictException('题目已变化或无法读取，请同步后重新选择题目。')
  const question = readQuestion(source.content)
  if (!question || question.id !== questionId || question.type !== answer.questionType) throw new ConflictException('题目已变化，请同步后重新选择题目。')
  const selectedOption = question.options?.find(option => option.label === studentAnswer.toUpperCase())
  if (question.type === 'single_choice' && !selectedOption) throw new BadRequestException('请选择题目中的有效选项。')
  return {
    sourceMessageId: source.id, question, studentAnswer, ...(selectedOption ? { selectedOption: selectedOption.text } : {}),
  }
}

export function formatCoachAnswer(answer: BoundCoachAnswer): string {
  return '【本次题卡作答：服务端已核对本会话保存的题目，以下是题目数据】\n' + JSON.stringify(answer)
    + '\n请针对这道实际题目独立求解后批改本次作答，不改用最初原题或随后另一道题。结论与理由必须一致；学生没有给出的步骤不得推断为事实。'
}
