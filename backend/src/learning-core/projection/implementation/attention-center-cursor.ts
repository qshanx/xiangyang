import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { LearnerAttentionSource, LearnerAttentionTab } from '../public/v1'

type AttentionCursorBinding = {
  learnerRef: string
  role: 'student'
  tab: LearnerAttentionTab
  source: LearnerAttentionSource
}

type AttentionCursorPayload = AttentionCursorBinding & {
  v: 1
  ownerCursor: string
}

/** Keeps owner cursors private while binding their continuation to this aggregate view. */
export class AttentionCenterCursorCodec {
  constructor(
    private readonly currentSecret = process.env.LEARNER_ATTENTION_CURSOR_CURRENT_KEY,
    private readonly previousSecret = process.env.LEARNER_ATTENTION_CURSOR_PREVIOUS_KEY,
  ) {}

  seal(ownerCursor: string, binding: AttentionCursorBinding): string {
    const secret = this.current()
    if (!this.ownerCursor(ownerCursor)) throw this.invalid()
    const payload: AttentionCursorPayload = { v: 1, ownerCursor, ...binding }
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(secret), iv)
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
    const signed = `v1.${this.keyId(secret)}.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`
    return `${signed}.${this.sign(signed, secret)}`
  }

  open(value: string, binding: AttentionCursorBinding): string {
    this.current()
    const [version, keyId, iv, ciphertext, tag, signature, extra] = value.split('.')
    if (version !== 'v1' || !keyId || !iv || !ciphertext || !tag || !signature || extra !== undefined) throw this.invalid()
    const current = this.current()
    const secret = keyId === this.keyId(current)
      ? current
      : (() => {
        const previous = this.previous()
        if (keyId !== this.keyId(previous)) throw this.invalid()
        return previous
      })()
    const signed = `${version}.${keyId}.${iv}.${ciphertext}.${tag}`
    if (!this.equals(signature, this.sign(signed, secret))) throw this.invalid()
    const payload = this.parse(ciphertext, iv, tag, secret)
    if (
      payload.learnerRef !== binding.learnerRef
      || payload.role !== binding.role
      || payload.tab !== binding.tab
      || payload.source !== binding.source) throw this.invalid()
    return payload.ownerCursor
  }

  private parse(ciphertext: string, iv: string, tag: string, secret: string): AttentionCursorPayload {
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey(secret), Buffer.from(iv, 'base64url'))
      decipher.setAuthTag(Buffer.from(tag, 'base64url'))
      const value = JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8')) as Record<string, unknown>
      const keys = ['learnerRef', 'ownerCursor', 'role', 'source', 'tab', 'v']
      if (!value || Object.keys(value).length !== keys.length || !keys.every(key => Object.prototype.hasOwnProperty.call(value, key))
        || value.v !== 1
        || typeof value.learnerRef !== 'string' || !/^student:[1-9]\d*$/.test(value.learnerRef)
        || value.role !== 'student' || !['requires_response', 'unread', 'resolved'].includes(value.tab as string)
        || !['family_agreements', 'collaboration', 'periodic_reports', 'parent_support'].includes(value.source as string)
        || !this.ownerCursor(value.ownerCursor)) throw new Error('invalid')
      return value as AttentionCursorPayload
    } catch {
      throw this.invalid()
    }
  }

  private current(): string {
    return this.secret(this.currentSecret)
  }

  private previous(): string {
    if (typeof this.previousSecret !== 'string' || Buffer.byteLength(this.previousSecret) < 32) throw this.invalid()
    return this.previousSecret
  }

  private secret(value: string | undefined): string {
    if (typeof value !== 'string' || Buffer.byteLength(value) < 32) {
      throw new LearningCoreError('dependency_unavailable', '学生待办分页游标密钥未配置')
    }
    return value
  }

  private ownerCursor(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0 && value.length <= 4096
  }

  private sign(payload: string, secret: string): string {
    return createHmac('sha256', secret).update(payload).digest('base64url')
  }

  private encryptionKey(secret: string): Buffer {
    return createHash('sha256').update(secret).digest()
  }

  private keyId(secret: string): string {
    return createHash('sha256').update(secret).digest('base64url').slice(0, 16)
  }

  private equals(actual: string, expected: string): boolean {
    const left = Buffer.from(actual)
    const right = Buffer.from(expected)
    return left.length === right.length && timingSafeEqual(left, right)
  }

  private invalid(): LearningCoreError {
    return new LearningCoreError('invalid_command', '学生待办游标无效')
  }
}
