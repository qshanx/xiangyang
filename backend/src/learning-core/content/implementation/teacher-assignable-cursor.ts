import { createHmac, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { TeacherAssignableContentCursor } from './teacher-assignable-content-source'

type Payload = TeacherAssignableContentCursor & { cursorVersion: 1; classRef: string; normalizedQuery: string; expiresAt: string }

export class TeacherAssignableCursorCodec {
  private readonly validSecret: boolean
  constructor(private readonly secret: string | undefined, private readonly now: () => Date = () => new Date()) { this.validSecret = typeof secret === 'string' && Buffer.byteLength(secret) >= 32 }
  seal(payload: Omit<Payload, 'cursorVersion' | 'expiresAt'>): string {
    this.available()
    const encoded = Buffer.from(JSON.stringify({ cursorVersion: 1, ...payload, expiresAt: new Date(this.now().getTime() + 15 * 60_000).toISOString() })).toString('base64url')
    return `tac1.${encoded}.${this.sign(encoded)}`
  }
  open(value: string, binding: Pick<Payload, 'classRef' | 'normalizedQuery'>): TeacherAssignableContentCursor {
    this.available()
    if (typeof value !== 'string') this.invalid()
    const parts = value.split('.')
    if (parts.length !== 3 || parts[0] !== 'tac1' || !parts[1] || !parts[2] || !this.matches(parts[1], parts[2])) this.invalid()
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Payload
      if (payload.cursorVersion !== 1 || payload.classRef !== binding.classRef || payload.normalizedQuery !== binding.normalizedQuery || !this.ref(payload.courseRef, 'course') || !this.ref(payload.lessonRef, 'lesson') || !this.bindingRef(payload.bindingRef) || !this.utc(payload.expiresAt) || Date.parse(payload.expiresAt) <= this.now().getTime()) this.invalid()
      return { courseRef: payload.courseRef, lessonRef: payload.lessonRef, bindingRef: payload.bindingRef }
    } catch (error) { if (error instanceof LearningCoreError) throw error; this.invalid() }
  }
  private available() { if (!this.validSecret) throw new LearningCoreError('dependency_unavailable', 'Teacher assignable content is unavailable') }
  private sign(value: string) { return createHmac('sha256', this.secret as string).update(`teacher-assignable-content:v1:${value}`).digest('base64url') }
  private matches(value: string, signature: string) { const expected = Buffer.from(this.sign(value)); const actual = Buffer.from(signature); return expected.length === actual.length && timingSafeEqual(expected, actual) }
  private ref(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\d*$`).test(value) }
  private bindingRef(value: unknown) { return typeof value === 'string' && /^course-content-binding:[0-9a-f-]{36}$/i.test(value) }
  private utc(value: unknown) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
  private invalid(): never { throw new LearningCoreError('invalid_command', 'Teacher assignable scope cursor is invalid') }
}
