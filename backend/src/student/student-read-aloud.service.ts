import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash } from 'crypto'
import { SPEECH_SYNTHESIS_PORT, type SpeechSynthesisPort } from '../learning-core/ports/speech-synthesis.port'

type ReadAloudRequest = {
  sourceType?: unknown
  sourceRef?: unknown
  readableBlockRef?: unknown
  contentVersion?: unknown
}

@Injectable()
export class StudentReadAloudService {
  constructor(
    @Inject('PRISMA') private readonly prisma: any,
    @Inject(SPEECH_SYNTHESIS_PORT) private readonly speech: SpeechSynthesisPort,
  ) {}

  async synthesize(userId: number, sessionId: number, body: ReadAloudRequest) {
    const messageId = this.messageId(body.sourceRef)
    const paragraphIndex = this.paragraphIndex(body.readableBlockRef)
    const contentVersion = this.text(body.contentVersion, 64)
    if (body.sourceType !== 'assistant_message' || !contentVersion) throw new BadRequestException('朗读内容无效')

    const message = await this.prisma.chatMessage.findFirst({
      where: { id: messageId, sessionId, role: 'assistant', session: { userId } },
      select: { content: true, createdAt: true },
    })
    if (!message) throw new NotFoundException('可朗读内容不存在')
    if (message.createdAt.toISOString() !== contentVersion) throw new BadRequestException('朗读内容已更新，请重新打开对话')

    const text = englishParagraphs(message.content)[paragraphIndex]
    if (!text) throw new BadRequestException('该内容不可朗读')
    const result = await this.speech.synthesize({
      modelAlias: String(process.env.AI_GATEWAY_TTS_MODEL_ALIAS || '').trim(),
      text,
      voice: 'bf_emma',
      locale: 'en-GB',
    })
    return {
      ...result,
      etag: createHash('sha256').update(String(messageId) + ':' + String(paragraphIndex) + ':' + contentVersion).digest('hex'),
    }
  }

  private messageId(value: unknown) {
    const match = this.text(value, 64)?.match(/^chat-message:([1-9]\d*)$/)
    if (!match) throw new BadRequestException('朗读来源无效')
    return Number(match[1])
  }

  private paragraphIndex(value: unknown) {
    const match = this.text(value, 64)?.match(/^english-paragraph:(\d{1,4})$/)
    if (!match) throw new BadRequestException('朗读段落无效')
    return Number(match[1])
  }

  private text(value: unknown, maxLength: number) {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength ? value.trim() : undefined
  }
}

function englishParagraphs(content: string): string[] {
  const visible = content
    .replace(/\[AI_COACH_ANSWER\][\s\S]*?\[\/AI_COACH_ANSWER\]/g, '')
    .split('[AI_COACH_QUESTION]')[0]
  return visible
    .split(/\n\s*\n/)
    .map(paragraph => paragraph.replace(/^\s{0,3}(?:#{1,6}|[-*+] |\d+\. )\s*/gm, '').replace(/[*_\`>#]/g, '').replace(/\s+/g, ' ').trim())
    .filter(paragraph => /[A-Za-z]{2,}/.test(paragraph) && !/[\u3400-\u9fff]/.test(paragraph))
}
