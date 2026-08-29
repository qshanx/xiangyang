import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import {
  assertTeachingReviewTaskSnapshotQuery,
  classifyTeachingReviewEffectAtClose,
  classifyTeachingReviewEffectAtCloseByKnowledgePoint,
  classifyTeachingReviewTaskCohort,
  teachingReviewTaskSnapshotVersion,
  type TeachingReviewSnapshotSource,
  type TeachingReviewTaskSnapshot,
  type TeachingReviewTaskSnapshotQuery,
} from '../../implementation/teaching-review-snapshot-source'

type AggregateRow = { status: string; _count: { _all: number } }
type TeachingReviewTaskStore = Pick<PrismaClient, 'studyTasksDaily' | 'teacherTaskKnowledgeTarget' | 'learningEventOutbox'>

/** Prisma stays inside Intervention; callers receive only checked aggregate counters. */
export class PrismaTeachingReviewSnapshotSource implements TeachingReviewSnapshotSource {
  constructor(private readonly store: TeachingReviewTaskStore) {}

  async read(query: TeachingReviewTaskSnapshotQuery): Promise<TeachingReviewTaskSnapshot> {
    assertTeachingReviewTaskSnapshotQuery(query)
    const classId = readCanonicalNumericLearningRef(query.classRef, 'class')
    if (classId === null) throw new LearningCoreError('invalid_command', '班级复盘班级引用无效')
    const learnerIds = query.learnerRefs.map(ref => readCanonicalNumericLearningRef(ref, 'student'))
    if (learnerIds.some((id): id is null => id === null)) {
      throw new LearningCoreError('invalid_command', '班级复盘任务名单无效')
    }
    if (learnerIds.length === 0) return this.snapshot(query, { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: { denominator: 0, completedEarly: 0, completedOnTime: 0, completedLateInPeriod: 0, pendingAtClose: 0, skipped: 0 }, effectAtClose: emptyEffectAtClose(), effectAtCloseByKnowledgePoint: [] })
    try {
      const rows = await (this.store.studyTasksDaily as any).groupBy({
        by: ['status'],
        where: {
          userId: { in: learnerIds as number[] },
          learningLocalDate: { gte: query.localStart, lte: query.localEnd },
          learningTimezone: query.timezone,
          teacherTaskTargets: { some: { publication: { classId } } },
        },
        _count: { _all: true },
      }) as AggregateRow[]
      const counts = { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0 }
      for (const row of rows) {
        if (!Number.isSafeInteger(row._count._all) || row._count._all < 1 || !['completed', 'pending', 'skipped'].includes(row.status)) {
          throw new LearningCoreError('dependency_unavailable', '班级复盘任务事实不完整')
        }
        if (row.status === 'completed') counts.completedTaskCount += row._count._all
        if (row.status === 'pending') counts.pendingTaskCount += row._count._all
        if (row.status === 'skipped') counts.skippedTaskCount += row._count._all
      }
      const cohortRows = await (this.store.studyTasksDaily as any).findMany({
        where: {
          userId: { in: learnerIds as number[] },
          teacherTaskTargets: { some: { publication: { classId, OR: [
            { dueAt: { gte: new Date(query.occurredFrom), lt: new Date(query.occurredBefore) } },
            { dueAt: null, scheduledFor: { gte: new Date(query.occurredFrom), lt: new Date(query.occurredBefore) } },
          ] } } },
        },
        select: {
          status: true,
          completedAt: true,
          teacherTaskTargets: { where: { publication: { classId } }, select: { publication: { select: { dueAt: true, scheduledFor: true } } } },
        },
      }) as Array<{ status: string; completedAt: Date | null; teacherTaskTargets: Array<{ publication: { dueAt: Date | null; scheduledFor: Date } }> }>
      const cohortAtClose = classifyTeachingReviewTaskCohort(query, cohortRows.map(row => {
        const target = row.teacherTaskTargets[0]
        if (row.teacherTaskTargets.length !== 1 || !target || !['completed', 'pending', 'skipped'].includes(row.status)) {
          throw new LearningCoreError('dependency_unavailable', '班级复盘任务事实不完整')
        }
        return { status: row.status as 'completed' | 'pending' | 'skipped', dueAt: target.publication.dueAt?.toISOString() ?? null, scheduledFor: target.publication.scheduledFor.toISOString(), completedAt: row.completedAt?.toISOString() ?? null }
      }))
      const effectRows = await (this.store.teacherTaskKnowledgeTarget as any).findMany({
        where: { createdAt: { lt: new Date(query.occurredBefore) }, target: { learnerId: { in: learnerIds as number[] }, publication: { classId } } },
        select: { knowledgePointRef: true, knowledgePointDisplayNameSnapshot: true, createdAt: true, target: { select: { targetRef: true, followUpProjections: { select: { knowledgePointRef: true, effect: true, updatedAt: true } } } } },
      }) as Array<{ knowledgePointRef: string; knowledgePointDisplayNameSnapshot: string; createdAt: Date; target: { targetRef: string; followUpProjections: Array<{ knowledgePointRef: string; effect: string; updatedAt: Date }> } }>
      const scoped = new Map<string, { knowledgePointRef: `knowledge-point:${number}`; displayNameSnapshot: string; createdAt: string; lifecycle: Array<{ attemptNumber: number; stateVersion: number; occurredAt: string; effect: any }>; baselineEffect?: any; baselineUpdatedAt?: string }>()
      const scopedTargets = new Set<string>()
      for (const row of effectRows) {
        const key = `${row.target.targetRef}\u0000${row.knowledgePointRef}`
        if (scoped.has(key)) throw new LearningCoreError('dependency_unavailable', '班级复盘效果目标重复')
        const projections = row.target.followUpProjections.filter(item => item.knowledgePointRef === row.knowledgePointRef)
        if (projections.length > 1) throw new LearningCoreError('dependency_unavailable', '班级复盘效果投影不一致')
        const projection = projections[0]
        scoped.set(key, {
          knowledgePointRef: row.knowledgePointRef as `knowledge-point:${number}`,
          displayNameSnapshot: row.knowledgePointDisplayNameSnapshot,
          createdAt: row.createdAt.toISOString(), lifecycle: [],
          ...(projection ? { baselineEffect: projection.effect, baselineUpdatedAt: projection.updatedAt.toISOString() } : {}),
        })
        scopedTargets.add(row.target.targetRef)
      }
      if (scoped.size) {
        const targetScope = [...scopedTargets].sort()
        const lifecycleRows = await (this.store.learningEventOutbox as any).findMany({
          where: {
            eventType: 'teacher-task-follow-up.lifecycle.v1',
            occurredAt: { lt: new Date(query.occurredBefore) },
            OR: targetScope.map(targetRef => ({ payload: { path: ['teacherTaskTargetRef'], equals: targetRef } })),
          },
          select: { eventId: true, aggregateRef: true, stateVersion: true, occurredAt: true, payload: true },
          orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
        }) as Array<{ eventId: string; aggregateRef: string; stateVersion: number; occurredAt: Date; payload: unknown }>
        for (const row of lifecycleRows) {
          const payload = row.payload as any
          if (!scopedTargets.has(payload?.teacherTaskTargetRef)) continue
          const key = `${payload?.teacherTaskTargetRef}\u0000${payload?.knowledgePointRef}`
          const fact = scoped.get(key)
          if (!fact || payload?.schemaVersion !== 1 || row.aggregateRef !== payload.cycleRef || row.stateVersion !== payload.stateVersion || typeof row.eventId !== 'string' || !/^teacher-task-follow-up-lifecycle:/.test(row.eventId) || !isLifecycleEffect(payload.verdict)) {
            throw new LearningCoreError('dependency_unavailable', '班级复盘效果生命周期不完整')
          }
          fact.lifecycle.push({ attemptNumber: payload.attemptNumber, stateVersion: row.stateVersion, occurredAt: row.occurredAt.toISOString(), effect: payload.verdict })
        }
      }
      const effectFacts = [...scoped.values()]
      const effectAtClose = classifyTeachingReviewEffectAtClose(query, effectFacts)
      const effectAtCloseByKnowledgePoint = classifyTeachingReviewEffectAtCloseByKnowledgePoint(query, effectFacts)
      return this.snapshot(query, { ...counts, cohortAtClose, effectAtClose, effectAtCloseByKnowledgePoint })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '班级复盘任务快照暂时不可用')
    }
  }

  private snapshot(query: TeachingReviewTaskSnapshotQuery, counts: Omit<TeachingReviewTaskSnapshot, 'snapshotVersion'>): TeachingReviewTaskSnapshot {
    return { ...counts, snapshotVersion: teachingReviewTaskSnapshotVersion(query, counts) }
  }
}

function emptyEffectAtClose() { return { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 } }
function isLifecycleEffect(value: unknown): boolean { return value === 'pending' || value === 'in_progress' || value === 'needs_reinforcement' || value === 'verified_effective' || value === 'incomplete_follow_up' || value === 'temporarily_unavailable' }
