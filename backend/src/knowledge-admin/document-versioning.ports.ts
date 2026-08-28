/** Private capability: staging/object storage never crosses the admin HTTP boundary. */
export type DocumentVersionSourceCleanupAuthorization = Readonly<{
  storageObjectRef: string
  authorizationRef: string
}>

export interface DocumentVersionSourceStorage {
  inspectStaging(input: { storageObjectRef: string; sha256: string; sizeBytes: number }): Promise<{ trustedPath: string; expectedStorageObjectRef: string; sha256: string; sizeBytes: number }>
  stageImmutable(input: { storageObjectRef: string; sha256: string; sizeBytes: number; bytes?: Buffer }): Promise<{ storageObjectRef: string; sha256: string; sizeBytes: number }>
  authorizeCleanup(storageObjectRef: string): Promise<DocumentVersionSourceCleanupAuthorization>
  cleanupUnbound(input: { storageObjectRef: string; authorization: DocumentVersionSourceCleanupAuthorization }): Promise<void>
}

/** Private capability: computes vectors only; lifecycle state remains with DocumentVersioning. */
export interface DocumentEmbeddingComputer {
  compute(input: { modelAlias: string; texts: string[] }): Promise<{ dimension: number; vectors: number[][] }>
}

export const DOCUMENT_VERSION_SOURCE_STORAGE = Symbol('DOCUMENT_VERSION_SOURCE_STORAGE')
export const DOCUMENT_EMBEDDING_COMPUTER = Symbol('DOCUMENT_EMBEDDING_COMPUTER')
