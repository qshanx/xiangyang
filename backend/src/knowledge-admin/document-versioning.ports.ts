import type { Readable } from 'node:stream'

/** Private capability: staging/object storage never crosses the admin HTTP boundary. */
export type DocumentVersionSourceCleanupAuthorization = Readonly<{
  storageObjectRef: string
  authorizationRef: string
}>

/** A receipt-scoped authority to discard staging that never became immutable. */
export type DocumentVersionStagingCleanupAuthorization = Readonly<{
  storageObjectRef: string
  authorizationRef: string
}>

export interface DocumentVersionSourceStorage {
  /** Copy an audited legacy source into private staging without mutating it. */
  copyLegacyToStaging?(input: { legacyPath: string; receiptScope: string; sha256: string; sizeBytes: number }): Promise<{ storageObjectRef: string; sha256: string; sizeBytes: number }>
  /**
   * Move a file already accepted by Multer/ZIP extraction into the private
   * staging area. Callers never manufacture a staging ref or pass a path
   * outside the configured incoming root.
   */
  acceptStaging?(input: { incomingPath: string; receiptScope: string }): Promise<{ storageObjectRef: string; sha256: string; sizeBytes: number }>
  /** Copy an already-registered legacy source into staging without deleting it. */
  acceptBackfillSource?(input: { legacyPath: string; receiptScope: string }): Promise<{ storageObjectRef: string; sha256: string; sizeBytes: number }>
  inspectStaging(input: { storageObjectRef: string; sha256: string; sizeBytes: number }): Promise<{ trustedPath: string; expectedStorageObjectRef: string; sha256: string; sizeBytes: number }>
  authorizeStagingCleanup(storageObjectRef: string): Promise<DocumentVersionStagingCleanupAuthorization>
  cleanupStaging(input: { storageObjectRef: string; authorization: DocumentVersionStagingCleanupAuthorization }): Promise<void>
  stageImmutable(input: { storageObjectRef: string; sha256: string; sizeBytes: number; bytes?: Buffer }): Promise<{ storageObjectRef: string; sha256: string; sizeBytes: number }>
  /** Resolve a verified immutable object to its trusted absolute filesystem path. */
  resolveImmutablePath(storageObjectRef: string, readerScope?: string): Promise<{ trustedPath: string; sizeBytes: number }>
  openImmutableRead(storageObjectRef: string): Promise<{ stream: Readable; sizeBytes: number }>
  authorizeCleanup(storageObjectRef: string): Promise<DocumentVersionSourceCleanupAuthorization>
  cleanupUnbound(input: { storageObjectRef: string; authorization: DocumentVersionSourceCleanupAuthorization }): Promise<void>
}

/** Private capability: computes vectors only; lifecycle state remains with DocumentVersioning. */
export interface DocumentEmbeddingComputer {
  compute(input: { modelAlias: string; texts: string[] }): Promise<{ dimension: number; vectors: number[][] }>
}

export const DOCUMENT_VERSION_SOURCE_STORAGE = Symbol('DOCUMENT_VERSION_SOURCE_STORAGE')
export const DOCUMENT_EMBEDDING_COMPUTER = Symbol('DOCUMENT_EMBEDDING_COMPUTER')
