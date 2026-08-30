import { createHash } from 'node:crypto'
import {
  assertReviewedWholePaperPageBlocks,
  decodeReviewedWholePaperPageBlock,
  type ReviewedWholePaperPageBlockState,
} from './reviewed-whole-paper-state'

const HASH = /^[a-f0-9]{64}$/
const ATTEMPT_REF = /^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ASSET_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SEGMENT_REF = /^reviewed-whole-paper-manual-segment:[a-f0-9]{64}$/
const REVISION_REF = /^reviewed-whole-paper-manual-revision:[a-f0-9]{64}$/

export type ReviewedWholePaperManualSegment = {
  segmentRef: string
  pageNumber: number
  text: string
}

export type ReviewedWholePaperManualPage = {
  pageNumber: number
  segmentRefs: string[]
}

/** Canonical private input to a manual review. It is reconstructed from OCR blocks or a prior immutable revision. */
export type ReviewedWholePaperManualSourceSnapshot = {
  attemptRef: string
  assetRef: string
  assetContentHash: string
  inputHash: string
  sourceRevision: number
  sourceAttemptVersion: number
  pages: ReviewedWholePaperManualPage[]
  segments: ReviewedWholePaperManualSegment[]
}

export type ReviewedWholePaperManualOperation =
  | { kind: 'split', segmentRef: string, offset: number }
  | { kind: 'merge', segmentRefs: string[] }
  | { kind: 'edit', segmentRef: string, text: string }
  | { kind: 'remove', segmentRef: string }
  | { kind: 'insert', pageNumber: number, position: number, text: string }

/**
 * Immutable private result. A later Store may persist this as its own revision
 * stream, but it must CAS sourceAttemptVersion and compare inputHash first.
 */
export type ReviewedWholePaperManualRevision = {
  revisionRef: string
  attemptRef: string
  assetRef: string
  assetContentHash: string
  inputHash: string
  outputHash: string
  sourceRevision: number
  sourceAttemptVersion: number
  attemptVersion: number
  revision: number
  operations: ReviewedWholePaperManualOperation[]
  pages: ReviewedWholePaperManualPage[]
  segments: ReviewedWholePaperManualSegment[]
  snapshotHash: string
}

/** Materializes revision zero from the immutable OCR page-block snapshot. */
export function createReviewedWholePaperManualSourceFromOcr(input: {
  attemptRef: string
  assetRef: string
  assetContentHash: string
  attemptVersion: number
  blocks: ReviewedWholePaperPageBlockState[]
}): ReviewedWholePaperManualSourceSnapshot {
  if (!isAttemptRef(input.attemptRef) || !isString(input.assetRef, ASSET_REF) || !isHash(input.assetContentHash) || !positiveInteger(input.attemptVersion)) invalid()
  const blocks = input.blocks.map(block => decodeReviewedWholePaperPageBlock(block)).sort((left, right) => left.pageNumber - right.pageNumber)
  assertReviewedWholePaperPageBlocks(input.assetContentHash, blocks)
  if (!blocks.length || blocks.length > 30 || new Set(blocks.map(block => block.ocrGeneration)).size !== 1
    || blocks.some((block, index) => block.pageNumber !== index + 1)) invalid()
  const segments = blocks.map(block => ({
    segmentRef: segmentRef(`ocr:${input.attemptRef}:${block.blockRef}`), pageNumber: block.pageNumber, text: block.normalizedText,
  }))
  const source = {
    attemptRef: input.attemptRef,
    assetRef: input.assetRef,
    assetContentHash: input.assetContentHash,
    inputHash: '',
    sourceRevision: 0,
    sourceAttemptVersion: input.attemptVersion,
    pages: blocks.map(block => ({ pageNumber: block.pageNumber, segmentRefs: [segments[block.pageNumber - 1].segmentRef] })),
    segments,
  }
  return { ...source, inputHash: contentHash(source) }
}

/** Reconstructs the next trusted source snapshot from a prior immutable revision. */
export function createReviewedWholePaperManualSourceFromRevision(revision: ReviewedWholePaperManualRevision): ReviewedWholePaperManualSourceSnapshot {
  const decoded = decodeReviewedWholePaperManualRevision(revision)
  const source = {
    attemptRef: decoded.attemptRef,
    assetRef: decoded.assetRef,
    assetContentHash: decoded.assetContentHash,
    inputHash: decoded.outputHash,
    sourceRevision: decoded.revision,
    sourceAttemptVersion: decoded.attemptVersion,
    pages: clonePages(decoded.pages),
    segments: cloneSegments(decoded.segments),
  }
  if (contentHash(source) !== source.inputHash) invalid()
  return source
}

