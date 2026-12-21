import { maskSceneDeclarations } from '../learning-core/public/v1/coach-agent-ui'
import { ReadAloudAudioStore } from './read-aloud-audio-store'
import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { createHash, randomUUID } from 'crypto'
import { SPEECH_SYNTHESIS_PORT, SpeechSynthesisError, type SpeechSynthesisPort, type SpeechSynthesisRequest } from '../learning-core/ports/speech-synthesis.port'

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

type CachedSynthesis = {
  taskId: string
  expiresAt: number
  result: Promise<CachedAudio>
}

type ReadAloudWaitOptions = {
  signal?: AbortSignal
  requestId?: string
}

const CACHE_TTL_MS = 5 * 60_000
const CACHE_LIMIT = 64
const SYNTHESIS_DEADLINE_MS = 28_000
const PREPROCESSING_VERSION = 'visible-english-v1:emily-gb-v2' // Bump when the gateway model or voice changes.

@Injectable()
export class StudentReadAloudService {
  private readonly logger = new Logger(StudentReadAloudService.name)
  private readonly audioCache = new Map<string, CachedSynthesis>()
  private readonly durableAudio: ReadAloudAudioStore
  constructor(
    @Inject('PRISMA') private readonly prisma: any,
    @Inject(SPEECH_SYNTHESIS_PORT) private readonly speech: SpeechSynthesisPort,
  ) { this.durableAudio = new ReadAloudAudioStore(prisma) }

  async synthesize(userId: number, sessionId: number, body: ReadAloudRequest, options: ReadAloudWaitOptions = {}) {
    if (body.sourceType !== 'assistant_message') throw new BadRequestException('朗读内容无效')
    const message = await this.ownedMessage(userId, sessionId, body.sourceRef, body.contentVersion)
    const block = this.block(message.content, body.readableBlockRef)
    return this.synthesizeBlock(userId, block, options)
  }

  async wrongQuestionBlocks(userId: number, wrongQuestionId: number, sourceRef: unknown) {
    const content = await this.ownedWrongQuestionContent(userId, wrongQuestionId, sourceRef)
    return { contentVersion: this.contentHash(content), blocks: visibleEnglishBlocks(content) }
  }

  async synthesizeWrongQuestion(userId: number, wrongQuestionId: number, body: ReadAloudRequest, options: ReadAloudWaitOptions = {}) {
    if (body.sourceType !== 'wrong_question') throw new BadRequestException('朗读内容无效')
    const content = await this.ownedWrongQuestionContent(userId, wrongQuestionId, body.sourceRef)
    if (!this.text(body.contentVersion, 64)) throw new BadRequestException('朗读内容无效')
    if (body.contentVersion !== this.contentHash(content)) {
      throw new ConflictException({ code: 'read_aloud_content_stale', message: '朗读内容已更新，请重新打开错题' })
    }
    return this.synthesizeBlock(userId, this.block(content, body.readableBlockRef), options)
  }

  private contentHash(content: string) { return createHash('sha256').update(content).digest('hex') }

