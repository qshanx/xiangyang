export type GuardianOverviewTask = {
  taskRef: string
  title: string
  description: string | null
  status: 'pending' | 'completed' | 'skipped'
  scheduledFor: string
}

export type GuardianOverviewFact = {
  behaviorType: 'practice_submitted' | 'teachback_submitted' | 'task_completed'
  knowledgePointRefs: string[]
  result: {
    score?: number
    correct?: boolean
  }
}

export type GuardianOverviewSourceData = {
  learnerRef: string
  child: {
    displayName: string
    gradeName: string
  }
  tasks: GuardianOverviewTask[]
  facts: GuardianOverviewFact[]
}

export type GuardianOverviewKnowledgePoint = {
  knowledgePointRef: string
  displayName: string
  chapterTitle: string
}

export interface GuardianLearningOverviewSource {
  read(query: {
    learnerRef: string
    taskDateFrom: string
    taskDateUntil: string
    evidenceSince: string
  }): Promise<GuardianOverviewSourceData>
  findKnowledgePoints(query: {
    knowledgePointRefs: string[]
  }): Promise<GuardianOverviewKnowledgePoint[]>
}
