/** Published, immutable instruction selected for one coach conversation. */
export type CoachInstruction = {
  versionId: number
  instructionId: number
  name: string
  systemPrompt: string
  requiresKnowledgeBase: boolean
}

export type TeachingInstructionResolution =
  | { kind: 'legacy'; prompts: string[]; names: string[] }
  | { kind: 'unavailable'; message: string }
  | { kind: 'clarify'; message: string }
  | { kind: 'selected'; instruction: CoachInstruction }

export interface TeachingInstructions {
  resolve(input: {
    question: string
    subject: string
    authorizedKnowledgeBaseIds: number[]
    modelAlias: string | null
    requireKnowledgeBase: boolean
    currentVersionId?: number | null
  }): Promise<TeachingInstructionResolution>
}

/** Public dependency token for the student conversation boundary. */
export const TEACHING_INSTRUCTIONS = Symbol('TEACHING_INSTRUCTIONS')
