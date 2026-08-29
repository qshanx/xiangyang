import type {
  PlanCandidateRequest,
  PlanCandidateSource,
} from '../../implementation/learning-plan-ports'
import type { PlanCandidate } from '../../implementation/plan-priority'
import type { PlanItemAction } from '../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'
import { decodePlanItemAction } from '../../public/v1/plan-item-action'

/**
 * 正式任务候选源：今日及之前仍未完成的 StudyTasksDaily。
 * - 教师布置任务：关联发布取截止/计划时间与指导快照，候选携带既有 taskRef；
 * - 到期复测任务：同样是正式任务，携带既有 taskRef；
 * - 计划项/家庭约定物化任务：回查计划项或约定恢复原 candidateKey，
 *   保证重排后仍是同一候选而不是新增一项。
 */

type DailyTaskRow = {
  id: number
  taskType: string
  sourceType: string | null
  sourceId: number | null
  title: string
  description: string | null
  status: string
  taskDate: Date
}

type PublicationRow = {
  id: number
  title: string
  description: string | null
  guidance: unknown
  scheduledFor: Date
  dueAt: Date | null
}

type PlanItemRow = {
  id: number
  candidateKey: string
  sourceType: string
  title: string
  description: string | null
  action: unknown
  scheduledFor: Date | null
}

type AgreementRow = {
  id: number
  candidateKey: string
  candidateSnapshot: unknown
  confirmedFor: Date | null
}

type RetestScheduleRow = {
  sourceRef: string
  contentRefs: string[]
}

type ReinforcementSelectionRow = { id: number; learnerId: number; businessKey: string }

type TaskCandidateStore = {
  studyTasksDaily: {
    findMany(args: unknown): Promise<DailyTaskRow[]>
  }
  teacherTaskPublication: {
    findMany(args: unknown): Promise<PublicationRow[]>
  }
  learningPlanItem: {
    findMany(args: unknown): Promise<PlanItemRow[]>
  }
  familyAgreement: {
    findMany(args: unknown): Promise<AgreementRow[]>
  }
  learningEvidenceRecord: {
    findMany(args: unknown): Promise<RetestScheduleRow[]>
  }
  questionSelectionDecision: {
    findMany(args: unknown): Promise<ReinforcementSelectionRow[]>
  }
}

export class PrismaTaskPlanCandidateSource implements PlanCandidateSource {
  constructor(private readonly store: TaskCandidateStore) {}

  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    const learnerId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const tasks = await this.store.studyTasksDaily.findMany({
      where: {
        userId: learnerId,
        status: 'pending',
        taskDate: { lt: new Date(request.dayEndAt) },
        sourceType: { in: [
          'teacher_assignment',
          'spaced_retest',
          'learning_plan_item',
          'family_agreement',
          'reinforcement_practice',
        ] },
      },
      orderBy: { id: 'asc' },
    })
    if (tasks.length === 0) return []

    const publicationIds = uniqueIds(tasks, 'teacher_assignment')
    const planItemIds = uniqueIds(tasks, 'learning_plan_item')
    const agreementIds = uniqueIds(tasks, 'family_agreement')
    const reinforcementSelectionIds = uniqueIds(tasks, 'reinforcement_practice')

    const retestTaskRefs = tasks
      .filter(task => task.sourceType === 'spaced_retest')
      .map(task => `daily-task:${task.id}`)
    const [publications, initialPlanItems, agreements, retestSchedules, reinforcementSelections] = await Promise.all([
      publicationIds.length
        ? this.store.teacherTaskPublication.findMany({ where: { id: { in: publicationIds } } })
        : Promise.resolve([] as PublicationRow[]),
      planItemIds.length
        ? this.store.learningPlanItem.findMany({ where: { id: { in: planItemIds } } })
        : Promise.resolve([] as PlanItemRow[]),
      agreementIds.length
        ? this.store.familyAgreement.findMany({ where: { id: { in: agreementIds } } })
        : Promise.resolve([] as AgreementRow[]),
      retestTaskRefs.length
        ? this.store.learningEvidenceRecord.findMany({
            where: {
              behaviorType: 'retest_scheduled',
              sourceRef: { in: retestTaskRefs },
            },
            select: { sourceRef: true, contentRefs: true },
          })
        : Promise.resolve([] as RetestScheduleRow[]),
      reinforcementSelectionIds.length
        ? this.store.questionSelectionDecision.findMany({
            where: { id: { in: reinforcementSelectionIds }, learnerId },
            select: { id: true, learnerId: true, businessKey: true },
          })
        : Promise.resolve([] as ReinforcementSelectionRow[]),
    ])
    const reinforcementPlanItemIds = reinforcementSelections
      .map(selection => planItemIdFromBusinessKey(selection.businessKey))
      .filter((id): id is number => id !== null)
    const reinforcementPlanItems = reinforcementPlanItemIds.length
      ? await this.store.learningPlanItem.findMany({ where: { id: { in: reinforcementPlanItemIds } } })
      : []
    const publicationById = new Map(publications.map(row => [row.id, row]))
    const planItemById = new Map([...initialPlanItems, ...reinforcementPlanItems].map(row => [row.id, row]))
    const agreementById = new Map(agreements.map(row => [row.id, row]))
    const reinforcementSelectionById = new Map(reinforcementSelections.map(row => [row.id, row]))
    const retestLessonByTaskRef = new Map(retestSchedules.map(row => [
      row.sourceRef,
      row.contentRefs.find(ref => /^lesson:[1-9]\d*$/.test(ref)),
    ]))

