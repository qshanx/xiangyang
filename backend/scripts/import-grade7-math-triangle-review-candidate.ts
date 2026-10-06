import 'dotenv/config'

import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { createReadStream, promises as fs } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { readTextbookStructure, structuredSourceIdentityMatches } from '../src/courses-admin/textbook-structured-content'
import { acquireFixedIngressAssetLocks, privateCandidateAssetReferences, releaseFixedIngressAssetLocks, type FixedIngressAssetLocks } from './fixed-ingress-immutable-asset-lock'
import { acquirePrivateTextbookCandidateLock, releasePrivateTextbookCandidateLock } from './private-textbook-candidate-lock'
import {
  GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT as CONTRACT,
  parseTriangleCandidate,
  parseTriangleManifest,
  rebindTriangleCandidate,
  sha256,
  triangleEnvelope,
  type TriangleCandidateTarget,
} from './grade7-math-triangle-review-candidate-contract'

const MAX_CANDIDATE_BYTES = 10 * 1024 * 1024
const MAX_MANIFEST_BYTES = 10 * 1024 * 1024
const MAX_PDF_BYTES = 256 * 1024 * 1024

type RecordValue = Record<string, any>
type TrustedInput = { path: string; sizeBytes: number; sha256: string }
type RuntimeTarget = TriangleCandidateTarget & {
  /** The original book PDF remains separate from the OCR/manifest source version. */
  originalPdf: any
  /** The active lesson binding is used only for teacher-review navigation. */
  bindingVersion: any
  /** The current-ready source version authenticates the candidate payload. */
  contentVersion: any
}
type ImmutableAsset = { sha256: string; storageObjectRef: string; sizeBytes: number; createdByThisRun: boolean }
type SourceStorage = Pick<LocalDocumentVersionSourceStorage, 'acceptStaging' | 'stageImmutable' | 'resolveImmutablePath' | 'authorizeStagingCleanup' | 'cleanupStaging' | 'authorizeCleanup' | 'cleanupUnbound'>

const fail = (code: string): never => { throw new Error(code) }
const isInside = (root: string, target: string) => {
  const part = relative(root, target)
  return part === '' || (!part.startsWith(`..${sep}`) && part !== '..' && !part.startsWith(sep))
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
  process.stdout.once('error', () => undefined)
  try { process.stdout.write(`${JSON.stringify(value)}\n`) } catch { /* durable receipt remains authoritative */ }
}

async function realDirectory(path: string, code: string) {
  if (!path || !isAbsolute(path)) fail(code)
  const configured = resolve(path)
  const stat = await fs.lstat(configured).catch(() => fail(code))
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code)
  const actual = await fs.realpath(configured).catch(() => fail(code))
  const actualStat = await fs.lstat(actual).catch(() => fail(code))
  if (!actualStat.isDirectory() || actualStat.isSymbolicLink()) fail(code)
  return actual
}

async function fileInside(root: string, name: string, maximumBytes: number, code: string): Promise<TrustedInput> {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) fail(code)
  const path = resolve(root, name)
  if (!isInside(root, path) || dirname(path) !== root) fail(code)
  const stat = await fs.lstat(path).catch(() => fail(code))
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > maximumBytes) fail(code)
  const actual = await fs.realpath(path).catch(() => fail(code))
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

