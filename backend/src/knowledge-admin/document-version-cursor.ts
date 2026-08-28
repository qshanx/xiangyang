import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { createHmac, timingSafeEqual } from 'node:crypto'

export const DOCUMENT_VERSION_CURSOR_CODEC = Symbol('DOCUMENT_VERSION_CURSOR_CODEC')

export type DocumentVersionCursorBinding = {
  actorId: string
  documentId: number
  versionRef?: string
  view: 'versions' | 'outline'
  sort: string
  limit: number
}

export class DocumentVersionCursorCodec {
  constructor(private readonly secret: string | undefined = process.env.DOCUMENT_VERSION_CURSOR_HMAC_SECRET) {}

  seal(binding: DocumentVersionCursorBinding, last: Record<string, unknown>): string {
    this.assertReady()
    const payload = Buffer.from(JSON.stringify({ ...binding, last })).toString('base64url')
    return `${payload}.${this.sign(payload)}`
  }

  open(cursor: string, binding: DocumentVersionCursorBinding): Record<string, unknown> {
    this.assertReady()
    if (typeof cursor !== 'string' || !cursor.trim()) throw new BadRequestException('版本分页游标不合法')
    const [payload, signature, extra] = cursor.split('.')
    if (!payload || !signature || extra !== undefined || !this.safeEqual(signature, this.sign(payload))) {
      throw new BadRequestException('版本分页游标不合法')
    }
    try {
      const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
      const keys = Object.keys(value || {}).sort()
      const expectedKeys = [...Object.keys(binding), 'last'].sort()
      if (!value || keys.length !== expectedKeys.length || keys.some((key, index) => key !== expectedKeys[index])
        || typeof value.last !== 'object' || value.last === null
        || Object.entries(binding).some(([key, expected]) => value[key] !== expected)) {
        throw new Error('invalid cursor')
      }
      return value.last
    } catch {
      throw new BadRequestException('版本分页游标不合法')
    }
  }

  assertReady(): void {
    if (typeof this.secret !== 'string' || this.secret.length < 32) {
      throw new ServiceUnavailableException('版本分页暂不可用')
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
}
