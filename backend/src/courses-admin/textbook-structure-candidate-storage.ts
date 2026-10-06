import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { readTextbookStructure, type TextbookStructure } from './textbook-structured-content'
/** Private teacher candidates: never part of lessonContent or student source versions. */
export async function readPrivateStructureCandidate(courseId: number, lessonId: number | null, source: { documentVersionRef: string; sectionVersionRef: string } | null): Promise<TextbookStructure | null> {
  const configured = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  if (!configured || !Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId! < 1 || !source) return null
  try {
    const root = await realpath(resolve(configured, 'teacher-structure-candidates'))
    const target = resolve(root, String(courseId), `${lessonId}.json`)
    const stat = await lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 10 * 1024 * 1024 || !(await realpath(target)).startsWith(root + sep)) return null
    const envelope = JSON.parse(await readFile(target, 'utf8'))
    if (envelope.schemaVersion !== 1 || envelope.courseId !== courseId || envelope.lessonId !== lessonId || envelope.payloadHash !== createHash('sha256').update(JSON.stringify(envelope.payload)).digest('hex')) return null
    if(envelope.payload?.source?.bindingScope==='course_source_anchor')return null
    return readTextbookStructure({ textbookStructure: envelope.payload }, source)
  } catch { return null }
}

/** Interrupted batches may contain applied files and untouched prior files. Third states are conflicts. */
export function candidateRecoveryState(currentHash: string | null, appliedHash: string, previousHash: string | null): 'applied' | 'unchanged' | 'conflict' {
  if (currentHash === appliedHash) return 'applied'
  if (currentHash === previousHash) return 'unchanged'
  return 'conflict'
}

