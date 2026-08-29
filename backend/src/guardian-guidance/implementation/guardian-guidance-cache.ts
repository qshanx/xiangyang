export type GuardianGuidanceCacheEntry = {
  guardianId: number
  learnerId: number
  inputVersion: string
  focus: string
  supportAction: string
  communicationScript: string | null
}

export interface GuardianGuidanceCache {
  find(query: Pick<GuardianGuidanceCacheEntry, 'guardianId' | 'learnerId' | 'inputVersion'>): Promise<GuardianGuidanceCacheEntry | null>
  save(entry: GuardianGuidanceCacheEntry): Promise<GuardianGuidanceCacheEntry>
}
