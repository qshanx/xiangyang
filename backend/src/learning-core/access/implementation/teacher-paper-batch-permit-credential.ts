import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export function issueTeacherPaperBatchCredential(): string {
  return randomBytes(32).toString('base64url')
}

export function teacherPaperBatchCredentialHash(credential: string): string {
  return createHash('sha256').update(credential).digest('hex')
}

export function matchesTeacherPaperBatchCredentialHash(expected: string, credential: string): boolean {
  if (typeof credential !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) return false
  const actual = Buffer.from(teacherPaperBatchCredentialHash(credential), 'hex')
  const expectedBytes = Buffer.from(expected, 'hex')
  return actual.length === expectedBytes.length && timingSafeEqual(actual, expectedBytes)
}