/** Exposed for no-production-DB tests; main always calls it with the fixed ingress root. */
export async function readFixedIngress(root: string = CONTRACT.ingressRoot) {
  const ingressRoot = await realDirectory(root, 'GRADE7_MATH_TRIANGLE_INGRESS_ROOT_INVALID')
  const expectedNames = Object.values(CONTRACT.files).sort()
  const entries = await fs.readdir(ingressRoot, { withFileTypes: true }).catch(() => fail('GRADE7_MATH_TRIANGLE_INGRESS_LAYOUT_INVALID'))
  if (entries.length !== expectedNames.length
    || entries.map(entry => entry.name).sort().some((name, index) => name !== expectedNames[index])
    || entries.some(entry => !entry.isFile() || entry.isSymbolicLink())) {
    fail('GRADE7_MATH_TRIANGLE_INGRESS_LAYOUT_INVALID')
  }
  const candidate = await fileInside(ingressRoot, CONTRACT.files.candidate, MAX_CANDIDATE_BYTES, 'GRADE7_MATH_TRIANGLE_CANDIDATE_FILE_INVALID')
  const pdf = await fileInside(ingressRoot, CONTRACT.files.pdf, MAX_PDF_BYTES, 'GRADE7_MATH_TRIANGLE_PDF_FILE_INVALID')
  const manifest = await fileInside(ingressRoot, CONTRACT.files.manifest, MAX_MANIFEST_BYTES, 'GRADE7_MATH_TRIANGLE_MANIFEST_FILE_INVALID')
  if (candidate.sha256 !== CONTRACT.candidateSha256) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_HASH_MISMATCH')
  if (pdf.sha256 !== CONTRACT.pdfSha256 || !await pdfHeader(pdf.path)) fail('GRADE7_MATH_TRIANGLE_PDF_HASH_MISMATCH')
  if (manifest.sha256 !== CONTRACT.manifestSha256) fail('GRADE7_MATH_TRIANGLE_MANIFEST_HASH_MISMATCH')
  const candidateValue = parseTriangleCandidate(await fs.readFile(candidate.path))
  parseTriangleManifest(await fs.readFile(manifest.path))
  return { ingressRoot, candidate, pdf, manifest, candidateValue }
}

function normal(value: unknown) {
  return typeof value === 'string' ? value.replace(/\s+/g, '').trim() : ''
}

function isTriangleLessonTitle(value: unknown) {
  return ['认识三角形', '1-1认识三角形'].includes(normal(value))
}

