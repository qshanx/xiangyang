/** Private capability: staging/object storage never crosses the admin HTTP boundary. */
export interface DocumentVersionSourceStorage {
  stageImmutable(input: { storageObjectRef: string; sha256: string; sizeBytes: number; bytes?: Buffer }): Promise<{ storageObjectRef: string; sha256: string; sizeBytes: number }>
  cleanupUnbound(storageObjectRef: string): Promise<void>
}

/** Private capability: computes vectors only; lifecycle state remains with DocumentVersioning. */
export interface DocumentEmbeddingComputer {
  compute(input: { modelAlias: string; texts: string[] }): Promise<{ dimension: number; vectors: number[][] }>
}

export const DOCUMENT_VERSION_SOURCE_STORAGE = Symbol('DOCUMENT_VERSION_SOURCE_STORAGE')
export const DOCUMENT_EMBEDDING_COMPUTER = Symbol('DOCUMENT_EMBEDDING_COMPUTER')
