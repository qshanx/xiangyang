import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type LearningMaterialSubject = { subjectRef: string; name: string }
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
}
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
  bodyAvailability: 'unavailable'
}

export type LearningMaterialsHttpAdapter = {
  list(signal?: AbortSignal): Promise<LearningMaterialCatalog>
  outline(contentRef: string, signal?: AbortSignal): Promise<LearningMaterialOutline[]>
  availability(documentRef: string, signal?: AbortSignal): Promise<LearningSourceAvailability>
}

type RawLearningMaterialsHttp = {
  list(signal?: AbortSignal): Promise<unknown>
  outline(contentRef: string, signal?: AbortSignal): Promise<unknown>
  availability(documentRef: string, signal?: AbortSignal): Promise<unknown>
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
    || !fileTypes.has(string(value.fileType) as LearningSourceAvailability['fileType']) || value.bodyAvailability !== 'unavailable') invalid()
  return value as LearningSourceAvailability
}

const subjectRefPattern = /^subject:[1-9]\d*$/
const contentRefPattern = /^knowledge-base:[1-9]\d*$/
const documentRefPattern = /^document:[1-9]\d*$/
const revisionRefPattern = /^sha256:[a-f0-9]{64}$/
const chapterRefPattern = /^document-outline:[1-9]\d*$/
const sectionRefPattern = /^document-section:[1-9]\d*$/
const fileTypes = new Set<LearningSourceAvailability['fileType']>(['pdf', 'doc', 'docx', 'txt', 'md', 'xls', 'xlsx', 'csv', 'unknown'])

function decodeSubject(value: unknown): LearningMaterialSubject {
  if (!record(value) || !exactKeys(value, ['subjectRef', 'name']) || !subjectRefPattern.test(string(value.subjectRef)) || !text(value.name)) invalid()
  return value as LearningMaterialSubject
}

function decodeMaterial(value: unknown, subjectRefs: Set<string>): LearningMaterial {
  if (!record(value) || !exactKeys(value, ['contentRef', 'title', 'description', 'subjectRef', 'subject', 'grade', 'textbook', 'version', 'availableDocumentCount'])
    || !contentRefPattern.test(string(value.contentRef)) || !text(value.title) || !nullableText(value.description)
    || !subjectRefPattern.test(string(value.subjectRef)) || !subjectRefs.has(string(value.subjectRef)) || !text(value.subject)
    || !nullableText(value.grade) || !nullableText(value.textbook) || !nullableText(value.version)
    || !positiveCount(value.availableDocumentCount)) invalid()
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
function exactKeys(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); const expected = [...keys].sort(); return actual.length === expected.length && actual.every((key, index) => key === expected[index]) }
function string(value: unknown) { return typeof value === 'string' ? value : '' }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && value.length <= 1_000 }
function nullableText(value: unknown): value is string | null { return value === null || text(value) }
function positiveCount(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function nullablePage(value: unknown): value is number | null { return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) }
function invalid(): never { throw new Error('learning_materials_invalid_response') }
