import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'

type Binding = {
  actorId: `parent:${number}`
  role: 'parent'
  learnerRef: `student:${number}`
  view: 'parent_task_summary'
}

type DestinationPayload = Binding & { type: 'destination'; taskRef: `daily-task:${number}` }
type CursorPayload = Binding & {
  type: 'cursor'
  asOf: string
  lastSentAt: string
  lastDailyTaskId: number
}

export class ParentTaskSummaryTokenCodec {
  private readonly key: Buffer

  constructor(secret = process.env.JWT_SECRET) {
    if (!secret?.trim()) throw new Error('JWT_SECRET is required for parent task summary tokens')
    this.key = createHash('sha256').update(`parent-task-summary:v1:${secret}`).digest()
  }

  destination(binding: Binding, taskRef: `daily-task:${number}`): string {
    return this.seal({ ...binding, type: 'destination', taskRef })
  }

  openDestination(ref: string, binding: Binding): `daily-task:${number}` {
    const value = this.open(ref, binding, 'destination') as DestinationPayload
    if (!this.canonicalRef(value.taskRef, 'daily-task')) this.invalid()
    return value.taskRef
  }

  cursor(binding: Binding, value: Omit<CursorPayload, keyof Binding | 'type'>): string {
    return this.seal({ ...binding, type: 'cursor', ...value })
  }

  openCursor(ref: string, binding: Binding): Omit<CursorPayload, keyof Binding | 'type'> {
    const value = this.open(ref, binding, 'cursor') as CursorPayload
    if (!this.utc(value.asOf) || !this.utc(value.lastSentAt)
      || !Number.isSafeInteger(value.lastDailyTaskId) || value.lastDailyTaskId <= 0) this.invalid()
    return { asOf: value.asOf, lastSentAt: value.lastSentAt, lastDailyTaskId: value.lastDailyTaskId }
  }

  private seal(payload: DestinationPayload | CursorPayload): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, iv)
    const encrypted = Buffer.concat([cipher.update(JSON.stringify({ v: 1, ...payload }), 'utf8'), cipher.final()])
    return `pts1.${iv.toString('base64url')}.${encrypted.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`
  }

  private open(ref: string, binding: Binding, expected: 'destination' | 'cursor'): unknown {
    if (typeof ref !== 'string' || !ref) this.invalid()
    const parts = ref.split('.')
    if (parts.length !== 4 || parts[0] !== 'pts1' || parts.some(part => !part)) this.invalid()
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(parts[1], 'base64url'))
      decipher.setAuthTag(Buffer.from(parts[3], 'base64url'))
      const value = JSON.parse(Buffer.concat([
        decipher.update(Buffer.from(parts[2], 'base64url')),
        decipher.final(),
      ]).toString('utf8')) as Record<string, unknown>
      if (value.v !== 1 || value.type !== expected
        || value.actorId !== binding.actorId || value.role !== binding.role
        || value.learnerRef !== binding.learnerRef || value.view !== binding.view) this.invalid()
      return value
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      this.invalid()
    }
  }

  private canonicalRef(value: unknown, prefix: string): value is `daily-task:${number}` {
    const match = typeof value === 'string' && new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)
    return !!match && Number.isSafeInteger(Number(match[1]))
  }

  private utc(value: unknown): value is string {
    return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
  }

  private invalid(): never {
    throw new LearningCoreError('invalid_command', '任务摘要令牌无效')
  }
}
