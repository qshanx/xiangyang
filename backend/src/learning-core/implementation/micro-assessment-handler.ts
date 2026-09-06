import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../evidence/public/v1'
import {
  LearningCoreError,
  type MicroAssessmentOutcome,
  type SubmitMicroAssessmentCommand,
} from '../public/v1'
import type { MicroAssessmentGrader, MicroAssessmentRecorder } from './ports'
import {
  isCanonicalNumericLearningRef,
  isCanonicalNumericLearningRefValue,
} from './canonical-learning-ref'
import { validateDependencyRefs } from './validate-learning-ref-result'

export class MicroAssessmentHandler {
  constructor(
    private readonly grader: MicroAssessmentGrader,
    private readonly evidence?: LearningEvidence,
    private readonly recorder?: MicroAssessmentRecorder,
  ) {}

  async execute(command: SubmitMicroAssessmentCommand): Promise<MicroAssessmentOutcome> {
    return this.executeWithGrader(command, this.grader)
  }

  /** Internal composition seam for owners that have already fixed server-side question selections. */
  async executeWithGrader(
    command: SubmitMicroAssessmentCommand,
    grader: MicroAssessmentGrader,
    options?: { trustedGradingSnapshot?: () => Array<{ questionRef: string; correctAnswer: string }> },
  ): Promise<MicroAssessmentOutcome> {
    this.validate(command)
    const grade = await grader.grade({
      learnerRef: command.actor.actorId,
      unitRef: command.unitRef,
      assessmentRef: command.assessmentRef,
      responses: command.responses,
    })
    if (grade.items.length !== command.responses.length) {
      throw new LearningCoreError('dependency_unavailable', '微测判分结果不完整')
    }
    validateDependencyRefs(
      grade.items.map(item => item.questionRef),
      'question',
      '微测判分返回了无效的题目引用',
    )
    validateDependencyRefs(
      grade.knowledgePointRefs || [],
      'knowledge-point',
      '微测判分返回了无效的知识点引用',
    )

    const total = grade.items.length
    const correct = grade.items.filter(item => item.correct).length
    const score = Math.round(correct / total * 100)
    const knowledgePointRefs = grade.knowledgePointRefs?.length
      ? grade.knowledgePointRefs
      : command.knowledgePointRefs
    const decision = correct === total
      ? {
          state: 'checking' as const,
          mastery: 'awaiting_teachback' as const,
          nextAction: 'explain_reasoning' as const,
          summary: `微测 ${correct}/${total}，进入费曼阐述`,
        }
      : correct === total - 1
        ? {
            state: 'correcting' as const,
            mastery: 'reinforcing' as const,
            nextAction: 'correction' as const,
            summary: `微测 ${correct}/${total}，订正错题后完成 1 道变式题`,
          }
        : {
            state: 'learning' as const,
            mastery: 'not_mastered' as const,
            nextAction: 'reteach' as const,
            summary: `微测 ${correct}/${total}，返回知识点重新学习`,
          }

    const inputHash = this.inputHash(command)
    const trustedGradingSnapshot = options?.trustedGradingSnapshot?.()
    if (trustedGradingSnapshot && (trustedGradingSnapshot.length !== command.responses.length
      || new Set(trustedGradingSnapshot.map(item => item.questionRef)).size !== trustedGradingSnapshot.length
      || trustedGradingSnapshot.some(item => item.questionRef.length === 0 || item.correctAnswer.trim().length === 0))) {
      throw new LearningCoreError('dependency_unavailable', '微测固定判分快照不完整')
    }
    const persistence = this.recorder
      ? await this.recorder.record({
        learnerRef: command.actor.actorId,
        context: command.context,
        unitRef: command.unitRef,
        assessmentRef: command.assessmentRef,
        contentRefs: command.contentRefs,
        knowledgePointRefs,
        responses: command.responses,
        grade,
        score,
        allCorrect: correct === total,
        summary: decision.summary,
        inputHash,
        ...(trustedGradingSnapshot ? { trustedGradingSnapshot } : {}),
      })
      : { wrongQuestionRefs: [] }
    validateDependencyRefs(
      persistence.wrongQuestionRefs,
      'wrong-question',
      '微测持久化返回了无效的错题引用',
    )
    validateDependencyRefs(
      persistence.evidenceRefs || [],
      'learning-evidence',
      '微测持久化返回了无效的证据引用',
    )
    const evidenceRefs = persistence.evidenceRefs ?? await this.recordEvidence(
      command,
      grade.items,
      score,
      correct === total,
      decision.summary,
      knowledgePointRefs,
      inputHash,
    )
    return {
      unitId: command.unitRef,
      correlationId: command.context.correlationId,
      stateVersion: 1,
      state: decision.state,
      assessment: {
        assessmentRef: command.assessmentRef,
        total,
        correct,
        score,
        items: grade.items,
      },
      mastery: decision.mastery,
      wrongQuestionRefs: persistence.wrongQuestionRefs,
      evidenceRefs,
      nextAction: decision.nextAction,
    }
  }

