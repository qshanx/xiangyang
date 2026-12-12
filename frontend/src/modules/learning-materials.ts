import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type LearningMaterialSubject = { subjectRef: string; name: string }
type LearningMaterialReadiness = {
  isTextbook: boolean
  isPublished: boolean
  studentUsable: boolean
  indexMode: 'versioned_vector' | 'versioned_lexical' | 'legacy' | 'mixed' | 'preparing'
  documentStats: { total: number; pass: number; warn: number; fail: number; unassessed: number }
  chunkStats: { total: number }
}
export type LearningMaterial = {
  contentRef: string
  title: string
  description: string | null
  subjectRef: string
  subject: string
  grade: string | null
  textbook: string | null
  version: string | null
  availableDocumentCount: number
} & Partial<LearningMaterialReadiness>
export type LearningMaterialCatalog = { subjects: LearningMaterialSubject[]; materials: LearningMaterial[] }
export type LearningMaterialOutline = {
  documentRef: string
  revisionRef: string
  title: string
  chapters: Array<{
    chapterRef: string
    label: string
    title: string
    pageStart: number | null
    pageEnd: number | null
    sections: Array<{ sectionRef: string; label: string; title: string; page: number | null }>
  }>
}
export type LearningSourceAvailability = {
  documentRef: string
  revisionRef: string
  documentName: string
  fileType: 'pdf' | 'doc' | 'docx' | 'txt' | 'md' | 'xls' | 'xlsx' | 'csv' | 'unknown'
  bodyAvailability: 'available' | 'unavailable'
}
export type LearningSourcePreview = {
  documentRef: string
  chunkRef: string
  revisionRef: string
  documentName: string
  fileType: LearningSourceAvailability['fileType']
  pageStart?: number
  pageEnd?: number
  content: string
  truncated: boolean
}

/**
 * A source reference suitable for the canonical source readers. Older tutor
 * messages persist numeric ids and a file hash; their read-only projection
 * happens here so views never construct a source URL or infer a file path.
 */
export type LearningSourceReference = {
  documentRef: string
  chunkRef?: string
  revisionRef: string
  documentVersionId?: number
  /** Stable source version identity, present only when the citation proves it. */
  documentVersionRef?: string
}

/** A strictly decoded source card; numeric legacy identity never reaches a view. */
export type LearningSourceCitation = LearningSourceReference & {
  citationLabel: string
  documentName: string
  fileType: string
  snippet: string
  knowledgeBaseName?: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
}

type LearningSourcePageReader = (
  documentRef: string, revisionRef: string, page: number, documentVersionId: number, signal?: AbortSignal,
) => Promise<Blob>

export type LearningMaterialsHttpAdapter = {
  list(signal?: AbortSignal): Promise<LearningMaterialCatalog>
  outline(contentRef: string, signal?: AbortSignal): Promise<LearningMaterialOutline[]>
  availability(documentRef: string, signal?: AbortSignal): Promise<LearningSourceAvailability>
  preview(documentRef: string, chunkRef: string | undefined, revisionRef: string, signal?: AbortSignal, documentVersionId?: number): Promise<LearningSourcePreview>
  file(documentRef: string, revisionRef: string, signal?: AbortSignal, documentVersionId?: number): Promise<Blob>
  fileUrl?(documentRef: string, revisionRef: string, signal?: AbortSignal, documentVersionId?: number): Promise<string>
  page?: LearningSourcePageReader
}

type RawLearningMaterialsHttp = {
  list(signal?: AbortSignal): Promise<unknown>
  outline(contentRef: string, signal?: AbortSignal): Promise<unknown>
  availability(documentRef: string, signal?: AbortSignal): Promise<unknown>
  preview(documentRef: string, chunkRef: string | undefined, revisionRef: string, signal?: AbortSignal, documentVersionId?: number): Promise<unknown>
  file(documentRef: string, revisionRef: string, signal?: AbortSignal, documentVersionId?: number): Promise<Blob>
  fileUrl?(documentRef: string, revisionRef: string, signal?: AbortSignal, documentVersionId?: number): Promise<unknown>
  page?: LearningSourcePageReader
}

