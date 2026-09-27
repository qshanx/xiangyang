/** Host transaction keeps explicit enrollment, notebook placement and candidate linkage atomic. */
export interface PhotoCollectionOwner {
  create(input: {
    userId: number; notebookId: number; questionId: number; userAnswer: string; correctAnswer: string
    errorReason: string; remediation: string; analysis: string; difficulty: number
    sourceVersion: string; sourceContextRef: string; card: unknown
  }, transaction: unknown): Promise<{ id: number }>
}
export const PHOTO_COLLECTION_OWNER = Symbol('PHOTO_COLLECTION_OWNER')
