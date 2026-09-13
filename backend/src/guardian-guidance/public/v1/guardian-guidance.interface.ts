export type GuardianGuidanceSafeInput = {
  pendingTasks: number
  completedTasks: number
  initialMasteryCount: number
  weakKnowledgePointNames: string[]
} | { practiceReport: { practiced: number; corrected: number; needsPractice: number; variantOnly: number; topics: string[] } }

export type GuardianGuidanceResult =
  | { status: 'unavailable' }
  | {
    status: 'ready'
    inputVersion: string
    focus: string
    supportAction: string
    communicationScript: string | null
  }

export interface GuardianGuidance {
  read(query: {
    guardianId: number
    learnerId: number
    safeInput: GuardianGuidanceSafeInput
  }): Promise<GuardianGuidanceResult>
}

export const GUARDIAN_GUIDANCE = Symbol('GUARDIAN_GUIDANCE')
