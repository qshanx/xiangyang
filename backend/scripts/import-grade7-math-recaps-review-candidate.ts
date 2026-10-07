import 'dotenv/config'

import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { createReadStream, promises as fs } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { candidateRecoveryState } from '../src/courses-admin/textbook-structure-candidate-storage'
import { readTextbookStructure, structuredSourceIdentityMatches } from '../src/courses-admin/textbook-structured-content'
import { acquireFixedIngressAssetLocks, privateCandidateAssetReferences, releaseFixedIngressAssetLocks, type FixedIngressAssetLocks } from './fixed-ingress-immutable-asset-lock'
import { acquirePrivateTextbookCandidateLock, assertPrivateTextbookCandidateLockHeld, releasePrivateTextbookCandidateLock, type PrivateTextbookCandidateLock } from './private-textbook-candidate-lock'
import {
  GRADE7_MATH_RECAPS_REVIEW_CONTRACT as CONTRACT,
  GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME,
  parseRecapsCandidate,
  parseRecapsManifest,
  rebindRecapCandidate,
  recapEnvelope,
  sha256,
  type RecapCandidateTarget,
} from './grade7-math-recaps-review-candidate-contract'

const MAX_RECAPS_BYTES = 16 * 1024 * 1024
const MAX_MANIFEST_BYTES = 10 * 1024 * 1024
const MAX_PDF_BYTES = 256 * 1024 * 1024

type RecordValue = Record<string, any>
type TrustedInput = { path: string; sizeBytes: number; sha256: string }
type ImmutableAsset = { sha256: string; storageObjectRef: string; sizeBytes: number; createdByThisRun: boolean }
type SourceStorage = Pick<LocalDocumentVersionSourceStorage, 'acceptStaging' | 'stageImmutable' | 'resolveImmutablePath' | 'authorizeStagingCleanup' | 'cleanupStaging' | 'authorizeCleanup' | 'cleanupUnbound'>
type RuntimeTarget = RecapCandidateTarget & { originalPdf: any; bindingVersion: any; contentVersion: any }
type CandidateDirectories = { root: string; candidates: string; course: string }
type CandidateBackupEntry = { sectionCode: string; candidateRelativePath: string; previousEnvelopeBase64: string | null; previousEnvelopeHash: string | null; appliedEnvelopeHash: string }
type RecapBackup = { schemaVersion: 1; packageRef: string; courseId: number; anchorLessonId: number; entries: CandidateBackupEntry[] }
type RecapCommit = {
  schemaVersion: 1
  action: 'grade7_math_recaps_review_candidate_commit'
  packageRef: string
  courseId: number
  anchorLessonId: number
  source: { pdfSha256: string; manifestSha256: string; contentDocumentVersionRef: string; bindingDocumentVersionRef: string; bindingSectionVersionRef: string; sourceMode: 'manifest' | 'registered_pdf' }
  entries: { sectionCode: string; candidateFilename: string; envelopeSha256: string }[]
}
type CandidateWrite = { sectionCode: string; candidateWrite: 'applied' | 'already_applied'; appliedEnvelopeHash: string }
type RecapImportReceipt = {
  action: 'grade7_math_recaps_review_candidate_import'
  packageRef: string
  applied: true
  databaseWrites: 0
  candidateWrites: CandidateWrite[]
  target: { courseId: number; knowledgeBaseId: number; anchorLessonId: number; contentDocumentVersionRef: string; bindingDocumentVersionRef: string; bindingSectionVersionRef: string }
  source: { pdf: ImmutableAsset; manifest: ImmutableAsset; identity: RecapCommit['source'] }
  structure: { sectionCode: string; title: string; blocks: number; knowledgePoints: number; questions: number; pagePreviews: number; status: 'pending_human_review'; lessonId: null; bindingScope: 'course_source_anchor' }[]
  backup: { entries: { sectionCode: string; appliedEnvelopeHash: string; previousEnvelopeHash: string | null }[] }
  commit: { candidateRelativePath: string; commitHash: string; commitMarkerWrite: 'applied' | 'already_applied' }
}

const fail = (code: string): never => { throw new Error(code) }
const isInside = (root: string, target: string) => {
  const part = relative(root, target)
  return part === '' || (!part.startsWith(`..${sep}`) && part !== '..' && !part.startsWith(sep))
}
const normal = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, '').trim() : ''
const strictBase64 = (value: unknown, code: string) => {
  const raw = typeof value === 'string' ? value : fail(code)
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw)) fail(code)
  const bytes = Buffer.from(raw, 'base64')
  if (bytes.toString('base64') !== raw) fail(code)
  return bytes
}

function argument(name: string) {
  const prefix = `--${name}=`
  const inline = process.argv.slice(2).find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = process.argv.indexOf(`--${name}`)
  const value = index < 0 ? undefined : process.argv[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

export function writeImportReceipt(value: unknown) {
  // The durable receipt has already been atomically written before this output
  // is attempted. A broken stdout/report pipe must not turn that durable
  // success into an unarmed importer failure.
  process.stdout.once('error', () => undefined)
  try { process.stdout.write(`${JSON.stringify(value)}\n`) } catch { /* durable receipt remains authoritative */ }
}

async function realDirectory(path: string, code: string) {
  if (!path || !isAbsolute(path)) fail(code)
  const requested = resolve(path)
  const stat = await fs.lstat(requested).catch(() => fail(code))
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code)
  const actual = await fs.realpath(requested).catch(() => fail(code))
  const actualStat = await fs.lstat(actual).catch(() => fail(code))
  if (!actualStat.isDirectory() || actualStat.isSymbolicLink()) fail(code)
  return actual
}

async function fileInside(root: string, name: string, maximumBytes: number, code: string): Promise<TrustedInput> {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) fail(code)
  const requested = resolve(root, name)
  if (!isInside(root, requested) || dirname(requested) !== root) fail(code)
  const stat = await fs.lstat(requested).catch(() => fail(code))
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > maximumBytes) fail(code)
  const actual = await fs.realpath(requested).catch(() => fail(code))
  if (!isInside(root, actual)) fail(code)
  return { path: actual, sizeBytes: stat.size, sha256: await sha256File(actual) }
}