export function createLearningMaterialsHttpAdapter(http: RawLearningMaterialsHttp): LearningMaterialsHttpAdapter {
  return {
    list: signal => http.list(signal).then(decodeLearningMaterialCatalog),
    outline: (contentRef, signal) => {
      if (!contentRefPattern.test(contentRef)) return Promise.reject(new Error('learning_materials_invalid_content_ref'))
      return http.outline(contentRef, signal).then(decodeLearningMaterialOutline)
    },
    availability: (documentRef, signal) => {
      if (!documentRefPattern.test(documentRef)) return Promise.reject(new Error('learning_materials_invalid_document_ref'))
      return http.availability(documentRef, signal).then(decodeLearningSourceAvailability)
    },
    preview: (documentRef, chunkRef, revisionRef, signal, documentVersionId) => {
      if (!documentRefPattern.test(documentRef) || (chunkRef !== undefined && !chunkRefPattern.test(chunkRef)) || !revisionRefPattern.test(revisionRef)) {
        return Promise.reject(new Error('learning_materials_invalid_source_ref'))
      }
      if (documentVersionId !== undefined && (!Number.isSafeInteger(documentVersionId) || documentVersionId < 1)) return Promise.reject(new Error('learning_materials_invalid_source_ref'))
      return http.preview(documentRef, chunkRef, revisionRef, signal, documentVersionId).then(decodeLearningSourcePreview)
    },
    ...(http.fileUrl ? { fileUrl: (documentRef: string, revisionRef: string, signal?: AbortSignal, documentVersionId?: number) => {
      if (!documentRefPattern.test(documentRef) || !revisionRefPattern.test(revisionRef)
        || (documentVersionId !== undefined && (!Number.isSafeInteger(documentVersionId) || documentVersionId < 1))) {
        return Promise.reject(new Error('learning_materials_invalid_source_ref'))
      }
      return http.fileUrl!(documentRef, revisionRef, signal, documentVersionId).then(value => {
        if (!record(value) || !exactKeys(value, ['url', 'expiresInSeconds']) || typeof value.url !== 'string'
          || typeof value.expiresInSeconds !== 'number' || !Number.isFinite(value.expiresInSeconds) || value.expiresInSeconds <= 0) invalid()
        const path = `/api/student/source-files/${documentRef.slice('document:'.length)}`
        if (!value.url.startsWith(path + '?')) invalid()
        const url = new URL(value.url, 'https://learning-materials.invalid')
        if (url.origin !== 'https://learning-materials.invalid' || url.pathname !== path || url.hash
          || [...url.searchParams.keys()].length !== 1 || !url.searchParams.get('ticket')?.trim()) invalid()
        return value.url
      })
    } } : {}),
    ...(http.page ? { page(documentRef: string, revisionRef: string, page: number, documentVersionId: number, signal?: AbortSignal) {
      if (!documentRefPattern.test(documentRef) || !revisionRefPattern.test(revisionRef)
        || !positiveIdentifier(page) || !positiveIdentifier(documentVersionId)) {
        return Promise.reject(new Error('learning_materials_invalid_source_ref'))
      }
      return http.page!(documentRef, revisionRef, page, documentVersionId, signal)
    } } : {}),
    file: (documentRef, revisionRef, signal, documentVersionId) => {
      if (!documentRefPattern.test(documentRef) || !revisionRefPattern.test(revisionRef)) {
        return Promise.reject(new Error('learning_materials_invalid_source_ref'))
      }
      if (documentVersionId !== undefined && (!Number.isSafeInteger(documentVersionId) || documentVersionId < 1)) return Promise.reject(new Error('learning_materials_invalid_source_ref'))
      return http.file(documentRef, revisionRef, signal, documentVersionId)
    },
  }
}

export type LearningMaterialsViewState<T> =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'ready'; result: T }
  | { status: 'failed' }

export type LearningMaterialsResource<T> = {
  state: DeepReadonly<Ref<LearningMaterialsViewState<T>>>
  refresh(): void
  invalidate(): void
  dispose(): void
}

export function createLearningMaterialCatalogResource(load: (signal: AbortSignal) => Promise<LearningMaterialCatalog>) {
  return createLearningMaterialsResource(load, result => result.subjects.length === 0 && result.materials.length === 0)
}

export function createLearningMaterialOutlineResource(load: (signal: AbortSignal) => Promise<LearningMaterialOutline[]>) {
  return createLearningMaterialsResource(load, result => result.length === 0)
}

export function createLearningSourceAvailabilityResource(load: (signal: AbortSignal) => Promise<LearningSourceAvailability>) {
  return createLearningMaterialsResource(load, () => false)
}