  private validate(command: SubmitMicroAssessmentCommand): void {
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以提交微测')
    }
    if (!isCanonicalNumericLearningRef(command.unitRef, 'lesson')
      || !command.contentRefs.every(isCanonicalNumericLearningRefValue)
      || !command.responses.every(response => (
        isCanonicalNumericLearningRef(response.questionRef, 'question')
      ))
      || !command.knowledgePointRefs.every(ref => (
        isCanonicalNumericLearningRef(ref, 'knowledge-point')
      ))) {
      throw new LearningCoreError('invalid_command', '微测引用格式错误')
    }
    if (command.responses.length < 3 || command.responses.length > 5) {
      throw new LearningCoreError('invalid_command', '每次微测必须提交 3 至 5 道题')
    }
    const questionRefs = command.responses.map(response => response.questionRef)
    if (new Set(questionRefs).size !== questionRefs.length) {
      throw new LearningCoreError('invalid_command', '微测题目不能重复')
    }
  }

  private async recordEvidence(
    command: SubmitMicroAssessmentCommand,
    items: MicroAssessmentOutcome['assessment']['items'],
    score: number,
    allCorrect: boolean,
    summary: string,
    knowledgePointRefs: string[],
    inputHash: string,
  ): Promise<string[]> {
    if (!this.evidence) return []
    const receipt = await this.evidence.record([{
      idempotencyKey: command.context.idempotencyKey,
      learnerRef: command.actor.actorId,
      behaviorType: 'practice_submitted',
      source: { type: 'practice', ref: command.assessmentRef },
      contentRefs: command.contentRefs,
      knowledgePointRefs,
      occurredAt: command.context.occurredAt,
      result: { status: 'completed', stateVersion: 1, score, correct: allCorrect },
      evidence: {
        refs: items.map(item => item.questionRef),
        summary,
        inputHash,
      },
    }], {
      requestId: command.context.requestId,
      correlationId: command.context.correlationId,
      ...(command.context.causationId ? { causationId: command.context.causationId } : {}),
    })
    const conflict = receipt.results.find(result => result.status === 'conflict')
    if (conflict) {
      throw new LearningCoreError('idempotency_conflict', '微测提交幂等键与已有记录冲突')
    }
    const evidenceRefs = receipt.results.map(result => result.evidenceRef)
    validateDependencyRefs(
      evidenceRefs,
      'learning-evidence',
      '微测证据模块返回了无效的证据引用',
    )
    return evidenceRefs
  }

  private inputHash(command: SubmitMicroAssessmentCommand): string {
    return createHash('sha256').update(JSON.stringify({
      unitRef: command.unitRef,
      assessmentRef: command.assessmentRef,
      responses: command.responses.map(response => ({
        questionRef: response.questionRef,
        answer: response.answer.trim().toUpperCase(),
      })),
    })).digest('hex')
  }
}
