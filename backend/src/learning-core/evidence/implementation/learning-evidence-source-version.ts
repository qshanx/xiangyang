import { createHmac, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'

const TOKEN_PREFIX = 'learning-evidence-source.v1'
// Source versions are internal capability values, never HTTP DTO fields.  The

export function encodeLearningEvidenceSourceVersion(learnerId: number, sequence: number): string {
  const body = Buffer.from(JSON.stringify({ learnerId, sequence })).toString('base64url')
  return `${TOKEN_PREFIX}.${body}.${sign(body)}`
}

export function decodeLearningEvidenceSourceVersion(token: string, learnerId: number): number {
  if (typeof token !== 'string') throw invalidSourceVersion()
  const parts = token.split('.')
  if (parts.length !== 4 || `${parts[0]}.${parts[1]}` !== TOKEN_PREFIX) throw invalidSourceVersion()
  const [body, signature] = parts.slice(2)
  const expected = sign(body)
  if (!safeEqual(signature, expected)) throw invalidSourceVersion()
  try {
    const value = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!Number.isSafeInteger(value?.learnerId) || value.learnerId !== learnerId
      || !Number.isSafeInteger(value?.sequence) || value.sequence < 0) {
      throw invalidSourceVersion()
    }
    return value.sequence
  } catch (error) {
    if (error instanceof LearningCoreError) throw error
    throw invalidSourceVersion()
  }
}

function sign(body: string): string {
  const secret = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
  if (!secret || secret.length < 32) throw new LearningCoreError('dependency_unavailable', 'learning evidence source version secret is unavailable')
  return createHmac('sha256', secret)
    .update(`${TOKEN_PREFIX}.${body}`)
    .digest('base64url')
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

function invalidSourceVersion(): LearningCoreError {
  return new LearningCoreError('invalid_command', 'invalid learning evidence source version')
}
