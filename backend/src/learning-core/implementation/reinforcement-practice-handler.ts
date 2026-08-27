import { createHash } from 'node:crypto'
import {
  LearningCoreError,
  type Intervention,
  type MicroAssessmentGrade,
  type ReinforcementPracticeOutcome,
  type ReinforcementPracticeQuestionsProjection,
  type ReinforcementPracticeQuestionsQuery,
  type SubmitReinforcementPracticeCommand,
} from '../public/v1'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import type {
  MicroAssessmentGrader,
  MicroAssessmentRecorder,
  ReinforcementPracticeReader,
  ReinforcementPracticeScope,
  ReinforcementPracticeSource,
  ReinforcementPracticeReplayFinder,
  ReinforcementPracticePersistence,
} from './ports'
import { validateDependencyRefs } from './validate-learning-ref-result'

/**
 * 强化练习的任务 target 是计划物化时冻结的权威 scope。这里不从课程题库重新挑题，
 * 也不接受页面提交的任意题目；练习事实成功后才调用 Intervention 完成该显式任务。
 */
export class ReinforcementPracticeHandler implements ReinforcementPracticeReader {
  constructor(
    private readonly source: ReinforcementPracticeSource,
    private readonly grader: MicroAssessmentGrader,
    private readonly recorder: MicroAssessmentRecorder,
    private readonly intervention: Intervention,
    private readonly replays: ReinforcementPracticeReplayFinder,
  ) {}

  async read(query: ReinforcementPracticeQuestionsQuery): Promise<ReinforcementPracticeQuestionsProjection> {
    this.validateRead(query)
    const scope = await this.scopeFor(query.actor.actorId, query.taskRef, query.lessonRef, query.knowledgePointRef, false)
    const questions = await this.source.loadQuestions(scope)
    this.assertSafeQuestions(questions, scope)
    return {
      view: 'reinforcement_practice_questions', lessonRef: scope.lessonRef,
      taskRef: query.taskRef, knowledgePointRef: scope.knowledgePointRef, questions,
    }
  }

  async execute(command: SubmitReinforcementPracticeCommand): Promise<ReinforcementPracticeOutcome> {
    this.validateCommand(command)
    const inputHash = this.inputHash(command)
    let persistence = await this.replays.findReplay({ learnerRef: command.actor.actorId, taskRef: command.taskRef, idempotencyKey: command.context.idempotencyKey, inputHash })
    const scope = await this.scopeFor(command.actor.actorId, command.taskRef, command.unitRef, command.knowledgePointRef, persistence !== undefined)
    const submittedRefs = command.responses.map(response => response.questionRef)
    if (!this.sameRefs(submittedRefs, scope.questionRefs)) {
      throw new LearningCoreError('invalid_state', '强化练习必须提交计划任务绑定的三道题')
    }
    if (!persistence) {
      const grade = await this.grader.grade({
        learnerRef: command.actor.actorId, unitRef: scope.lessonRef,
        assessmentRef: command.taskRef, responses: command.responses,
      })
      this.validateGrade(scope, grade)
      const total = grade.items.length
      const correct = grade.items.filter(item => item.correct).length
      const score = Math.round(correct / total * 100)
      const recorded = await this.recorder.record({
        learnerRef: command.actor.actorId, context: command.context, unitRef: scope.lessonRef,
        assessmentRef: command.taskRef, contentRefs: [scope.lessonRef],
        knowledgePointRefs: [scope.knowledgePointRef], responses: command.responses, grade,
        score, allCorrect: correct === total,
        summary: `薄弱巩固 ${correct}/3`, inputHash,
      })
      persistence = {
        stateVersion: 1, correlationId: command.context.correlationId, grade, score,
        allCorrect: correct === total, wrongQuestionRefs: recorded.wrongQuestionRefs,
        evidenceRefs: recorded.evidenceRefs || [],
      }
    }
    this.validatePersistence(scope, persistence)
    const total = persistence.grade.items.length
    const correct = persistence.grade.items.filter(item => item.correct).length
    const completion = await this.intervention.dispatch({
      type: 'complete_task', actor: command.actor,
      context: {
        ...command.context,
        idempotencyKey: `reinforcement-complete:${command.context.idempotencyKey}`,
        causationId: persistence.evidenceRefs[0],
      },
      taskRef: command.taskRef,
    })
    if (completion.taskRef !== command.taskRef || completion.learnerRef !== command.actor.actorId) {
      throw new LearningCoreError('dependency_unavailable', '强化练习任务完成结果不一致')
    }
    validateDependencyRefs(completion.evidenceRefs, 'learning-evidence', '强化练习任务完成返回了无效证据引用')
    return {
      unitId: scope.lessonRef, correlationId: completion.correlationId,
      stateVersion: completion.stateVersion, state: 'completed',
      reinforcement: { taskRef: command.taskRef, total, correct, score: persistence.score, items: persistence.grade.items },
      wrongQuestionRefs: persistence.wrongQuestionRefs,
      evidenceRefs: [...persistence.evidenceRefs, ...completion.evidenceRefs], nextAction: 'continue',
    }
  }

