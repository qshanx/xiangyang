import { createHmac, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'

/** Cursor 只携带固定快照引用和下一项 ordinal；绑定信息只由 PostgreSQL 行复核。 */
export class GuardianFamilyAgreementCursorCodec {
  constructor(private readonly secret: string | undefined) {}

  seal(snapshotRef: string, position: number): string {
    this.assertReady()
    if (!this.isSnapshotRef(snapshotRef) || !Number.isSafeInteger(position) || position < 0) {
      throw new LearningCoreError('invalid_command', '家庭约定分页游标无效')
    }
    const payload = Buffer.from(JSON.stringify({ snapshotRef, position })).toString('base64url')
    return `${payload}.${this.sign(payload)}`
  }

  open(cursor: string): { snapshotRef: string; position: number } {
    this.assertReady()
    const [payload, signature, extra] = cursor.split('.')
    if (!payload || !signature || extra !== undefined || !this.safeEqual(signature, this.sign(payload))) {
      throw new LearningCoreError('invalid_command', '家庭约定分页游标无效')
    }
    try {
      const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
      if (!value || Object.keys(value).length !== 2
        || !Object.prototype.hasOwnProperty.call(value, 'snapshotRef')
        || !Object.prototype.hasOwnProperty.call(value, 'position')
        || !this.isSnapshotRef(value.snapshotRef)
        || !Number.isSafeInteger(value.position) || value.position < 0) {
        throw new Error('invalid cursor')
      }
      return { snapshotRef: value.snapshotRef, position: value.position }
    } catch {
      throw new LearningCoreError('invalid_command', '家庭约定分页游标无效')
    }
  }

  assertReady(): void {
    if (typeof this.secret !== 'string' || this.secret.length < 32) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定分页暂时不可用')
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret!).update(payload).digest('base64url')
  }

  private safeEqual(left: string, right: string): boolean {
    const a = Buffer.from(left)
    const b = Buffer.from(right)
    return a.length === b.length && timingSafeEqual(a, b)
  }

  private isSnapshotRef(value: unknown): value is string {
    return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value)
  }
}