export async function sha256File(path: string) {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(path)) digest.update(chunk)
  return digest.digest('hex')
}

async function pdfHeader(path: string) {
  const handle = await fs.open(path, 'r')
  try {
    const header = Buffer.alloc(5)
    const result = await handle.read(header, 0, header.length, 0)
    return result.bytesRead === header.length && header.toString('ascii') === '%PDF-'
  } finally { await handle.close() }
}

/** Only the named three files are accepted; callers cannot supply another source path. */
export async function readFixedIngress(root: string = CONTRACT.ingressRoot) {
  const ingressRoot = await realDirectory(root, 'GRADE7_MATH_RECAPS_INGRESS_ROOT_INVALID')
  const expectedNames = Object.values(CONTRACT.files).sort()
  const entries = await fs.readdir(ingressRoot, { withFileTypes: true }).catch(() => fail('GRADE7_MATH_RECAPS_INGRESS_LAYOUT_INVALID'))
  if (entries.length !== expectedNames.length
    || entries.map(entry => entry.name).sort().some((name, index) => name !== expectedNames[index])
    || entries.some(entry => !entry.isFile() || entry.isSymbolicLink())) fail('GRADE7_MATH_RECAPS_INGRESS_LAYOUT_INVALID')
  const recaps = await fileInside(ingressRoot, CONTRACT.files.recaps, MAX_RECAPS_BYTES, 'GRADE7_MATH_RECAPS_FILE_INVALID')
  const pdf = await fileInside(ingressRoot, CONTRACT.files.pdf, MAX_PDF_BYTES, 'GRADE7_MATH_RECAPS_PDF_FILE_INVALID')
  const manifest = await fileInside(ingressRoot, CONTRACT.files.manifest, MAX_MANIFEST_BYTES, 'GRADE7_MATH_RECAPS_MANIFEST_FILE_INVALID')
  if (recaps.sha256 !== CONTRACT.recapsSha256) fail('GRADE7_MATH_RECAPS_FILE_HASH_MISMATCH')
  if (pdf.sha256 !== CONTRACT.pdfSha256 || !await pdfHeader(pdf.path)) fail('GRADE7_MATH_RECAPS_PDF_HASH_MISMATCH')
  if (manifest.sha256 !== CONTRACT.manifestSha256) fail('GRADE7_MATH_RECAPS_MANIFEST_HASH_MISMATCH')
  const candidates = parseRecapsCandidate(await fs.readFile(recaps.path))
  parseRecapsManifest(await fs.readFile(manifest.path))
  return { ingressRoot, recaps, pdf, manifest, candidates }
}

function isAnchorLessonTitle(value: unknown) {
  const title = normal(CONTRACT.anchor.lessonTitle)
  const code = normal(CONTRACT.anchor.sectionCode)
  return [title, `${code}${title}`].includes(normal(value))
}

