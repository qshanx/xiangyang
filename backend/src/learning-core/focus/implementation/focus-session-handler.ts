import type { Intervention } from '../../public/v1/intervention.interface'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  FocusSession,
  FocusDevice,
  FocusSessionEndCommand,
  FocusSessionOutcome,
  FocusSessionReadQuery,
  FocusSessionSignalCommand,
  FocusSessionStartCommand,
  LearningFocus,
} from '../public/v1/focus-session.interface'
import type { DeviceFocusPort, FocusTimeoutScheduler } from './focus-session-ports'
import { InMemoryFocusTimeoutScheduler } from '../adapters/in-memory/in-memory-focus-timeout-scheduler'

type StoredFocusSession = FocusSession & {
  learnerRef: string
  deviceRef: string | null
  deviceLeaseRef: string | null
  startFingerprint: string
  cancelTimeout: (() => void) | null
  cancelReleaseRetry: (() => void) | null
}

const canonicalStudentRef = /^student:[1-9]\d*$/
const canonicalTaskRef = /^daily-task:[1-9]\d*$/
const canonicalManagedDeviceRef = /^managed-device:[A-Za-z0-9_-]{1,80}$/
const canonicalFocusSessionRef = /^focus-session:[1-9]\d*$/
const canonicalIsoInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const maxContextValueLength = 160
const releaseRetryDelayMs = 5_000

export class FocusSessionHandler implements LearningFocus {
  private readonly sessions = new Map<string, StoredFocusSession>()
  private readonly activeByLearner = new Map<string, string>()
  private readonly startByIdempotencyKey = new Map<string, string>()
  private nextSessionId = 1

