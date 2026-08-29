import type { PlanCandidateRequest, PlanCandidateSource } from '../../implementation/learning-plan-ports'
import type { PlanCandidate } from '../../implementation/plan-priority'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'
import { isCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import { decodePlanItemAction } from '../../public/v1/plan-item-action'

type ChoiceRow = { id: number; candidateKey: string; candidateSnapshot: unknown }
type ChoiceStore = { studentPlanChoice: { findMany(args: unknown): Promise<ChoiceRow[]> } }

/** 生产 choice source 只读取当日本人尚未消费的严格领域快照。 */
export class PrismaStudentChoiceCandidateSource implements PlanCandidateSource {
  constructor(private readonly store: ChoiceStore) {}
  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    const rows = await this.store.studentPlanChoice.findMany({ where: {
      learnerId: requireCanonicalNumericLearningRef(request.learnerRef, 'student'), localDate: request.localDate, consumedAt: null,
    }, orderBy: { id: 'asc' }, select: { id: true, candidateKey: true, candidateSnapshot: true } })
    return rows.map(row => {
      const snapshot = row.candidateSnapshot as Record<string, unknown> | null
      const action = decodePlanItemAction(snapshot?.action)
      if (!snapshot || typeof snapshot.title !== 'string'
        || !(snapshot.description === null || typeof snapshot.description === 'string')
        || !isSelectableSourceType(snapshot.sourceType) || !action
        || !(snapshot.existingTaskRef === undefined || (typeof snapshot.existingTaskRef === 'string'
          && isCanonicalNumericLearningRef(snapshot.existingTaskRef, 'daily-task')))
        || !Object.keys(snapshot).every(key => ['sourceType', 'title', 'description', 'action', 'existingTaskRef'].includes(key))) {
        throw new Error('student_choice_invalid_snapshot')
      }
      return { candidateKey: `student-choice:${row.id}`, sourceType: 'student_choice' as const,
        sourceSnapshot: { choiceRef: `student-choice:${row.id}`, selectedCandidateKey: row.candidateKey },
        title: snapshot.title, description: snapshot.description, scheduledFor: null, dueAt: null,
        ...(snapshot.existingTaskRef ? { existingTaskRef: snapshot.existingTaskRef } : {}),
        action }
    })
  }
}

function isSelectableSourceType(value: unknown): boolean {
  return value === 'teacher_assignment'
    || value === 'spaced_retest'
    || value === 'unmastered_reinforcement'
    || value === 'course_next_lesson'
}
export function createPrismaStudentChoiceCandidateSource(store: unknown) {
  return new PrismaStudentChoiceCandidateSource(store as ChoiceStore)
}