/** Read-only discovery. Runtime IDs always win over the ingress candidate. */
export async function resolveRecapRuntimeTarget(prisma: any): Promise<RuntimeTarget> {
  const courseContract = CONTRACT.course
  const bases = await prisma.knowledgeBase.findMany({
    where: { name: courseContract.knowledgeBaseName, isActive: 1, status: 1, grade: { name: courseContract.gradeName }, subject: { name: courseContract.subjectName } },
    select: { id: true, gradeId: true, subjectId: true, textbookId: true }, orderBy: { id: 'asc' },
  })
  if (bases.length !== 1 || !Number.isSafeInteger(bases[0].id) || !Number.isSafeInteger(bases[0].gradeId) || !Number.isSafeInteger(bases[0].subjectId) || !Number.isSafeInteger(bases[0].textbookId)) fail('GRADE7_MATH_RECAPS_KNOWLEDGE_BASE_AMBIGUOUS')
  const base = bases[0]
  const courses = await prisma.course.findMany({
    where: { name: courseContract.courseName, status: 1, defaultKnowledgeBaseId: base.id, gradeId: base.gradeId, subjectId: base.subjectId, textbookId: base.textbookId },
    select: {
      id: true, defaultKnowledgeBaseId: true, gradeId: true, subjectId: true, textbookId: true,
      chapters: { where: { type: 'lesson' }, select: {
        id: true, title: true,
        contentScopeBindings: { where: { status: 'active' }, take: 2, select: {
          id: true, lessonId: true, status: true,
          sectionVersion: { select: { id: true, sectionRef: true, sectionTitle: true } },
          documentVersion: { select: {
            id: true, versionRef: true, status: true, sourceFileHash: true, sourceFileType: true,
            document: { select: { id: true, knowledgeBaseId: true, fileType: true, fileHash: true, currentReadyVersionId: true } },
          } },
        } },
      } },
    }, orderBy: { id: 'asc' },
  })
  if (courses.length !== 1 || !Number.isSafeInteger(courses[0].id)) fail('GRADE7_MATH_RECAPS_COURSE_AMBIGUOUS')
  const course = courses[0]
  const anchors = course.chapters.filter((lesson: any) => isAnchorLessonTitle(lesson.title))
  if (anchors.length !== 1) fail('GRADE7_MATH_RECAPS_ANCHOR_LESSON_AMBIGUOUS')
  const anchor = anchors[0]
  if (!Number.isSafeInteger(anchor.id) || anchor.contentScopeBindings.length !== 1) fail('GRADE7_MATH_RECAPS_ANCHOR_BINDING_INVALID')
  const binding = anchor.contentScopeBindings[0]
  const bindingVersion = binding.documentVersion
  const bindingDocument = bindingVersion?.document
  if (!binding.sectionVersion || !bindingVersion || !bindingDocument || binding.lessonId !== anchor.id || !isAnchorLessonTitle(binding.sectionVersion.sectionTitle)
    || binding.status !== 'active' || bindingVersion.status !== 'ready' || bindingDocument.knowledgeBaseId !== base.id
    || bindingDocument.currentReadyVersionId !== bindingVersion.id || !Number.isSafeInteger(bindingVersion.id) || !Number.isSafeInteger(binding.sectionVersion.id)
    || !bindingVersion.versionRef || !binding.sectionVersion.sectionRef) fail('GRADE7_MATH_RECAPS_RUNTIME_SOURCE_INVALID')

  const originals = await prisma.knowledgeDocument.findMany({
    where: { knowledgeBaseId: base.id, fileType: 'pdf', fileHash: CONTRACT.pdfSha256 },
    select: { id: true, knowledgeBaseId: true, fileType: true, fileHash: true, currentReadyVersionId: true }, orderBy: { id: 'asc' }, take: 2,
  })
  if (originals.length !== 1) fail('GRADE7_MATH_RECAPS_ORIGINAL_PDF_AMBIGUOUS')
  const originalPdf = originals[0]
  if (!Number.isSafeInteger(originalPdf.id) || originalPdf.knowledgeBaseId !== base.id || originalPdf.fileType !== 'pdf' || originalPdf.fileHash !== CONTRACT.pdfSha256) fail('GRADE7_MATH_RECAPS_RUNTIME_SOURCE_INVALID')

  const manifestVersions = (await prisma.knowledgeDocumentVersion.findMany({
    where: { status: 'ready', sourceFileHash: CONTRACT.manifestSha256, document: { knowledgeBaseId: base.id } },
    select: {
      id: true, versionRef: true, status: true, sourceFileHash: true, sourceFileType: true,
      document: { select: { id: true, knowledgeBaseId: true, fileType: true, fileHash: true, currentReadyVersionId: true } },
    }, orderBy: { id: 'asc' },
  })).filter((version: any) => version.sourceFileHash === CONTRACT.manifestSha256 && version.document?.currentReadyVersionId === version.id)
  let contentVersion: any
  let sourceMode: 'manifest' | 'registered_pdf' = 'manifest'
  if (manifestVersions.length === 1) contentVersion = manifestVersions[0]
  else if (manifestVersions.length === 0 && bindingVersion.sourceFileType === 'pdf' && bindingVersion.sourceFileHash === CONTRACT.pdfSha256
    && bindingDocument.id === originalPdf.id && originalPdf.currentReadyVersionId === bindingVersion.id) {
    contentVersion = bindingVersion
    sourceMode = 'registered_pdf'
  } else fail('GRADE7_MATH_RECAPS_RUNTIME_SOURCE_INVALID')
  if (!contentVersion?.versionRef || contentVersion.status !== 'ready' || contentVersion.document?.knowledgeBaseId !== base.id || contentVersion.document.currentReadyVersionId !== contentVersion.id) fail('GRADE7_MATH_RECAPS_RUNTIME_SOURCE_INVALID')
  return {
    courseId: course.id, knowledgeBaseId: base.id, anchorLessonId: anchor.id, pdfDocumentId: originalPdf.id,
    contentDocumentVersionId: contentVersion.id, contentDocumentVersionRef: contentVersion.versionRef,
    bindingDocumentVersionId: bindingVersion.id, bindingSectionVersionId: binding.sectionVersion.id,
    bindingDocumentVersionRef: bindingVersion.versionRef, bindingSectionVersionRef: binding.sectionVersion.sectionRef,
    sourceMode, originalPdf, bindingVersion, contentVersion,
  }
}

function validatePreparedCandidate(candidate: RecordValue, target: RuntimeTarget) {
  const source = { documentVersionRef: target.bindingDocumentVersionRef, sectionVersionRef: target.bindingSectionVersionRef }
  if (candidate.lessonId !== null || candidate.source?.bindingScope !== 'course_source_anchor'
    || !readTextbookStructure({ textbookStructure: candidate }, source)
    || !structuredSourceIdentityMatches(candidate as any, target.knowledgeBaseId, target.originalPdf, target.contentVersion)
    || candidate.source?.pdfDocumentId !== target.pdfDocumentId || candidate.source?.contentDocumentVersionRef !== target.contentDocumentVersionRef
    || candidate.source?.bindingDocumentVersionRef !== target.bindingDocumentVersionRef || candidate.source?.bindingSectionVersionRef !== target.bindingSectionVersionRef
    || candidate.source?.pdfHash !== CONTRACT.pdfSha256 || candidate.source?.manifestHash !== CONTRACT.manifestSha256
    || (target.sourceMode === 'registered_pdf' ? candidate.source?.sourceMode !== 'registered_pdf' : candidate.source?.sourceMode !== undefined)) fail('GRADE7_MATH_RECAPS_REBOUND_CANDIDATE_INVALID')
}

export function prepareRecapCandidates(inputs: unknown[], target: RuntimeTarget) {
  if (!Array.isArray(inputs) || inputs.length !== CONTRACT.sections.length) fail('GRADE7_MATH_RECAPS_PREPARE_COUNT_INVALID')
  return inputs.map((input, index) => {
    const candidate = rebindRecapCandidate(input, target)
    if (candidate.sectionCode !== CONTRACT.sections[index].code) fail('GRADE7_MATH_RECAPS_PREPARE_ORDER_INVALID')
    validatePreparedCandidate(candidate, target)
    return candidate
  })
}

