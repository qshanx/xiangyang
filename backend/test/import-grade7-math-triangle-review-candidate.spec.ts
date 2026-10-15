import * as assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as nativeFs from 'node:fs'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import {
  GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT as CONTRACT,
  assertTriangleCandidateContract,
  parseTriangleCandidate,
} from '../scripts/grade7-math-triangle-review-candidate-contract'
import {
  applyTriangleCandidate,
  canCleanupTriangleCandidateAssetsAfterFailure,
  prepareTriangleCandidate,
  readFixedIngress,
  releaseTriangleImportResources,
  resolveTriangleRuntimeTarget,
  rollbackTriangleCandidate,
  stageTriangleCandidateAssets,
  writeImportReceipt,
} from '../scripts/import-grade7-math-triangle-review-candidate'
import { acquireFixedIngressAssetLocks } from '../scripts/fixed-ingress-immutable-asset-lock'

const { rollbackPrivateTriangleCandidate } = require('../../deploy/scripts/grade7-math-triangle-review-rollback.cjs') as {
  rollbackPrivateTriangleCandidate(input: { sourceRoot: string; backupPath: string; receiptPath: string }): {
    restored: boolean; unchanged: boolean; resumed: boolean; databaseWrites: number; fileWrites: number; removedAssets: string[]; retainedSharedAssets: string[]
  }
}

const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const points = CONTRACT.knowledgePoints.map(([key, name]) => ({ key, name, state: 'pending', blockKeys: ['block:0'] }))
const triangleIngressRoot = '/private/tmp/xiangyang-grade7-upper-math-1-1-triangle-review-ingress'
// Fixed source files are release ingress, not repository fixtures. They run
// only when the textbook acceptance caller explicitly opts in.
const fixedIngressTest = process.env.TEXTBOOK_FIXED_INGRESS_ACCEPTANCE === '1' ? test : test.skip

function candidate(): any {
  return {
    schemaVersion: 1, batchId: CONTRACT.batchId, sectionCode: CONTRACT.section.code, title: CONTRACT.section.title, status: 'pending_human_review',
    source: { pdfHash: CONTRACT.pdfSha256, pdfDocumentId: 999, manifestHash: CONTRACT.manifestSha256, contentDocumentVersionRef: 'document-version:local:1', bindingDocumentVersionRef: '', bindingSectionVersionRef: '' },
    blocks: Array.from({ length: CONTRACT.section.blocks }, (_, index) => ({ key: `block:${index}`, pageNumber: 9, caption: '', column: '教材正文', text: '原书正文', sourceText: '原书正文', role: 'explanation', figureKeys: [], state: 'source_checked' })),
    figures: Array.from({ length: CONTRACT.section.figures }, (_, index) => ({ key: `figure:${index}`, pageNumber: 9, caption: `图${index}`, labels: [], state: 'source_checked' })),
    knowledgePoints: points.map(point => ({ ...point })),
    questions: Array.from({ length: CONTRACT.section.questions }, (_, index) => ({ key: `question:${index}`, originalNumber: String(index + 1), column: '习题', blockKeys: ['block:0'], knowledgePointKeys: [points[0].key], relationState: 'needs_review', answerState: 'missing', scoreable: false })),
    issues: [], reviewReferences: [],
    pagePreviews: Array.from({ length: CONTRACT.section.pagePreviews }, (_, index) => ({ pageNumber: index + 9, imageData: 'data:image/png;base64,AA==', state: 'needs_review', purpose: 'whole_page_reference' })),
    teachingThemes: CONTRACT.teachingThemes.map(([key, order, name, start, end]) => ({ key, order, name, knowledgePointKeys: points.slice(start, end).map(point => point.key), state: 'pending_human_review' })),
  }
}

function target(sourceMode: 'manifest' | 'registered_pdf' = 'manifest'): any {
  // Mirrors the production topology: original PDF document 397, active lesson
  // binding document 398, and manifest-backed OCR document 515 are distinct.
  const originalPdf = { id: 397, knowledgeBaseId: 51, fileType: 'pdf', fileHash: CONTRACT.pdfSha256, currentReadyVersionId: 790 }
  if (sourceMode === 'registered_pdf') {
    const bindingContentVersion = {
      id: 814, versionRef: 'document-version:397:1', status: 'ready', sourceFileHash: CONTRACT.pdfSha256, sourceFileType: 'pdf',
      document: { ...originalPdf, currentReadyVersionId: 814 },
    }
    return {
      courseId: 62, knowledgeBaseId: 51, lessonId: 690, pdfDocumentId: 397,
      contentDocumentVersionId: 814, contentDocumentVersionRef: bindingContentVersion.versionRef,
      bindingDocumentVersionId: 814, bindingSectionVersionId: 818,
      bindingDocumentVersionRef: bindingContentVersion.versionRef, bindingSectionVersionRef: 'section:binding:778:1', sourceMode,
      originalPdf: bindingContentVersion.document, bindingVersion: bindingContentVersion, contentVersion: bindingContentVersion,
    }
  }
  const bindingVersion = {
    id: 814, versionRef: 'document-version:398:1', status: 'ready', sourceFileHash: 'c'.repeat(64), sourceFileType: 'json',
    document: { id: 398, knowledgeBaseId: 51, fileType: 'json', fileHash: 'c'.repeat(64), currentReadyVersionId: 814 },
  }
  const contentVersion = {
    id: 816, versionRef: 'document-version:515:1', status: 'ready', sourceFileHash: CONTRACT.manifestSha256, sourceFileType: 'json',
    document: { id: 515, knowledgeBaseId: 51, fileType: 'json', fileHash: CONTRACT.manifestSha256, currentReadyVersionId: 816 },
  }
  return {
    courseId: 62, knowledgeBaseId: 51, lessonId: 690, pdfDocumentId: 397,
    contentDocumentVersionId: 816, contentDocumentVersionRef: contentVersion.versionRef,
    bindingDocumentVersionId: 814, bindingSectionVersionId: 818,
    bindingDocumentVersionRef: bindingVersion.versionRef, bindingSectionVersionRef: 'section:binding:778:1', sourceMode,
    originalPdf, bindingVersion, contentVersion,
  }
}