/** Read-only discovery: all numerical IDs are learned from the target runtime, never from the sidecar. */
export async function resolveTriangleRuntimeTarget(prisma: any): Promise<RuntimeTarget> {
  const courseContract = CONTRACT.course
  const bases = await prisma.knowledgeBase.findMany({
    where: { name: courseContract.knowledgeBaseName, isActive: 1, status: 1, grade: { name: courseContract.gradeName }, subject: { name: courseContract.subjectName } },
    select: { id: true, gradeId: true, subjectId: true, textbookId: true },
    orderBy: { id: 'asc' },
  })
  if (bases.length !== 1 || !Number.isSafeInteger(bases[0].gradeId) || !Number.isSafeInteger(bases[0].subjectId) || !Number.isSafeInteger(bases[0].textbookId)) fail('GRADE7_MATH_TRIANGLE_KNOWLEDGE_BASE_AMBIGUOUS')
  const base = bases[0]
  const courses = await prisma.course.findMany({
    where: {
      name: courseContract.courseName, status: 1, defaultKnowledgeBaseId: base.id,
      gradeId: base.gradeId, subjectId: base.subjectId, textbookId: base.textbookId,
    },
    select: {
      id: true, defaultKnowledgeBaseId: true, gradeId: true, subjectId: true, textbookId: true,
      chapters: {
        where: { type: 'lesson' },
        select: {
          id: true, title: true,
          contentScopeBindings: {
            where: { status: 'active' }, take: 2,
            select: {
              id: true, lessonId: true, status: true,
              sectionVersion: { select: { id: true, sectionRef: true, sectionTitle: true } },
              documentVersion: {
                select: {
                  id: true, versionRef: true, status: true, sourceFileHash: true, sourceFileType: true,
                  document: { select: { id: true, knowledgeBaseId: true, fileType: true, fileHash: true, currentReadyVersionId: true } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { id: 'asc' },
  })
  if (courses.length !== 1) fail('GRADE7_MATH_TRIANGLE_COURSE_AMBIGUOUS')
  const course = courses[0]
  const lessons = course.chapters.filter((lesson: any) => isTriangleLessonTitle(lesson.title))
  if (lessons.length !== 1) fail('GRADE7_MATH_TRIANGLE_LESSON_AMBIGUOUS')
  const lesson = lessons[0]
  if (lesson.contentScopeBindings.length !== 1) fail('GRADE7_MATH_TRIANGLE_ACTIVE_BINDING_INVALID')
  const binding = lesson.contentScopeBindings[0]
  const bindingVersion = binding.documentVersion
  const bindingDocument = bindingVersion?.document
  if (!binding.sectionVersion || !bindingVersion || !bindingDocument || binding.lessonId !== lesson.id || !isTriangleLessonTitle(binding.sectionVersion.sectionTitle)
    || binding.status !== 'active' || bindingVersion.status !== 'ready' || bindingDocument.knowledgeBaseId !== base.id
    || bindingDocument.currentReadyVersionId !== bindingVersion.id
    || !Number.isSafeInteger(bindingVersion.id) || !Number.isSafeInteger(binding.sectionVersion.id)
    || !bindingVersion.versionRef || !binding.sectionVersion.sectionRef) {
    fail('GRADE7_MATH_TRIANGLE_RUNTIME_SOURCE_INVALID')
  }

  const originals = await prisma.knowledgeDocument.findMany({
    where: { knowledgeBaseId: base.id, fileType: 'pdf', fileHash: CONTRACT.pdfSha256 },
    select: { id: true, knowledgeBaseId: true, fileType: true, fileHash: true, currentReadyVersionId: true },
    orderBy: { id: 'asc' },
    take: 2,
  })
  if (originals.length !== 1) fail('GRADE7_MATH_TRIANGLE_ORIGINAL_PDF_AMBIGUOUS')
  const originalPdf = originals[0]
  if (!Number.isSafeInteger(originalPdf.id) || originalPdf.knowledgeBaseId !== base.id
    || originalPdf.fileType !== 'pdf' || originalPdf.fileHash !== CONTRACT.pdfSha256) {
    fail('GRADE7_MATH_TRIANGLE_RUNTIME_SOURCE_INVALID')
  }

  const manifestVersions = (await prisma.knowledgeDocumentVersion.findMany({
    where: { status: 'ready', sourceFileHash: CONTRACT.manifestSha256, document: { knowledgeBaseId: base.id } },
    select: {
      id: true, versionRef: true, status: true, sourceFileHash: true, sourceFileType: true,
      document: { select: { id: true, knowledgeBaseId: true, fileType: true, fileHash: true, currentReadyVersionId: true } },
    },
    orderBy: { id: 'asc' },
  })).filter((version: any) => version.sourceFileHash === CONTRACT.manifestSha256
    && version.document?.currentReadyVersionId === version.id)

  let contentVersion: any
  let sourceMode: 'manifest' | 'registered_pdf' = 'manifest'
  if (manifestVersions.length === 1) {
    contentVersion = manifestVersions[0]
    sourceMode = 'manifest'
  } else if (manifestVersions.length === 0
    && bindingVersion.sourceFileType === 'pdf' && bindingVersion.sourceFileHash === CONTRACT.pdfSha256
    && bindingDocument.id === originalPdf.id && originalPdf.currentReadyVersionId === bindingVersion.id) {
    contentVersion = bindingVersion
    sourceMode = 'registered_pdf'
  } else {
    fail('GRADE7_MATH_TRIANGLE_RUNTIME_SOURCE_INVALID')
  }
  if (!contentVersion?.versionRef || contentVersion.status !== 'ready'
    || contentVersion.document?.knowledgeBaseId !== base.id
    || contentVersion.document.currentReadyVersionId !== contentVersion.id) {
    fail('GRADE7_MATH_TRIANGLE_RUNTIME_SOURCE_INVALID')
  }
  return {
    courseId: course.id, knowledgeBaseId: base.id, lessonId: lesson.id, pdfDocumentId: originalPdf.id,
    contentDocumentVersionId: contentVersion.id, contentDocumentVersionRef: contentVersion.versionRef,
    bindingDocumentVersionId: bindingVersion.id, bindingSectionVersionId: binding.sectionVersion.id,
    bindingDocumentVersionRef: bindingVersion.versionRef, bindingSectionVersionRef: binding.sectionVersion.sectionRef,
    sourceMode, originalPdf, bindingVersion, contentVersion,
  }
}

export function prepareTriangleCandidate(candidateInput: unknown, target: RuntimeTarget) {
  const candidate = rebindTriangleCandidate(candidateInput, target)
  const source = { documentVersionRef: target.bindingDocumentVersionRef, sectionVersionRef: target.bindingSectionVersionRef }
  if (!readTextbookStructure({ textbookStructure: candidate }, source)) fail('GRADE7_MATH_TRIANGLE_REBOUND_CANDIDATE_INVALID')
  if (!structuredSourceIdentityMatches(candidate as any, target.knowledgeBaseId, target.originalPdf, target.contentVersion)) {
    fail('GRADE7_MATH_TRIANGLE_REBOUND_SOURCE_IDENTITY_INVALID')
  }
  return candidate
}

async function copyTrustedInputToIncoming(input: TrustedInput, incomingRoot: string, label: 'pdf' | 'manifest') {
  const target = join(incomingRoot, `${CONTRACT.packageRef}-${label}-${randomUUID()}`)
  await fs.copyFile(input.path, target, constants.COPYFILE_EXCL)
  try {
    await fs.chmod(target, 0o600)
    const stat = await fs.lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== input.sizeBytes || await sha256File(target) !== input.sha256) {
      fail('GRADE7_MATH_TRIANGLE_INCOMING_COPY_MISMATCH')
    }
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
    if (current.sizeBytes !== input.sizeBytes) fail('GRADE7_MATH_TRIANGLE_IMMUTABLE_PREEXISTING_MISMATCH')
    return true
  } catch (error: any) {
    if (error?.code === 'ENOENT' || error?.message === 'DOCUMENT_VERSION_SOURCE_OBJECT_PARENT_INVALID') return false
    throw error
  }
}

async function cleanupCreatedImmutableAsset(storage: SourceStorage, asset: ImmutableAsset, sourceRoot?: string) {
  if (!asset.createdByThisRun) return
  if (sourceRoot && (await privateCandidateAssetReferences(sourceRoot, [asset.sha256], 'GRADE7_MATH_TRIANGLE')).has(asset.sha256)) return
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
    if (staged.sha256 !== input.sha256 || staged.sizeBytes !== input.sizeBytes) fail('GRADE7_MATH_TRIANGLE_STAGING_IDENTITY_MISMATCH')
    immutable = { ...await storage.stageImmutable(staged), createdByThisRun }
    if (immutable.sha256 !== input.sha256 || immutable.sizeBytes !== input.sizeBytes
      || immutable.storageObjectRef !== `sha256/${input.sha256.slice(0, 2)}/${input.sha256}`) {
      fail('GRADE7_MATH_TRIANGLE_IMMUTABLE_IDENTITY_MISMATCH')
    }
    const verified = await storage.resolveImmutablePath(immutable.storageObjectRef)
    if (verified.sizeBytes !== input.sizeBytes) fail('GRADE7_MATH_TRIANGLE_IMMUTABLE_READBACK_MISMATCH')
    return immutable
  } catch (error) {
    if (immutable?.createdByThisRun) await cleanupCreatedImmutableAsset(storage, immutable, sourceRoot).catch(() => fail('GRADE7_MATH_TRIANGLE_IMMUTABLE_CLEANUP_FAILED'))
    throw error
  } finally {
    if (incomingPath) await fs.unlink(incomingPath).catch(() => undefined)
    if (staged) {
      const authorization = await storage.authorizeStagingCleanup(staged.storageObjectRef).catch(() => null)
      if (authorization) await storage.cleanupStaging({ storageObjectRef: staged.storageObjectRef, authorization }).catch(() => undefined)
    }
  }
}

export async function stageTriangleCandidateAssets(storage: SourceStorage, incomingRoot: string, inputs: { pdf: TrustedInput; manifest: TrustedInput }, sourceRoot?: string) {
  const trustedIncoming = await realDirectory(incomingRoot, 'GRADE7_MATH_TRIANGLE_INCOMING_ROOT_INVALID')
  let pdf: ImmutableAsset | null = null
  let manifest: ImmutableAsset | null = null
  try {
    pdf = await stageImmutableAsset(storage, trustedIncoming, inputs.pdf, 'pdf', sourceRoot)
    manifest = await stageImmutableAsset(storage, trustedIncoming, inputs.manifest, 'manifest', sourceRoot)
    return { pdf, manifest }
  } catch (error) {
    for (const asset of [manifest, pdf]) {
      if (asset?.createdByThisRun) await cleanupCreatedImmutableAsset(storage, asset, sourceRoot).catch(() => fail('GRADE7_MATH_TRIANGLE_IMMUTABLE_CLEANUP_FAILED'))
    }
    throw error
  }
}

export async function cleanupTriangleCandidateAssets(storage: SourceStorage, immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset }, sourceRoot?: string) {
  for (const asset of [immutable.manifest, immutable.pdf]) if (asset.createdByThisRun) await cleanupCreatedImmutableAsset(storage, asset, sourceRoot)
}

async function ensureChildDirectory(root: string, name: string, code: string) {
  const target = resolve(root, name)
  if (!isInside(root, target) || dirname(target) !== root) fail(code)
  await fs.mkdir(target, { recursive: true, mode: 0o700 })
  const stat = await fs.lstat(target).catch(() => fail(code))
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code)
  const actual = await fs.realpath(target).catch(() => fail(code))
  if (!isInside(root, actual)) fail(code)
  return actual
}

async function candidateDirectory(sourceRoot: string, target: TriangleCandidateTarget) {
  const root = await realDirectory(sourceRoot, 'GRADE7_MATH_TRIANGLE_SOURCE_ROOT_INVALID')
  const candidates = await ensureChildDirectory(root, 'teacher-structure-candidates', 'GRADE7_MATH_TRIANGLE_CANDIDATE_ROOT_INVALID')
  return { root, candidates, course: await ensureChildDirectory(candidates, String(target.courseId), 'GRADE7_MATH_TRIANGLE_COURSE_DIRECTORY_INVALID') }
}

async function readPrivateFile(path: string): Promise<Buffer | null> {
  try {
    const stat = await fs.lstat(path)
    if (!stat.isFile() || stat.isSymbolicLink()) fail('GRADE7_MATH_TRIANGLE_EXISTING_CANDIDATE_INVALID')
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
  if (!path || !isAbsolute(path)) fail(code)
  const requested = resolve(path!)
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

type CandidateBackup = {
  schemaVersion: 1
  packageRef: string
  courseId: number
  lessonId: number
  candidateRelativePath: string
  previousEnvelopeBase64: string | null
  previousEnvelopeHash: string | null
  appliedEnvelopeHash: string
}

function trianglePath(courseDirectory: string, lessonId: number) {
  const path = join(courseDirectory, `${lessonId}.json`)
  if (!isInside(courseDirectory, path) || dirname(path) !== courseDirectory) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_PATH_INVALID')
  return path
}

function rollbackRecoveryPath(courseDirectory: string) {
  const path = join(courseDirectory, `.${CONTRACT.packageRef}.rollback-state`)
  if (!isInside(courseDirectory, path) || dirname(path) !== courseDirectory) fail('GRADE7_MATH_TRIANGLE_RECOVERY_PATH_INVALID')
  return path
}

async function armCandidateAbsentRollbackRecovery(courseDirectory: string, backupPath: string, receiptBytes: Buffer, backup: CandidateBackup) {
  const recovery = rollbackRecoveryPath(courseDirectory)
  const backupBytes = await readPrivateFile(backupPath)
  const backupSha256 = backupBytes ? sha256(backupBytes) : fail('GRADE7_MATH_TRIANGLE_RECOVERY_RECEIPT_MISSING')
  const receiptSha256 = sha256(receiptBytes)
  const bytes = Buffer.from(JSON.stringify({
    schemaVersion: 1,
    action: 'grade7_math_triangle_review_candidate_rollback_recovery',
    packageRef: CONTRACT.packageRef,
    courseId: backup.courseId,
    lessonId: backup.lessonId,
    backupSha256,
    receiptSha256,
    // This binds the exact receipt bytes before the sidecar becomes visible.
    // A receipt which is linked before this record is still recoverable by
    // the CJS fallback below.
    phase: 'candidate_absent',
    removingAssetRefs: [],
    removedAssetRefs: [],
    retainedSharedAssetRefs: [],
  }))
  try { await atomicCreate(recovery, bytes) }
  catch (error: any) {
    const current = await readPrivateFile(recovery)
    if (current?.equals(bytes)) return recovery
    if (current || error?.code === 'EEXIST') fail('GRADE7_MATH_TRIANGLE_RECOVERY_CONFLICT')
    throw error
  }
  return recovery
}

function backupFrom(target: TriangleCandidateTarget, previous: Buffer | null, applied: Buffer): CandidateBackup {
  return {
    schemaVersion: 1, packageRef: CONTRACT.packageRef, courseId: target.courseId, lessonId: target.lessonId,
    candidateRelativePath: `${target.courseId}/${target.lessonId}.json`,
    previousEnvelopeBase64: previous?.toString('base64') ?? null,
    previousEnvelopeHash: previous ? sha256(previous) : null,
    appliedEnvelopeHash: sha256(applied),
  }
}

export async function rollbackTriangleCandidate(sourceRoot: string, backupPath: string, receiptPath: string) {
  // The direct CLI and the deployment ERR trap must resume the same durable
  // recovery record. A candidate-only helper cannot safely reclaim the
  // immutable sources after an interrupted rollback.
  const { rollbackPrivateTriangleCandidate } = require('../../deploy/scripts/grade7-math-triangle-review-rollback.cjs') as {
    rollbackPrivateTriangleCandidate(input: { sourceRoot: string; backupPath: string; receiptPath: string }): unknown
  }
  return rollbackPrivateTriangleCandidate({ sourceRoot, backupPath, receiptPath })
}

async function acquireLock(candidates: string) {
  return acquirePrivateTextbookCandidateLock(candidates, CONTRACT.packageRef, 'GRADE7_MATH_TRIANGLE')
}

export async function applyTriangleCandidate(input: {
  sourceRoot: string
  target: RuntimeTarget
  candidate: RecordValue
  backupPath: string
  receiptPath: string
  immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset }
}) {
  const backupPath = await checkedOutputPath(input.backupPath, 'GRADE7_MATH_TRIANGLE_BACKUP_PATH_INVALID')
  const receiptPath = await checkedOutputPath(input.receiptPath, 'GRADE7_MATH_TRIANGLE_RECEIPT_PATH_INVALID')
  if (backupPath === receiptPath) fail('GRADE7_MATH_TRIANGLE_OUTPUT_PATH_CONFLICT')
  const source = { documentVersionRef: input.target.bindingDocumentVersionRef, sectionVersionRef: input.target.bindingSectionVersionRef }
  if ((input.target.sourceMode !== 'manifest' && input.target.sourceMode !== 'registered_pdf')
    || !readTextbookStructure({ textbookStructure: input.candidate }, source)
    || !structuredSourceIdentityMatches(input.candidate as any, input.target.knowledgeBaseId, input.target.originalPdf, input.target.contentVersion)
    || input.candidate.source?.pdfDocumentId !== input.target.pdfDocumentId
    || input.candidate.source?.contentDocumentVersionRef !== input.target.contentDocumentVersionRef
    || input.candidate.source?.bindingDocumentVersionRef !== input.target.bindingDocumentVersionRef
    || input.candidate.source?.bindingSectionVersionRef !== input.target.bindingSectionVersionRef
    || input.candidate.source?.pdfHash !== CONTRACT.pdfSha256
    || input.candidate.source?.manifestHash !== CONTRACT.manifestSha256
    || (input.target.sourceMode === 'registered_pdf' ? input.candidate.source?.sourceMode !== 'registered_pdf' : input.candidate.source?.sourceMode !== undefined)) {
    fail('GRADE7_MATH_TRIANGLE_ENVELOPE_SOURCE_INVALID')
  }
  for (const [label, asset, expected] of [['pdf', input.immutable.pdf, CONTRACT.pdfSha256], ['manifest', input.immutable.manifest, CONTRACT.manifestSha256]] as const) {
    if (asset.sha256 !== expected || asset.storageObjectRef !== `sha256/${expected.slice(0, 2)}/${expected}` || !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 1) {
      fail(`GRADE7_MATH_TRIANGLE_IMMUTABLE_${label.toUpperCase()}_INVALID`)
    }
  }
  const envelope = triangleEnvelope(input.target, input.candidate)
  const bytes = Buffer.from(JSON.stringify(envelope))
  if (bytes.length > MAX_CANDIDATE_BYTES) fail('GRADE7_MATH_TRIANGLE_ENVELOPE_TOO_LARGE')
  const directory = await candidateDirectory(input.sourceRoot, input.target)
  const lock = await acquireLock(directory.candidates)
  let wroteCandidate = false
  let backup: CandidateBackup | null = null
  let candidatePath: string | null = null
  let receiptBytes: Buffer | null = null
  let receiptPersisted = false
  let recoveryFile: string | null = null
  let recoveryEstablished = false
  try {
    const path = trianglePath(directory.course, input.target.lessonId)
    candidatePath = path
    const previous = await readPrivateFile(path)
    // This sidecar predates this invocation. It has no receipt proving that
    // this backup owns it, so treating equal bytes as a successful replay
    // would turn an interrupted legacy import into a false completion.
    if (previous) fail('GRADE7_MATH_TRIANGLE_EXISTING_CANDIDATE_RECEIPT_REQUIRED')
    backup = backupFrom(input.target, previous, bytes)
    await atomicCreate(backupPath, JSON.stringify(backup))
    const receipt = {
      action: 'grade7_math_triangle_review_candidate_import', packageRef: CONTRACT.packageRef, applied: true,
      candidateWrite: 'applied', databaseWrites: 0,
      target: {
        courseId: input.target.courseId, lessonId: input.target.lessonId, knowledgeBaseId: input.target.knowledgeBaseId,
        contentDocumentVersionRef: input.target.contentDocumentVersionRef,
        bindingDocumentVersionRef: input.target.bindingDocumentVersionRef,
        bindingSectionVersionRef: input.target.bindingSectionVersionRef,
      },
      source: input.immutable,
      structure: { sectionCode: CONTRACT.section.code, title: CONTRACT.section.title, themes: CONTRACT.teachingThemes.length, knowledgePoints: CONTRACT.knowledgePoints.length, questions: CONTRACT.section.questions, status: 'pending_human_review' },
      backup: { appliedEnvelopeHash: backup.appliedEnvelopeHash, previousEnvelopeHash: backup.previousEnvelopeHash },
    }
    receiptBytes = Buffer.from(JSON.stringify(receipt))
    // Make the receipt durable, bind its recovery state, and only then expose
    // the sidecar. A hard-link success followed by a thrown error is treated
    // as a durable outcome below; the CJS rollback can create the missing
    // recovery state from this exact receipt if needed.
    await atomicCreate(receiptPath, receiptBytes)
    receiptPersisted = true
    recoveryFile = await armCandidateAbsentRollbackRecovery(directory.course, backupPath, receiptBytes, backup)
    recoveryEstablished = true
    try { await atomicCreate(path, bytes) }
    catch (error: any) {
      const current = await readPrivateFile(path)
      // A hard link can become visible before its caller observes an error.
      // Exact bytes prove this receipt owns the sidecar and must recover it.
      if (current?.equals(bytes)) {
        wroteCandidate = true
        throw error
      }
      if (current || error?.code === 'EEXIST') fail('GRADE7_MATH_TRIANGLE_EXISTING_CANDIDATE_CONFLICT')
      throw error
    }
    wroteCandidate = true
    // A failed best-effort cleanup leaves a harmless receipt-bound record;
    // the CJS rollback can still resume from it later.
    await fs.unlink(recoveryFile).catch(() => undefined)
    return receipt
  } catch (error) {
    if (!receiptPersisted && receiptBytes) {
      const current = await readPrivateFile(receiptPath)
      receiptPersisted = Boolean(current?.equals(receiptBytes))
    }
    // The receipt is durable before its candidate-absent recovery record. If
    // arming that record did not complete, it is the only exact authority for
    // CJS to reclaim this run's immutable assets. Do not delete it here: the
    // outer importer must also leave those assets intact for same-receipt
    // recovery.
    if (receiptPersisted && !recoveryEstablished) fail('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED')
    if (backup && wroteCandidate && candidatePath) {
      try {
        const current = await readPrivateFile(candidatePath)
        if (!current?.equals(bytes)) fail('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_CONFLICT')
        if (backup.previousEnvelopeBase64 === null) await fs.unlink(candidatePath)
        else await atomicWrite(candidatePath, Buffer.from(backup.previousEnvelopeBase64, 'base64'))
        wroteCandidate = false
      } catch { fail('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED') }
    }
    let recoveryCleared = !recoveryFile
    if (recoveryFile) {
      try { await fs.unlink(recoveryFile); recoveryCleared = true }
      catch {
        // An unlink may report after it has taken effect. Only retain the
        // receipt-bound recovery when the record is still actually present.
        try { recoveryCleared = (await readPrivateFile(recoveryFile)) === null }
        catch { fail('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED') }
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
        catch { fail('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED') }
      }
    }
    if (!recoveryCleared || !receiptCleared) fail('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED')
    throw error
  } finally { await releasePrivateTextbookCandidateLock(lock) }
}

export async function releaseTriangleImportResources(input: {
  assetLocks: FixedIngressAssetLocks | null
  disconnect: () => Promise<void>
}) {
  let releaseFailure: unknown
  try {
    if (input.assetLocks) await releaseFixedIngressAssetLocks(input.assetLocks)
  } catch (error) { releaseFailure = error }
  try {
    await input.disconnect()
  } catch (error) { releaseFailure ??= error }
  if (releaseFailure) throw releaseFailure
}

export function canCleanupTriangleCandidateAssetsAfterFailure(applied: boolean, error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return !applied && !/GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED/.test(message)
}

async function main() {
  const sourceRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT || fail('DOCUMENT_VERSION_SOURCE_ROOT_REQUIRED')
  const rollback = argument('rollback')
  if (rollback) {
    if (process.argv.includes('--apply')) fail('GRADE7_MATH_TRIANGLE_ROLLBACK_APPLY_CONFLICT')
    const receipt = argument('receipt') || fail('GRADE7_MATH_TRIANGLE_ROLLBACK_RECEIPT_REQUIRED')
    writeImportReceipt(await rollbackTriangleCandidate(sourceRoot!, rollback, receipt))
    return
  }
  if (!process.argv.includes('--apply')) fail('GRADE7_MATH_TRIANGLE_APPLY_REQUIRED')
  const backupPath = argument('backup')
  const receiptPath = argument('receipt')
  if (!backupPath || !receiptPath) fail('GRADE7_MATH_TRIANGLE_BACKUP_AND_RECEIPT_REQUIRED')

  const ingress = await readFixedIngress()
  const prisma = new PrismaClient()
  let storage: LocalDocumentVersionSourceStorage | null = null
  let immutable: { pdf: ImmutableAsset; manifest: ImmutableAsset } | null = null
  let applied = false
  let assetLocks: FixedIngressAssetLocks | null = null
  try {
    // Refuse before touching the private source root, then bind again after
    // the large immutable copies so the candidate uses the latest ready source.
    await prisma.$transaction((tx: any) => resolveTriangleRuntimeTarget(tx), { isolationLevel: 'RepeatableRead' })
    assetLocks = await acquireFixedIngressAssetLocks(sourceRoot, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_TRIANGLE')
    storage = new LocalDocumentVersionSourceStorage()
    immutable = await stageTriangleCandidateAssets(storage, process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT || '', { pdf: ingress.pdf, manifest: ingress.manifest }, assetLocks.sourceRoot)
    const target = await prisma.$transaction((tx: any) => resolveTriangleRuntimeTarget(tx), { isolationLevel: 'RepeatableRead' })
    const candidate = prepareTriangleCandidate(ingress.candidateValue, target)
    const receipt = await applyTriangleCandidate({ sourceRoot: sourceRoot!, target, candidate, backupPath: backupPath!, receiptPath: receiptPath!, immutable })
    applied = true
    writeImportReceipt(receipt)
  } catch (error: any) {
    if (canCleanupTriangleCandidateAssetsAfterFailure(applied, error) && storage && immutable) {
      try { await cleanupTriangleCandidateAssets(storage, immutable, assetLocks?.sourceRoot) }
      catch { throw new Error('GRADE7_MATH_TRIANGLE_IMMUTABLE_CLEANUP_FAILED') }
    }
    throw error
  } finally { await releaseTriangleImportResources({ assetLocks, disconnect: () => prisma.$disconnect() }) }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_MATH_TRIANGLE_REVIEW_CANDIDATE_IMPORT_FAILED'}\n`)
    process.exitCode = 1
  })
}