async function copyTrustedInputToIncoming(input: TrustedInput, incomingRoot: string, label: 'pdf' | 'manifest') {
  const target = join(incomingRoot, `${CONTRACT.packageRef}-${label}-${randomUUID()}`)
  await fs.copyFile(input.path, target, constants.COPYFILE_EXCL)
  try {
    await fs.chmod(target, 0o600)
    const stat = await fs.lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== input.sizeBytes || await sha256File(target) !== input.sha256) fail('GRADE7_MATH_RECAPS_INCOMING_COPY_MISMATCH')
    return target
  } catch (error) {
    await fs.unlink(target).catch(() => undefined)
    throw error
  }
}

async function immutableAlreadyPresent(storage: SourceStorage, input: TrustedInput) {
  const ref = `sha256/${input.sha256.slice(0, 2)}/${input.sha256}`
  try {
    const current = await storage.resolveImmutablePath(ref)
    if (current.sizeBytes !== input.sizeBytes) fail('GRADE7_MATH_RECAPS_IMMUTABLE_PREEXISTING_MISMATCH')
    return true
  } catch (error: any) {
    // The adapter reports a not-yet-created sha256/<prefix> directory as a
    // parent error rather than ENOENT. stageImmutable will create it and still
    // verify its containment before any file is accepted.
    if (error?.code === 'ENOENT' || error?.message === 'DOCUMENT_VERSION_SOURCE_OBJECT_PARENT_INVALID') return false
    throw error
  }
}

async function cleanupCreatedImmutableAsset(storage: SourceStorage, asset: ImmutableAsset, sourceRoot?: string) {
  if (!asset.createdByThisRun) return
  if (sourceRoot && (await privateCandidateAssetReferences(sourceRoot, [asset.sha256], 'GRADE7_MATH_RECAPS')).has(asset.sha256)) return
  const authorization = await storage.authorizeCleanup(asset.storageObjectRef)
  await storage.cleanupUnbound({ storageObjectRef: asset.storageObjectRef, authorization })
}

async function stageImmutableAsset(storage: SourceStorage, incomingRoot: string, input: TrustedInput, label: 'pdf' | 'manifest', sourceRoot?: string): Promise<ImmutableAsset> {
  let incomingPath: string | null = null
  let staged: { storageObjectRef: string; sha256: string; sizeBytes: number } | null = null
  const createdByThisRun = !await immutableAlreadyPresent(storage, input)
  let immutable: ImmutableAsset | null = null
  try {
    incomingPath = await copyTrustedInputToIncoming(input, incomingRoot, label)
    staged = await storage.acceptStaging({ incomingPath, receiptScope: `${CONTRACT.packageRef}:${label}` })
    incomingPath = null
    if (staged.sha256 !== input.sha256 || staged.sizeBytes !== input.sizeBytes) fail('GRADE7_MATH_RECAPS_STAGING_IDENTITY_MISMATCH')
    const stagedImmutable = await storage.stageImmutable(staged)
    immutable = { ...stagedImmutable, createdByThisRun }
    if (immutable.sha256 !== input.sha256 || immutable.sizeBytes !== input.sizeBytes || immutable.storageObjectRef !== `sha256/${input.sha256.slice(0, 2)}/${input.sha256}`) fail('GRADE7_MATH_RECAPS_IMMUTABLE_IDENTITY_MISMATCH')
    const verified = await storage.resolveImmutablePath(immutable.storageObjectRef)
    if (verified.sizeBytes !== input.sizeBytes) fail('GRADE7_MATH_RECAPS_IMMUTABLE_READBACK_MISMATCH')
    return immutable
  } catch (error) {
    if (immutable?.createdByThisRun) await cleanupCreatedImmutableAsset(storage, immutable, sourceRoot).catch(() => fail('GRADE7_MATH_RECAPS_IMMUTABLE_CLEANUP_FAILED'))
    throw error
  } finally {
    if (incomingPath) await fs.unlink(incomingPath).catch(() => undefined)
    if (staged) {
      const authorization = await storage.authorizeStagingCleanup(staged.storageObjectRef).catch(() => null)
      if (authorization) await storage.cleanupStaging({ storageObjectRef: staged.storageObjectRef, authorization }).catch(() => undefined)
    }
  }
}

export async function stageRecapCandidateAssets(storage: SourceStorage, incomingRoot: string, inputs: { pdf: TrustedInput; manifest: TrustedInput }, sourceRoot?: string) {
  const trustedIncoming = await realDirectory(incomingRoot, 'GRADE7_MATH_RECAPS_INCOMING_ROOT_INVALID')
  let pdf: ImmutableAsset | null = null
  let manifest: ImmutableAsset | null = null
  try {
    pdf = await stageImmutableAsset(storage, trustedIncoming, inputs.pdf, 'pdf', sourceRoot)
    manifest = await stageImmutableAsset(storage, trustedIncoming, inputs.manifest, 'manifest', sourceRoot)
    return { pdf, manifest }
  } catch (error) {
    for (const asset of [manifest, pdf]) {
      if (asset?.createdByThisRun) await cleanupCreatedImmutableAsset(storage, asset, sourceRoot).catch(() => fail('GRADE7_MATH_RECAPS_IMMUTABLE_CLEANUP_FAILED'))
    }
    throw error
  }
}

export async function cleanupRecapCandidateAssets(storage: SourceStorage, immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset }, sourceRoot?: string) {
  for (const asset of [immutable.manifest, immutable.pdf]) {
    if (asset.createdByThisRun) await cleanupCreatedImmutableAsset(storage, asset, sourceRoot)
  }
}

async function ensureChildDirectory(root: string, name: string, code: string) {
  const requested = resolve(root, name)
  if (!isInside(root, requested) || dirname(requested) !== root) fail(code)
  await fs.mkdir(requested, { recursive: true, mode: 0o700 })
  const stat = await fs.lstat(requested).catch(() => fail(code))
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code)
  const actual = await fs.realpath(requested).catch(() => fail(code))
  if (!isInside(root, actual)) fail(code)
  return actual
}

