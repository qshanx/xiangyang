import { createHash } from 'node:crypto'
import type { Actor, GenerateRequest, ReportJob } from '../public/v1/learning-report.interface'
import { PrismaReportStore } from '../adapters/prisma-report-store'

export function requestFingerprint(input: GenerateRequest): string {
  const canonical = { learnerId: input.actor.userId, scope: { sessionId: input.scope.sessionId, cutoffSequence: input.scope.cutoffSequence,
    subjects: input.scope.subjects, from: input.scope.from, to: input.scope.to }, requestMessageId: input.requestMessageId,
    instruction: input.instruction, reportId: input.reportId, baseVersion: input.baseVersion }
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}

/** Student commands only; the authorized reader/download facade is wired separately. */
export class ReportService {
  constructor(private readonly store: PrismaReportStore) {}

  async request(input: GenerateRequest): Promise<ReportJob> {
    this.student(input.actor); this.key(input.requestKey)
    if (!Number.isSafeInteger(input.scope.sessionId) || input.scope.sessionId <= 0 ||
      !Number.isSafeInteger(input.scope.cutoffSequence) || input.scope.cutoffSequence <= 0 ||
      !Number.isSafeInteger(input.requestMessageId) || input.requestMessageId <= 0 ||
      typeof input.instruction !== 'string' || !input.instruction.trim() || input.instruction.length > 20000 ||
      !Array.isArray(input.scope.subjects) || input.scope.subjects.some(s => typeof s !== 'string' || !s.trim()) ||
      [input.scope.from, input.scope.to].some(d => d !== null && !Number.isFinite(Date.parse(d))) ||
      (input.scope.from && input.scope.to && Date.parse(input.scope.from) > Date.parse(input.scope.to)) ||
      (input.reportId === null ? input.baseVersion !== null : !Number.isSafeInteger(input.baseVersion) || input.baseVersion! < 0)) throw new Error('report_request_invalid')
    return this.store.request(input, requestFingerprint(input))
  }

  async job(actor: Actor, jobId: string): Promise<ReportJob> {
    this.student(actor)
    return this.store.job(actor.userId, jobId)
  }

  async retry(actor: Actor, jobId: string, requestKey: string): Promise<ReportJob> {
    this.student(actor); this.key(requestKey)
    return this.store.retry(actor.userId, jobId, requestKey)
  }

  private student(actor: Actor) {
    if (actor.role !== 'student' || !Number.isSafeInteger(actor.userId) || actor.userId <= 0) throw new Error('report_forbidden')
  }
  private key(value: string) {
    if (typeof value !== 'string' || !value.trim() || value.length > 120) throw new Error('report_request_invalid')
  }
}
