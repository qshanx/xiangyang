/** Release-owned scope approved in #1117. Other books keep their configured provider. */
export type TextbookEmbeddingTarget = { modelAlias: string; dimension: number; qualityModelAlias: string }
export function textbookEmbeddingTarget(input: { documentId?: number; knowledgeBaseId: number; sourceHash: string; parserVersion?: string }): TextbookEmbeddingTarget | undefined {
  if (input.documentId !== 392 || input.knowledgeBaseId !== 56
    || input.sourceHash !== 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
    || input.parserVersion !== 'codex-structured-textbook-rag/v3') return undefined
  return { modelAlias: 'grade8-math-embedding-v1', dimension: 1024, qualityModelAlias: 'coach-main' }
}
