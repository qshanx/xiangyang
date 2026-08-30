/**
 * Intervention-owned task read capability for LearningRound. It restores only
 * a currently authorized canonical goal and opaque source version; task state,
 * completion policy and proof writes stay inside Intervention.
 */
export interface InterventionLearningRoundTaskSource {
  resolveTaskGoalSource(request: { actorRef: string; taskRef: string; occurredAt: string }): Promise<
    | { taskRef: string; sourceKind: 'teacher_task'; lessonRef: string; knowledgePointRef: string; sourceVersion: string; completionPolicy: 'proof_required' }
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
}

export const INTERVENTION_LEARNING_ROUND_TASK_SOURCE = Symbol('INTERVENTION_LEARNING_ROUND_TASK_SOURCE')
