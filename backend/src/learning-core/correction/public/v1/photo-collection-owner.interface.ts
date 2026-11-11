/** Host transaction keeps explicit enrollment, notebook placement and candidate linkage atomic. */
export interface PhotoCollectionOwner {
  /** Must precede content creation in the same transaction; holds the learner/question lock until commit. */
  findDuplicate(input: { userId: number; card: unknown }, transaction: unknown): Promise<{ id: number } | { savedCandidateId: string } | null>
  supersede(input: { userId: number; wrongQuestionIds: number[]; supersededAt: Date }, transaction: unknown): Promise<{ count: number }>
  create(input: {
    userId: number; notebookId: number | null; questionId: number; userAnswer: string; correctAnswer: string
    errorReason: string; remediation: string; analysis: string; difficulty: number
    sourceVersion: string; sourceContextRef: string; card: unknown
  }, transaction: unknown): Promise<{ id: number }>
}
export const PHOTO_COLLECTION_OWNER = Symbol('PHOTO_COLLECTION_OWNER')