/** Applies at most 25 canonical split/merge/edit/remove/insert operations without mutating the source. */
export function createReviewedWholePaperManualRevision(input: {
  source: ReviewedWholePaperManualSourceSnapshot
  operations: ReviewedWholePaperManualOperation[]
}): ReviewedWholePaperManualRevision {
  const source = decodeReviewedWholePaperManualSourceSnapshot(input.source)
  if (!Array.isArray(input.operations) || input.operations.length > 25
    || source.sourceRevision >= Number.MAX_SAFE_INTEGER || source.sourceAttemptVersion >= Number.MAX_SAFE_INTEGER) invalid()
  const pages = clonePages(source.pages)
  const segments = new Map(source.segments.map(segment => [segment.segmentRef, { ...segment }]))
  const operations = input.operations.map((operation, index) => applyOperation(pages, segments, operation, index, source))
  const outputSegments = [...segments.values()].sort((left, right) => left.pageNumber - right.pageNumber || left.segmentRef.localeCompare(right.segmentRef))
  const revision = source.sourceRevision + 1
  const attemptVersion = source.sourceAttemptVersion + 1
  const outputHash = contentHash({
    attemptRef: source.attemptRef, assetRef: source.assetRef, assetContentHash: source.assetContentHash,
    sourceRevision: revision, sourceAttemptVersion: attemptVersion, pages, segments: outputSegments,
  })
  const revisionRef = `reviewed-whole-paper-manual-revision:${hash(canonical({
    attemptRef: source.attemptRef, inputHash: source.inputHash, revision, operations,
  }))}`
  const state = {
    revisionRef,
    attemptRef: source.attemptRef,
    assetRef: source.assetRef,
    assetContentHash: source.assetContentHash,
    inputHash: source.inputHash,
    outputHash,
    sourceRevision: source.sourceRevision,
    sourceAttemptVersion: source.sourceAttemptVersion,
    attemptVersion,
    revision,
    operations,
    pages,
    segments: outputSegments,
    snapshotHash: '',
  }
  return { ...state, snapshotHash: hash(canonical({ ...state, snapshotHash: undefined })) }
}

export function decodeReviewedWholePaperManualSourceSnapshot(value: unknown): ReviewedWholePaperManualSourceSnapshot {
  if (!record(value) || !isAttemptRef(value.attemptRef) || !isString(value.assetRef, ASSET_REF) || !isHash(value.assetContentHash) || !isHash(value.inputHash)
    || !nonNegativeInteger(value.sourceRevision) || !positiveInteger(value.sourceAttemptVersion)
    || !Array.isArray(value.pages) || !Array.isArray(value.segments)) invalid()
  const source = {
    attemptRef: value.attemptRef,
    assetRef: value.assetRef,
    assetContentHash: value.assetContentHash,
    inputHash: value.inputHash,
    sourceRevision: value.sourceRevision,
    sourceAttemptVersion: value.sourceAttemptVersion,
    pages: decodePages(value.pages),
    segments: decodeSegments(value.segments),
  }
  assertSource(source)
  return source
}

export function decodeReviewedWholePaperManualRevision(value: unknown): ReviewedWholePaperManualRevision {
  if (!record(value) || !isString(value.revisionRef, REVISION_REF) || !isAttemptRef(value.attemptRef) || !isString(value.assetRef, ASSET_REF) || !isHash(value.assetContentHash)
    || !isHash(value.inputHash) || !isHash(value.outputHash) || !nonNegativeInteger(value.sourceRevision)
    || !positiveInteger(value.sourceAttemptVersion) || !positiveInteger(value.attemptVersion) || value.attemptVersion !== value.sourceAttemptVersion + 1
    || !positiveInteger(value.revision) || value.revision !== value.sourceRevision + 1 || !Array.isArray(value.operations)
    || value.operations.length > 25 || !Array.isArray(value.pages) || !Array.isArray(value.segments) || !isHash(value.snapshotHash)) invalid()
  const revision = {
    revisionRef: value.revisionRef,
    attemptRef: value.attemptRef,
    assetRef: value.assetRef,
    assetContentHash: value.assetContentHash,
    inputHash: value.inputHash,
    outputHash: value.outputHash,
    sourceRevision: value.sourceRevision,
    sourceAttemptVersion: value.sourceAttemptVersion,
    attemptVersion: value.attemptVersion,
    revision: value.revision,
    operations: value.operations.map(decodeOperation),
    pages: decodePages(value.pages),
    segments: decodeSegments(value.segments),
    snapshotHash: value.snapshotHash,
  }
  assertSource({ ...revision, inputHash: revision.outputHash, sourceRevision: revision.revision, sourceAttemptVersion: revision.attemptVersion })
  const expectedRevisionRef = `reviewed-whole-paper-manual-revision:${hash(canonical({
    attemptRef: revision.attemptRef, inputHash: revision.inputHash, revision: revision.revision, operations: revision.operations,
  }))}`
  const expectedSnapshotHash = hash(canonical({ ...revision, snapshotHash: undefined }))
  if (revision.revisionRef !== expectedRevisionRef || revision.snapshotHash !== expectedSnapshotHash) invalid()
  return revision
}