function runtimePrisma(runtimeTarget = target()) {
  return {
    knowledgeBase: { findMany: async () => [{ id: runtimeTarget.knowledgeBaseId, gradeId: 7, subjectId: 8, textbookId: 9 }] },
    course: { findMany: async () => [{
      id: runtimeTarget.courseId, defaultKnowledgeBaseId: runtimeTarget.knowledgeBaseId, gradeId: 7, subjectId: 8, textbookId: 9,
      chapters: [{ id: runtimeTarget.lessonId, title: '1-1 认识三角形', contentScopeBindings: [{
        id: 8, lessonId: runtimeTarget.lessonId, status: 'active',
        sectionVersion: { id: runtimeTarget.bindingSectionVersionId, sectionRef: runtimeTarget.bindingSectionVersionRef, sectionTitle: '认识三角形' },
        documentVersion: runtimeTarget.bindingVersion,
      }] }],
    }] },
    knowledgeDocument: { findMany: async () => [runtimeTarget.originalPdf] },
    knowledgeDocumentVersion: { findMany: async () => runtimeTarget.sourceMode === 'manifest' ? [runtimeTarget.contentVersion] : [] },
  }
}

async function containsFile(root: string): Promise<boolean> {
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (entry.isFile()) return true
    if (entry.isDirectory() && await containsFile(join(root, entry.name))) return true
  }
  return false
}

function immutable() {
  return {
    pdf: { sha256: CONTRACT.pdfSha256, storageObjectRef: `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`, sizeBytes: 11, createdByThisRun: false },
    manifest: { sha256: CONTRACT.manifestSha256, storageObjectRef: `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`, sizeBytes: 12, createdByThisRun: false },
  }
}