export const offlineRecapCodes = ['1-6','2-5','3-4','5-4'] as const
const grade7RecapPdfHash = '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea'
const grade7RecapManifestHash = 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f'
const grade7RecapPackageRef = 'grade7-upper-math-recaps-review-candidate-v1'
export const grade7RecapCommitFilename = 'offline-1-6-2-5-3-4-5-4.commit.json'
const recapCodes = new Set<string>(offlineRecapCodes)
const offlineStructurePackages = [
  { pdfHash: grade7RecapPdfHash, codes: offlineRecapCodes },
  { pdfHash: 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7', codes: ['1-4','1-5','2-5','2-6','3-4','3-5','4-4','4-5','4-6','5-6','5-7','5-8','P1-1','P1-2','TOTAL-1'] as const },
] as const
const allOfflineStructureCodes = Object.freeze([...new Set(offlineStructurePackages.flatMap(item => item.codes))])
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const record = (value: unknown): Record<string, any> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : null
const sameKeys = (value: Record<string, any> | null, expected: readonly string[]) => Boolean(value && Object.keys(value).length === expected.length && expected.every(key => Object.prototype.hasOwnProperty.call(value, key)))
const validHash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const validRef = (value: unknown) => typeof value === 'string' && value.trim().length > 0 && value.length <= 1000
type OfflineCandidate = { candidate: TextbookStructure; anchorLessonId: number; envelopeHash: string }
type Grade7RecapCommit = { anchorLessonId: number; source: { pdfSha256: string; manifestSha256: string; contentDocumentVersionRef: string; bindingDocumentVersionRef: string; bindingSectionVersionRef: string; sourceMode: 'manifest' | 'registered_pdf' }; entries: { sectionCode: string; candidateFilename: string; envelopeSha256: string }[] }

/**
 * Offline nodes belong to an immutable textbook PDF, never a local course ID.
 * An unscoped call is only the bounded list probed by the teacher review page;
 * a sidecar is visible only after its own source identity selects one package.
 */
export function offlineStructureCodes(source?: { pdfHash?: unknown } | null): readonly string[] {
  if (!source) return allOfflineStructureCodes
  return typeof source.pdfHash === 'string'
    ? offlineStructurePackages.find(item => item.pdfHash === source.pdfHash)?.codes ?? []
    : []
}

async function readPrivateJsonFile(root: string, courseId: number, filename: string, maximumBytes: number) {
  const target = resolve(root, String(courseId), filename)
  const stat = await lstat(target).catch(() => null)
  if (!stat?.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > maximumBytes) return null
  const actual = await realpath(target).catch(() => null)
  if (!actual?.startsWith(root + sep)) return null
  const actualStat = await lstat(actual).catch(() => null)
  if (!actualStat?.isFile() || actualStat.isSymbolicLink() || actualStat.size !== stat.size) return null
  const bytes = await readFile(actual).catch(() => null)
  if (!bytes || bytes.length !== actualStat.size) return null
  try { return { bytes, value: JSON.parse(bytes.toString('utf8')) } } catch { return null }
}

function parseOfflineEnvelope(value: unknown, envelopeHash: string, courseId: number, sectionCode: string): OfflineCandidate | null {
  const envelope = record(value), payload = record(envelope?.payload)
  if (!envelope || !payload || envelope.schemaVersion !== 1 || envelope.courseId !== courseId || envelope.lessonId !== null || envelope.sectionCode !== sectionCode
    || !Number.isSafeInteger(envelope.anchorLessonId) || envelope.anchorLessonId < 1 || payload.sectionCode !== sectionCode || payload.source?.bindingScope !== 'course_source_anchor'
    || !offlineStructureCodes(payload.source).includes(sectionCode) || envelope.payloadHash !== hash(JSON.stringify(payload))) return null
  const candidate = readTextbookStructure({ textbookStructure: payload }, { documentVersionRef: payload.source.bindingDocumentVersionRef, sectionVersionRef: payload.source.bindingSectionVersionRef })
  return candidate ? { candidate, anchorLessonId: envelope.anchorLessonId, envelopeHash } : null
}

function parseGrade7RecapCommit(value: unknown, courseId: number): Grade7RecapCommit | null {
  const marker = record(value), source = record(marker?.source)
  if (!sameKeys(marker, ['schemaVersion','action','packageRef','courseId','anchorLessonId','source','entries']) || marker!.schemaVersion !== 1
    || marker!.action !== 'grade7_math_recaps_review_candidate_commit' || marker!.packageRef !== grade7RecapPackageRef || marker!.courseId !== courseId
    || !Number.isSafeInteger(marker!.anchorLessonId) || marker!.anchorLessonId < 1 || !sameKeys(source, ['pdfSha256','manifestSha256','contentDocumentVersionRef','bindingDocumentVersionRef','bindingSectionVersionRef','sourceMode'])
    || source!.pdfSha256 !== grade7RecapPdfHash || source!.manifestSha256 !== grade7RecapManifestHash || !validRef(source!.contentDocumentVersionRef)
    || !validRef(source!.bindingDocumentVersionRef) || !validRef(source!.bindingSectionVersionRef) || !['manifest','registered_pdf'].includes(source!.sourceMode)
    || (source!.sourceMode === 'registered_pdf' && source!.contentDocumentVersionRef !== source!.bindingDocumentVersionRef) || !Array.isArray(marker!.entries) || marker!.entries.length !== offlineRecapCodes.length) return null
  const entries = marker!.entries.map((entry: unknown, index: number) => {
    const item = record(entry), sectionCode = offlineRecapCodes[index]
    if (!sameKeys(item, ['sectionCode','candidateFilename','envelopeSha256']) || item!.sectionCode !== sectionCode || item!.candidateFilename !== `offline-${sectionCode}.json` || !validHash(item!.envelopeSha256)) return null
    return { sectionCode, candidateFilename: item!.candidateFilename, envelopeSha256: item!.envelopeSha256 }
  })
  return entries.some(entry => !entry) ? null : { anchorLessonId: marker!.anchorLessonId, source: source as Grade7RecapCommit['source'], entries: entries as Grade7RecapCommit['entries'] }
}

function matchesGrade7RecapCommit(candidate: OfflineCandidate, sectionCode: string, commit: Grade7RecapCommit, entry: Grade7RecapCommit['entries'][number]) {
  const source = candidate.candidate.source
  return candidate.anchorLessonId === commit.anchorLessonId && candidate.envelopeHash === entry.envelopeSha256
    && source.pdfHash === commit.source.pdfSha256 && source.manifestHash === commit.source.manifestSha256
    && source.contentDocumentVersionRef === commit.source.contentDocumentVersionRef && source.bindingDocumentVersionRef === commit.source.bindingDocumentVersionRef
    && source.bindingSectionVersionRef === commit.source.bindingSectionVersionRef && (source.sourceMode ?? 'manifest') === commit.source.sourceMode
    && source.bindingScope === 'course_source_anchor' && recapCodes.has(sectionCode)
}

async function readCommittedGrade7Recaps(root: string, courseId: number) {
  const markerFile = await readPrivateJsonFile(root, courseId, grade7RecapCommitFilename, 64 * 1024)
  const commit = markerFile ? parseGrade7RecapCommit(markerFile.value, courseId) : null
  if (!commit) return null
  const candidates = await Promise.all(offlineRecapCodes.map(async (sectionCode, index) => {
    const file = await readPrivateJsonFile(root, courseId, `offline-${sectionCode}.json`, 10 * 1024 * 1024)
    const candidate = file ? parseOfflineEnvelope(file.value, hash(file.bytes), courseId, sectionCode) : null
    return candidate && matchesGrade7RecapCommit(candidate, sectionCode, commit, commit.entries[index]) ? [sectionCode, candidate] as const : null
  }))
  return candidates.some(candidate => !candidate) ? null : new Map(candidates as readonly (readonly [string, OfflineCandidate])[])
}

/** No database lesson is fabricated. A course binding only anchors the original-book identity. */
export async function readPrivateOfflineStructureCandidate(courseId: number, sectionCode: string) {
  if(!process.env.DOCUMENT_VERSION_SOURCE_ROOT || !Number.isSafeInteger(courseId) || courseId<1 || !offlineStructureCodes().includes(sectionCode))return null
  try {
    const root=await realpath(resolve(process.env.DOCUMENT_VERSION_SOURCE_ROOT,'teacher-structure-candidates'))
    const file=await readPrivateJsonFile(root,courseId,`offline-${sectionCode}.json`,10*1024*1024)
    const candidate=file?parseOfflineEnvelope(file.value,hash(file.bytes),courseId,sectionCode):null
    if(!candidate)return null
    if(candidate.candidate.source.pdfHash===grade7RecapPdfHash&&recapCodes.has(sectionCode))return (await readCommittedGrade7Recaps(root,courseId))?.get(sectionCode) ?? null
    return {candidate:candidate.candidate,anchorLessonId:candidate.anchorLessonId}
  }catch{return null}
}