function applyOperation(pages: ReviewedWholePaperManualPage[], segments: Map<string, ReviewedWholePaperManualSegment>, value: unknown, index: number, source: ReviewedWholePaperManualSourceSnapshot): ReviewedWholePaperManualOperation {
  const operation = decodeOperation(value)
  if (operation.kind === 'split') {
    const located = locate(pages, segments, operation.segmentRef)
    const characters = Array.from(located.segment.text)
    if (operation.offset < 1 || operation.offset >= characters.length) invalid()
    const left = addSegment(segments, source, index, 'split:left', located.segment.pageNumber, characters.slice(0, operation.offset).join(''))
    const right = addSegment(segments, source, index, 'split:right', located.segment.pageNumber, characters.slice(operation.offset).join(''))
    segments.delete(operation.segmentRef); located.page.segmentRefs.splice(located.position, 1, left, right)
    return operation
  }
  if (operation.kind === 'merge') {
    if (operation.segmentRefs.length < 2) invalid()
    const first = locate(pages, segments, operation.segmentRefs[0])
    const positions = operation.segmentRefs.map(ref => locate(pages, segments, ref))
    if (new Set(operation.segmentRefs).size !== operation.segmentRefs.length || positions.some(item => item.page !== first.page)
      || positions.some((item, position) => item.position !== first.position + position)) invalid()
    const merged = addSegment(segments, source, index, 'merge', first.segment.pageNumber, positions.map(item => item.segment.text).join(''))
    for (const ref of operation.segmentRefs) segments.delete(ref)
    first.page.segmentRefs.splice(first.position, operation.segmentRefs.length, merged)
    return operation
  }
  if (operation.kind === 'edit') {
    const located = locate(pages, segments, operation.segmentRef)
    const replacement = addSegment(segments, source, index, 'edit', located.segment.pageNumber, operation.text)
    segments.delete(operation.segmentRef); located.page.segmentRefs.splice(located.position, 1, replacement)
    return operation
  }
  if (operation.kind === 'remove') {
    const located = locate(pages, segments, operation.segmentRef)
    segments.delete(operation.segmentRef); located.page.segmentRefs.splice(located.position, 1)
    return operation
  }
  const page = pages.find(item => item.pageNumber === operation.pageNumber)
  if (!page || operation.position < 0 || operation.position > page.segmentRefs.length) invalid()
  const inserted = addSegment(segments, source, index, 'insert', page.pageNumber, operation.text)
  page.segmentRefs.splice(operation.position, 0, inserted)
  return operation
}

function addSegment(segments: Map<string, ReviewedWholePaperManualSegment>, source: ReviewedWholePaperManualSourceSnapshot, operationIndex: number, kind: string, pageNumber: number, text: string) {
  const normalized = newText(text)
  const ref = segmentRef(`revision:${source.attemptRef}:${source.inputHash}:${source.sourceRevision}:${operationIndex}:${kind}:${pageNumber}:${normalized}`)
  if (segments.has(ref)) invalid()
  segments.set(ref, { segmentRef: ref, pageNumber, text: normalized })
  return ref
}

function locate(pages: ReviewedWholePaperManualPage[], segments: Map<string, ReviewedWholePaperManualSegment>, segmentRef: string) {
  const segment = segments.get(segmentRef)
  const page = segment && pages.find(item => item.pageNumber === segment.pageNumber)
  const position = page?.segmentRefs.indexOf(segmentRef) ?? -1
  if (!segment || !page || position < 0) invalid()
  return { segment, page, position }
}

