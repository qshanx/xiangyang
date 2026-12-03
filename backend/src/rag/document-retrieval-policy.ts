type PinnedTextbook = {
  knowledgeBaseId: number; documentId: number; sourceHash: string; label: string; parserVersion: string
}

const reviewedPdfs = new Set([
  'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7',
  '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75',
  '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81',
])

// These current editions govern new learning. Persisted citations retain their original version.
const pinnedTextbooks: ReadonlyArray<PinnedTextbook> = [
  { knowledgeBaseId: 56, documentId: 392, sourceHash: 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7', label: '八上数学', parserVersion: 'codex-structured-textbook-rag/v3' },
  { knowledgeBaseId: 70, documentId: 519, sourceHash: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', label: '九上数学', parserVersion: 'codex-page-reviewed-textbook/v1' },
  { knowledgeBaseId: 63, documentId: 522, sourceHash: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea', label: '七上数学', parserVersion: 'codex-structured-textbook-rag/v3' },
]

export function expectedTextbookPdf(kbId: number) {
  return pinnedTextbooks.find(policy => policy.knowledgeBaseId === kbId)
}

export type VersionReadSettings = { allDocuments: boolean; documentIds: ReadonlySet<number> }

export function versionReadSettings(): VersionReadSettings {
  const ids = (process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS || '').split(',').map(token => Number(token.trim()))
  return {
    allDocuments: process.env.DOCUMENT_VERSION_RETRIEVAL_READ?.trim().toLowerCase() === 'enabled',
    documentIds: new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0)),
  }
}

export type DocumentReadIdentity = {
  knowledgeBaseId: number; documentId: number
  textbook?: boolean
  fileType: string; fileHash: string | null
  currentReadyVersionId: number | null; versionId?: number | null; versionStatus: string | null
  versionHash: string | null; parserVersion: string | null; retrievalMode: string | null
}

type ReadDecision = { path: 'versioned' | 'legacy' | 'excluded' | 'unavailable'; reason: string }

/** Decide only the source identity. Vector availability and learner authorization are checked separately. */
export function documentReadPolicy(
  doc: DocumentReadIdentity, settings = versionReadSettings(), lexicalArticle = false,
): ReadDecision {
  const pinned = expectedTextbookPdf(doc.knowledgeBaseId)
  const ready = doc.currentReadyVersionId != null && doc.versionId === doc.currentReadyVersionId && doc.versionStatus === 'ready'
  if (pinned) {
    if (pinned.documentId !== doc.documentId) return { path: 'excluded', reason: 'other_edition' }
    if (doc.fileType !== 'pdf' || !ready || doc.fileHash !== pinned.sourceHash
      || doc.versionHash !== pinned.sourceHash || doc.parserVersion !== pinned.parserVersion) {
      return { path: 'unavailable', reason: 'pinned_source_mismatch' }
    }
    return { path: 'versioned', reason: 'pinned_edition' }
  }
  if (doc.parserVersion === 'textbook-pdf-pages/v1') {
    const bound = ready && /^(?:application\/)?pdf$/iu.test(doc.fileType) && doc.retrievalMode === 'vector'
      && typeof doc.fileHash === 'string' && /^[a-f0-9]{64}$/iu.test(doc.fileHash) && doc.versionHash === doc.fileHash
    return bound ? { path: 'versioned', reason: 'published_pdf_pages' } : { path: 'unavailable', reason: 'pdf_version_mismatch' }
  }
  const reviewed = doc.parserVersion === 'codex-page-reviewed-textbook/v1'
    && !!doc.fileHash && doc.versionHash === doc.fileHash && reviewedPdfs.has(doc.fileHash)
  const article = lexicalArticle && doc.versionStatus === 'ready' && doc.retrievalMode === 'lexical'
    && doc.versionHash === doc.fileHash
  if (!settings.allDocuments && !settings.documentIds.has(doc.documentId) && !reviewed && !article) {
    return { path: 'legacy', reason: 'legacy_default' }
  }
  if (doc.currentReadyVersionId == null) return { path: 'legacy', reason: 'no_version_pointer' }
  if (!ready) return { path: 'unavailable', reason: 'version_pointer_unavailable' }
  if (reviewed) return { path: 'versioned', reason: 'reviewed_pdf' }
  if (article) return { path: 'versioned', reason: 'article_lexical' }
  return { path: 'versioned', reason: settings.allDocuments ? 'system_setting' : 'document_allowlist' }
}

/** Resolve source identity across the documents in the caller's authorized scope. */
export function documentReadPolicies(docs: readonly DocumentReadIdentity[], settings = versionReadSettings(), lexicalArticle = false) {
  const decisions = new Map<number, ReadDecision>()
  const standards = new Map<number, { canonicalId: number; hash: string | null; ambiguous: boolean; invalid: boolean }>()
  const textbookIds = new Set(docs.filter(doc => doc.textbook).map(doc => doc.knowledgeBaseId))
  const textbookPdfs = new Map<number, number>()
  for (const doc of docs) {
    const decision = documentReadPolicy(doc, settings, lexicalArticle)
    decisions.set(doc.documentId, decision)
    if (textbookIds.has(doc.knowledgeBaseId) && /^(?:application\/)?pdf$/iu.test(doc.fileType)) {
      textbookPdfs.set(doc.knowledgeBaseId, (textbookPdfs.get(doc.knowledgeBaseId) ?? 0) + 1)
    }
    if (doc.parserVersion !== 'textbook-pdf-pages/v1' || expectedTextbookPdf(doc.knowledgeBaseId)) continue
    const hash = doc.fileHash?.toLowerCase() ?? null
    const root = standards.get(doc.knowledgeBaseId) ?? { canonicalId: doc.documentId, hash, ambiguous: false, invalid: false }
    root.ambiguous ||= root.hash !== hash
    root.invalid ||= decision.path !== 'versioned'
    root.canonicalId = Math.min(root.canonicalId, doc.documentId)
    standards.set(doc.knowledgeBaseId, root)
  }
  for (const doc of docs) {
    const root = standards.get(doc.knowledgeBaseId)
    if (!root) {
      // Old imports may keep an auxiliary JSON or Markdown alongside one
      // original PDF. Only that PDF can supply physical page evidence.
      if (!expectedTextbookPdf(doc.knowledgeBaseId) && textbookPdfs.get(doc.knowledgeBaseId) === 1
        && !/^(?:application\/)?pdf$/iu.test(doc.fileType)) {
        decisions.set(doc.documentId, { path: 'excluded', reason: 'outside_textbook_pdf' })
      }
      continue
    }
    if (doc.documentId !== root.canonicalId) decisions.set(doc.documentId, { path: 'excluded', reason: 'outside_standard_pdf' })
    else if (root.ambiguous || root.invalid) decisions.set(doc.documentId, {
      path: 'unavailable', reason: root.ambiguous ? 'ambiguous_standard_pdf' : 'pdf_version_mismatch',
    })
  }
  return decisions
}
