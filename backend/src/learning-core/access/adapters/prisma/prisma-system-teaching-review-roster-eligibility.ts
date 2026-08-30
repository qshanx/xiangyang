import { createHash, randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { SystemTeachingReviewEligibleRoster, SystemTeachingReviewRosterEligibility, SystemTeachingReviewRosterEligibilityQuery } from '../../implementation/system-teaching-review-roster-eligibility'

const SYSTEM_ACTOR_REF = 'system:periodic-summary'

/** Persists an auditable, payload-free receipt in the same transaction as the authoritative roster read. */
export class PrismaSystemTeachingReviewRosterEligibility implements SystemTeachingReviewRosterEligibility {
  constructor(private readonly prisma: any) {}

  async revalidateSystemEligibleClassRoster(query: SystemTeachingReviewRosterEligibilityQuery): Promise<SystemTeachingReviewEligibleRoster> {
    const classId = readCanonicalNumericLearningRef(query?.classRef, 'class')
    if (classId === null || !validContext(query?.context)) throw new LearningCoreError('invalid_command', '系统班级复盘名单请求无效')
    try {
      const receipt = await this.prisma.$transaction(async (tx: any) => {
        const row = await tx.class.findUnique({
          where: { id: classId },
          select: {
            id: true,
            status: true,
            teachers: {
              where: { role: 'head_teacher', teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } } },
              select: { teacherId: true },
            },
            students: {
              where: { status: 1, student: { status: 1, roles: { some: { role: { name: 'student' } } } } },
              select: { studentId: true },
              orderBy: { studentId: 'asc' },
            },
          },
        })
        const authorizedHeadTeacherRefs = (row?.teachers.map((item: { teacherId: number }) => `teacher:${item.teacherId}`) ?? []).sort() as Array<`teacher:${number}`>
        const learnerRefs = (row?.students.map((item: { studentId: number }) => `student:${item.studentId}`) ?? []).sort()
        const rosterRevision = revision(query.classRef, learnerRefs)
        const validRoster = learnerRefs.length === new Set(learnerRefs).size && learnerRefs.every(ref => readCanonicalNumericLearningRef(ref, 'student') !== null)
        const decision = row?.status === 1 && (row.teachers.length ?? 0) > 0 && validRoster ? 'allow' : 'deny'
        const reasonCode = !row ? 'class_missing' : row.status !== 1 ? 'class_inactive' : row.teachers.length === 0 ? 'no_active_head_teacher' : !validRoster ? 'invalid_roster' : 'eligible'
        const auditRef = `system-roster-eligibility:${randomUUID()}`
        await tx.systemClassRosterEligibilityReceipt.create({
          data: {
            auditRef,
            actorRef: SYSTEM_ACTOR_REF,
            classId,
            rosterRevision,
            decision,
            reasonCode,
            requestId: query.context.requestId,
            correlationId: query.context.correlationId,
            occurredAt: new Date(query.context.occurredAt),
          },
        })
        return decision === 'allow'
          ? { allowed: true as const, roster: { classRef: query.classRef, learnerRefs: learnerRefs as Array<`student:${number}`>, authorizedHeadTeacherRefs, rosterRevision, auditRef } }
          : { allowed: false as const }
      })
      if (!receipt.allowed) throw new LearningCoreError('access_revoked', '系统班级复盘资格已失效')
      return receipt.roster
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '系统班级复盘名单暂时不可用')
    }
  }
}

function revision(classRef: string, learnerRefs: string[]) {
  return createHash('sha256').update(`${classRef}\n${learnerRefs.join('\n')}`).digest('hex')
}

function validContext(value: any): boolean {
  return typeof value?.requestId === 'string' && value.requestId.trim().length > 0
    && typeof value.correlationId === 'string' && value.correlationId.trim().length > 0
    && typeof value.occurredAt === 'string' && Number.isFinite(Date.parse(value.occurredAt))
    && new Date(Date.parse(value.occurredAt)).toISOString() === value.occurredAt
}