function createLearningMaterialsResource<T>(load: (signal: AbortSignal) => Promise<T>, isEmpty: (result: T) => boolean): LearningMaterialsResource<T> {
  const state = ref<LearningMaterialsViewState<T>>({ status: 'loading' })
  let controller: AbortController | undefined
  let run = 0
  const invalidate = () => {
    ++run
    controller?.abort()
    controller = undefined
    state.value = { status: 'failed' }
  }
  const refresh = () => {
    controller?.abort()
    const current = ++run
    const epoch = captureSessionEpoch()
    const next = new AbortController()
    controller = next
    state.value = { status: 'loading' }
    void Promise.resolve().then(() => load(next.signal)).then(result => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      controller = undefined
      state.value = isEmpty(result) ? { status: 'empty' } : { status: 'ready', result }
    }).catch(() => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      controller = undefined
      state.value = { status: 'failed' }
    })
  }
  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state) as DeepReadonly<Ref<LearningMaterialsViewState<T>>>, refresh, invalidate, dispose: () => { invalidate(); unsubscribe() } }
}

export function decodeLearningMaterialCatalog(value: unknown): LearningMaterialCatalog {
  if (!record(value) || !exactKeys(value, ['subjects', 'materials']) || !Array.isArray(value.subjects) || !Array.isArray(value.materials)) invalid()
  const subjects = value.subjects.map(decodeSubject)
  if (new Set(subjects.map(item => item.subjectRef)).size !== subjects.length) invalid()
  const subjectRefs = new Set(subjects.map(item => item.subjectRef))
  const materials = value.materials.map(item => decodeMaterial(item, subjectRefs))
  if (new Set(materials.map(item => item.contentRef)).size !== materials.length) invalid()
  return { subjects, materials }
}

export function decodeLearningMaterialOutline(value: unknown): LearningMaterialOutline[] {
  if (!Array.isArray(value)) invalid()
  const documents = value.map(decodeOutline)
  if (new Set(documents.map(item => item.documentRef)).size !== documents.length) invalid()
  return documents
}

export function decodeLearningSourceAvailability(value: unknown): LearningSourceAvailability {
  if (!record(value) || !exactKeys(value, ['documentRef', 'revisionRef', 'documentName', 'fileType', 'bodyAvailability'])
    || !documentRefPattern.test(string(value.documentRef)) || !revisionRefPattern.test(string(value.revisionRef)) || !text(value.documentName)
    || !fileTypes.has(string(value.fileType) as LearningSourceAvailability['fileType']) || !sourceAvailability.has(string(value.bodyAvailability) as LearningSourceAvailability['bodyAvailability'])) invalid()
  return value as LearningSourceAvailability
}

export function decodeLearningSourcePreview(value: unknown): LearningSourcePreview {
  if (!record(value) || !exactKeys(value, ['documentRef', 'chunkRef', 'revisionRef', 'documentName', 'fileType', 'content', 'truncated'], ['pageStart', 'pageEnd'])
    || !documentRefPattern.test(string(value.documentRef)) || !chunkRefPattern.test(string(value.chunkRef))
    || !revisionRefPattern.test(string(value.revisionRef)) || !text(value.documentName)
    || !fileTypes.has(string(value.fileType) as LearningSourceAvailability['fileType']) || !text(value.content, 20_000)
    || typeof value.truncated !== 'boolean' || !optionalPage(value.pageStart) || !optionalPage(value.pageEnd)
    || (value.pageStart !== undefined && value.pageEnd !== undefined && value.pageStart > value.pageEnd)) invalid()
  return value as LearningSourcePreview
}

const subjectRefPattern = /^subject:[1-9]\d*$/
const contentRefPattern = /^knowledge-base:[1-9]\d*$/
const documentRefPattern = /^document:[1-9]\d*$/
const chunkRefPattern = /^chunk:[1-9]\d*$/
const revisionRefPattern = /^sha256:[a-f0-9]{64}$/
const chapterRefPattern = /^document-outline:[1-9]\d*$/
const sectionRefPattern = /^document-section:[1-9]\d*$/
const fileTypes = new Set<LearningSourceAvailability['fileType']>(['pdf', 'doc', 'docx', 'txt', 'md', 'xls', 'xlsx', 'csv', 'unknown'])
const sourceAvailability = new Set<LearningSourceAvailability['bodyAvailability']>(['available', 'unavailable'])

