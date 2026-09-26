import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { VOICE_TRANSCRIPTION_PORT, VoiceTranscriptionError, type VoiceTranscriptionPort } from '../learning-core/ports/voice-transcription.port'

const MAX_AUDIO_BYTES = 10 * 1024 * 1024
const SUPPORTED_AUDIO_TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
const TRANSCRIPTION_TIMEOUT_MS = 5_000
const MODEL_RECHECK_MS = 500

export type VoiceInputSurface = 'ai_coach' | 'wrong_question'

@Injectable()
export class StudentVoiceInputService {
  private readonly activeUsers = new Set<number>()

  constructor(
    @Inject('PRISMA') private readonly prisma: any,
    @Inject(VOICE_TRANSCRIPTION_PORT) private readonly transcription: VoiceTranscriptionPort,
  ) {}

  async availability(userId: number) {
    const enabled = process.env.STUDENT_VOICE_INPUT_TEST_ENABLED === 'true'
      && this.isAllowedTestUser(userId)
      && Boolean(await this.defaultTranscriptionModel())
    return { enabled, maxSeconds: 60 }
  }

  async transcribe(userId: number, input: { surface?: unknown; contextId?: unknown; file?: Express.Multer.File; signal?: AbortSignal }) {
    const model = await this.defaultTranscriptionModel()
    if (process.env.STUDENT_VOICE_INPUT_TEST_ENABLED !== 'true' || !this.isAllowedTestUser(userId) || !model) {
      throw new ForbiddenException('语音输入当前未对你的测试账号开放')
    }
    const surface = this.surface(input.surface)
    const contextId = this.id(input.contextId)
    const file = input.file
    if (!file || !file.buffer?.length) throw new BadRequestException('没有收到录音，请重试')
    if (file.size > MAX_AUDIO_BYTES || file.buffer.byteLength > MAX_AUDIO_BYTES) throw new BadRequestException('录音过长，请控制在 60 秒内')
    const contentType = file.mimetype.split(';', 1)[0].toLowerCase()
    if (!SUPPORTED_AUDIO_TYPES.has(contentType)) throw new BadRequestException('暂只支持浏览器录制的 WebM、Ogg 或 MP4 音频')

    await this.assertOwnsContext(userId, surface, contextId)
    if (this.activeUsers.has(userId)) throw new ConflictException('已有一段语音正在识别，请等待完成或取消后再试')
    this.activeUsers.add(userId)
    const controller = new AbortController()
    const abortForClient = () => controller.abort()
    input.signal?.addEventListener('abort', abortForClient, { once: true })
    const modelGuard = setInterval(() => {
      void this.isStillEnabled(userId, model.modelCode).then(enabled => {
        if (!enabled) controller.abort()
      }).catch(() => controller.abort())
    }, MODEL_RECHECK_MS)
    try {
      const result = await this.transcription.transcribe({
        modelAlias: model.modelCode,
        audio: file.buffer,
        fileName: safeFileName(file.originalname),
        contentType,
        language: 'zh',
        timeoutMs: Math.min(model.timeoutMs || TRANSCRIPTION_TIMEOUT_MS, TRANSCRIPTION_TIMEOUT_MS),
        signal: controller.signal,
      })
      if (controller.signal.aborted) throw new ServiceUnavailableException('语音测试已关闭，请稍后再试')
      return result
    } catch (error) {
      if (error instanceof VoiceTranscriptionError) {
        throw new ServiceUnavailableException({ code: error.code, message: error.message })
      }
      throw error
    } finally {
      clearInterval(modelGuard)
      input.signal?.removeEventListener('abort', abortForClient)
      this.activeUsers.delete(userId)
    }
  }

  private async assertOwnsContext(userId: number, surface: VoiceInputSurface, contextId: number) {
    const record = surface === 'ai_coach'
      ? await this.prisma.chatSession.findFirst({ where: { id: contextId, userId }, select: { id: true } })
      : await this.prisma.wrongQuestion.findFirst({ where: { id: contextId, userId }, select: { id: true } })
    if (!record) throw new NotFoundException(surface === 'ai_coach' ? '对话不存在' : '错题不存在')
  }

  private isAllowedTestUser(userId: number) {
    const raw = String(process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS || '').trim()
    if (!raw) return false
    return raw.split(',').map(value => Number(value.trim())).filter(Number.isSafeInteger).includes(userId)
  }

  private async isStillEnabled(userId: number, modelCode: string) {
    if (process.env.STUDENT_VOICE_INPUT_TEST_ENABLED !== 'true' || !this.isAllowedTestUser(userId)) return false
    return Boolean(await this.prisma.aiModel.findFirst({
      where: { capability: 'transcription', isActive: 1, isDefault: 1, modelCode },
      select: { id: true },
    }))
  }

  private defaultTranscriptionModel() {
    return this.prisma.aiModel.findFirst({
      where: { capability: 'transcription', isActive: 1, isDefault: 1 },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { modelCode: true, timeoutMs: true },
    })
  }

  private surface(value: unknown): VoiceInputSurface {
    if (value === 'ai_coach' || value === 'wrong_question') return value
    throw new BadRequestException('语音输入场景无效')
  }

  private id(value: unknown) {
    const id = Number(value)
    if (!Number.isSafeInteger(id) || id < 1) throw new BadRequestException('语音输入上下文无效')
    return id
  }
}

function safeFileName(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96) || 'voice.webm'
}