  private async scopeFor(learnerRef: string, taskRef: string, lessonRef: string, knowledgePointRef: string, allowCompleted: boolean): Promise<ReinforcementPracticeScope> {
    const scope = await this.source.loadTaskScope({ learnerRef, taskRef, lessonRef, knowledgePointRef }, { allowCompleted })
    if (scope.lessonRef !== lessonRef || scope.knowledgePointRef !== knowledgePointRef
      || scope.questionRefs.length !== 3 || new Set(scope.questionRefs).size !== 3
      || !scope.questionRefs.every(ref => isCanonicalNumericLearningRef(ref, 'question'))) {
      throw new LearningCoreError('invalid_state', '强化练习任务范围无效')
    }
    return scope
  }

  private validateRead(query: ReinforcementPracticeQuestionsQuery): void {
    if (query.actor.role !== 'student' || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以读取强化练习')
    }
    if (!isCanonicalNumericLearningRef(query.lessonRef, 'lesson')
      || !isCanonicalNumericLearningRef(query.taskRef, 'daily-task')
      || !isCanonicalNumericLearningRef(query.knowledgePointRef, 'knowledge-point')
      || !query.context.requestId.trim() || !query.context.correlationId.trim()
      || !Number.isFinite(Date.parse(query.context.occurredAt))) {
      throw new LearningCoreError('invalid_command', '强化练习读取参数无效')
    }
  }

  private validateCommand(command: SubmitReinforcementPracticeCommand): void {
    this.validateRead({
      view: 'reinforcement_practice_questions', actor: command.actor, context: command.context,
      lessonRef: command.unitRef, taskRef: command.taskRef, knowledgePointRef: command.knowledgePointRef,
    })
    if (!command.context.idempotencyKey.trim() || command.responses.length !== 3
      || command.responses.some(response => !isCanonicalNumericLearningRef(response.questionRef, 'question'))
      || new Set(command.responses.map(response => response.questionRef)).size !== 3) {
      throw new LearningCoreError('invalid_command', '强化练习提交参数无效')
    }
  }

  private validateGrade(scope: ReinforcementPracticeScope, grade: MicroAssessmentGrade): void {
    if (!this.sameRefs(grade.items.map(item => item.questionRef), scope.questionRefs)) {
      throw new LearningCoreError('dependency_unavailable', '强化练习判分结果与任务题目不一致')
    }
  }

  private validatePersistence(scope: ReinforcementPracticeScope, persistence: ReinforcementPracticePersistence): void {
    this.validateGrade(scope, persistence.grade)
    const correct = persistence.grade.items.filter(item => item.correct).length
    if (!persistence.correlationId.trim()
      || persistence.score !== Math.round(correct / persistence.grade.items.length * 100)
      || persistence.allCorrect !== (correct === persistence.grade.items.length)) {
      throw new LearningCoreError('dependency_unavailable', '强化练习持久化结果不一致')
    }
    validateDependencyRefs(persistence.wrongQuestionRefs, 'wrong-question', '强化练习保存了无效错题引用')
    validateDependencyRefs(persistence.evidenceRefs, 'learning-evidence', '强化练习保存了无效证据引用')
  }

  private assertSafeQuestions(
    questions: ReinforcementPracticeQuestionsProjection['questions'], scope: ReinforcementPracticeScope,
  ): void {
    if (!this.sameRefs(questions.map(question => question.questionRef), scope.questionRefs)
      || questions.some(question => !question.type || !question.stem
        || !Array.isArray(question.options)
        || question.options.some(option => !option.label || typeof option.content !== 'string'))) {
      throw new LearningCoreError('dependency_unavailable', '强化练习题目投影不完整')
    }
  }

  private sameRefs(left: string[], right: readonly string[]): boolean {
    return left.length === right.length && new Set(left).size === left.length
      && new Set(right).size === right.length && left.every(ref => right.includes(ref))
  }

  private inputHash(command: SubmitReinforcementPracticeCommand): string {
    return createHash('sha256').update(JSON.stringify({
      taskRef: command.taskRef, lessonRef: command.unitRef, knowledgePointRef: command.knowledgePointRef,
      responses: command.responses.map(response => ({ questionRef: response.questionRef, answer: response.answer })),
    })).digest('hex')
  }
}
