import type { LearningAssessmentStore } from '../implementation/learning-assessment-handler'
import { LearningCoreError } from '../../public/v1/errors'

type PrismaAssessment = {
  id: number
  assessmentRef: string
  learnerId: number
  learningRoundId: number | null
  lessonId: number
  courseId: number
  knowledgePointId: number | null
  kind: string
  state: string
  businessKey: string
  selectionRef: string | null
  questionSnapshot: unknown
  answerSnapshot: unknown
  outcomeSnapshot: unknown
}

/** Durable adapter for the independent LearningAssessment aggregate. */
export class PrismaLearningAssessmentStore implements LearningAssessmentStore {
  constructor(private readonly prisma: any) {}

  async findByBusinessKey(input: { learnerRef: string; businessKey: string }) {
    return this.read(await this.prisma.learningAssessment.findUnique({
      where: { learnerId_businessKey: { learnerId: numericRef(input.learnerRef, 'student'), businessKey: input.businessKey } },
    }))
  }

  async findOwned(input: { learnerRef: string; assessmentRef: string }) {
    return this.read(await this.prisma.learningAssessment.findFirst({
      where: { learnerId: numericRef(input.learnerRef, 'student'), assessmentRef: input.assessmentRef },
    }))
  }

  async create(input: any) {
    try {
      const created = await this.prisma.learningAssessment.create({ data: {
        assessmentRef: input.assessmentRef,
        learnerId: numericRef(input.learnerRef, 'student'),
        lessonId: numericRef(input.lessonRef, 'lesson'),
        courseId: numericRef(input.courseRef, 'course'),
        knowledgePointId: numericRef(input.knowledgePointRef, 'knowledge-point'),
        ...(input.learningRoundRef === undefined ? {} : { learningRoundId: numericRef(input.learningRoundRef, 'learning-round') }),
        kind: input.kind,
        state: 'in_progress',
        businessKey: input.businessKey,
        selectionRef: input.selectionRef,
        questionSnapshot: { policyVersion: 'learning-assessment.v1', questions: input.questions, grading: input.grading },
        startedAt: new Date(),
      } })
      return this.require(this.read(created))
    } catch (error) {
      if ((error as { code?: unknown })?.code === 'P2002') {
        const existing = await this.findByBusinessKey({ learnerRef: input.learnerRef, businessKey: input.businessKey })
        if (existing) return existing
      }
      throw error
    }
  }

  async complete(input: any) {
    const updated = await this.prisma.learningAssessment.updateMany({
      where: {
        assessmentRef: input.assessmentRef,
        learnerId: numericRef(input.learnerRef, 'student'),
        state: 'in_progress',
      },
      data: { state: 'completed', answerSnapshot: input.answers, outcomeSnapshot: input.outcome, completedAt: new Date(), stateVersion: { increment: 1 } },
    })
    const current = await this.findOwned(input)
    if (!current) throw new LearningCoreError('not_found', '评测会话不存在')
    if (updated.count !== 1 && current.state !== 'completed') throw new LearningCoreError('invalid_state', '评测会话状态已变化')
    return current
  }

  async applyRubricOutcome(input: any) {
    const updated = await this.prisma.learningAssessment.updateMany({
      where: {
        assessmentRef: input.assessmentRef,
        learnerId: numericRef(input.learnerRef, 'student'),
        state: 'completed',
      },
      data: { outcomeSnapshot: input.outcome, stateVersion: { increment: 1 } },
    })
    const current = await this.findOwned(input)
    if (!current) throw new LearningCoreError('not_found', '评测会话不存在')
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '评测会话状态已变化，请刷新后重试')
    return current
  }

  async saveDraft(input: any) {
    const updated = await this.prisma.learningAssessment.updateMany({
      where: {
        assessmentRef: input.assessmentRef,
        learnerId: numericRef(input.learnerRef, 'student'),
        state: 'in_progress',
      },
      data: { answerSnapshot: input.answers, stateVersion: { increment: 1 } },
    })
    const current = await this.findOwned(input)
    if (!current) throw new LearningCoreError('not_found', '评测会话不存在')
    if (updated.count !== 1 && current.state !== 'completed') throw new LearningCoreError('invalid_state', '评测会话状态已变化')
    return current
  }

  private read(row: PrismaAssessment | null) {
    if (!row) return null
    const snapshot = row.questionSnapshot as Record<string, unknown>
    if (!plain(snapshot) || snapshot.policyVersion !== 'learning-assessment.v1' || !Array.isArray(snapshot.questions) || !Array.isArray(snapshot.grading)
      || !validState(row.state) || !validKind(row.kind) || typeof row.selectionRef !== 'string' || !row.selectionRef) {
      throw new LearningCoreError('invalid_state', '评测会话快照损坏')
    }
    if (row.knowledgePointId === null) throw new LearningCoreError('invalid_state', '评测会话知识点缺失')
    return {
      assessmentRef: row.assessmentRef,
      learnerRef: `student:${row.learnerId}`,
      lessonRef: `lesson:${row.lessonId}`,
      knowledgePointRef: `knowledge-point:${row.knowledgePointId}`,
      courseRef: `course:${row.courseId}`,
      kind: row.kind,
      ...(row.learningRoundId === null ? {} : { learningRoundRef: `learning-round:${row.learningRoundId}` }),
      businessKey: row.businessKey,
      selectionRef: row.selectionRef,
      questions: snapshot.questions,
      grading: snapshot.grading,
      state: row.state,
      ...(row.answerSnapshot === null ? {} : { answers: row.answerSnapshot }),
      ...(row.outcomeSnapshot === null ? {} : { outcome: row.outcomeSnapshot }),
    } as any
  }

  private require<T>(value: T | null): T { if (value === null) throw new LearningCoreError('invalid_state', '评测会话写入失败'); return value }
}

function numericRef(value: string, prefix: string) {
  const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)
  if (!match) throw new LearningCoreError('invalid_command', '评测引用格式错误')
  return Number(match[1])
}
function plain(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === 'object' && !Array.isArray(value) }
function validState(value: unknown): value is 'in_progress' | 'completed' { return value === 'in_progress' || value === 'completed' }
function validKind(value: unknown): value is 'pre_class' | 'post_class' { return value === 'pre_class' || value === 'post_class' }