export function projectLearningSourceReference(value: unknown): LearningSourceReference | null {
  if (!record(value)) return null
  const hasCanonicalField = 'documentRef' in value || 'chunkRef' in value || 'revisionRef' in value
  if (hasCanonicalField) {
    if (!documentRefPattern.test(string(value.documentRef)) || !revisionRefPattern.test(string(value.revisionRef))
      || (value.chunkRef !== undefined && !chunkRefPattern.test(string(value.chunkRef)))) return null
    return {
      documentRef: string(value.documentRef),
      ...(value.chunkRef === undefined ? {} : { chunkRef: string(value.chunkRef) }),
      revisionRef: string(value.revisionRef),
      ...(positiveIdentifier(value.documentVersionId) ? { documentVersionId: Number(value.documentVersionId) } : {}),
      ...(boundedText(value.documentVersionRef, 500) ? { documentVersionRef: value.documentVersionRef } : {}),
    }
  }
  if (!positiveIdentifier(value.documentId) || !revisionHash(value.fileHash)
    || (value.chunkId !== undefined && value.chunkId !== 0 && !positiveIdentifier(value.chunkId))) return null
  return {
    documentRef: `document:${value.documentId}`,
    ...(value.chunkId === undefined || value.chunkId === 0 ? {} : { chunkRef: `chunk:${value.chunkId}` }),
    revisionRef: `sha256:${value.fileHash}`,
    ...(positiveIdentifier(value.documentVersionId) ? { documentVersionId: Number(value.documentVersionId) } : {}),
    ...(boundedText(value.documentVersionRef, 500) ? { documentVersionRef: value.documentVersionRef } : {}),
  }
}

export function decodeLearningSourceCitations(value: unknown): LearningSourceCitation[] {
  if (!Array.isArray(value)) return []
  const labels = new Set<string>()
  const sources: LearningSourceCitation[] = []
  for (const item of value) {
    const source = decodeLearningSourceCitation(item)
    if (!source || labels.has(source.citationLabel)) continue
    labels.add(source.citationLabel)
    sources.push(source)
  }
  return sources
}

function decodeLearningSourceCitation(value: unknown): LearningSourceCitation | null {
  if (!record(value)) return null
  const reference = projectLearningSourceReference(value)
  if (!reference || !boundedText(value.citationLabel, 64) || !boundedText(value.documentName, 500)
    || !boundedText(value.fileType, 100) || !boundedText(value.snippet, 5_000, true)
    || !optionalBoundedText(value.knowledgeBaseName, 500) || !optionalBoundedText(value.chapter, 500)
    || !optionalBoundedText(value.section, 500) || !optionalBoundedText(value.sectionCode, 100)
    || !optionalPage(value.pageStart) || !optionalPage(value.pageEnd)
    || (value.pageStart !== undefined && value.pageEnd !== undefined && value.pageEnd < value.pageStart)) return null
  return {
    ...reference,
    citationLabel: value.citationLabel,
    documentName: value.documentName,
    fileType: value.fileType,
    snippet: value.snippet,
    ...(value.knowledgeBaseName === undefined ? {} : { knowledgeBaseName: value.knowledgeBaseName }),
    ...(value.chapter === undefined ? {} : { chapter: value.chapter }),
    ...(value.section === undefined ? {} : { section: value.section }),
    ...(value.sectionCode === undefined ? {} : { sectionCode: value.sectionCode }),
    ...(value.pageStart === undefined ? {} : { pageStart: value.pageStart }),
    ...(value.pageEnd === undefined ? {} : { pageEnd: value.pageEnd }),
  }
}

function decodeSubject(value: unknown): LearningMaterialSubject {
  if (!record(value) || !exactKeys(value, ['subjectRef', 'name']) || !subjectRefPattern.test(string(value.subjectRef)) || !text(value.name)) invalid()
  return value as LearningMaterialSubject
}