function decodeOperation(value: unknown): ReviewedWholePaperManualOperation {
  if (!record(value) || typeof value.kind !== 'string') invalid()
  if (value.kind === 'split' && exactKeys(value, ['kind', 'segmentRef', 'offset']) && isString(value.segmentRef, SEGMENT_REF) && positiveInteger(value.offset)) return { kind: 'split', segmentRef: value.segmentRef, offset: value.offset }
  if (value.kind === 'merge' && exactKeys(value, ['kind', 'segmentRefs']) && Array.isArray(value.segmentRefs) && value.segmentRefs.length <= 25 && value.segmentRefs.every(ref => isString(ref, SEGMENT_REF))) return { kind: 'merge', segmentRefs: [...value.segmentRefs] }
  if (value.kind === 'edit' && exactKeys(value, ['kind', 'segmentRef', 'text']) && isString(value.segmentRef, SEGMENT_REF)) return { kind: 'edit', segmentRef: value.segmentRef, text: newText(value.text) }
  if (value.kind === 'remove' && exactKeys(value, ['kind', 'segmentRef']) && isString(value.segmentRef, SEGMENT_REF)) return { kind: 'remove', segmentRef: value.segmentRef }
  if (value.kind === 'insert' && exactKeys(value, ['kind', 'pageNumber', 'position', 'text']) && positiveInteger(value.pageNumber) && nonNegativeInteger(value.position)) return { kind: 'insert', pageNumber: value.pageNumber, position: value.position, text: newText(value.text) }
  invalid()
}

function decodePages(value: unknown[]): ReviewedWholePaperManualPage[] {
  const pages = value.map(page => {
    if (!record(page) || !exactKeys(page, ['pageNumber', 'segmentRefs']) || !positiveInteger(page.pageNumber) || !Array.isArray(page.segmentRefs)
      || page.segmentRefs.some(ref => !isString(ref, SEGMENT_REF))) invalid()
    return { pageNumber: page.pageNumber, segmentRefs: [...page.segmentRefs] }
  }).sort((left, right) => left.pageNumber - right.pageNumber)
  if (!pages.length || pages.length > 30 || pages.some((page, index) => page.pageNumber !== index + 1)) invalid()
  return pages
}

function decodeSegments(value: unknown[]): ReviewedWholePaperManualSegment[] {
  const segments = value.map(segment => {
    if (!record(segment) || !exactKeys(segment, ['segmentRef', 'pageNumber', 'text']) || !isString(segment.segmentRef, SEGMENT_REF)
      || !positiveInteger(segment.pageNumber) || typeof segment.text !== 'string' || segment.text !== normalize(segment.text)) invalid()
    return { segmentRef: segment.segmentRef, pageNumber: segment.pageNumber, text: segment.text }
  })
  if (new Set(segments.map(segment => segment.segmentRef)).size !== segments.length) invalid()
  return segments
}

function assertSource(source: ReviewedWholePaperManualSourceSnapshot) {
  if (contentHash(source) !== source.inputHash || source.segments.some(segment => segment.pageNumber > source.pages.length)
    || source.segments.reduce((total, segment) => total + Array.from(segment.text).length, 0) > 200_000) invalid()
  const refs = source.pages.flatMap(page => page.segmentRefs)
  if (new Set(refs).size !== refs.length || refs.length !== source.segments.length
    || refs.some(ref => !source.segments.some(segment => segment.segmentRef === ref && segment.pageNumber === source.pages.find(page => page.segmentRefs.includes(ref))?.pageNumber))) invalid()
}

function contentHash(source: Omit<ReviewedWholePaperManualSourceSnapshot, 'inputHash'> | ReviewedWholePaperManualSourceSnapshot) {
  return hash(canonical({
    attemptRef: source.attemptRef,
    assetRef: source.assetRef,
    assetContentHash: source.assetContentHash,
    sourceRevision: source.sourceRevision,
    sourceAttemptVersion: source.sourceAttemptVersion,
    pages: source.pages.map(page => ({ pageNumber: page.pageNumber, segmentRefs: [...page.segmentRefs] })),
    segments: [...source.segments].sort((left, right) => left.segmentRef.localeCompare(right.segmentRef)),
  }))
}

function clonePages(pages: ReviewedWholePaperManualPage[]) { return pages.map(page => ({ pageNumber: page.pageNumber, segmentRefs: [...page.segmentRefs] })) }
function cloneSegments(segments: ReviewedWholePaperManualSegment[]) { return segments.map(segment => ({ ...segment })) }
function segmentRef(value: string) { return `reviewed-whole-paper-manual-segment:${hash(value)}` }
function newText(value: unknown) { if (typeof value !== 'string') invalid(); const text = normalize(value); if (!text) invalid(); return text }
function normalize(value: string) { return value.normalize('NFC').replace(/\r\n?/g, '\n').trim() }
function canonical(value: unknown) { return JSON.stringify(value) }
function hash(value: string) { return createHash('sha256').update(value).digest('hex') }
function record(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index]) }
function isString(value: unknown, pattern: RegExp) { return typeof value === 'string' && pattern.test(value) }
function isHash(value: unknown) { return isString(value, HASH) }
function isAttemptRef(value: unknown) { return isString(value, ATTEMPT_REF) }
function positiveInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= Number.MAX_SAFE_INTEGER }
function nonNegativeInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER }
function invalid(): never { throw new Error('reviewed_whole_paper_manual_revision_invalid') }
