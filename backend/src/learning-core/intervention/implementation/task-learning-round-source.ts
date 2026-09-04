/**
 * Intervention-owned task read capability for LearningRound. It restores only
 * a currently authorized canonical goal and opaque source version; task state,
 * completion policy and proof writes stay inside Intervention.
 */
export interface InterventionLearningRoundTaskSource {
  resolveTaskGoalSource(request: { actorRef: string; taskRef: string; occurredAt: string }): Promise<
    | { taskRef: string; sourceKind: 'teacher_task'; targetKind: 'knowledge_point'; lessonRef: string; knowledgePointRef: string; targetRef: string; publicationRef: string; sourceVersion: string; completionPolicy: 'learning_closure'; fixedQuestionSet?: { selectionRef: string; items: Array<{ questionRef: string; type: string; stem: string; options: Array<{ label: string; content: string }> }>; gradingSnapshot: Array<{ questionRef: string; correctAnswer: string }> } }
    | { taskRef: string; sourceKind: 'teacher_task'; targetKind: 'teacher_task'; targetRef: string; publicationRef: string; sourceVersion: string; completionPolicy: 'student_confirmation' }
    | { taskRef: string; sourceKind: 'spaced_retest_task'; lessonRef: string; knowledgePointRef: string; cycleRef: string; sourceVersion: string; completionPolicy: 'spaced_retest_causal' }
  >
  readSpacedRetestQuestions?(request: { actorRef: string; taskRef: string; lessonRef: string; cycleRef: string; occurredAt: string }): Promise<{
    questions: Array<{ questionRef: string; type: string; stem: string; options: Array<{ label: string; content: string }> }>
  }>
  acceptSpacedRetestEffect?(request: {
    actorRef: string
    taskRef: string
    cycleRef: string
    lessonRef: string
    knowledgePointRef: string
    correlationId: string
    effectRef: string
  }): Promise<{ afterSourceRevision: string }>
  /** Intervention keeps the task-state write and its evidence receipt; LearningRound only consumes it. */
  completeTeacherTask?(request: {
    actorRef: string
    taskRef: string
    targetRef: string
    publicationRef: string
    context: import('../../public/v1').CommandContext
  }): Promise<{ effectRef: string; correlationId: string; afterSourceRevision: string }>
  verifyTeacherTaskCompletion?(request: {
    actorRef: string
    taskRef: string
    targetRef: string
    publicationRef: string
    effectRef: string
    correlationId: string
  }): Promise<{ afterSourceRevision: string }>
  /** Receipt-first recovery after Intervention committed but LearningRound did not. */
  recoverTeacherTaskConfirmation?(request: {
    actorRef: string
    taskRef: string
    idempotencyKey: string
  }): Promise<{ effectRef: string; correlationId: string; afterSourceRevision: string; targetRef: string; publicationRef: string } | undefined>
  completeTeacherTaskLearningClosure?(request: {
    actorRef: string
    taskRef: string
    roundRef: string
    lessonRef: string
    knowledgePointRef: string
    teachbackEvidenceRefs: string[]
    context: import('../../public/v1').CommandContext
  }): Promise<{ effectRef: string; correlationId: string; afterSourceRevision: string }>
  verifyTeacherTaskLearningClosure?(request: {
    actorRef: string
    taskRef: string
    roundRef: string
    lessonRef: string
    knowledgePointRef: string
    effectRef: string
    targetRef: string
    publicationRef: string
  }): Promise<{ afterSourceRevision: string }>
}

export const INTERVENTION_LEARNING_ROUND_TASK_SOURCE = Symbol('INTERVENTION_LEARNING_ROUND_TASK_SOURCE')
