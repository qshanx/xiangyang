import { createHmac, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'

type CursorPayload = {
  schemaVersion: 1
  actorRef: string
  limit: number
  status: 'not_started' | 'in_progress' | 'completed' | null
  subjectRef: string | null
  keyword: string | null
  asOf: string
  browseVersion: string
  position: number
}

type CursorBinding = Pick<CursorPayload, 'actorRef' | 'limit' | 'status' | 'subjectRef' | 'keyword'>

/** Opaque continuation for a single student's bounded course browser. */
export class LearnerCourseBrowseCursor {
  private readonly secret: string

  constructor(private readonly secret: string | undefined) {}

  seal(payload: CursorPayload): string {
    this.assertReady()
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
    return `lcb1.${encoded}.${this.sign(encoded)}`
  }

  open(value: string, binding: CursorBinding): CursorPayload {
    this.assertReady()
    if (typeof value !== 'string' || value.length === 0 || value.length > 4096) this.invalid()
    const [version, encoded, signature, extra] = value.split('.')
    if (version !== 'lcb1' || !encoded || !signature || extra !== undefined || !this.matches(encoded, signature)) this.invalid()
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as CursorPayload
      if (!payload || Object.keys(payload).length !== 9
        || payload.schemaVersion !== 1
        || payload.actorRef !== binding.actorRef
        || payload.limit !== binding.limit
        || payload.status !== binding.status
        || payload.subjectRef !== binding.subjectRef
        || payload.keyword !== binding.keyword
        || !this.iso(payload.asOf)
        || !this.version(payload.browseVersion)
        || !Number.isSafeInteger(payload.position) || payload.position < 0) this.invalid()
      return payload
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      this.invalid()
    }
  }

  private sign(value: string): string {
    return createHmac('sha256', this.secret!)
      .update(`learner-course-browse:v1:${value}`)
      .digest('base64url')
  }

  private matches(value: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(value))
    const actual = Buffer.from(signature)
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  }

  private iso(value: unknown): value is string {
    return typeof value === 'string' && Number.isFinite(Date.parse(value))
      && new Date(Date.parse(value)).toISOString() === value
  }

  private version(value: unknown): value is string {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
  }

  private invalid(): never {
    throw new LearningCoreError('invalid_command', '课程浏览游标无效', {
      errorCode: 'learning_course_cursor_invalid',
    })
  }

  private assertReady(): void {
    if (typeof this.secret !== 'string' || Buffer.byteLength(this.secret) < 32) {
      throw new LearningCoreError('dependency_unavailable', '课程浏览游标暂时不可用')
    }
  }
}