    const candidates: PlanCandidate[] = []
    for (const task of tasks) {
      const taskRef = `daily-task:${task.id}`
      if (task.sourceType === 'teacher_assignment' && task.sourceId) {
        const publication = publicationById.get(task.sourceId)
        if (!publication) continue
        candidates.push({
          candidateKey: `teacher-task:publication:${publication.id}`,
          sourceType: 'teacher_assignment',
          sourceSnapshot: {
            publicationRef: `teacher-task-publication:${publication.id}`,
            taskRef,
            title: publication.title,
            description: publication.description,
            guidance: publication.guidance,
            scheduledFor: publication.scheduledFor.toISOString(),
            dueAt: publication.dueAt ? publication.dueAt.toISOString() : null,
          },
          title: publication.title,
          description: publication.description,
          scheduledFor: publication.scheduledFor.toISOString(),
          dueAt: publication.dueAt ? publication.dueAt.toISOString() : null,
          existingTaskRef: taskRef,
          action: { kind: 'enter_task', target: { kind: 'teacher_task', taskRef } },
        })
        continue
      }
      if (task.sourceType === 'spaced_retest' && task.sourceId) {
        const lessonRef = retestLessonByTaskRef.get(taskRef)
        if (!lessonRef) continue
        const dueAt = endOfUtcDay(task.taskDate)
        candidates.push({
          candidateKey: `spaced-retest:cycle:${task.sourceId}`,
          sourceType: 'spaced_retest',
          sourceSnapshot: {
            cycleRef: `learning-evidence:${task.sourceId}`,
            taskRef,
            lessonRef,
            title: task.title,
          },
          title: task.title,
          description: task.description,
          scheduledFor: task.taskDate.toISOString(),
          dueAt,
          existingTaskRef: taskRef,
          action: {
            kind: 'enter_task',
            target: {
              kind: 'spaced_retest', taskRef,
              cycleRef: `learning-evidence:${task.sourceId}`,
              lessonRef,
            },
          },
        })
        continue
      }
      if (task.sourceType === 'learning_plan_item' && task.sourceId) {
        const planItem = planItemById.get(task.sourceId)
        if (!planItem) continue
        candidates.push({
          candidateKey: planItem.candidateKey,
          // 恢复原候选来源类型，保证物化后重排的层级与原候选一致。
          sourceType: planItem.sourceType as PlanCandidate['sourceType'],
          sourceSnapshot: { planItemRef: `plan-item:${planItem.id}`, taskRef },
          title: planItem.title,
          description: planItem.description,
          scheduledFor: planItem.scheduledFor
            ? planItem.scheduledFor.toISOString()
            : task.taskDate.toISOString(),
          dueAt: null,
          existingTaskRef: taskRef,
          action: enterMaterializedTarget(planItem.action, planItem.sourceType, taskRef),
        })
        continue
      }
      if (task.sourceType === 'reinforcement_practice' && task.sourceId) {
        const selection = reinforcementSelectionById.get(task.sourceId)
        const planItem = selection
          ? planItemById.get(planItemIdFromBusinessKey(selection.businessKey) || -1)
          : undefined
        if (!planItem) continue
        candidates.push({
          candidateKey: planItem.candidateKey,
          sourceType: planItem.sourceType as PlanCandidate['sourceType'],
          sourceSnapshot: { planItemRef: `plan-item:${planItem.id}`, taskRef },
          title: planItem.title,
          description: planItem.description,
          scheduledFor: planItem.scheduledFor ? planItem.scheduledFor.toISOString() : task.taskDate.toISOString(),
          dueAt: null,
          existingTaskRef: taskRef,
          action: enterMaterializedTarget(planItem.action, planItem.sourceType, taskRef),
        })
        continue
      }
      if (task.sourceType === 'family_agreement' && task.sourceId) {
        const agreement = agreementById.get(task.sourceId)
        if (!agreement) continue
        const snapshot = agreement.candidateSnapshot as {
          title?: string
          description?: string | null
          action?: unknown
        } | null
        candidates.push({
          candidateKey: agreement.candidateKey,
          sourceType: 'family_agreement',
          sourceSnapshot: {
            agreementRef: `family-agreement:${agreement.id}`,
            taskRef,
          },
          title: snapshot?.title || task.title,
          description: snapshot?.description ?? task.description,
          scheduledFor: (agreement.confirmedFor || task.taskDate).toISOString(),
          dueAt: null,
          existingTaskRef: taskRef,
          action: enterMaterializedTarget(snapshot?.action, 'family_agreement', taskRef),
        })
      }
    }
    return candidates
  }
}

function uniqueIds(tasks: DailyTaskRow[], sourceType: string): number[] {
  return [...new Set(tasks
    .filter(task => task.sourceType === sourceType && task.sourceId !== null)
    .map(task => task.sourceId as number))]
}

function enterMaterializedTarget(
  action: unknown,
  sourceType: string,
  taskRef: string,
): PlanItemAction {
  const decoded = decodePlanItemAction(action)
  if (decoded) return { kind: 'enter_task', target: decoded.target }
  throw new Error(`learning_plan_missing_materialized_target:${sourceType}:${taskRef}`)
}

function planItemIdFromBusinessKey(value: string): number | null {
  const matched = /^plan-item:([1-9]\d*)$/.exec(value)
  const id = Number(matched?.[1])
  return Number.isSafeInteger(id) ? id : null
}

function endOfUtcDay(date: Date): string {
  const end = new Date(date)
  end.setUTCHours(23, 59, 59, 999)
  return end.toISOString()
}

export function createPrismaTaskPlanCandidateSource(store: unknown) {
  return new PrismaTaskPlanCandidateSource(store as TaskCandidateStore)
}