async function candidateDirectory(sourceRoot: string, courseId: number): Promise<CandidateDirectories> {
  const root = await realDirectory(sourceRoot, 'GRADE7_MATH_RECAPS_SOURCE_ROOT_INVALID')
  const candidates = await ensureChildDirectory(root, 'teacher-structure-candidates', 'GRADE7_MATH_RECAPS_CANDIDATE_ROOT_INVALID')
  const course = await ensureChildDirectory(candidates, String(courseId), 'GRADE7_MATH_RECAPS_COURSE_DIRECTORY_INVALID')
  return { root, candidates, course }
}

async function readPrivateFile(path: string): Promise<Buffer | null> {
  try {
    const stat = await fs.lstat(path)
    if (!stat.isFile() || stat.isSymbolicLink()) fail('GRADE7_MATH_RECAPS_EXISTING_CANDIDATE_INVALID')
    return await fs.readFile(path)
  } catch (error: any) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

export async function atomicWrite(path: string, bytes: Buffer | string) {
  const temporary = `${path}.tmp-${randomUUID()}`
  try {
    await fs.writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 })
    await fs.rename(temporary, path)
  } finally { await fs.unlink(temporary).catch(() => undefined) }
}

async function atomicCreate(path: string, bytes: Buffer | string) {
  const temporary = `${path}.tmp-${randomUUID()}`
  try {
    await fs.writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 })
    await fs.link(temporary, path)
  } finally { await fs.unlink(temporary).catch(() => undefined) }
}

async function checkedOutputPath(path: string | undefined, code: string) {
  const supplied = typeof path === 'string' && path && isAbsolute(path) ? path : fail(code)
  const requested = resolve(supplied)
  const parent = await realDirectory(dirname(requested), code)
  const name = basename(requested)
  if (!name || name === '.' || name === '..' || name.includes('..')) fail(code)
  const output = join(parent, name)
  const existing = await fs.lstat(output).then(() => true).catch((error: any) => {
    if (error?.code === 'ENOENT') return false
    throw error
  })
  if (existing) fail(code)
  return output
}

function recapPath(courseDirectory: string, sectionCode: string) {
  if (!CONTRACT.sections.some(section => section.code === sectionCode)) fail('GRADE7_MATH_RECAPS_SECTION_UNKNOWN')
  const path = join(courseDirectory, `offline-${sectionCode}.json`)
  if (!isInside(courseDirectory, path) || dirname(path) !== courseDirectory) fail('GRADE7_MATH_RECAPS_CANDIDATE_PATH_INVALID')
  return path
}

function commitPath(courseDirectory: string) {
  const path = join(courseDirectory, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)
  if (!isInside(courseDirectory, path) || dirname(path) !== courseDirectory) fail('GRADE7_MATH_RECAPS_COMMIT_PATH_INVALID')
  return path
}

function rollbackRecoveryPath(courseDirectory: string) {
  const path = join(courseDirectory, `.${CONTRACT.packageRef}.rollback-state`)
  if (!isInside(courseDirectory, path) || dirname(path) !== courseDirectory) fail('GRADE7_MATH_RECAPS_RECOVERY_PATH_INVALID')
  return path
}

function commitFor(target: RuntimeTarget, envelopes: { sectionCode: string; bytes: Buffer }[]): RecapCommit {
  return {
    schemaVersion: 1,
    action: 'grade7_math_recaps_review_candidate_commit',
    packageRef: CONTRACT.packageRef,
    courseId: target.courseId,
    anchorLessonId: target.anchorLessonId,
    source: {
      pdfSha256: CONTRACT.pdfSha256,
      manifestSha256: CONTRACT.manifestSha256,
      contentDocumentVersionRef: target.contentDocumentVersionRef,
      bindingDocumentVersionRef: target.bindingDocumentVersionRef,
      bindingSectionVersionRef: target.bindingSectionVersionRef,
      sourceMode: target.sourceMode,
    },
    entries: envelopes.map(envelope => ({
      sectionCode: envelope.sectionCode,
      candidateFilename: `offline-${envelope.sectionCode}.json`,
      envelopeSha256: sha256(envelope.bytes),
    })),
  }
}

function commitBytes(commit: RecapCommit) {
  return Buffer.from(JSON.stringify(commit))
}

async function armMarkerAbsentRollbackRecovery(courseDirectory: string, backupPath: string, receiptPath: string, backup: RecapBackup, receipt: RecapImportReceipt) {
  const recovery = rollbackRecoveryPath(courseDirectory)
  const [backupBytes, receiptBytes] = await Promise.all([readPrivateFile(backupPath), readPrivateFile(receiptPath)])
  const backupSha256 = backupBytes ? sha256(backupBytes) : fail('GRADE7_MATH_RECAPS_RECOVERY_RECEIPT_MISSING')
  const receiptSha256 = receiptBytes ? sha256(receiptBytes) : fail('GRADE7_MATH_RECAPS_RECOVERY_RECEIPT_MISSING')
  const bytes = Buffer.from(JSON.stringify({
    schemaVersion: 1,
    action: 'grade7_math_recaps_review_candidate_rollback_recovery',
    packageRef: CONTRACT.packageRef,
    courseId: backup.courseId,
    anchorLessonId: backup.anchorLessonId,
    backupSha256,
    receiptSha256,
    commitHash: receipt.commit.commitHash,
    phase: 'marker_absent',
    removingAssetRefs: [],
    removedAssetRefs: [],
    retainedSharedAssetRefs: [],
  }))
  try { await atomicCreate(recovery, bytes) }
  catch (error: any) {
    const current = await readPrivateFile(recovery)
    if (current?.equals(bytes)) return recovery
    if (current || error?.code === 'EEXIST') fail('GRADE7_MATH_RECAPS_RECOVERY_CONFLICT')
    throw error
  }
  return recovery
}

