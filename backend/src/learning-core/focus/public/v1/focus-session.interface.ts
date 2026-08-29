import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'

export type FocusDevice =
  | { kind: 'personal' }
  | { kind: 'managed'; deviceRef: string }

export type FocusSignal = 'page_left' | 'offline'

export type FocusSessionStartCommand = {
  type: 'start_focus_session'
  actor: ActorContext
  context: CommandContext
  taskRef: string
  device: FocusDevice
  timeoutSeconds: number
}

export type FocusSessionEndCommand = {
  type: 'end_focus_session'
  actor: ActorContext
  context: CommandContext
  focusSessionRef: string
}

export type FocusSessionSignalCommand = {
  type: 'record_focus_signal'
  actor: ActorContext
  context: CommandContext
  focusSessionRef: string
  signal: FocusSignal
}

export type FocusSessionReadQuery = {
  actor: ActorContext
  context: Omit<CommandContext, 'idempotencyKey'>
  focusSessionRef: string
}

export type FocusSession = {
  focusSessionRef: string
  taskRef: string
  deviceKind: FocusDevice['kind']
  status: 'active' | 'ended' | 'timed_out'
  startedAt: string
  expiresAt: string
  endedAt: string | null
  deviceRelease: 'not_required' | 'leased' | 'released' | 'retrying'
  signals: { source: 'personal_device' | null; pageLeftCount: number; offlineCount: number }
}

export type FocusSessionOutcome = FocusSession & { replayed: boolean }

/**
 * #13 的专注会话只管理瞬时专注状态和最小设备信号。
 * 它不写任务状态、学习证据、掌握度或角色 HTTP 数据。
 */
export interface LearningFocus {
  start(command: FocusSessionStartCommand): Promise<FocusSessionOutcome>
  end(command: FocusSessionEndCommand): Promise<FocusSessionOutcome>
  recordSignal(command: FocusSessionSignalCommand): Promise<FocusSession>
  read(query: FocusSessionReadQuery): Promise<FocusSession>
}
