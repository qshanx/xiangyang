import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { VOICE_TRANSCRIPTION_PORT, VoiceTranscriptionError, type VoiceTranscriptionPort } from '../learning-core/ports/voice-transcription.port'

const MAX_AUDIO_BYTES = 10 * 1024 * 1024
const SUPPORTED_AUDIO_TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
const TRANSCRIPTION_TIMEOUT_MS = 5_000
const MODEL_RECHECK_MS = 500
const DAILY_LIMIT_ENV = 'STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT'

export type VoiceInputSurface = 'ai_coach' | 'wrong_question'

@Injectable()
export class StudentVoiceInputService {
  private readonly activeUsers = new Set<number>()

  constructor(
    @Inject('PRISMA') private readonly prisma: any,
    @Inject(VOICE_TRANSCRIPTION_PORT) private readonly transcription: VoiceTranscriptionPort,
  ) {}

  async availability(userId: number) {
    const model = await this.defaultTranscriptionModel()
    const enabled = this.isTestEnabled(userId)
      && Boolean(model)
      && await this.isModelAvailable(model.modelCode)
      && await this.hasDailyCapacity(userId)
    return { enabled, maxSeconds: 60 }
  }

  async transcribe(userId: number, input: { surface?: unknown; contextId?: unknown; file?: Express.Multer.File; signal?: AbortSignal }) {
    const model = await this.defaultTranscriptionModel()
    if (!this.isTestEnabled(userId) || !model || !await this.isModelAvailable(model.modelCode)) {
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
    let activeTaskAcquired = false
    try {
      activeTaskAcquired = await this.acquireActiveTask(userId)
      if (!activeTaskAcquired) throw new ConflictException('已有一段语音正在识别，请等待完成或取消后再试')
      await this.reserveDailyCapacity(userId)
    } catch (error) {
      this.activeUsers.delete(userId)
      if (activeTaskAcquired) await this.releaseActiveTask(userId)
      throw error
    }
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
      if (activeTaskAcquired) await this.releaseActiveTask(userId)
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

  private isTestEnabled(userId: number) {
    return process.env.STUDENT_VOICE_INPUT_TEST_ENABLED === 'true'
      && this.isAllowedTestUser(userId)
      && this.dailyLimit() !== null
  }

  private dailyLimit() {
    const value = Number(process.env[DAILY_LIMIT_ENV])
    return Number.isSafeInteger(value) && value > 0 && value <= 1000 ? value : null
  }

  private async hasDailyCapacity(userId: number) {
    const limit = this.dailyLimit()
    if (limit === null) return false
    if (typeof this.prisma.$queryRawUnsafe !== 'function') return true
    const rows = await this.prisma.$queryRawUnsafe(
      'SELECT request_count FROM student_voice_input_daily_usages WHERE user_id = $1 AND usage_date = CURRENT_DATE',
      userId,
    )
    return !Array.isArray(rows) || rows.length === 0 || Number(rows[0].request_count) < limit
  }

  private async reserveDailyCapacity(userId: number) {
    const limit = this.dailyLimit()
    if (limit === null) throw new ForbiddenException('请先配置语音测试每日用量上限')
    if (typeof this.prisma.$queryRawUnsafe !== 'function') return
    const rows = await this.prisma.$queryRawUnsafe(
      `INSERT INTO student_voice_input_daily_usages (user_id, usage_date, request_count, created_at, updated_at)
       VALUES ($1, CURRENT_DATE, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id, usage_date) DO UPDATE
         SET request_count = student_voice_input_daily_usages.request_count + 1, updated_at = CURRENT_TIMESTAMP
         WHERE student_voice_input_daily_usages.request_count < $2
       RETURNING request_count`,
      userId,
      limit,
    )
    if (!Array.isArray(rows) || rows.length === 0) throw new ForbiddenException('今日语音测试次数已用完')
  }

  private async acquireActiveTask(userId: number) {
    if (typeof this.prisma.$queryRawUnsafe !== 'function') return true
    const rows = await this.prisma.$queryRawUnsafe(
      `INSERT INTO student_voice_input_active_tasks (user_id, started_at)
       VALUES ($1, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET started_at = CURRENT_TIMESTAMP
         WHERE student_voice_input_active_tasks.started_at < CURRENT_TIMESTAMP - INTERVAL '10 seconds'
       RETURNING user_id`,
      userId,
    )
    return Array.isArray(rows) && rows.length > 0
  }

  private async releaseActiveTask(userId: number) {
    if (typeof this.prisma.$executeRawUnsafe !== 'function') return
    await this.prisma.$executeRawUnsafe('DELETE FROM student_voice_input_active_tasks WHERE user_id = $1', userId).catch(() => {})
  }

  private async isStillEnabled(userId: number, modelCode: string) {
    if (!this.isTestEnabled(userId)) return false
    return Boolean(await this.prisma.aiModel.findFirst({
      where: { capability: 'transcription', isActive: 1, isDefault: 1, modelCode },
      select: { id: true },
    }))
  }

  private async isModelAvailable(modelAlias: string) {
    return this.transcription.isModelAvailable ? await this.transcription.isModelAvailable(modelAlias) : true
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