function validateExistingCommit(bytes: Buffer, expected: RecapCommit) {
  const wanted = commitBytes(expected)
  if (!bytes.equals(wanted)) fail('GRADE7_MATH_RECAPS_EXISTING_COMMIT_CONFLICT')
}

function backupEntry(courseId: number, sectionCode: string, previous: Buffer | null, applied: Buffer): CandidateBackupEntry {
  return { sectionCode, candidateRelativePath: `${courseId}/offline-${sectionCode}.json`, previousEnvelopeBase64: previous?.toString('base64') ?? null, previousEnvelopeHash: previous ? sha256(previous) : null, appliedEnvelopeHash: sha256(applied) }
}

function recoveryState(currentHash: string | null, entry: CandidateBackupEntry) {
  if (entry.previousEnvelopeHash === entry.appliedEnvelopeHash && currentHash === entry.appliedEnvelopeHash) return 'unchanged' as const
  return candidateRecoveryState(currentHash, entry.appliedEnvelopeHash, entry.previousEnvelopeHash)
}

async function restoreEntriesFromBackup(courseDirectory: string, entries: CandidateBackupEntry[]) {
  const states = await Promise.all(entries.map(async entry => {
    const path = recapPath(courseDirectory, entry.sectionCode)
    const current = await readPrivateFile(path)
    return { entry, path, state: recoveryState(current ? sha256(current) : null, entry) }
  }))
  if (states.some(item => item.state === 'conflict')) fail('GRADE7_MATH_RECAPS_ROLLBACK_CONFLICT')
  for (const item of states) {
    if (item.state !== 'applied') continue
    if (item.entry.previousEnvelopeBase64 === null) await fs.unlink(item.path)
    else await atomicWrite(item.path, strictBase64(item.entry.previousEnvelopeBase64, 'GRADE7_MATH_RECAPS_BACKUP_INVALID'))
  }
  return states
}

async function acquireLock(candidates: string) {
  return acquirePrivateTextbookCandidateLock(candidates, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
}

export async function rollbackRecapCandidates(sourceRoot: string, backupPath: string, receiptPath: string) {
  // Deployment compensation and this direct CLI path must use the exact same
  // durable transaction record. Otherwise a marker deleted immediately before
  // a failed restore would be unrecoverable from this script but recoverable
  // from the release tool (or vice versa).
  const { rollbackPrivateRecapCandidates } = require('../../deploy/scripts/grade7-math-recaps-review-rollback.cjs') as {
    rollbackPrivateRecapCandidates(input: { sourceRoot: string; backupPath: string; receiptPath: string }): unknown
  }
  return rollbackPrivateRecapCandidates({ sourceRoot, backupPath, receiptPath })
}

function validateImmutableAssets(immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset }) {
  for (const [label, asset, expected] of [['pdf', immutable.pdf, CONTRACT.pdfSha256], ['manifest', immutable.manifest, CONTRACT.manifestSha256]] as const) {
    if (asset.sha256 !== expected || asset.storageObjectRef !== `sha256/${expected.slice(0, 2)}/${expected}` || !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 1) fail(`GRADE7_MATH_RECAPS_IMMUTABLE_${label.toUpperCase()}_INVALID`)
  }
}