  constructor(
    private readonly intervention: Intervention,
    private readonly deviceFocus: DeviceFocusPort,
    private readonly scheduler: FocusTimeoutScheduler = new InMemoryFocusTimeoutScheduler(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  async start(command: FocusSessionStartCommand): Promise<FocusSessionOutcome> {
    this.requireStudent(command.actor)
    this.requireCommandContext(command.context, true)
    this.requireTaskRef(command.taskRef)
    this.requireDevice(command.device)
    if (!Number.isInteger(command.timeoutSeconds) || command.timeoutSeconds < 60 || command.timeoutSeconds > 7200) {
      throw new LearningCoreError('invalid_command', '专注时长必须在 1 至 120 分钟之间')
    }
    const startFingerprint = JSON.stringify({ type: command.type, actor: command.actor.actorId, taskRef: command.taskRef, device: command.device, timeoutSeconds: command.timeoutSeconds })
    const idempotencyKey = `${command.actor.actorId}:${command.context.idempotencyKey}`
    const replayRef = this.startByIdempotencyKey.get(idempotencyKey)
    if (replayRef) {
      const replay = this.sessions.get(replayRef)
      if (!replay || replay.startFingerprint !== startFingerprint) {
        throw new LearningCoreError('idempotency_conflict', '专注会话幂等键与已有请求冲突')
      }
      return this.outcome(replay, true)
    }
    const activeRef = this.activeByLearner.get(command.actor.actorId)
    if (activeRef) {
      throw new LearningCoreError('invalid_state', '当前学生已有进行中的专注会话')
    }
    const tasks = await this.intervention.progress({
      view: 'learner_today_tasks',
      actor: command.actor,
      context: command.context,
    })
    if (tasks.view !== 'learner_today_tasks' || tasks.learnerRef !== command.actor.actorId
      || !tasks.tasks.some(task => task.taskRef === command.taskRef && task.status === 'pending')) {
      throw new LearningCoreError('forbidden', '专注会话只能关联本人当前待完成任务')
    }

    const startedAt = this.now()
    const expiresAt = new Date(startedAt.getTime() + command.timeoutSeconds * 1000).toISOString()
    const focusSessionRef = `focus-session:${this.nextSessionId++}`
    const deviceRef = command.device.kind === 'managed' ? command.device.deviceRef : null
    const deviceLease = deviceRef ? await this.deviceFocus.lock({ deviceRef, learnerRef: command.actor.actorId, focusSessionRef, expiresAt }) : null
    if (deviceRef && !deviceLease) {
      throw new LearningCoreError('forbidden', '当前受管设备不允许专注控制')
    }
    const session: StoredFocusSession = {
      focusSessionRef,
      taskRef: command.taskRef,
      learnerRef: command.actor.actorId,
      deviceRef,
      deviceLeaseRef: deviceLease?.leaseRef || null,
      startFingerprint,
      deviceKind: command.device.kind,
      status: 'active',
      startedAt: startedAt.toISOString(),
      expiresAt,
      endedAt: null,
      deviceRelease: deviceLease ? 'leased' : 'not_required',
      signals: { source: command.device.kind === 'personal' ? 'personal_device' : null, pageLeftCount: 0, offlineCount: 0 },
      cancelTimeout: null,
      cancelReleaseRetry: null,
    }
    session.cancelTimeout = this.scheduler.schedule(expiresAt, () => this.expire(focusSessionRef))
    this.sessions.set(focusSessionRef, session)
    this.startByIdempotencyKey.set(idempotencyKey, focusSessionRef)
    this.activeByLearner.set(session.learnerRef, focusSessionRef)
    return this.outcome(session, false)
  }

  async end(command: FocusSessionEndCommand): Promise<FocusSessionOutcome> {
    this.requireStudent(command.actor)
    this.requireCommandContext(command.context, true)
    this.requireFocusSessionRef(command.focusSessionRef)
    const session = this.requireOwnedSession(command.focusSessionRef, command.actor.actorId)
    if (session.status !== 'active') return this.outcome(session, true)
    await this.close(session, 'ended')
    return this.outcome(session, false)
  }

  async recordSignal(command: FocusSessionSignalCommand): Promise<FocusSession> {
    this.requireStudent(command.actor)
    this.requireCommandContext(command.context, true)
    this.requireFocusSessionRef(command.focusSessionRef)
    this.requireSignal(command.signal)
    const session = this.requireOwnedSession(command.focusSessionRef, command.actor.actorId)
    if (session.status !== 'active' || session.deviceKind !== 'personal') {
      throw new LearningCoreError('invalid_state', '当前专注会话不接受个人设备信号')
    }
    if (command.signal === 'page_left') session.signals.pageLeftCount += 1
    else session.signals.offlineCount += 1
    return this.snapshot(session)
  }

  async read(query: FocusSessionReadQuery): Promise<FocusSession> {
    this.requireStudent(query.actor)
    this.requireCommandContext(query.context, false)
    this.requireFocusSessionRef(query.focusSessionRef)
    return this.snapshot(this.requireOwnedSession(query.focusSessionRef, query.actor.actorId))
  }

  private async expire(focusSessionRef: string): Promise<void> {
    const session = this.sessions.get(focusSessionRef)
    if (session?.status === 'active') await this.close(session, 'timed_out')
  }

  private async close(session: StoredFocusSession, status: 'ended' | 'timed_out'): Promise<void> {
    session.cancelTimeout?.()
    session.cancelTimeout = null
    session.status = status
    session.endedAt = this.now().toISOString()
    this.activeByLearner.delete(session.learnerRef)
    await this.releaseDeviceLease(session)
  }

  private async releaseDeviceLease(session: StoredFocusSession): Promise<void> {
    if (!session.deviceRef || !session.deviceLeaseRef) {
      session.deviceRelease = 'not_required'
      return
    }
    try {
      await this.deviceFocus.unlock({ deviceRef: session.deviceRef, leaseRef: session.deviceLeaseRef })
      session.deviceRelease = 'released'
      session.cancelReleaseRetry?.()
      session.cancelReleaseRetry = null
    } catch {
      session.deviceRelease = 'retrying'
      this.scheduleReleaseRetry(session)
    }
  }

  private scheduleReleaseRetry(session: StoredFocusSession): void {
    session.cancelReleaseRetry?.()
    const retryAt = new Date(this.now().getTime() + releaseRetryDelayMs).toISOString()
    session.cancelReleaseRetry = this.scheduler.schedule(retryAt, () => this.retryDeviceRelease(session.focusSessionRef))
  }

  private async retryDeviceRelease(focusSessionRef: string): Promise<void> {
    const session = this.sessions.get(focusSessionRef)
    if (!session || session.status === 'active' || session.deviceRelease !== 'retrying') return
    session.cancelReleaseRetry = null
    await this.releaseDeviceLease(session)
  }

  private requireStudent(actor: unknown): void {
    if (!actor || typeof actor !== 'object' || (actor as { role?: unknown }).role !== 'student'
      || !canonicalStudentRef.test((actor as { actorId?: unknown }).actorId as string)) {
      throw new LearningCoreError('forbidden', '只有学生可以管理本人的专注会话')
    }
  }

  private requireTaskRef(taskRef: unknown): void {
    if (typeof taskRef !== 'string' || !canonicalTaskRef.test(taskRef)) {
      throw new LearningCoreError('invalid_command', '学习任务引用无效')
    }
  }

  private requireDevice(device: unknown): asserts device is FocusDevice {
    if (!device || typeof device !== 'object') throw new LearningCoreError('invalid_command', '专注设备无效')
    const candidate = device as { kind?: unknown; deviceRef?: unknown }
    if (candidate.kind === 'personal' && candidate.deviceRef === undefined) return
    if (candidate.kind === 'managed' && typeof candidate.deviceRef === 'string' && canonicalManagedDeviceRef.test(candidate.deviceRef)) return
    throw new LearningCoreError('invalid_command', '专注设备无效')
  }

  private requireSignal(signal: unknown): void {
    if (signal !== 'page_left' && signal !== 'offline') {
      throw new LearningCoreError('invalid_command', '专注信号无效')
    }
  }

  private requireFocusSessionRef(focusSessionRef: unknown): void {
    if (typeof focusSessionRef !== 'string' || !canonicalFocusSessionRef.test(focusSessionRef)) {
      throw new LearningCoreError('invalid_command', '专注会话引用无效')
    }
  }

  private requireCommandContext(context: unknown, requireIdempotencyKey: boolean): void {
    if (!context || typeof context !== 'object') throw new LearningCoreError('invalid_command', '专注上下文无效')
    const candidate = context as Record<string, unknown>
    this.requireContextValue(candidate.requestId)
    this.requireContextValue(candidate.correlationId)
    if (requireIdempotencyKey) this.requireContextValue(candidate.idempotencyKey)
    const occurredAt = candidate.occurredAt
    if (typeof occurredAt !== 'string' || !canonicalIsoInstant.test(occurredAt)
      || !Number.isFinite(Date.parse(occurredAt)) || new Date(occurredAt).toISOString() !== occurredAt) {
      throw new LearningCoreError('invalid_command', '专注上下文时间无效')
    }
  }

  private requireContextValue(value: unknown): void {
    if (typeof value !== 'string' || value.length === 0 || value.length > maxContextValueLength || value.trim() !== value) {
      throw new LearningCoreError('invalid_command', '专注追踪上下文无效')
    }
  }

  private requireOwnedSession(focusSessionRef: string, learnerRef: string): StoredFocusSession {
    const session = this.sessions.get(focusSessionRef)
    if (!session) throw new LearningCoreError('not_found', '专注会话不存在')
    if (session.learnerRef !== learnerRef) throw new LearningCoreError('forbidden', '不能访问其他学生的专注会话')
    return session
  }

  private snapshot(session: StoredFocusSession): FocusSession {
    const { learnerRef: _learnerRef, deviceRef: _deviceRef, deviceLeaseRef: _deviceLeaseRef, startFingerprint: _startFingerprint, cancelTimeout: _cancelTimeout, cancelReleaseRetry: _cancelReleaseRetry, ...result } = session
    return { ...result, signals: { ...result.signals } }
  }

  private outcome(session: StoredFocusSession, replayed: boolean): FocusSessionOutcome {
    return { ...this.snapshot(session), replayed }
  }
}
