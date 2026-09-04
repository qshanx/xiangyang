import { LearningCoreError } from '../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { decodeReviewedQuestionSelectionSnapshot } from '../implementation/reviewed-question-selection-snapshot'
import type { QuestionSelectionSnapshotReader } from '../implementation/question-selection-snapshot-reader'

type Store = {
  questionSelectionDecision: {
    findUnique(args: unknown): Promise<{ learnerId: number; selectionRef: string; snapshot: unknown } | null>
  }
}

export class PrismaQuestionSelectionSnapshotReader implements QuestionSelectionSnapshotReader {
  constructor(private readonly store: Store) {}

  async read(input: { learnerRef: string; selectionRef: string }) {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')
    if (learnerId === null || !/^question-selection:[a-f0-9]{40}$/.test(input.selectionRef)) {
      throw new LearningCoreError('invalid_command', '题目选择快照读取参数无效')
    }
    const decision = await this.store.questionSelectionDecision.findUnique({
      where: { selectionRef: input.selectionRef }, select: { learnerId: true, selectionRef: true, snapshot: true },
    })
    if (!decision || decision.learnerId !== learnerId || decision.selectionRef !== input.selectionRef) {
      throw new LearningCoreError('not_found', '强化题目快照不存在或不可读取')
    }
    const snapshot = decodeReviewedQuestionSelectionSnapshot(decision.snapshot)
    return { policyVersion: snapshot.policyVersion, items: snapshot.items }
  }

  async readForTeacherTask(input: { selectionRef: string }) {
    if (!/^question-selection:[a-f0-9]{40}$/.test(input.selectionRef)) {
      throw new LearningCoreError('invalid_command', '教师任务题组快照读取参数无效')
    }
    const decision = await this.store.questionSelectionDecision.findUnique({
      where: { selectionRef: input.selectionRef }, select: { learnerId: true, selectionRef: true, snapshot: true },
    })
    if (!decision || decision.selectionRef !== input.selectionRef) {
      throw new LearningCoreError('not_found', '教师任务题组快照不存在')
    }
    const snapshot = decodeReviewedQuestionSelectionSnapshot(decision.snapshot)
    return {
      policyVersion: snapshot.policyVersion,
      items: snapshot.items,
      gradingSnapshot: snapshot.grades.map(item => ({ questionRef: item.questionRef, correctAnswer: item.answer })),
    }
  }
}