function decodeMaterial(value: unknown, subjectRefs: Set<string>): LearningMaterial {
  const baseKeys = ['contentRef', 'title', 'description', 'subjectRef', 'subject', 'grade', 'textbook', 'version', 'availableDocumentCount']
  const readinessKeys = ['isTextbook', 'isPublished', 'studentUsable', 'indexMode', 'documentStats', 'chunkStats']
  if (!record(value) || !exactKeys(value, baseKeys, readinessKeys)
    || !contentRefPattern.test(string(value.contentRef)) || !text(value.title) || !nullableText(value.description)
    || !subjectRefPattern.test(string(value.subjectRef)) || !subjectRefs.has(string(value.subjectRef)) || !text(value.subject)
    || !nullableText(value.grade) || !nullableText(value.textbook) || !nullableText(value.version)) invalid()
  if (Object.keys(value).some(key => readinessKeys.includes(key))) {
    if (typeof value.isTextbook !== 'boolean' || typeof value.isPublished !== 'boolean' || typeof value.studentUsable !== 'boolean'
      || !['versioned_vector', 'versioned_lexical', 'legacy', 'mixed', 'preparing'].includes(string(value.indexMode))
      || !nonnegativeCount(value.availableDocumentCount) || (value.studentUsable && value.availableDocumentCount === 0)
      || !record(value.documentStats) || !exactKeys(value.documentStats, ['total', 'pass', 'warn', 'fail', 'unassessed'])
      || !Object.values(value.documentStats).every(nonnegativeCount)
      || !record(value.chunkStats) || !exactKeys(value.chunkStats, ['total']) || !nonnegativeCount(value.chunkStats.total)) invalid()
  } else if (!positiveCount(value.availableDocumentCount)) invalid()
  return value as LearningMaterial
}

function decodeOutline(value: unknown): LearningMaterialOutline {
  if (!record(value) || !exactKeys(value, ['documentRef', 'revisionRef', 'title', 'chapters']) || !documentRefPattern.test(string(value.documentRef))
    || !revisionRefPattern.test(string(value.revisionRef)) || !text(value.title) || !Array.isArray(value.chapters)) invalid()
  const chapters = value.chapters.map(decodeChapter)
  if (new Set(chapters.map(item => item.chapterRef)).size !== chapters.length) invalid()
  return { documentRef: string(value.documentRef), revisionRef: string(value.revisionRef), title: string(value.title), chapters }
}

function decodeChapter(value: unknown): LearningMaterialOutline['chapters'][number] {
  if (!record(value) || !exactKeys(value, ['chapterRef', 'label', 'title', 'pageStart', 'pageEnd', 'sections']) || !chapterRefPattern.test(string(value.chapterRef))
    || !text(value.label) || !text(value.title) || !nullablePage(value.pageStart) || !nullablePage(value.pageEnd)
    || (value.pageStart !== null && value.pageEnd !== null && value.pageStart > value.pageEnd) || !Array.isArray(value.sections)) invalid()
  const sections = value.sections.map(decodeSection)
  if (new Set(sections.map(item => item.sectionRef)).size !== sections.length) invalid()
  return {
    chapterRef: string(value.chapterRef),
    label: string(value.label),
    title: string(value.title),
    pageStart: value.pageStart as number | null,
    pageEnd: value.pageEnd as number | null,
    sections,
  }
}

function decodeSection(value: unknown): LearningMaterialOutline['chapters'][number]['sections'][number] {
  if (!record(value) || !exactKeys(value, ['sectionRef', 'label', 'title', 'page']) || !sectionRefPattern.test(string(value.sectionRef))
    || !text(value.label) || !text(value.title) || !nullablePage(value.page)) invalid()
  return value as LearningMaterialOutline['chapters'][number]['sections'][number]
}

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, required: string[], optional: string[] = []) {
  const actual = Object.keys(value)
  return required.every(key => actual.includes(key))
    && actual.every(key => required.includes(key) || optional.includes(key))
}
function string(value: unknown) { return typeof value === 'string' ? value : '' }
function text(value: unknown, maximum = 1_000): value is string { return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= maximum }
function nullableText(value: unknown): value is string | null { return value === null || text(value) }
function nonnegativeCount(value: unknown): value is number { return value === 0 || positiveCount(value) }
function positiveCount(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function nullablePage(value: unknown): value is number | null { return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) }
function optionalPage(value: unknown): value is number | undefined { return value === undefined || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) }
function positiveIdentifier(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function revisionHash(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
function boundedText(value: unknown, maximum: number, empty = false): value is string { return typeof value === 'string' && (empty || value.trim().length > 0) && Array.from(value).length <= maximum }
function optionalBoundedText(value: unknown, maximum: number): value is string | undefined { return value === undefined || boundedText(value, maximum) }
function invalid(): never { throw new Error('learning_materials_invalid_response') }
