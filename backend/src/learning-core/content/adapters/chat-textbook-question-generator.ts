import type { ChatCompletionPort } from '../../ports/chat-completion.port'
import type { TextbookQuestionGenerator } from '../implementation/lesson-grounded-question-supply'

/** AI Gateway adapter: model output is untrusted JSON and carries no source identity. */
export class ChatTextbookQuestionGenerator implements TextbookQuestionGenerator {
  constructor(private readonly chat: ChatCompletionPort, private readonly modelAlias: string | undefined) {}

  async generate(input: Parameters<TextbookQuestionGenerator['generate']>[0]): Promise<unknown> {
    if (typeof this.modelAlias !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(this.modelAlias)) {
      throw new Error('TEXTBOOK_QUESTION_MODEL_UNAVAILABLE')
    }
    const result = await this.chat.complete({
      modelAlias: this.modelAlias,
      messages: [
        {
          role: 'system',
          content: '你是数学题目生成器。只依据给出的教材摘录生成一题。不得声称是真题、教材原题或高频题；不得输出来源、页码、引用或 Markdown。只输出一个 JSON 对象，字段为 type、stem、answer、answerValidation、analysis（可选）、difficulty、options（选择题必填）。answerValidation 必须是 {"kind":"exact","expected":"答案"} 或 {"kind":"rubric","points":["评分点"]}。',
        },
        {
          role: 'user',
          content: JSON.stringify({
            sourceType: input.sourceType,
            lessonRef: input.lessonRef,
            knowledgePointRef: input.knowledgePointRef,
            textbookExcerpts: input.excerpts.map(excerpt => ({ text: excerpt.text.slice(0, 2500), ...(excerpt.pageNumber === undefined ? {} : { pageNumber: excerpt.pageNumber }) })),
          }),
        },
      ],
      maxTokens: 1200,
      temperature: 0,
      topP: 1,
    })
    if (!result.content.trim()) throw new Error('TEXTBOOK_QUESTION_MODEL_RESPONSE_INVALID')
    try {
      const parsed = JSON.parse(result.content)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid')
      return parsed
    } catch {
      throw new Error('TEXTBOOK_QUESTION_MODEL_RESPONSE_INVALID')
    }
  }
}
