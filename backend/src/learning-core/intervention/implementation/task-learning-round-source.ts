/**
 * Intervention-owned task read capability for LearningRound. It restores only
 * a currently authorized canonical goal and opaque source version; task state,
 * completion policy and proof writes stay inside Intervention.
 */
export interface InterventionLearningRoundTaskSource {
  resolveTaskGoalSource(request: { actorRef: string; taskRef: string; occurredAt: string }): Promise<{
    taskRef: string
    sourceKind: 'teacher_task' | 'spaced_retest_task'
    lessonRef: string
    knowledgePointRef: string
    sourceVersion: string
  }>
}

export const INTERVENTION_LEARNING_ROUND_TASK_SOURCE = Symbol('INTERVENTION_LEARNING_ROUND_TASK_SOURCE')
