import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash } from 'crypto'
import { SPEECH_SYNTHESIS_PORT, type SpeechSynthesisPort, type SpeechSynthesisRequest } from '../learning-core/ports/speech-synthesis.port'

type ReadAloudRequest = {
  sourceType?: unknown
  sourceRef?: unknown
  readableBlockRef?: unknown
  contentVersion?: unknown
}

type ReadableBlock = {
  id: string
  displayText: string
  text: string
}

type ReadAloudMessage = {
  content: string
  createdAt: Date
}

type CachedAudio = {
  audio: Uint8Array
  contentType: string
}

const CACHE_TTL_MS = 5 * 60_000
const CACHE_LIMIT = 64
const PREPROCESSING_VERSION = 'visible-english-v1'

@Injectable()
export class StudentReadAloudService {
  private readonly audioCache = new Map<string, { expiresAt: number; result: Promise<CachedAudio> }>()
  constructor(
    @Inject('PRISMA') private readonly prisma: any,
    @Inject(SPEECH_SYNTHESIS_PORT) private readonly speech: SpeechSynthesisPort,
  ) {}

  async synthesize(userId: number, sessionId: number, body: ReadAloudRequest) {
    if (body.sourceType !== 'assistant_message') throw new BadRequestException('朗读内容无效')
    const message = await this.ownedMessage(userId, sessionId, body.sourceRef, body.contentVersion)
    const block = this.block(message.content, body.readableBlockRef)
    const modelAlias = String(process.env.AI_GATEWAY_TTS_MODEL_ALIAS || '').trim()
    const cacheKey = createHash('sha256')
      .update([String(userId), block.text, 'en-GB', 'bf_emma', modelAlias, PREPROCESSING_VERSION].join('\n'))
      .digest('hex')
    const result = await this.cachedSynthesis(cacheKey, {
      modelAlias,
      text: block.text,
      voice: 'bf_emma',
      locale: 'en-GB',
    })
    return {
      audio: new Uint8Array(result.audio),
      contentType: result.contentType,
      etag: cacheKey,
    }
  }

  async readableBlocks(userId: number, sessionId: number, sourceRef: unknown, contentVersion: unknown) {
    const message = await this.ownedMessage(userId, sessionId, sourceRef, contentVersion)
    return {
      contentVersion: message.createdAt.toISOString(),
      blocks: visibleEnglishBlocks(message.content),
    }
  }

  private messageId(value: unknown) {
    const match = this.text(value, 64)?.match(/^chat-message:([1-9]\d*)$/)
    if (!match) throw new BadRequestException('朗读来源无效')
    return Number(match[1])
  }

  private block(value: string, reference: unknown) {
    const match = this.text(reference, 64)?.match(/^english-block:(\d{1,4})$/)
    if (!match) throw new BadRequestException('朗读段落无效')
    const block = visibleEnglishBlocks(value)[Number(match[1])]
    if (!block) throw new BadRequestException('该内容不可朗读')
    return block
  }

  private text(value: unknown, maxLength: number) {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength ? value.trim() : undefined
  }

  private async ownedMessage(userId: number, sessionId: number, sourceRef: unknown, contentVersion: unknown): Promise<ReadAloudMessage> {
    const messageId = this.messageId(sourceRef)
    const version = this.text(contentVersion, 64)
    if (!version) throw new BadRequestException('朗读内容无效')
    const message = await this.prisma.chatMessage.findFirst({
      where: { id: messageId, sessionId, role: 'assistant', session: { userId } },
      select: { content: true, createdAt: true },
    }) as ReadAloudMessage | null
    if (!message) throw new NotFoundException('可朗读内容不存在')
    if (message.createdAt.toISOString() !== version) throw new BadRequestException('朗读内容已更新，请重新打开对话')
    return message
  }

  private cachedSynthesis(cacheKey: string, request: SpeechSynthesisRequest) {
    const now = Date.now()
    const cached = this.audioCache.get(cacheKey)
    if (cached && cached.expiresAt > now) return cached.result
    if (cached) this.audioCache.delete(cacheKey)
    const result = this.speech.synthesize(request).then(value => ({
      audio: new Uint8Array(value.audio),
      contentType: value.contentType,
    }))
    this.audioCache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, result })
    void result.catch(() => this.audioCache.delete(cacheKey))
    while (this.audioCache.size > CACHE_LIMIT) this.audioCache.delete(this.audioCache.keys().next().value!)
    return result
  }
}

function visibleEnglishBlocks(content: string): ReadableBlock[] {
  const visible = content
    .replace(/\[AI_COACH_ANSWER\][\s\S]*?\[\/AI_COACH_ANSWER\]/g, '')
    .split('[AI_COACH_QUESTION]')[0]
    .replace(/```[\s\S]*?```/g, '')
  const entries: string[] = []
  let paragraph: string[] = []
  const flush = () => {
    const value = paragraph.join('\n').trim()
    if (value) entries.push(value)
    paragraph = []
  }
  for (const line of visible.split('\n')) {
    if (!line.trim()) { flush(); continue }
    if (/^\s*(?:[-*+] |\d+\. )/.test(line)) { flush(); entries.push(line); continue }
    paragraph.push(line)
  }
  flush()

  const blocks: ReadableBlock[] = []
  for (const entry of entries) {
    const displayText = markdownVisibleText(entry)
    if (!displayText || /`[^`]*`|\$\$?[\s\S]*?\$\$?|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/.test(entry)) continue
    const withoutUrls = displayText.replace(/https?:\/\/\S+/g, ' ').replace(/www\.\S+/g, ' ')
    const pieces = withoutUrls.match(/[A-Za-z][A-Za-z0-9'’.,!?;:()\-]*(?:\s+[A-Za-z0-9][A-Za-z0-9'’.,!?;:()\-]*)*/g) || []
    const text = pieces.join(' ').replace(/\s+/g, ' ').trim()
    if (!/[A-Za-z]{2,}/.test(text)) continue
    if (/[\u3400-\u9fff]/.test(displayText) && !/\s/.test(text)) continue
    blocks.push({ id: 'english-block:' + String(blocks.length), displayText, text })
  }
  return blocks
}

function markdownVisibleText(value: string) {
  return value
    .replace(/^\s{0,3}(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+)/, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
