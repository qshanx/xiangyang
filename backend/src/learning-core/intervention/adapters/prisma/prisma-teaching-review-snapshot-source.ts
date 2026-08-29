import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import {
  assertTeachingReviewTaskSnapshotQuery,
  teachingReviewTaskSnapshotVersion,
  type TeachingReviewSnapshotSource,
  type TeachingReviewTaskSnapshot,
  type TeachingReviewTaskSnapshotQuery,
} from '../../implementation/teaching-review-snapshot-source'

type AggregateRow = { status: string; _count: { _all: number } }
type TeachingReviewTaskStore = Pick<PrismaClient, 'studyTasksDaily'>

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
    if (learnerIds.length === 0) return this.snapshot(query, { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0 })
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
      return this.snapshot(query, counts)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '班级复盘任务快照暂时不可用')
    }
  }

  private snapshot(query: TeachingReviewTaskSnapshotQuery, counts: Omit<TeachingReviewTaskSnapshot, 'snapshotVersion'>): TeachingReviewTaskSnapshot {
    return { ...counts, snapshotVersion: teachingReviewTaskSnapshotVersion(query, counts) }
  }
}