  private async ownedWrongQuestionContent(userId: number, id: number, sourceRef: unknown): Promise<string> {
    const reference = this.text(sourceRef, 200)
    const photoRef = reference?.match(/^photo:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(learning-map|message:(0|[1-9][0-9]{0,5}))$/i)
    if (!reference || (!photoRef && reference !== 'learning-map' && !/^message:[A-Za-z0-9_-]+$/.test(reference))) throw new BadRequestException('朗读来源无效')
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, select: { coachingState: true } })
    if (!row) throw new NotFoundException('可朗读内容不存在')
    if (photoRef) {
      const session = await this.prisma.photoStudySession.findFirst({
        where: { id: photoRef[1], userId, candidate: { wrongQuestionId: id, batch: { userId } } },
        select: { coachingState: true },
      })
      const state = session?.coachingState
      const message = Array.isArray(state?.messages) ? state.messages[Number(photoRef[3])] : undefined
      const content = photoRef[2] === 'learning-map' ? state?.learningMap?.content
        : message?.role === 'assistant' ? message.content : undefined
      if (typeof content !== 'string' || !content.trim()) throw new NotFoundException('可朗读内容不存在')
      return content.replace(/\\n(?![A-Za-z])/g, '\n')
    }
    const state = row.coachingState
    const messages = Array.isArray(state?.conversation?.messages) ? state.conversation.messages : []
    const message = messages.find((item: any) => item.id === reference.slice('message:'.length))
    const content = reference === 'learning-map' ? state?.learningMap?.content
      : message?.role === 'assistant' && message.status === 'complete' ? message.content : undefined
    if (typeof content !== 'string' || !content.trim()) throw new NotFoundException('可朗读内容不存在')
    // Saved learning maps use the same escaped-newline normalization as the coaching snapshot.
    return reference === 'learning-map' ? content.replace(/\\n(?![A-Za-z])/g, '\n') : content
  }

  private async synthesizeBlock(userId: number, block: ReadableBlock, options: ReadAloudWaitOptions) {
    const cacheKey = createHash('sha256')
      .update([String(userId), block.text, 'en-GB', process.env.AI_GATEWAY_TTS_MODEL_ALIAS || 'student-en-gb', PREPROCESSING_VERSION].join('\n'))
      .digest('hex')
    const { task, cacheStatus } = this.cachedSynthesis(cacheKey, userId, {
      text: block.text,
      locale: 'en-GB',
    })
    this.logger.log(JSON.stringify({
      event: 'read_aloud_wait_started',
      ...(safeRequestId(options.requestId) ? { requestId: options.requestId } : {}),
      taskId: task.taskId,
      cacheStatus,
    }))
    const startedAt = Date.now()
    try {
      const result = await waitForResult(task.result, options.signal)
      this.logWaitFinished(options.requestId, task.taskId, cacheStatus, 'success', startedAt)
      return {
        audio: new Uint8Array(result.audio),
        contentType: result.contentType,
        etag: cacheKey,
      }
    } catch (error) {
      this.logWaitFinished(options.requestId, task.taskId, cacheStatus, error instanceof Error && error.name === 'AbortError' ? 'cancelled' : 'failed', startedAt)
      throw error
    }
  }

  private logWaitFinished(requestId: string | undefined, taskId: string, cacheStatus: 'miss' | 'shared_wait' | 'hit', outcome: 'success' | 'failed' | 'cancelled', startedAt: number) {
    this.logger.log(JSON.stringify({
      event: 'read_aloud_wait_finished',
      ...(safeRequestId(requestId) ? { requestId } : {}),
      taskId,
      cacheStatus,
      outcome,
      durationMs: Date.now() - startedAt,
    }))
  }

  async readableBlocks(userId: number, sessionId: number, sourceRef: unknown, contentVersion: unknown) {
    const message = await this.ownedMessage(userId, sessionId, sourceRef, contentVersion)
    return {
      prepareAudio: true,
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
    if (message.createdAt.toISOString() !== version) {
      throw new ConflictException({ code: 'read_aloud_content_stale', message: '朗读内容已更新，请重新打开对话' })
    }
    return message
  }

  private cachedSynthesis(cacheKey: string, ownerId: number, request: SpeechSynthesisRequest) {
    const now = Date.now()
    const cached = this.audioCache.get(cacheKey)
    if (cached && cached.expiresAt > now) {
      return {
        task: cached,
        cacheStatus: cached.expiresAt === Number.POSITIVE_INFINITY ? 'shared_wait' as const : 'hit' as const,
      }
    }
    if (cached) this.audioCache.delete(cacheKey)
    const taskId = randomUUID()
    const task: CachedSynthesis = {
      taskId,
      expiresAt: Number.POSITIVE_INFINITY,
      result: Promise.resolve({ audio: new Uint8Array(), contentType: '' }),
    }
    const controller = new AbortController()
    let deadline: ReturnType<typeof setTimeout>
    const timeout = new Promise<never>((_, reject) => {
      deadline = setTimeout(() => {
        reject(new SpeechSynthesisError('upstream_timeout', '英文朗读生成超时，请重试'))
        controller.abort()
      }, SYNTHESIS_DEADLINE_MS)
    })
    const synthesis = Promise.resolve().then(async () => {
      try {
        const cached = await this.durableAudio.get(cacheKey, ownerId)
        if (cached) return cached
      } catch { this.logger.warn('read_aloud_persistent_cache_read_failed') }
      controller.signal.throwIfAborted()
      const audio = await this.speech.synthesize({ ...request, requestId: taskId, signal: controller.signal })
      controller.signal.throwIfAborted()
      try { await this.durableAudio.put(cacheKey, ownerId, audio) }
      catch { this.logger.warn('read_aloud_persistent_cache_write_failed') }
      return audio
    })
    const result = Promise.race([synthesis, timeout]).finally(() => clearTimeout(deadline)).then(value => ({
      audio: new Uint8Array(value.audio),
      contentType: value.contentType,
    }))
    task.result = result
    this.audioCache.set(cacheKey, task)
    void result.then(
      () => { if (this.audioCache.get(cacheKey) === task) task.expiresAt = Date.now() + CACHE_TTL_MS },
      () => { if (this.audioCache.get(cacheKey) === task) this.audioCache.delete(cacheKey) },
    )
    while (this.audioCache.size > CACHE_LIMIT) this.audioCache.delete(this.audioCache.keys().next().value!)
    return { task, cacheStatus: 'miss' as const }
  }
}

function waitForResult<T>(result: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return result
  if (signal.aborted) return Promise.reject(abortError())
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', onAbort)
    const onAbort = () => { cleanup(); reject(abortError()) }
    signal.addEventListener('abort', onAbort, { once: true })
    void result.then(value => { cleanup(); resolve(value) }, error => { cleanup(); reject(error) })
  })
}

function abortError() {
  return Object.assign(new Error('Read-aloud waiter cancelled'), { name: 'AbortError' })
}

function safeRequestId(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : undefined
}

function visibleEnglishBlocks(content: string): ReadableBlock[] {
  const visible = maskSceneDeclarations(content, 'speech')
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
