import type { ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import type { TextbookKnowledgePointCandidateGenerator } from './textbook-knowledge-point-candidate-supply'

/** AI Gateway adapter: model output remains an untrusted candidate-only payload. */
export class ChatTextbookKnowledgePointCandidateGenerator implements TextbookKnowledgePointCandidateGenerator {
  constructor(private readonly chat: ChatCompletionPort, private readonly modelAlias: string | undefined) {}

  async generate(input: Parameters<TextbookKnowledgePointCandidateGenerator['generate']>[0]): Promise<unknown> {
    if (typeof this.modelAlias !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(this.modelAlias)) {
      throw new Error('TEXTBOOK_KNOWLEDGE_POINT_MODEL_UNAVAILABLE')
    }
    const result = await this.chat.complete({
      modelAlias: this.modelAlias,
      messages: [
        {
          role: 'system',
          content: '你是教材知识点草稿生成器。只能依据给出的教材摘录，识别适合教学审核的原子知识点；不得把教材外常识、真题、高频或考情写入结果。只输出一个 JSON 对象：{"items":[{"sectionIndex":0,"name":"知识点名","description":"教材范围内的简要说明","difficulty":1}]}。sectionIndex 必须对应输入教材片段的序号；不得输出来源、页码、引用、Markdown 或其他字段。',
        },
        {
          role: 'user',
          content: JSON.stringify({
            lessonRef: input.lessonRef,
            textbookSections: input.sections.map((section, sectionIndex) => ({
              sectionIndex,
              excerpts: section.excerpts.map(excerpt => ({ text: excerpt.text.slice(0, 5000), ...(excerpt.pageNumber === undefined ? {} : { pageNumber: excerpt.pageNumber }) })),
            })),
          }),
        },
      ],
      maxTokens: 2400,
      temperature: 0,
      topP: 1,
    })
    if (!result.content.trim()) throw new Error('TEXTBOOK_KNOWLEDGE_POINT_MODEL_RESPONSE_INVALID')
    try {
      const parsed = JSON.parse(result.content)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid')
      return parsed
    } catch {
      throw new Error('TEXTBOOK_KNOWLEDGE_POINT_MODEL_RESPONSE_INVALID')
    }
  }
}