export async function applyRecapCandidates(input: { sourceRoot: string; target: RuntimeTarget; candidates: RecordValue[]; backupPath: string; receiptPath: string; immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset }; heldLock?: PrivateTextbookCandidateLock }) {
  const backupPath = await checkedOutputPath(input.backupPath, 'GRADE7_MATH_RECAPS_BACKUP_PATH_INVALID')
  const receiptPath = await checkedOutputPath(input.receiptPath, 'GRADE7_MATH_RECAPS_RECEIPT_PATH_INVALID')
  if (backupPath === receiptPath) fail('GRADE7_MATH_RECAPS_OUTPUT_PATH_CONFLICT')
  if (!Array.isArray(input.candidates) || input.candidates.length !== CONTRACT.sections.length) fail('GRADE7_MATH_RECAPS_ENVELOPE_COUNT_INVALID')
  const candidates = input.candidates.map((candidate, index) => {
    if (candidate.sectionCode !== CONTRACT.sections[index].code) fail('GRADE7_MATH_RECAPS_ENVELOPE_ORDER_INVALID')
    validatePreparedCandidate(candidate, input.target)
    return candidate
  })
  validateImmutableAssets(input.immutable)
  const envelopes = candidates.map(candidate => {
    const bytes = Buffer.from(JSON.stringify(recapEnvelope(input.target, candidate)))
    if (bytes.length > MAX_RECAPS_BYTES) fail('GRADE7_MATH_RECAPS_ENVELOPE_TOO_LARGE')
    return { sectionCode: candidate.sectionCode as string, bytes }
  })
  const directory = await candidateDirectory(input.sourceRoot, input.target.courseId)
  if (input.heldLock) await assertPrivateTextbookCandidateLockHeld(input.heldLock, directory.candidates, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
  const lock = input.heldLock ? null : await acquireLock(directory.candidates)
  let backup: RecapBackup | null = null
  let wroteCandidates = false
  let createdCommit = false
  let markerPath: string | null = null
  let markerBytes: Buffer | null = null
  let receiptBytes: Buffer | null = null
  let receiptPersisted = false
  let recoveryFile: string | null = null
  let recoveryEstablished = false
  let markerWriteAttempted = false
  try {
    const candidatesWithPrevious = await Promise.all(envelopes.map(async envelope => {
      const path = recapPath(directory.course, envelope.sectionCode)
      const previous = await readPrivateFile(path)
      if (previous && sha256(previous) !== sha256(envelope.bytes)) fail('GRADE7_MATH_RECAPS_EXISTING_CANDIDATE_CONFLICT')
      return { ...envelope, path, previous }
    }))
    const commit = commitFor(input.target, envelopes)
    markerPath = commitPath(directory.course)
    markerBytes = commitBytes(commit)
    const existingMarker = await readPrivateFile(markerPath)
    const commitMarkerWrite: 'applied' | 'already_applied' = existingMarker ? 'already_applied' : 'applied'
    if (existingMarker) {
      validateExistingCommit(existingMarker, commit)
      // A marker makes this package visible as one group. Never repair a
      // missing member under that marker: doing so would produce a mixed
      // replay receipt that compensation cannot safely own.
      if (candidatesWithPrevious.some(item => !item.previous)) {
        fail('GRADE7_MATH_RECAPS_EXISTING_COMMIT_INCOMPLETE')
      }
    }
    backup = { schemaVersion: 1, packageRef: CONTRACT.packageRef, courseId: input.target.courseId, anchorLessonId: input.target.anchorLessonId, entries: candidatesWithPrevious.map(item => backupEntry(input.target.courseId, item.sectionCode, item.previous, item.bytes)) }
    await atomicCreate(backupPath, JSON.stringify(backup))
    const candidateWrites: CandidateWrite[] = candidatesWithPrevious.map(item => {
      const entry = backup!.entries.find(value => value.sectionCode === item.sectionCode)!
      return { sectionCode: item.sectionCode, candidateWrite: item.previous ? 'already_applied' : 'applied', appliedEnvelopeHash: entry.appliedEnvelopeHash }
    })
    const receipt: RecapImportReceipt = {
      action: 'grade7_math_recaps_review_candidate_import', packageRef: CONTRACT.packageRef, applied: true, databaseWrites: 0, candidateWrites,
      target: { courseId: input.target.courseId, knowledgeBaseId: input.target.knowledgeBaseId, anchorLessonId: input.target.anchorLessonId, contentDocumentVersionRef: input.target.contentDocumentVersionRef, bindingDocumentVersionRef: input.target.bindingDocumentVersionRef, bindingSectionVersionRef: input.target.bindingSectionVersionRef },
      source: { pdf: input.immutable.pdf, manifest: input.immutable.manifest, identity: commit.source },
      structure: CONTRACT.sections.map(section => ({ sectionCode: section.code, title: '回顾与思考', blocks: section.blocks, knowledgePoints: section.knowledgePoints, questions: section.questions, pagePreviews: section.pagePreviews, status: 'pending_human_review', lessonId: null, bindingScope: 'course_source_anchor' })),
      backup: { entries: backup.entries.map(entry => ({ sectionCode: entry.sectionCode, appliedEnvelopeHash: entry.appliedEnvelopeHash, previousEnvelopeHash: entry.previousEnvelopeHash })) },
      commit: { candidateRelativePath: `${input.target.courseId}/${GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME}`, commitHash: sha256(markerBytes), commitMarkerWrite },
    }
    receiptBytes = Buffer.from(JSON.stringify(receipt))
    // This is a write-ahead receipt: it binds the exact rollback plan before
    // any sidecar changes, but is only reported after the commit marker exists.
    await atomicCreate(receiptPath, receiptBytes)
    receiptPersisted = true
    recoveryFile = await armMarkerAbsentRollbackRecovery(directory.course, backupPath, receiptPath, backup, receipt)
    recoveryEstablished = true
    for (const item of candidatesWithPrevious) {
      if (item.previous) continue
      try { await atomicCreate(item.path, item.bytes) }
      catch (error: any) {
        const current = await readPrivateFile(item.path)
        // A hard link can become visible before its caller observes an error.
        // Exact bytes prove this transaction owns the sidecar and must recover it.
        if (current?.equals(item.bytes)) {
          wroteCandidates = true
          throw error
        }
        if (current || error?.code === 'EEXIST') fail('GRADE7_MATH_RECAPS_EXISTING_CANDIDATE_CONFLICT')
        throw error
      }
      wroteCandidates = true
    }
    if (commitMarkerWrite === 'applied') {
      markerWriteAttempted = true
      await atomicCreate(markerPath, markerBytes)
      createdCommit = true
    }
    // A failed best-effort cleanup leaves an exact receipt-bound record. It is
    // harmless while the marker is present and lets the same rollback resume.
    if (recoveryFile) await fs.unlink(recoveryFile).catch(() => undefined)
    return receipt
  } catch (error) {
    if (!receiptPersisted && receiptBytes) {
      const current = await readPrivateFile(receiptPath)
      receiptPersisted = Boolean(current?.equals(receiptBytes))
    }
    // The receipt is durable before its marker-absent recovery record. If
    // arming that record did not complete, it is the only exact authority for
    // CJS to reclaim this run's immutable assets. Do not delete it here: the
    // outer importer must also leave those assets intact for same-receipt
    // recovery.
    if (receiptPersisted && !recoveryEstablished) fail('GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED')
    if (!createdCommit && markerWriteAttempted && markerPath && markerBytes) {
      const current = await readPrivateFile(markerPath)
      if (current?.equals(markerBytes)) createdCommit = true
      else if (current) fail('GRADE7_MATH_RECAPS_COMMIT_ROLLBACK_CONFLICT')
    }
    if (createdCommit && markerPath && markerBytes) {
      try {
        const current = await readPrivateFile(markerPath)
        if (!current || !current.equals(markerBytes)) fail('GRADE7_MATH_RECAPS_COMMIT_ROLLBACK_CONFLICT')
        await fs.unlink(markerPath)
      } catch { fail('GRADE7_MATH_RECAPS_COMMIT_ROLLBACK_FAILED') }
    }
    if (backup && wroteCandidates) {
      try {
        await restoreEntriesFromBackup(directory.course, backup.entries)
        wroteCandidates = false
      }
      catch { fail('GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED') }
    }
    let recoveryCleared = !recoveryFile
    if (recoveryFile) {
      try { await fs.unlink(recoveryFile); recoveryCleared = true }
      catch {
        // An unlink may report after it has taken effect. Only retain the
        // receipt-bound recovery when the record is still actually present.
        try { recoveryCleared = (await readPrivateFile(recoveryFile)) === null }
        catch { fail('GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED') }
      }
    }
    let receiptCleared = !receiptPersisted
    if (receiptPersisted && recoveryCleared) {
      try { await fs.unlink(receiptPath); receiptCleared = true }
      catch {
        // If the durable receipt remains, the caller must leave its created
        // immutable assets for the CJS same-receipt recovery path. Cleaning
        // only one asset here would strand an unrecoverable partial receipt.
        try { receiptCleared = (await readPrivateFile(receiptPath)) === null }
        catch { fail('GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED') }
      }
    }
    if (!recoveryCleared || !receiptCleared) fail('GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED')
    throw error
  } finally { if (lock) await releasePrivateTextbookCandidateLock(lock) }
}

function sameRuntimeTarget(left: RuntimeTarget, right: RuntimeTarget) {
  return left.courseId === right.courseId && left.knowledgeBaseId === right.knowledgeBaseId && left.anchorLessonId === right.anchorLessonId
    && left.pdfDocumentId === right.pdfDocumentId && left.contentDocumentVersionId === right.contentDocumentVersionId
    && left.contentDocumentVersionRef === right.contentDocumentVersionRef && left.bindingDocumentVersionId === right.bindingDocumentVersionId
    && left.bindingDocumentVersionRef === right.bindingDocumentVersionRef && left.bindingSectionVersionId === right.bindingSectionVersionId
    && left.bindingSectionVersionRef === right.bindingSectionVersionRef && left.sourceMode === right.sourceMode
}

export async function releaseRecapImportResources(input: {
  assetLocks: FixedIngressAssetLocks | null
  candidateLock: PrivateTextbookCandidateLock | null
  disconnect: () => Promise<void>
}) {
  let releaseFailure: unknown
  try {
    if (input.assetLocks) await releaseFixedIngressAssetLocks(input.assetLocks)
  } catch (error) { releaseFailure = error }
  try {
    if (input.candidateLock) await releasePrivateTextbookCandidateLock(input.candidateLock)
  } catch (error) { releaseFailure ??= error }
  try {
    await input.disconnect()
  } catch (error) { releaseFailure ??= error }
  if (releaseFailure) throw releaseFailure
}

async function main() {
  const sourceRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT || fail('DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
  if (argument('source') || argument('manifest') || argument('recaps') || argument('ingress')) fail('GRADE7_MATH_RECAPS_ARBITRARY_INPUT_FORBIDDEN')
  const rollback = argument('rollback')
  if (rollback) {
    if (process.argv.includes('--apply')) fail('GRADE7_MATH_RECAPS_ROLLBACK_APPLY_CONFLICT')
    const receipt = argument('receipt') || fail('GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_REQUIRED')
    writeImportReceipt(await rollbackRecapCandidates(sourceRoot, rollback, receipt))
    return
  }
  if (!process.argv.includes('--apply')) fail('GRADE7_MATH_RECAPS_APPLY_REQUIRED')
  const backupPath = argument('backup')
  const receiptPath = argument('receipt')
  if (!backupPath || !receiptPath) fail('GRADE7_MATH_RECAPS_BACKUP_AND_RECEIPT_REQUIRED')
  const ingress = await readFixedIngress()
  const prisma = new PrismaClient()
  let storage: LocalDocumentVersionSourceStorage | null = null
  let immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset } | null = null
  let applied = false
  let releaseLock: PrivateTextbookCandidateLock | null = null
  let assetLocks: FixedIngressAssetLocks | null = null
  try {
    const initialTarget = await prisma.$transaction((tx: any) => resolveRecapRuntimeTarget(tx), { isolationLevel: 'RepeatableRead' })
    assetLocks = await acquireFixedIngressAssetLocks(sourceRoot, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_RECAPS')
    const lockedDirectory = await candidateDirectory(sourceRoot, initialTarget.courseId)
    releaseLock = await acquireLock(lockedDirectory.candidates)
    storage = new LocalDocumentVersionSourceStorage()
    immutable = await stageRecapCandidateAssets(storage, process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT || '', { pdf: ingress.pdf, manifest: ingress.manifest }, assetLocks.sourceRoot)
    const target = await prisma.$transaction((tx: any) => resolveRecapRuntimeTarget(tx), { isolationLevel: 'RepeatableRead' })
    if (!sameRuntimeTarget(initialTarget, target)) fail('GRADE7_MATH_RECAPS_RUNTIME_TARGET_CHANGED')
    const candidates = prepareRecapCandidates(ingress.candidates, target)
    const receipt = await applyRecapCandidates({ sourceRoot, target, candidates, backupPath: backupPath!, receiptPath: receiptPath!, immutable, heldLock: releaseLock })
    applied = true
    writeImportReceipt(receipt)
  } catch (error: any) {
    // applyRecapCandidates restores sidecars and its commit marker before it
    // throws. Do not remove source objects if that recovery itself was unable
    // to establish a safe state.
    if (!applied && storage && immutable && !/GRADE7_MATH_RECAPS_(?:APPLY|RECEIPT_WRITE|COMMIT)_ROLLBACK_FAILED/.test(String(error?.message || ''))) {
      try { await cleanupRecapCandidateAssets(storage, immutable, assetLocks?.sourceRoot) }
      catch { throw new Error('GRADE7_MATH_RECAPS_IMMUTABLE_CLEANUP_FAILED') }
    }
    throw error
  } finally { await releaseRecapImportResources({ assetLocks, candidateLock: releaseLock, disconnect: () => prisma.$disconnect() }) }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_MATH_RECAPS_REVIEW_CANDIDATE_IMPORT_FAILED'}\n`)
    process.exitCode = 1
  })
}