async function leaveInterruptedCandidateLock(candidateRoot: string, packageRef: string, codePrefix: string) {
  const lockScript = resolve(__dirname, '../../deploy/scripts/private-textbook-candidate-lock.cjs')
  const child = spawn(process.execPath, ['-e', `
    const { acquirePrivateTextbookCandidateLock } = require(process.env.PRIVATE_CANDIDATE_LOCK_SCRIPT)
    acquirePrivateTextbookCandidateLock(process.env.PRIVATE_CANDIDATE_LOCK_ROOT, process.env.PRIVATE_CANDIDATE_LOCK_PACKAGE_REF, process.env.PRIVATE_CANDIDATE_LOCK_PREFIX)
    process.stdout.write('locked\\n')
    setInterval(() => undefined, 1000)
  `], {
    cwd: candidateRoot,
    env: {
      ...process.env,
      PRIVATE_CANDIDATE_LOCK_SCRIPT: lockScript,
      PRIVATE_CANDIDATE_LOCK_ROOT: candidateRoot,
      PRIVATE_CANDIDATE_LOCK_PACKAGE_REF: packageRef,
      PRIVATE_CANDIDATE_LOCK_PREFIX: codePrefix,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    await new Promise<void>((resolveReady, rejectReady) => {
      const timeout = setTimeout(() => rejectReady(new Error('TEST_INTERRUPTED_CANDIDATE_LOCK_TIMEOUT')), 5000)
      child.once('error', error => { clearTimeout(timeout); rejectReady(error) })
      child.once('exit', code => { clearTimeout(timeout); rejectReady(new Error(`TEST_INTERRUPTED_CANDIDATE_LOCK_EXIT_${code}`)) })
      child.stdout?.on('data', (chunk: Buffer) => {
        if (chunk.toString('utf8').includes('locked')) { clearTimeout(timeout); resolveReady() }
      })
    })
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>(resolveExit => child.once('exit', () => resolveExit()))
      child.kill('SIGKILL')
      await exited
    }
  }
}

test('triangle package contract preserves five pending themes and rejects altered identities', () => {
  const value = candidate()
  assert.doesNotThrow(() => assertTriangleCandidateContract(value))
  value.teachingThemes[0].name = '错误主题'
  assert.throws(() => assertTriangleCandidateContract(value), /THEME_NAME_MISMATCH/)
  assert.throws(() => parseTriangleCandidate(Buffer.from('wrong candidate')), /CANDIDATE_HASH_MISMATCH/)
})

test('triangle receipt output failure cannot turn a durable import into an unarmed error', () => {
  const original = process.stdout.write
  ;(process.stdout as any).write = () => { throw new Error('broken report pipe') }
  try { assert.doesNotThrow(() => writeImportReceipt({ action: 'test' })) }
  finally { ;(process.stdout as any).write = original }
})

test('fixed ingress rejects a symlink or any path outside the exact three-file package', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-fixed-ingress-'))
  try {
    const outside = join(root, 'outside.json')
    await fs.writeFile(outside, '{}')
    await fs.symlink(outside, join(root, CONTRACT.files.candidate))
    await fs.writeFile(join(root, CONTRACT.files.pdf), '%PDF-1.7')
    await fs.writeFile(join(root, CONTRACT.files.manifest), '{}')
    await assert.rejects(readFixedIngress(root), /INGRESS_LAYOUT_INVALID/)
    await fs.unlink(join(root, CONTRACT.files.candidate))
    await fs.writeFile(join(root, CONTRACT.files.candidate), '{}')
    await fs.writeFile(join(root, 'extra.json'), '{}')
    await assert.rejects(readFixedIngress(root), /INGRESS_LAYOUT_INVALID/)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('triangle cleanup still disconnects when a fixed asset lock cannot be released', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-release-finally-'))
  try {
    const assetLocks = await acquireFixedIngressAssetLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_TRIANGLE')
    const broken = assetLocks.lockPaths[0]
    const healthy = assetLocks.lockPaths[1]
    await fs.unlink(`${broken}.owner.json`)
    let disconnects = 0
    await assert.rejects(
      releaseTriangleImportResources({ assetLocks, disconnect: async () => { disconnects += 1 } }),
      /GRADE7_MATH_TRIANGLE_ASSET_LOCK_UNRECOVERABLE/,
    )
    assert.equal(disconnects, 1)
    await assert.rejects(fs.lstat(healthy))
    await assert.rejects(fs.lstat(`${healthy}.owner.json`))
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('runtime rebinding accepts a split PDF / active binding / manifest-current source', () => {
  const runtimeTarget = target()
  const rebound = prepareTriangleCandidate(candidate(), runtimeTarget)
  assert.equal(rebound.source.pdfDocumentId, 397)
  assert.equal(rebound.source.contentDocumentVersionRef, 'document-version:515:1')
  assert.equal(rebound.source.bindingDocumentVersionRef, 'document-version:398:1')
  assert.equal(rebound.source.bindingSectionVersionRef, 'section:binding:778:1')
  assert.equal(rebound.source.sourceMode, undefined)
  assert.notEqual(runtimeTarget.pdfDocumentId, runtimeTarget.bindingVersion.document.id)
  assert.notEqual(runtimeTarget.bindingDocumentVersionRef, runtimeTarget.contentDocumentVersionRef)
  assert.equal(rebound.teachingThemes?.[0].name, '三角形的基本概念')
})

test('registered PDF mode alone requires one current-ready binding/content version', () => {
  const runtimeTarget = target('registered_pdf')
  const rebound = prepareTriangleCandidate(candidate(), runtimeTarget)
  assert.equal(rebound.source.sourceMode, 'registered_pdf')
  assert.equal(runtimeTarget.bindingDocumentVersionRef, runtimeTarget.contentDocumentVersionRef)
  assert.equal(runtimeTarget.bindingVersion, runtimeTarget.contentVersion)
})

test('target discovery uses the runtime course, active binding and current-ready source only', async () => {
  const runtimeTarget = target(), prisma = runtimePrisma(runtimeTarget)
  const found = await resolveTriangleRuntimeTarget(prisma)
  assert.equal(found.courseId, 62)
  assert.equal(found.lessonId, 690)
  assert.equal(found.pdfDocumentId, 397)
  assert.equal(found.contentDocumentVersionRef, 'document-version:515:1')
  assert.equal(found.bindingDocumentVersionRef, 'document-version:398:1')
  assert.equal(found.sourceMode, 'manifest')
  assert.equal((await resolveTriangleRuntimeTarget(runtimePrisma(target('registered_pdf')))).sourceMode, 'registered_pdf')
  await assert.rejects(resolveTriangleRuntimeTarget({ ...prisma, course: { findMany: async () => [] } }), /COURSE_AMBIGUOUS/)
  await assert.rejects(resolveTriangleRuntimeTarget({ ...prisma, knowledgeBase: { findMany: async () => [{ id: 1 }, { id: 2 }] } }), /KNOWLEDGE_BASE_AMBIGUOUS/)
  const wrongSource = target(); wrongSource.contentVersion.sourceFileHash = '0'.repeat(64)
  await assert.rejects(resolveTriangleRuntimeTarget(runtimePrisma(wrongSource)), /RUNTIME_SOURCE_INVALID/)
  const wrongReady = target(); wrongReady.contentVersion.document.currentReadyVersionId = 815
  await assert.rejects(resolveTriangleRuntimeTarget(runtimePrisma(wrongReady)), /RUNTIME_SOURCE_INVALID/)
  const twoBindings = runtimePrisma(target())
  const duplicateCourse = await twoBindings.course.findMany()
  duplicateCourse[0].chapters[0].contentScopeBindings.push({ ...duplicateCourse[0].chapters[0].contentScopeBindings[0], id: 9 })
  twoBindings.course.findMany = async () => duplicateCourse
  await assert.rejects(resolveTriangleRuntimeTarget(twoBindings), /ACTIVE_BINDING_INVALID/)
})

test('immutable ingress staging verifies bytes and clears its temporary staging files', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-ingress-'))
  const incoming = join(root, 'incoming'), staging = join(root, 'staging'), source = join(root, 'source'), inputs = join(root, 'inputs')
  try {
    await Promise.all([fs.mkdir(incoming), fs.mkdir(staging), fs.mkdir(source), fs.mkdir(inputs)])
    const pdf = Buffer.from('%PDF-1.7\ntriangle')
    const manifest = Buffer.from('{"source":"triangle"}')
    const pdfPath = join(inputs, 'source.pdf'), manifestPath = join(inputs, 'manifest.json')
    await Promise.all([fs.writeFile(pdfPath, pdf), fs.writeFile(manifestPath, manifest)])
    const storage = new LocalDocumentVersionSourceStorage({ incomingRoot: incoming, stagingRoot: staging, sourceRoot: source, maxBytes: 1024 })
    const staged = await stageTriangleCandidateAssets(storage, incoming, {
      pdf: { path: pdfPath, sizeBytes: pdf.length, sha256: digest(pdf) }, manifest: { path: manifestPath, sizeBytes: manifest.length, sha256: digest(manifest) },
    })
    assert.equal(staged.pdf.storageObjectRef, `sha256/${digest(pdf).slice(0, 2)}/${digest(pdf)}`)
    assert.equal(staged.manifest.storageObjectRef, `sha256/${digest(manifest).slice(0, 2)}/${digest(manifest)}`)
    assert.deepEqual(await fs.readFile(join(source, staged.pdf.storageObjectRef)), pdf)
    assert.equal(await containsFile(staging), false)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('candidate envelope writes atomically, fails closed for an existing sidecar without this receipt, and rolls back only its own receipt', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-envelope-'))
  const reports = join(root, 'reports')
  try {
    await fs.mkdir(reports)
    const rebound = prepareTriangleCandidate(candidate(), target())
    const initial = await applyTriangleCandidate({ sourceRoot: root, target: target(), candidate: rebound, immutable: immutable(), backupPath: join(reports, 'backup-1.json'), receiptPath: join(reports, 'receipt-1.json') })
    assert.equal(initial.candidateWrite, 'applied')
    assert.equal(initial.databaseWrites, 0)
    const path = join(root, 'teacher-structure-candidates', '62', '690.json')
    const bytes = await fs.readFile(path)
    assert.equal(JSON.parse(bytes.toString()).courseId, 62)
    assert.deepEqual((await fs.readdir(dirname(path))).filter(name => name.includes('.tmp-')), [])
    await assert.rejects(
      applyTriangleCandidate({ sourceRoot: root, target: target(), candidate: rebound, immutable: immutable(), backupPath: join(reports, 'backup-2.json'), receiptPath: join(reports, 'receipt-2.json') }),
      /EXISTING_CANDIDATE_RECEIPT_REQUIRED/,
    )
    await assert.rejects(fs.stat(join(reports, 'backup-2.json')))
    await assert.rejects(fs.stat(join(reports, 'receipt-2.json')))
    await assert.rejects(rollbackTriangleCandidate(root, join(reports, 'backup-1.json'), join(reports, 'receipt-missing.json')), /ROLLBACK_RECEIPT_INVALID/)
    const changed = JSON.parse(JSON.stringify(rebound)); changed.issues = ['new review note']
    await assert.rejects(applyTriangleCandidate({ sourceRoot: root, target: target(), candidate: changed, immutable: immutable(), backupPath: join(reports, 'backup-3.json'), receiptPath: join(reports, 'receipt-3.json') }), /EXISTING_CANDIDATE_RECEIPT_REQUIRED/)
    await fs.writeFile(path, 'unrelated')
    await assert.rejects(rollbackTriangleCandidate(root, join(reports, 'backup-1.json'), join(reports, 'receipt-1.json')), /ROLLBACK_CONFLICT/)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('receipt write failure leaves no visible sidecar or recovery record', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-receipt-failure-'))
  const reports = join(root, 'reports')
  const receiptPath = join(reports, 'receipt.json')
  const originalLink = (fs as any).link
  try {
    await fs.mkdir(reports)
    ;(fs as any).link = async (...args: any[]) => {
      if (String(args[0]).includes('receipt.json.tmp-')) throw new Error('RECEIPT_LINK_FAILURE')
      return originalLink(...args)
    }
    await assert.rejects(applyTriangleCandidate({
      sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()), immutable: immutable(),
      backupPath: join(reports, 'backup.json'), receiptPath,
    }), /RECEIPT_LINK_FAILURE/)
    await assert.rejects(fs.stat(join(root, 'teacher-structure-candidates', '62', '690.json')))
    assert.equal(await fs.stat(join(reports, 'backup.json')).then(() => true), true)
    await assert.rejects(fs.stat(receiptPath))
    await assert.rejects(fs.stat(join(root, 'teacher-structure-candidates', '62', `.${CONTRACT.packageRef}.rollback-state`)))
  } finally {
    ;(fs as any).link = originalLink
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('outer immutable compensation gate retains assets for a receipt-bound recovery', () => {
  assert.equal(canCleanupTriangleCandidateAssetsAfterFailure(false, new Error('GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED')), false)
  assert.equal(canCleanupTriangleCandidateAssetsAfterFailure(false, new Error('UNRELATED_FAILURE')), true)
  assert.equal(canCleanupTriangleCandidateAssetsAfterFailure(true, new Error('UNRELATED_FAILURE')), false)
})

fixedIngressTest('CJS reclaims receipt-created assets when arming the triangle recovery record fails', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-recovery-arm-failure-'))
  const reports = join(root, 'reports')
  const course = join(root, 'teacher-structure-candidates', '62')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const originalLink = (fs as any).link
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(course, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }), fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    ;(fs as any).link = async (...args: any[]) => {
      if (String(args[1]).endsWith('.rollback-state')) throw new Error('RECOVERY_CREATE_FAILURE')
      return originalLink(...args)
    }
    await assert.rejects(
      applyTriangleCandidate({
        sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
        immutable: { pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true }, manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      }),
      /GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED/,
    )
    ;(fs as any).link = originalLink
    await Promise.all([fs.stat(join(reports, 'backup.json')), fs.stat(join(reports, 'receipt.json')), fs.stat(join(root, pdfRef)), fs.stat(join(root, manifestRef))])
    await Promise.all([assert.rejects(fs.stat(join(course, '690.json'))), assert.rejects(fs.stat(recovery))])

    await fs.unlink(join(root, manifestRef))
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /GRADE7_MATH_TRIANGLE_RECOVERY_ASSET_CONFLICT/,
    )
    await Promise.all([fs.stat(join(root, pdfRef)), assert.rejects(fs.stat(recovery))])
    await fs.writeFile(join(root, manifestRef), manifest)

    const recovered = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(recovered.resumed, false)
    assert.equal(recovered.restored, false)
    assert.equal(recovered.unchanged, true)
    assert.equal(recovered.fileWrites, 2)
    await Promise.all([assert.rejects(fs.stat(join(root, pdfRef))), assert.rejects(fs.stat(join(root, manifestRef))), assert.rejects(fs.stat(recovery))])

    const retry = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(retry.resumed, false)
    assert.equal(retry.unchanged, true)
    assert.equal(retry.fileWrites, 0)
  } finally {
    ;(fs as any).link = originalLink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('receipt deletion failure retains both immutable assets for same-receipt recovery', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-receipt-delete-failure-'))
  const reports = join(root, 'reports')
  const course = join(root, 'teacher-structure-candidates', '62')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const originalLink = (fs as any).link
  const originalUnlink = (fs as any).unlink
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(course, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }), fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    ;(fs as any).link = async (...args: any[]) => {
      if (String(args[1]).endsWith('/690.json')) throw new Error('CANDIDATE_LINK_FAILURE')
      return originalLink(...args)
    }
    ;(fs as any).unlink = async (path: string, ...args: any[]) => {
      if (String(path).endsWith('/receipt.json')) throw new Error('RECEIPT_DELETE_FAILURE')
      return originalUnlink(path, ...args)
    }
    await assert.rejects(
      applyTriangleCandidate({
        sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
        immutable: { pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true }, manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      }),
      /GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED/,
    )
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await Promise.all([fs.stat(join(reports, 'backup.json')), fs.stat(join(reports, 'receipt.json')), fs.stat(join(root, pdfRef)), fs.stat(join(root, manifestRef))])
    await Promise.all([assert.rejects(fs.stat(join(course, '690.json'))), assert.rejects(fs.stat(recovery))])

    const recovered = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(recovered.resumed, false)
    assert.equal(recovered.restored, false)
    assert.equal(recovered.unchanged, true)
    assert.equal(recovered.fileWrites, 2)
    await Promise.all([assert.rejects(fs.stat(join(root, pdfRef))), assert.rejects(fs.stat(join(root, manifestRef))), assert.rejects(fs.stat(recovery))])

    const retry = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(retry.resumed, false)
    assert.equal(retry.unchanged, true)
    assert.equal(retry.fileWrites, 0)
  } finally {
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('CJS creates receipt-bound recovery when a receipt is linked before its recovery record', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-receipt-before-recovery-'))
  const reports = join(root, 'reports')
  const course = join(root, 'teacher-structure-candidates', '62')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const originalLink = (fs as any).link
  const originalUnlink = (fs as any).unlink
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(course, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }), fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    ;(fs as any).link = async (...args: any[]) => {
      if (!String(args[0]).includes('receipt.json.tmp-')) return originalLink(...args)
      await originalLink(...args)
      throw new Error('RECEIPT_LINK_UNKNOWN_OUTCOME')
    }
    ;(fs as any).unlink = async (path: string, ...args: any[]) => {
      if (String(path).endsWith('/receipt.json')) throw new Error('RECEIPT_CLEANUP_FAILURE')
      return originalUnlink(path, ...args)
    }
    await assert.rejects(
      applyTriangleCandidate({
        sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
        immutable: { pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true }, manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      }),
      /GRADE7_MATH_TRIANGLE_APPLY_ROLLBACK_FAILED/,
    )
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await Promise.all([fs.stat(join(reports, 'backup.json')), fs.stat(join(reports, 'receipt.json'))])
    await Promise.all([assert.rejects(fs.stat(join(course, '690.json'))), assert.rejects(fs.stat(recovery))])
    const receiptPath = join(reports, 'receipt.json')
    const receiptBytes = await fs.readFile(receiptPath)
    const alreadyApplied = JSON.parse(receiptBytes.toString())
    alreadyApplied.candidateWrite = 'already_applied'
    await fs.writeFile(receiptPath, JSON.stringify(alreadyApplied))
    const ignored = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath })
    assert.equal(ignored.unchanged, true)
    assert.equal(ignored.fileWrites, 0)
    await Promise.all([fs.stat(join(root, pdfRef)), fs.stat(join(root, manifestRef)), assert.rejects(fs.stat(recovery))])
    await fs.writeFile(receiptPath, receiptBytes)
    await Promise.all([fs.unlink(join(root, pdfRef)), fs.unlink(join(root, manifestRef))])
    const completed = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath })
    assert.equal(completed.unchanged, true)
    assert.equal(completed.fileWrites, 0)
    await assert.rejects(fs.stat(recovery))
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    await fs.unlink(join(root, manifestRef))
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath }),
      /RECOVERY_ASSET_CONFLICT/,
    )
    await Promise.all([fs.stat(join(root, pdfRef)), assert.rejects(fs.stat(recovery))])
    await fs.writeFile(join(root, manifestRef), manifest)
    const resumed = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(resumed.resumed, false)
    assert.equal(resumed.restored, false)
    assert.equal(resumed.unchanged, true)
    assert.equal(resumed.fileWrites, 2)
    await Promise.all([assert.rejects(fs.stat(join(root, pdfRef))), assert.rejects(fs.stat(join(root, manifestRef))), assert.rejects(fs.stat(recovery))])
  } finally {
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('CJS rollback resumes a write-ahead receipt if a crash happens after recovery is armed but before the sidecar is visible', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-pre-sidecar-recovery-'))
  const reports = join(root, 'reports')
  const course = join(root, 'teacher-structure-candidates', '62')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const originalLink = (fs as any).link
  const originalUnlink = (fs as any).unlink
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(course, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }), fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    ;(fs as any).link = async (...args: any[]) => {
      if (String(args[0]).includes('690.json.tmp-')) throw new Error('CANDIDATE_LINK_FAILURE_BEFORE_VISIBILITY')
      return originalLink(...args)
    }
    ;(fs as any).unlink = async (path: string, ...args: any[]) => {
      if (String(path).endsWith(`.${CONTRACT.packageRef}.rollback-state`)) throw new Error('RECOVERY_CLEANUP_FAILURE')
      return originalUnlink(path, ...args)
    }
    await assert.rejects(
      applyTriangleCandidate({
        sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
        immutable: { pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true }, manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      }),
      /APPLY_ROLLBACK_FAILED/,
    )
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await assert.rejects(fs.stat(join(course, '690.json')))
    const state = JSON.parse(await fs.readFile(recovery, 'utf8'))
    assert.equal(state.phase, 'candidate_absent')
    await Promise.all([fs.stat(join(reports, 'backup.json')), fs.stat(join(reports, 'receipt.json'))])
    await fs.writeFile(recovery, JSON.stringify({ ...state, removedAssetRefs: [pdfRef] }))
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /RECOVERY_INVALID/,
    )
    await fs.writeFile(recovery, JSON.stringify(state))
    const resumed = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(resumed.resumed, true)
    assert.equal(resumed.restored, false)
    assert.equal(resumed.unchanged, true)
    await Promise.all([assert.rejects(fs.stat(join(root, pdfRef))), assert.rejects(fs.stat(join(root, manifestRef))), assert.rejects(fs.stat(recovery))])
  } finally {
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('CJS rollback resumes the same write-ahead receipt after the sidecar becomes visible before the importer observes failure', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-post-sidecar-recovery-'))
  const reports = join(root, 'reports')
  const course = join(root, 'teacher-structure-candidates', '62')
  const candidatePath = join(course, '690.json')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const originalLink = (fs as any).link
  const originalUnlink = (fs as any).unlink
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(course, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }), fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    ;(fs as any).link = async (...args: any[]) => {
      if (!String(args[0]).includes('690.json.tmp-')) return originalLink(...args)
      await originalLink(...args)
      throw new Error('CANDIDATE_LINK_UNKNOWN_OUTCOME')
    }
    ;(fs as any).unlink = async (path: string, ...args: any[]) => {
      if (String(path).endsWith('/690.json')) throw new Error('SIDECAR_RESTORE_FAILURE')
      return originalUnlink(path, ...args)
    }
    await assert.rejects(
      applyTriangleCandidate({
        sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
        immutable: { pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true }, manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      }),
      /APPLY_ROLLBACK_FAILED/,
    )
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await Promise.all([fs.stat(candidatePath), fs.stat(join(reports, 'backup.json')), fs.stat(join(reports, 'receipt.json'))])
    assert.equal(JSON.parse(await fs.readFile(recovery, 'utf8')).phase, 'candidate_absent')
    const resumed = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(resumed.resumed, true)
    assert.equal(resumed.restored, true)
    await Promise.all([assert.rejects(fs.stat(candidatePath)), assert.rejects(fs.stat(join(root, pdfRef))), assert.rejects(fs.stat(join(root, manifestRef))), assert.rejects(fs.stat(recovery))])
  } finally {
    ;(fs as any).link = originalLink
    ;(fs as any).unlink = originalUnlink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('fresh envelope rollback removes only the candidate written by its backup', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-rollback-'))
  const reports = join(root, 'reports')
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
    const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
    await Promise.all([
      fs.mkdir(reports),
      fs.mkdir(join(root, 'teacher-structure-candidates')),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    await leaveInterruptedCandidateLock(join(root, 'teacher-structure-candidates'), CONTRACT.packageRef, 'GRADE7_MATH_TRIANGLE')
    const receipt = await applyTriangleCandidate({
      sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
      immutable: {
        pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true },
        manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true },
      },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })
    assert.equal(receipt.databaseWrites, 0)
    const malformed = JSON.parse(await fs.readFile(join(reports, 'backup.json'), 'utf8'))
    malformed.previousEnvelopeHash = '0'.repeat(64)
    await fs.writeFile(join(reports, 'backup-malformed.json'), JSON.stringify(malformed))
    await assert.rejects(rollbackTriangleCandidate(root, join(reports, 'backup-malformed.json'), join(reports, 'receipt.json')), /BACKUP_INVALID/)
    await leaveInterruptedCandidateLock(join(root, 'teacher-structure-candidates'), CONTRACT.packageRef, 'GRADE7_MATH_TRIANGLE')
    const result = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(result.restored, true)
    await assert.rejects(fs.stat(join(root, 'teacher-structure-candidates', '62', '690.json')))
    await assert.rejects(fs.stat(join(root, pdfRef)))
    await assert.rejects(fs.stat(join(root, manifestRef)))
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('release rollback restores only the exact applied sidecar and refuses divergent or symlink input', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-release-rollback-'))
  const reports = join(root, 'reports'), candidateDirectory = join(root, 'teacher-structure-candidates', '62')
  const candidatePath = join(candidateDirectory, '690.json')
  try {
    const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
    const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
    const [pdfStat, manifestStat] = await Promise.all([
      fs.stat(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.stat(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(candidateDirectory, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([
      fs.link(join(triangleIngressRoot, CONTRACT.files.pdf), join(root, pdfRef)),
      fs.link(join(triangleIngressRoot, CONTRACT.files.manifest), join(root, manifestRef)),
    ])
    const previous = Buffer.from('{"previous":true}')
    const applied = Buffer.from('{"applied":true}')
    await fs.writeFile(candidatePath, applied)
    const backup = {
      schemaVersion: 1, packageRef: CONTRACT.packageRef, courseId: 62, lessonId: 690, candidateRelativePath: '62/690.json',
      previousEnvelopeBase64: previous.toString('base64'), previousEnvelopeHash: digest(previous), appliedEnvelopeHash: digest(applied),
    }
    const backupPath = join(reports, 'backup.json'), receiptPath = join(reports, 'receipt.json')
    await fs.writeFile(backupPath, JSON.stringify(backup))
    await fs.writeFile(receiptPath, JSON.stringify({
      action: 'grade7_math_triangle_review_candidate_import', packageRef: CONTRACT.packageRef, applied: true, candidateWrite: 'applied', databaseWrites: 0,
      target: { courseId: 62, lessonId: 690, contentDocumentVersionRef: 'document-version:515:1', bindingDocumentVersionRef: 'document-version:398:1', bindingSectionVersionRef: 'section:binding:778:1' },
      source: {
        pdf: { sha256: CONTRACT.pdfSha256, storageObjectRef: pdfRef, sizeBytes: pdfStat.size, createdByThisRun: true },
        manifest: { sha256: CONTRACT.manifestSha256, storageObjectRef: manifestRef, sizeBytes: manifestStat.size, createdByThisRun: true },
      },
      backup: { appliedEnvelopeHash: backup.appliedEnvelopeHash, previousEnvelopeHash: backup.previousEnvelopeHash },
    }))
    const restored = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath, receiptPath })
    assert.deepEqual(restored, {
      action: 'grade7_math_triangle_review_candidate_rollback', restored: true, unchanged: false, resumed: false, databaseWrites: 0, fileWrites: 3,
      removedAssets: [manifestRef, pdfRef], retainedSharedAssets: [],
    })
    assert.deepEqual(await fs.readFile(candidatePath), previous)
    await assert.rejects(fs.stat(join(root, pdfRef)))
    await assert.rejects(fs.stat(join(root, manifestRef)))
    assert.equal(rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath, receiptPath }).unchanged, true)
    await fs.writeFile(candidatePath, 'changed by another writer')
    assert.throws(() => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath, receiptPath }), /ROLLBACK_CONFLICT/)
    const symlink = join(reports, 'backup-link.json')
    await fs.symlink(backupPath, symlink)
    assert.throws(() => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: symlink, receiptPath }), /ROLLBACK_BACKUP_INVALID/)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('triangle rollback treats a completed shared-PDF and removed-manifest cleanup as idempotent', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-shared-pdf-completed-rollback-'))
  const reports = join(root, 'reports')
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const course = join(root, 'teacher-structure-candidates', '62')
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
      fs.mkdir(join(root, 'teacher-structure-candidates', '777'), { recursive: true }),
    ])
    await Promise.all([
      fs.writeFile(join(root, pdfRef), pdf),
      fs.writeFile(join(root, manifestRef), manifest),
      fs.writeFile(join(root, 'teacher-structure-candidates', '777', '690.json'), JSON.stringify({ payload: { source: { pdfHash: CONTRACT.pdfSha256, manifestHash: 'a'.repeat(64) } } })),
    ])
    await applyTriangleCandidate({
      sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
      immutable: {
        pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true },
        manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true },
      },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })

    const result = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.deepEqual(result.removedAssets, [manifestRef])
    assert.deepEqual(result.retainedSharedAssets, [pdfRef])
    await Promise.all([
      fs.stat(join(root, pdfRef)),
      assert.rejects(fs.stat(join(root, manifestRef))),
      assert.rejects(fs.stat(join(course, '690.json'))),
      assert.rejects(fs.stat(join(course, `.${CONTRACT.packageRef}.rollback-state`))),
    ])

    const retry = rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(retry.fileWrites, 0)
    assert.deepEqual(retry.removedAssets, [])
    assert.deepEqual(retry.retainedSharedAssets, [])
    await fs.stat(join(root, pdfRef))
    await assert.rejects(fs.stat(join(root, manifestRef)))

    await fs.writeFile(join(root, pdfRef), 'corrupted shared PDF')
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /GRADE7_MATH_TRIANGLE_ROLLBACK_IMMUTABLE_(?:INVALID|HASH_MISMATCH)/,
    )
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('release rollback resumes immutable cleanup after its sidecar has already been restored', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-release-resume-'))
  const reports = join(root, 'reports'), candidateDirectory = join(root, 'teacher-structure-candidates', '62')
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const recovery = join(candidateDirectory, `.${CONTRACT.packageRef}.rollback-state`)
  const originalUnlink = (nativeFs as any).unlinkSync
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports), fs.mkdir(candidateDirectory, { recursive: true }),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(join(root, manifestRef), manifest)])
    await applyTriangleCandidate({
      sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
      immutable: {
        pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true },
        manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true },
      },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })
    let injected = false
    ;(nativeFs as any).unlinkSync = (path: string, ...args: any[]) => {
      if (!injected && String(path).endsWith(CONTRACT.manifestSha256)) {
        injected = true
        throw new Error('INJECTED_ASSET_CLEANUP_FAILURE')
      }
      return originalUnlink(path, ...args)
    }
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /INJECTED_ASSET_CLEANUP_FAILURE/,
    )
    ;(nativeFs as any).unlinkSync = originalUnlink
    const state = JSON.parse(await fs.readFile(recovery, 'utf8'))
    assert.equal(state.action, 'grade7_math_triangle_review_candidate_rollback_recovery')
    assert.equal(state.phase, 'candidate_restored')
    assert.deepEqual(state.removingAssetRefs, [manifestRef])
    const resumed = await rollbackTriangleCandidate(root, join(reports, 'backup.json'), join(reports, 'receipt.json')) as { resumed: boolean }
    assert.equal(resumed.resumed, true)
    await assert.rejects(fs.stat(join(candidateDirectory, '690.json')))
    await assert.rejects(fs.stat(join(root, pdfRef)))
    await assert.rejects(fs.stat(join(root, manifestRef)))
    await assert.rejects(fs.stat(recovery))
  } finally {
    ;(nativeFs as any).unlinkSync = originalUnlink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('triangle rollback resumes the same receipt when a pending asset becomes shared during interrupted cleanup', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'triangle-shared-asset-recovery-'))
  const reports = join(root, 'reports'), candidateDirectory = join(root, 'teacher-structure-candidates', '62')
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const recovery = join(candidateDirectory, `.${CONTRACT.packageRef}.rollback-state`)
  const manifestPath = join(root, manifestRef)
  const originalUnlink = (nativeFs as any).unlinkSync
  const originalRename = (nativeFs as any).renameSync
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(triangleIngressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(manifestPath), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), pdf), fs.writeFile(manifestPath, manifest)])
    await applyTriangleCandidate({
      sourceRoot: root, target: target(), candidate: prepareTriangleCandidate(candidate(), target()),
      immutable: {
        pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true },
        manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true },
      },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })

    ;(nativeFs as any).unlinkSync = (path: string, ...args: any[]) => {
      if (String(path).endsWith(CONTRACT.manifestSha256)) throw new Error('INJECTED_MANIFEST_DELETE_FAILURE')
      return originalUnlink(path, ...args)
    }
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /INJECTED_MANIFEST_DELETE_FAILURE/,
    )
    ;(nativeFs as any).unlinkSync = originalUnlink
    const pending = JSON.parse(await fs.readFile(recovery, 'utf8'))
    assert.deepEqual(pending.removingAssetRefs, [manifestRef])
    assert.deepEqual(pending.retainedSharedAssetRefs, [])

    await fs.mkdir(join(root, 'teacher-structure-candidates', '777'), { recursive: true })
    await fs.writeFile(join(root, 'teacher-structure-candidates', '777', '690.json'), JSON.stringify({
      payload: { source: { pdfHash: CONTRACT.pdfSha256, manifestHash: CONTRACT.manifestSha256 } },
    }))
    let recoveryWrites = 0
    ;(nativeFs as any).renameSync = (from: string, to: string, ...args: any[]) => {
      if (String(to).endsWith(`.${CONTRACT.packageRef}.rollback-state`) && ++recoveryWrites === 2) throw new Error('INJECTED_RECOVERY_WRITE_FAILURE')
      return originalRename(from, to, ...args)
    }
    assert.throws(
      () => rollbackPrivateTriangleCandidate({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /INJECTED_RECOVERY_WRITE_FAILURE/,
    )
    ;(nativeFs as any).renameSync = originalRename
    const shared = JSON.parse(await fs.readFile(recovery, 'utf8'))
    assert.deepEqual(shared.removingAssetRefs, [])
    assert.deepEqual(shared.retainedSharedAssetRefs, [manifestRef])

    const resumed = await rollbackTriangleCandidate(root, join(reports, 'backup.json'), join(reports, 'receipt.json')) as { resumed: boolean; removedAssets: string[]; retainedSharedAssets: string[] }
    assert.equal(resumed.resumed, true)
    assert.deepEqual(resumed.removedAssets, [])
    assert.deepEqual(resumed.retainedSharedAssets.sort(), [manifestRef, pdfRef].sort())
    await Promise.all([fs.stat(join(root, pdfRef)), fs.stat(manifestPath)])
    await assert.rejects(fs.stat(recovery))
  } finally {
    ;(nativeFs as any).unlinkSync = originalUnlink
    ;(nativeFs as any).renameSync = originalRename
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('domestic release calls only the fixed three-file triangle ingress and preserves its receipt', async () => {
  const release = await fs.readFile(resolve(__dirname, '../../deploy/scripts/deploy-domestic.sh'), 'utf8')
  const start = release.indexOf('# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_BEGIN')
  const end = release.indexOf('# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_END')
  assert.ok(start >= 0 && end > start, '缺少七上数学 1-1 的固定发布闸门')
  const gate = release.slice(start, end)
  assert.match(gate, /20261006-grade7-upper-math-1-1-triangle-review-candidate-v1/)
  assert.match(gate, /candidate\.json', 'manifest\.json', 'source\.pdf/)
  assert.match(gate, /actual\.length !== names\.length/)
  assert.match(gate, /!stat\.isFile\(\) \|\| stat\.isSymbolicLink\(\)/)
  assert.match(gate, /-e "\$grade7_math_triangle_candidate_marker" \|\| -L "\$grade7_math_triangle_candidate_marker"/)
  assert.match(gate, /grade7_math_triangle_validate_receipt "\$grade7_math_triangle_candidate_marker"/)
  assert.match(gate, /import-grade7-math-triangle-review-candidate\.ts --apply/)
  assert.match(gate, /--backup "\$grade7_math_triangle_candidate_backup"/)
  assert.match(gate, /--receipt "\$grade7_math_triangle_candidate_receipt"/)
  assert.match(gate, /install -m 600 "\$grade7_math_triangle_candidate_receipt" "\$grade7_math_triangle_candidate_marker"/)
  assert.match(gate, /contentDocumentVersionRef/)
  assert.match(gate, /bindingDocumentVersionRef/)
  assert.match(gate, /bindingSectionVersionRef/)
  assert.match(gate, /grade7_math_triangle_candidate_compensation_armed=1/)
  const markerMayExist = gate.indexOf('grade7_math_triangle_candidate_marker_may_exist=1')
  const markerInstall = gate.indexOf('install -m 600 "$grade7_math_triangle_candidate_receipt" "$grade7_math_triangle_candidate_marker"')
  assert.ok(markerMayExist >= 0 && markerMayExist < markerInstall, 'marker 复制前必须纳入 ERR 补偿')
  assert.match(gate, /grade7_math_triangle_validate_existing_private_candidate/)
  assert.match(gate, /const configured = loaded\.parsed\?\.DOCUMENT_VERSION_SOURCE_ROOT/)
  assert.match(gate, /DOCUMENT_VERSION_SOURCE_ROOT="\$grade7_math_triangle_candidate_source_root" npx ts-node/)
  assert.doesNotMatch(release, /grade7_math_triangle_candidate_source_root="\$DEPLOY_PATH\/private-learning-assets\/document-version-source"/)
  assert.match(gate, /themes !== 5 \|\| value\.structure\?\.knowledgePoints !== 18 \|\| value\.structure\?\.questions !== 34/)
  assert.doesNotMatch(gate, /--source|--manifest|\bscp\b|\bssh\b/)
  assert.match(release, /rollback_grade7_math_triangle_candidate\(\)/)
  assert.match(release, /grade7_math_triangle_candidate_compensation_armed=0/)
  assert.match(release, /if \(\( grade7_math_triangle_candidate_compensation_armed != 1 \)\); then/)
  assert.match(release, /! -f "\$grade7_math_triangle_candidate_backup" \|\| -L "\$grade7_math_triangle_candidate_backup" \|\| ! -f "\$grade7_math_triangle_candidate_receipt" \|\| -L "\$grade7_math_triangle_candidate_receipt"/)
  assert.match(release, /node "\$release_dir\/deploy\/scripts\/grade7-math-triangle-review-rollback\.cjs"/)
  assert.match(release, /--backup "\$grade7_math_triangle_candidate_backup"/)
  assert.match(release, /--receipt "\$grade7_math_triangle_candidate_receipt"/)
  assert.match(release, /if \(\( grade7_math_triangle_candidate_marker_may_exist == 1 \)\); then\n      if ! rm -f -- "\$grade7_math_triangle_candidate_marker"/)
  assert.ok(gate.indexOf('grade7_math_triangle_candidate_compensation_armed=1') < gate.indexOf('import-grade7-math-triangle-review-candidate.ts --apply'), 'ERR compensation must be armed before the importer can make a receipt or sidecar durable')
  assert.ok(release.indexOf('rollback_grade7_math_triangle_candidate\n  if [[ -f "$rag_maintenance_marker"') >= 0, 'RAG maintenance exit must compensate the current private candidate first')
})
