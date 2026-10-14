import * as assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { hostname, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { readPrivateStructureCandidate } from '../src/courses-admin/textbook-structure-candidate-storage'
import {
  GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME,
  GRADE7_MATH_RECAPS_REVIEW_CONTRACT as CONTRACT,
  parseRecapsCandidate,
} from '../scripts/grade7-math-recaps-review-candidate-contract'
import {
  applyRecapCandidates,
  cleanupRecapCandidateAssets,
  prepareRecapCandidates,
  readFixedIngress,
  releaseRecapImportResources,
  rollbackRecapCandidates,
  resolveRecapRuntimeTarget,
  stageRecapCandidateAssets,
  writeImportReceipt,
} from '../scripts/import-grade7-math-recaps-review-candidate'
import { GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT as TRIANGLE_CONTRACT } from '../scripts/grade7-math-triangle-review-candidate-contract'
import {
  prepareTriangleCandidate,
  readFixedIngress as readTriangleFixedIngress,
} from '../scripts/import-grade7-math-triangle-review-candidate'
import { acquireFixedIngressAssetLocks, releaseFixedIngressAssetLocks } from '../scripts/fixed-ingress-immutable-asset-lock'
import { acquirePrivateTextbookCandidateLock, releasePrivateTextbookCandidateLock } from '../scripts/private-textbook-candidate-lock'

const nativeFs = require('node:fs') as typeof import('node:fs')

const { rollbackPrivateRecapCandidates, validatePrivateRecapCandidates } = require('../../deploy/scripts/grade7-math-recaps-review-rollback.cjs') as {
  rollbackPrivateRecapCandidates(input: { sourceRoot: string; backupPath: string; receiptPath: string }): { removedCommit: boolean; restored: string[]; removedAssets: string[]; retainedSharedAssets: string[]; resumed: boolean; databaseWrites: number; fileWrites: number }
  validatePrivateRecapCandidates(input: { sourceRoot: string; receiptPath: string }): { sections: string[]; databaseWrites: number }
}
const {
  acquireFixedIngressAssetLocks: acquireFixedIngressAssetLocksCjs,
  releaseFixedIngressAssetLocks: releaseFixedIngressAssetLocksCjs,
  privateCandidateAssetReferences,
} = require('../../deploy/scripts/fixed-ingress-immutable-asset-lock.cjs') as {
  acquireFixedIngressAssetLocks(sourceRoot: string, hashes: string[], codePrefix: string): { lockPaths: string[] }
  releaseFixedIngressAssetLocks(locks: { lockPaths: string[] }): void
  privateCandidateAssetReferences(sourceRoot: string, hashes: string[], codePrefix: string): Set<string>
}

const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const ingressRoot = '/private/tmp/xiangyang-grade7-upper-math-recaps-review-ingress'
const triangleIngressRoot = '/private/tmp/xiangyang-grade7-upper-math-1-1-triangle-review-ingress'
// These cases prove a fixed, private release ingress. The original files are
// deliberately outside Git, so ordinary code CI must not infer their presence.
const fixedIngressTest = process.env.TEXTBOOK_FIXED_INGRESS_ACCEPTANCE === '1' ? test : test.skip

function target(sourceMode: 'manifest' | 'registered_pdf' = 'manifest'): any {
  // Production's identities intentionally differ in manifest mode: original
  // PDF 397, active anchor binding 398, OCR content 515.
  const originalPdf = { id: 397, knowledgeBaseId: 51, fileType: 'pdf', fileHash: CONTRACT.pdfSha256, currentReadyVersionId: 790 }
  if (sourceMode === 'registered_pdf') {
    const version = {
      id: 814, versionRef: 'document-version:397:1', status: 'ready', sourceFileHash: CONTRACT.pdfSha256, sourceFileType: 'pdf',
      document: { ...originalPdf, currentReadyVersionId: 814 },
    }
    return {
      courseId: 62, knowledgeBaseId: 51, anchorLessonId: 690, pdfDocumentId: 397,
      contentDocumentVersionId: 814, contentDocumentVersionRef: version.versionRef,
      bindingDocumentVersionId: 814, bindingSectionVersionId: 818,
      bindingDocumentVersionRef: version.versionRef, bindingSectionVersionRef: 'section:binding:778:1', sourceMode,
      originalPdf: version.document, bindingVersion: version, contentVersion: version,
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
    courseId: 62, knowledgeBaseId: 51, anchorLessonId: 690, pdfDocumentId: 397,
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
      chapters: [{ id: runtimeTarget.anchorLessonId, title: '1-1 认识三角形', contentScopeBindings: [{
        id: 8, lessonId: runtimeTarget.anchorLessonId, status: 'active',
        sectionVersion: { id: runtimeTarget.bindingSectionVersionId, sectionRef: runtimeTarget.bindingSectionVersionRef, sectionTitle: '认识三角形' },
        documentVersion: runtimeTarget.bindingVersion,
      }] }],
    }] },
    knowledgeDocument: { findMany: async () => [runtimeTarget.originalPdf] },
    knowledgeDocumentVersion: { findMany: async () => runtimeTarget.sourceMode === 'manifest' ? [runtimeTarget.contentVersion] : [] },
  }
}

async function recaps() {
  return parseRecapsCandidate(await fs.readFile(join(ingressRoot, CONTRACT.files.recaps)))
}

function immutable() {
  return {
    pdf: { sha256: CONTRACT.pdfSha256, storageObjectRef: `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`, sizeBytes: 156873941, createdByThisRun: false },
    manifest: { sha256: CONTRACT.manifestSha256, storageObjectRef: `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`, sizeBytes: 293724, createdByThisRun: false },
  }
}

function sharedPdfOtherCandidateTarget(): any {
  const originalPdf = { id: 397, knowledgeBaseId: 51, fileType: 'pdf', fileHash: TRIANGLE_CONTRACT.pdfSha256, currentReadyVersionId: 790 }
  const bindingVersion = {
    id: 915, versionRef: 'document-version:399:1', status: 'ready', sourceFileHash: 'c'.repeat(64), sourceFileType: 'json',
    document: { id: 399, knowledgeBaseId: 51, fileType: 'json', fileHash: 'c'.repeat(64), currentReadyVersionId: 915 },
  }
  const contentVersion = {
    id: 916, versionRef: 'document-version:516:1', status: 'ready', sourceFileHash: TRIANGLE_CONTRACT.manifestSha256, sourceFileType: 'json',
    document: { id: 516, knowledgeBaseId: 51, fileType: 'json', fileHash: TRIANGLE_CONTRACT.manifestSha256, currentReadyVersionId: 916 },
  }
  return {
    courseId: 777, knowledgeBaseId: 51, lessonId: 691, pdfDocumentId: 397,
    contentDocumentVersionId: 916, contentDocumentVersionRef: contentVersion.versionRef,
    bindingDocumentVersionId: 915, bindingSectionVersionId: 918,
    bindingDocumentVersionRef: bindingVersion.versionRef, bindingSectionVersionRef: 'section:binding:779:1', sourceMode: 'manifest',
    originalPdf, bindingVersion, contentVersion,
  }
}

async function assertMarkerCopyFailureCompensates(release: string, input: { gateStart: string; gateEnd: string; rollback: string; prefix: string }) {
  const start = release.indexOf(input.gateStart)
  const end = release.indexOf(input.gateEnd)
  assert.ok(start >= 0 && end > start, `缺少 ${input.prefix} 发布闸门`)
  const gate = release.slice(start, end)
  const receipt = `${input.prefix}_receipt`
  const marker = `${input.prefix}_marker`
  const install = `install -m 600 "$${receipt}" "$${marker}"`
  const installAt = gate.indexOf(install)
  const mayExist = `${input.prefix}_marker_may_exist=1`
  const mayExistAt = gate.lastIndexOf(mayExist, installAt)
  assert.ok(mayExistAt >= 0 && mayExistAt < installAt, `${input.prefix} marker 复制前必须纳入 ERR 补偿`)
  const markerWindowEnd = gate.indexOf('\n  echo ', installAt)
  assert.ok(markerWindowEnd > installAt, `缺少 ${input.prefix} marker 成功记录`)
  const markerWindow = gate.slice(mayExistAt, markerWindowEnd)
  const rollbackStart = release.indexOf(`${input.rollback}() {`)
  const rollbackEnd = release.indexOf('\n}\n\n', rollbackStart)
  assert.ok(rollbackStart >= 0 && rollbackEnd > rollbackStart, `缺少 ${input.prefix} ERR 补偿函数`)
  const rollback = release.slice(rollbackStart, rollbackEnd + 2)
  const root = await fs.mkdtemp(join(tmpdir(), `${input.prefix}-marker-copy-failure-`))
  const backup = join(root, 'backup.json')
  const receiptPath = join(root, 'receipt.json')
  const markerPath = join(root, 'marker.json')
  try {
    await Promise.all([fs.writeFile(backup, '{}'), fs.writeFile(receiptPath, '{}')])
    const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'BASH_ENV' && key !== 'ENV' && !key.startsWith('BASH_FUNC_')))
    const result = spawnSync('bash', ['-c', `set -u
${rollback}
node() { return 0; }
install() { command cp "$3" "$4"; return 71; }
backup_dir="$TEST_DEPLOY_ROOT"
release_dir="$TEST_DEPLOY_ROOT"
${input.prefix}_compensation_armed=1
${input.prefix}_marker_may_exist=0
${input.prefix}_backup="$TEST_DEPLOY_BACKUP"
${input.prefix}_receipt="$TEST_DEPLOY_RECEIPT"
${input.prefix}_marker="$TEST_DEPLOY_MARKER"
${input.prefix}_source_root="$TEST_DEPLOY_ROOT"
set +e
${markerWindow}
install_status=$?
set -e
[[ "$install_status" -eq 71 ]]
${input.rollback}
[[ ! -e "$${marker}" && ! -L "$${marker}" ]]
`], {
      encoding: 'utf8', timeout: 5000,
      env: { ...environment, TEST_DEPLOY_ROOT: root, TEST_DEPLOY_BACKUP: backup, TEST_DEPLOY_RECEIPT: receiptPath, TEST_DEPLOY_MARKER: markerPath },
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    await assert.rejects(fs.lstat(markerPath))
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
}

async function assertMissingFixedIngressFailsClosed(release: string, input: {
  gateStart: string
  gateEnd: string
  rootVariable: string
  markerVariable: string
  expectedError: RegExp
}) {
  const start = release.indexOf(input.gateStart)
  const end = release.indexOf(input.gateEnd)
  assert.ok(start >= 0 && end > start, `缺少 ${input.rootVariable} 发布闸门`)
  const gate = release.slice(start, end)
  const rootAssignment = gate.split('\n').find(line => line.startsWith(`${input.rootVariable}=`))
  const markerAssignment = gate.split('\n').find(line => line.startsWith(`${input.markerVariable}=`))
  assert.ok(rootAssignment, `缺少 ${input.rootVariable} 固定 ingress 定义`)
  assert.ok(markerAssignment, `缺少 ${input.markerVariable} 回执定义`)

  // Execute the exact release gate while replacing only its fixed production
  // paths with isolated, absent paths. This verifies the release path itself,
  // rather than merely matching an else branch in the source text.
  const missingGate = gate
    .replace(rootAssignment, `${input.rootVariable}="$TEST_INGRESS_ROOT"`)
    .replace(markerAssignment, `${input.markerVariable}="$TEST_MARKER_PATH"`)
  const root = await fs.mkdtemp(join(tmpdir(), `${input.rootVariable}-missing-ingress-`))
  const sourceRoot = join(root, 'document-version-source')
  const releaseRoot = join(root, 'release')
  const backendRoot = join(root, 'backend')
  const backupRoot = join(root, 'backup')
  const ingressRoot = join(root, 'missing-ingress')
  const markerPath = join(root, 'missing-marker.json')
  try {
    await Promise.all([
      fs.mkdir(sourceRoot, { recursive: true }),
      fs.mkdir(join(releaseRoot, 'backend'), { recursive: true }),
      fs.mkdir(backendRoot, { recursive: true }),
      fs.mkdir(backupRoot, { recursive: true }),
    ])
    const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'BASH_ENV' && key !== 'ENV' && !key.startsWith('BASH_FUNC_')))
    const result = spawnSync('bash', ['-c', `set -Eeuo pipefail
node() { printf '%s' "$TEST_SOURCE_ROOT"; }
release_dir="$TEST_RELEASE_ROOT"
backend_dir="$TEST_BACKEND_ROOT"
backup_dir="$TEST_BACKUP_ROOT"
${missingGate}
echo "RELEASE_GATE_UNEXPECTEDLY_CONTINUED"
`], {
      encoding: 'utf8', timeout: 5000,
      env: {
        ...environment,
        TEST_SOURCE_ROOT: sourceRoot,
        TEST_RELEASE_ROOT: releaseRoot,
        TEST_BACKEND_ROOT: backendRoot,
        TEST_BACKUP_ROOT: backupRoot,
        TEST_INGRESS_ROOT: ingressRoot,
        TEST_MARKER_PATH: markerPath,
      },
    })
    const output = `${result.stdout || ''}${result.stderr || ''}`
    assert.equal(result.status, 1, output)
    assert.match(output, input.expectedError)
    assert.doesNotMatch(output, /RELEASE_GATE_UNEXPECTEDLY_CONTINUED/)
    await assert.rejects(fs.lstat(markerPath))
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
}

async function leaveInterruptedFixedIngressLocks(root: string, hashes: string[]) {
  const lockScript = resolve(__dirname, '../../deploy/scripts/fixed-ingress-immutable-asset-lock.cjs')
  const child = spawn(process.execPath, ['-e', `
    const { acquireFixedIngressAssetLocks } = require(process.env.FIXED_INGRESS_LOCK_SCRIPT)
    acquireFixedIngressAssetLocks(process.env.FIXED_INGRESS_LOCK_ROOT, JSON.parse(process.env.FIXED_INGRESS_LOCK_HASHES), 'GRADE7_MATH_RECAPS')
    process.stdout.write('locked\\n')
    setInterval(() => undefined, 1000)
  `], {
    cwd: root,
    env: { ...process.env, FIXED_INGRESS_LOCK_SCRIPT: lockScript, FIXED_INGRESS_LOCK_ROOT: root, FIXED_INGRESS_LOCK_HASHES: JSON.stringify(hashes) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    await new Promise<void>((resolveReady, rejectReady) => {
      const timeout = setTimeout(() => rejectReady(new Error('TEST_INTERRUPTED_LOCK_TIMEOUT')), 5000)
      child.once('error', error => { clearTimeout(timeout); rejectReady(error) })
      child.once('exit', code => { clearTimeout(timeout); rejectReady(new Error(`TEST_INTERRUPTED_LOCK_EXIT_${code}`)) })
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

fixedIngressTest('recap package is the corrected four-section fixed contract', async () => {
  const values = await recaps()
  assert.deepEqual(values.map(value => value.sectionCode), ['1-6', '2-5', '3-4', '5-4'])
  assert.equal(values[0].blocks[6].text.includes('自己'), true)
  assert.equal(values[0].blocks[6].sourceText.includes('白己'), true)
  for (const [index, value] of values.entries()) {
    const expected = CONTRACT.sections[index]
    assert.equal(value.source.bindingScope, 'course_source_anchor')
    assert.equal(value.lessonId, undefined)
    assert.equal(value.blocks.every((block: any) => block.key.startsWith(`${expected.code}:p${expected.page}:`) && block.pageNumber === expected.page), true)
    assert.equal(value.questions.every((question: any) => question.key.startsWith(`${expected.code}:p${expected.page}:`) && question.blockKeys.every((key: string) => value.blocks.some((block: any) => block.key === key))), true)
  }
})

test('shared immutable hash locks serialize the recap and triangle packages', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'fixed-ingress-asset-lock-'))
  let first: Awaited<ReturnType<typeof acquireFixedIngressAssetLocks>> | null = null
  try {
    first = await acquireFixedIngressAssetLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_RECAPS')
    await assert.rejects(
      acquireFixedIngressAssetLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_TRIANGLE'),
      /GRADE7_MATH_TRIANGLE_ASSET_LOCKED/,
    )
    await releaseFixedIngressAssetLocks(first)
    first = null
    const second = await acquireFixedIngressAssetLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_TRIANGLE')
    await releaseFixedIngressAssetLocks(second)
  } finally {
    if (first) await releaseFixedIngressAssetLocks(first)
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('fixed ingress reclaims only a same-host dead owner or recovery handoff and leaves ambiguous legacy directories closed', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'fixed-ingress-interrupted-lock-'))
  const hash = CONTRACT.pdfSha256
  const lockRoot = join(root, '.fixed-ingress-asset-locks')
  let locks: Awaited<ReturnType<typeof acquireFixedIngressAssetLocks>> | null = null
  try {
    await leaveInterruptedFixedIngressLocks(root, [hash])
    const owner = JSON.parse(await fs.readFile(join(lockRoot, `${hash}.lock.owner.json`), 'utf8'))
    await fs.writeFile(join(lockRoot, `${hash}.lock.recovery.json`), JSON.stringify({
      ...owner,
      nonce: 'f'.repeat(32),
      expectedOwnerNonce: owner.nonce,
    }))
    locks = await acquireFixedIngressAssetLocks(root, [hash], 'GRADE7_MATH_RECAPS')
    await releaseFixedIngressAssetLocks(locks)
    locks = null

    await leaveInterruptedFixedIngressLocks(root, [hash])
    const pendingOwner = JSON.parse(await fs.readFile(join(lockRoot, `${hash}.lock.owner.json`), 'utf8'))
    const pending = join(lockRoot, `${hash}.lock.${pendingOwner.nonce}.pending`)
    await fs.rename(join(lockRoot, `${hash}.lock`), pending)
    locks = await acquireFixedIngressAssetLocks(root, [hash], 'GRADE7_MATH_RECAPS')
    await assert.rejects(fs.lstat(pending))
    await releaseFixedIngressAssetLocks(locks)
    locks = null

    await fs.mkdir(join(lockRoot, `${hash}.lock`))
    await assert.rejects(
      acquireFixedIngressAssetLocks(root, [hash], 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_ASSET_LOCK_UNRECOVERABLE/,
    )
  } finally {
    if (locks) await releaseFixedIngressAssetLocks(locks)
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('fixed ingress clears a dead recovery-only handoff after a crash between owner and recovery cleanup', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'fixed-ingress-recovery-only-'))
  const hash = CONTRACT.pdfSha256
  const lockRoot = join(root, '.fixed-ingress-asset-locks')
  const strandRecoveryOnly = async (nonce: string) => {
    await leaveInterruptedFixedIngressLocks(root, [hash])
    const ownerPath = join(lockRoot, `${hash}.lock.owner.json`)
    const lockPath = join(lockRoot, `${hash}.lock`)
    const recoveryPath = join(lockRoot, `${hash}.lock.recovery.json`)
    const owner = JSON.parse(await fs.readFile(ownerPath, 'utf8'))
    await fs.writeFile(recoveryPath, JSON.stringify({ ...owner, nonce, expectedOwnerNonce: owner.nonce }))
    await fs.rmdir(lockPath)
    await fs.unlink(ownerPath)
    return recoveryPath
  }
  let tsLocks: Awaited<ReturnType<typeof acquireFixedIngressAssetLocks>> | null = null
  let cjsLocks: { lockPaths: string[] } | null = null
  try {
    const tsRecoveryPath = await strandRecoveryOnly('a'.repeat(32))
    tsLocks = await acquireFixedIngressAssetLocks(root, [hash], 'GRADE7_MATH_RECAPS')
    await assert.rejects(fs.lstat(tsRecoveryPath))
    await releaseFixedIngressAssetLocks(tsLocks)
    tsLocks = null

    const cjsRecoveryPath = await strandRecoveryOnly('b'.repeat(32))
    cjsLocks = acquireFixedIngressAssetLocksCjs(root, [hash], 'GRADE7_MATH_RECAPS')
    await assert.rejects(fs.lstat(cjsRecoveryPath))
    releaseFixedIngressAssetLocksCjs(cjsLocks)
    cjsLocks = null
  } finally {
    if (tsLocks) await releaseFixedIngressAssetLocks(tsLocks)
    if (cjsLocks) releaseFixedIngressAssetLocksCjs(cjsLocks)
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('candidate importer recovers only a killed same-host CJS owner and leaves foreign, malformed, and bare locks closed', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-interrupted-candidate-lock-'))
  const reports = join(root, 'reports')
  const candidateRoot = join(root, 'teacher-structure-candidates')
  try {
    await Promise.all([fs.mkdir(reports), fs.mkdir(candidateRoot)])
    await leaveInterruptedCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    const receipt = await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()), immutable: immutable(),
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })
    assert.equal(receipt.commit.commitMarkerWrite, 'applied')
    await assert.rejects(fs.lstat(join(candidateRoot, `.${CONTRACT.packageRef}.lock`)))
    await assert.rejects(fs.lstat(join(candidateRoot, `.${CONTRACT.packageRef}.lock.owner.json`)))

    const bareRoot = join(root, 'bare')
    await fs.mkdir(bareRoot)
    await fs.mkdir(join(bareRoot, `.${CONTRACT.packageRef}.lock`))
    await assert.rejects(
      acquirePrivateTextbookCandidateLock(bareRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_IMPORT_LOCK_UNRECOVERABLE/,
    )

    const foreignRoot = join(root, 'foreign')
    await fs.mkdir(foreignRoot)
    const foreignLock = join(foreignRoot, `.${CONTRACT.packageRef}.lock`)
    await fs.writeFile(`${foreignLock}.owner.json`, JSON.stringify({
      schemaVersion: 1, nonce: 'a'.repeat(32), pid: 1, hostname: 'another-host', createdAtMs: 1, processStartIdentity: 'linux:00000000-0000-0000-0000-000000000000:1',
    }))
    await fs.mkdir(foreignLock)
    await assert.rejects(
      acquirePrivateTextbookCandidateLock(foreignRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_IMPORT_LOCKED/,
    )

    const liveRoot = join(root, 'live')
    await fs.mkdir(liveRoot)
    const liveLock = await acquirePrivateTextbookCandidateLock(liveRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    await assert.rejects(
      acquirePrivateTextbookCandidateLock(liveRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_IMPORT_LOCKED/,
    )
    await releasePrivateTextbookCandidateLock(liveLock)

    const malformedRoot = join(root, 'malformed')
    await fs.mkdir(malformedRoot)
    const malformedLock = join(malformedRoot, `.${CONTRACT.packageRef}.lock`)
    await fs.writeFile(`${malformedLock}.owner.json`, '{not-json')
    await fs.mkdir(malformedLock)
    await assert.rejects(
      acquirePrivateTextbookCandidateLock(malformedRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_IMPORT_LOCK_UNRECOVERABLE/,
    )
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('asset and candidate locks recover a reused PID only when its start identity changed, while legacy owners stay closed', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-lock-pid-reuse-'))
  const hash = CONTRACT.pdfSha256
  const staleOwner = (nonce: string) => ({
    schemaVersion: 1, nonce, pid: process.pid, hostname: hostname(), createdAtMs: 1,
    // Process starttime is never zero on Linux and cannot equal a macOS token.
    processStartIdentity: 'linux:00000000-0000-0000-0000-000000000000:0',
  })
  try {
    const fixedRoot = join(root, '.fixed-ingress-asset-locks')
    const fixedLock = join(fixedRoot, `${hash}.lock`)
    await fs.mkdir(fixedRoot)
    await fs.writeFile(`${fixedLock}.owner.json`, JSON.stringify(staleOwner('c'.repeat(32))))
    await fs.mkdir(fixedLock)
    const recoveredFixed = await acquireFixedIngressAssetLocks(root, [hash], 'GRADE7_MATH_RECAPS')
    await releaseFixedIngressAssetLocks(recoveredFixed)

    await fs.writeFile(`${fixedLock}.owner.json`, JSON.stringify({ ...staleOwner('d'.repeat(32)), processStartIdentity: undefined }))
    await fs.mkdir(fixedLock)
    await assert.rejects(
      acquireFixedIngressAssetLocks(root, [hash], 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_ASSET_LOCK_UNRECOVERABLE/,
    )

    const candidateRoot = join(root, 'candidate')
    const candidateLockPath = join(candidateRoot, `.${CONTRACT.packageRef}.lock`)
    await fs.mkdir(candidateRoot)
    await fs.writeFile(`${candidateLockPath}.owner.json`, JSON.stringify(staleOwner('e'.repeat(32))))
    await fs.mkdir(candidateLockPath)
    const recoveredCandidate = await acquirePrivateTextbookCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    await releasePrivateTextbookCandidateLock(recoveredCandidate)

    await fs.writeFile(`${candidateLockPath}.owner.json`, JSON.stringify({ ...staleOwner('f'.repeat(32)), processStartIdentity: undefined }))
    await fs.mkdir(candidateLockPath)
    await assert.rejects(
      acquirePrivateTextbookCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS'),
      /GRADE7_MATH_RECAPS_IMPORT_LOCK_UNRECOVERABLE/,
    )
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('candidate acquire keeps an attributable durable owner when the final rename reports an unknown post-create failure', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-lock-mkdir-outcome-'))
  const candidateRoot = join(root, 'teacher-structure-candidates')
  const lockPath = join(candidateRoot, `.${CONTRACT.packageRef}.lock`)
  const originalRename = (fs as any).rename
  let lock: Awaited<ReturnType<typeof acquirePrivateTextbookCandidateLock>> | null = null
  let injected = false
  try {
    await fs.mkdir(candidateRoot)
    ;(fs as any).rename = async (...args: any[]) => {
      const value = await originalRename(...args)
      if (!injected && String(args[1]).endsWith(`.${CONTRACT.packageRef}.lock`)) {
        injected = true
        const error: any = new Error('TEST_POST_MKDIR_FAILURE')
        error.code = 'EIO'
        throw error
      }
      return value
    }
    lock = await acquirePrivateTextbookCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    assert.equal(injected, true)
    assert.equal((await fs.lstat(lockPath)).isDirectory(), true)
    assert.equal((await fs.lstat(`${lockPath}.owner.json`)).isFile(), true)
  } finally {
    ;(fs as any).rename = originalRename
    if (lock) await releasePrivateTextbookCandidateLock(lock)
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('candidate recovery removes a nonce-bound pending directory left between durable owner and final lock rename', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-lock-pending-recovery-'))
  const candidateRoot = join(root, 'teacher-structure-candidates')
  let recovered: Awaited<ReturnType<typeof acquirePrivateTextbookCandidateLock>> | null = null
  try {
    await fs.mkdir(candidateRoot)
    await leaveInterruptedCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    const lockPath = join(candidateRoot, `.${CONTRACT.packageRef}.lock`)
    const owner = JSON.parse(await fs.readFile(`${lockPath}.owner.json`, 'utf8'))
    const pending = `${lockPath}.${owner.nonce}.pending`
    await fs.rename(lockPath, pending)
    recovered = await acquirePrivateTextbookCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    await assert.rejects(fs.lstat(pending))
    await releasePrivateTextbookCandidateLock(recovered)
    recovered = null
  } finally {
    if (recovered) await releasePrivateTextbookCandidateLock(recovered)
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('recap apply accepts only a verified held candidate lock, never a matching directory argument', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-held-lock-'))
  const reports = join(root, 'reports')
  const candidateRoot = join(root, 'teacher-structure-candidates')
  let held: Awaited<ReturnType<typeof acquirePrivateTextbookCandidateLock>> | null = null
  try {
    await Promise.all([fs.mkdir(reports), fs.mkdir(candidateRoot)])
    held = await acquirePrivateTextbookCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    const input = {
      sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()), immutable: immutable(),
    }
    await assert.rejects(
      applyRecapCandidates({ ...input, backupPath: join(reports, 'directory-backup.json'), receiptPath: join(reports, 'directory-receipt.json'), heldDirectory: { candidates: candidateRoot } } as any),
      /GRADE7_MATH_RECAPS_IMPORT_LOCKED/,
    )
    await assert.rejects(
      applyRecapCandidates({ ...input, backupPath: join(reports, 'forged-backup.json'), receiptPath: join(reports, 'forged-receipt.json'), heldLock: { ...held, nonce: '0'.repeat(32) } }),
      /GRADE7_MATH_RECAPS_HELD_LOCK_INVALID/,
    )
    const receipt = await applyRecapCandidates({
      ...input, backupPath: join(reports, 'valid-backup.json'), receiptPath: join(reports, 'valid-receipt.json'), heldLock: held,
    })
    assert.equal(receipt.commit.commitMarkerWrite, 'applied')
  } finally {
    if (held) await releasePrivateTextbookCandidateLock(held)
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('recap cleanup releases candidate and disconnects even when one asset lock release fails', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-release-finally-'))
  const candidateRoot = join(root, 'teacher-structure-candidates')
  try {
    await fs.mkdir(candidateRoot)
    const assetLocks = await acquireFixedIngressAssetLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_RECAPS')
    const candidateLock = await acquirePrivateTextbookCandidateLock(candidateRoot, CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    const broken = assetLocks.lockPaths[0]
    const healthy = assetLocks.lockPaths[1]
    await fs.unlink(`${broken}.owner.json`)
    let disconnects = 0
    await assert.rejects(
      releaseRecapImportResources({ assetLocks, candidateLock, disconnect: async () => { disconnects += 1 } }),
      /GRADE7_MATH_RECAPS_ASSET_LOCK_UNRECOVERABLE/,
    )
    assert.equal(disconnects, 1)
    await assert.rejects(fs.lstat(candidateLock.lockPath))
    await assert.rejects(fs.lstat(`${candidateLock.lockPath}.owner.json`))
    await assert.rejects(fs.lstat(healthy))
    await assert.rejects(fs.lstat(`${healthy}.owner.json`))
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('receipt output failure leaves the durable import state to the armed release validator', () => {
  const original = process.stdout.write
  ;(process.stdout as any).write = () => { throw new Error('broken report pipe') }
  try { assert.doesNotThrow(() => writeImportReceipt({ action: 'test' })) }
  finally { ;(process.stdout as any).write = original }
})

test('fixed ingress rejects an extra file or symlink before accepting any candidate', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-fixed-ingress-'))
  try {
    await fs.writeFile(join(root, CONTRACT.files.recaps), '{}')
    await fs.writeFile(join(root, CONTRACT.files.manifest), '{}')
    await fs.writeFile(join(root, CONTRACT.files.pdf), '%PDF-1.7')
    await fs.writeFile(join(root, 'extra.json'), '{}')
    await assert.rejects(readFixedIngress(root), /INGRESS_LAYOUT_INVALID/)
    await fs.unlink(join(root, 'extra.json'))
    await fs.unlink(join(root, CONTRACT.files.recaps))
    await fs.symlink(join(root, CONTRACT.files.manifest), join(root, CONTRACT.files.recaps))
    await assert.rejects(readFixedIngress(root), /INGRESS_LAYOUT_INVALID/)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('runtime discovery and rebind retain split source identity for all four offline candidates', async () => {
  const runtimeTarget = target()
  const found = await resolveRecapRuntimeTarget(runtimePrisma(runtimeTarget))
  assert.equal(found.pdfDocumentId, 397)
  assert.equal(found.bindingDocumentVersionRef, 'document-version:398:1')
  assert.equal(found.contentDocumentVersionRef, 'document-version:515:1')
  const prepared = prepareRecapCandidates(await recaps(), found)
  assert.equal(prepared.every(candidate => candidate.lessonId === null && candidate.source.bindingScope === 'course_source_anchor'), true)
  assert.equal(prepared.every(candidate => candidate.source.contentDocumentVersionRef === 'document-version:515:1'), true)
  assert.equal(prepared.every(candidate => candidate.source.bindingDocumentVersionRef === 'document-version:398:1'), true)
  assert.equal((await resolveRecapRuntimeTarget(runtimePrisma(target('registered_pdf')))).sourceMode, 'registered_pdf')
  const wrongSource = target(); wrongSource.contentVersion.sourceFileHash = '0'.repeat(64)
  await assert.rejects(resolveRecapRuntimeTarget(runtimePrisma(wrongSource)), /RUNTIME_SOURCE_INVALID/)
  const duplicate = runtimePrisma(target())
  const course = await duplicate.course.findMany()
  course[0].chapters[0].contentScopeBindings.push({ ...course[0].chapters[0].contentScopeBindings[0], id: 9 })
  duplicate.course.findMany = async () => course
  await assert.rejects(resolveRecapRuntimeTarget(duplicate), /ANCHOR_BINDING_INVALID/)
})

fixedIngressTest('four sidecars become visible only with one exact commit marker and never partially replace an existing candidate', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-envelope-'))
  const reports = join(root, 'reports')
  try {
    await fs.mkdir(reports)
    const prepared = prepareRecapCandidates(await recaps(), target())
    const first = await applyRecapCandidates({ sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(), backupPath: join(reports, 'backup-1.json'), receiptPath: join(reports, 'receipt-1.json') })
    assert.equal(first.databaseWrites, 0)
    assert.deepEqual(first.candidateWrites.map(entry => entry.candidateWrite), ['applied', 'applied', 'applied', 'applied'])
    assert.equal(first.commit.commitMarkerWrite, 'applied')
    const course = join(root, 'teacher-structure-candidates', '62')
    assert.equal(await fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)).then(() => true), true)
    await assert.rejects(fs.stat(join(course, `.${CONTRACT.packageRef}.rollback-state`)))
    for (const section of CONTRACT.sections) {
      const envelope = JSON.parse(await fs.readFile(join(course, `offline-${section.code}.json`), 'utf8'))
      assert.equal(envelope.lessonId, null)
      assert.equal(envelope.anchorLessonId, 690)
      assert.equal(envelope.payload.status, 'pending_human_review')
    }
    const replay = await applyRecapCandidates({ sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(), backupPath: join(reports, 'backup-2.json'), receiptPath: join(reports, 'receipt-2.json') })
    assert.deepEqual(replay.candidateWrites.map(entry => entry.candidateWrite), ['already_applied', 'already_applied', 'already_applied', 'already_applied'])
    assert.equal(replay.commit.commitMarkerWrite, 'already_applied')

    const conflictRoot = await fs.mkdtemp(join(tmpdir(), 'recaps-conflict-'))
    const conflictReports = join(conflictRoot, 'reports')
    await fs.mkdir(conflictReports)
    const conflictCourse = join(conflictRoot, 'teacher-structure-candidates', '62')
    await fs.mkdir(conflictCourse, { recursive: true })
    await fs.writeFile(join(conflictCourse, 'offline-2-5.json'), 'unrelated')
    await assert.rejects(applyRecapCandidates({ sourceRoot: conflictRoot, target: target(), candidates: prepared, immutable: immutable(), backupPath: join(conflictReports, 'backup.json'), receiptPath: join(conflictReports, 'receipt.json') }), /EXISTING_CANDIDATE_CONFLICT/)
    await assert.rejects(fs.stat(join(conflictCourse, 'offline-1-6.json')))
    await fs.rm(conflictRoot, { recursive: true, force: true })
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('a visible recap marker with a missing sidecar fails closed before it can create a mixed replay receipt', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-incomplete-visible-package-'))
  const reports = join(root, 'reports')
  try {
    await fs.mkdir(reports)
    const prepared = prepareRecapCandidates(await recaps(), target())
    await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(),
      backupPath: join(reports, 'backup-1.json'), receiptPath: join(reports, 'receipt-1.json'),
    })
    const course = join(root, 'teacher-structure-candidates', '62')
    const marker = join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)
    const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
    const markerBefore = await fs.readFile(marker)
    const retained = await Promise.all(CONTRACT.sections.filter(section => section.code !== '3-4').map(async section => [
      section.code,
      await fs.readFile(join(course, `offline-${section.code}.json`)),
    ] as const))
    await fs.unlink(join(course, 'offline-3-4.json'))

    await assert.rejects(
      applyRecapCandidates({
        sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(),
        backupPath: join(reports, 'backup-2.json'), receiptPath: join(reports, 'receipt-2.json'),
      }),
      /GRADE7_MATH_RECAPS_EXISTING_COMMIT_INCOMPLETE/,
    )

    assert.deepEqual(await fs.readFile(marker), markerBefore)
    await assert.rejects(fs.stat(join(course, 'offline-3-4.json')))
    for (const [sectionCode, bytes] of retained) {
      assert.deepEqual(await fs.readFile(join(course, `offline-${sectionCode}.json`)), bytes)
    }
    await Promise.all([
      assert.rejects(fs.stat(join(reports, 'backup-2.json'))),
      assert.rejects(fs.stat(join(reports, 'receipt-2.json'))),
      assert.rejects(fs.stat(recovery)),
    ])
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('already-applied replay clears only its exact interrupted recovery before the next replay', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-already-applied-recovery-'))
  const reports = join(root, 'reports')
  const originalUnlink = (fs as any).unlink
  try {
    await fs.mkdir(reports)
    const prepared = prepareRecapCandidates(await recaps(), target())
    await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(),
      backupPath: join(reports, 'backup-1.json'), receiptPath: join(reports, 'receipt-1.json'),
    })
    const course = join(root, 'teacher-structure-candidates', '62')
    const marker = join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)
    const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
    const markerBefore = await fs.readFile(marker)

    ;(fs as any).unlink = async (path: string, ...args: any[]) => {
      if (String(path).endsWith(`.${CONTRACT.packageRef}.rollback-state`)) throw new Error('INJECTED_REPLAY_RECOVERY_CLEANUP_FAILURE')
      return originalUnlink(path, ...args)
    }
    const replay = await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(),
      backupPath: join(reports, 'backup-2.json'), receiptPath: join(reports, 'receipt-2.json'),
    })
    assert.equal(replay.commit.commitMarkerWrite, 'already_applied')
    const stranded = JSON.parse(await fs.readFile(recovery, 'utf8'))
    assert.equal(stranded.phase, 'marker_absent')
    assert.deepEqual(stranded.removingAssetRefs, [])
    assert.deepEqual(stranded.removedAssetRefs, [])
    assert.deepEqual(stranded.retainedSharedAssetRefs, [])
    ;(fs as any).unlink = originalUnlink

    // A receipt-bound recovery that claims a destructive phase cannot be
    // cleared by an already-applied replay. It must stay fail-closed.
    await fs.writeFile(recovery, JSON.stringify({ ...stranded, phase: 'marker_removed' }))
    assert.throws(
      () => rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup-2.json'), receiptPath: join(reports, 'receipt-2.json') }),
      /GRADE7_MATH_RECAPS_RECOVERY_INVALID/,
    )
    await fs.writeFile(recovery, JSON.stringify(stranded))

    const resumed = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup-2.json'), receiptPath: join(reports, 'receipt-2.json') }) as any
    assert.equal(resumed.resumed, true)
    assert.deepEqual(resumed.unchanged, CONTRACT.sections.map(section => section.code))
    await assert.rejects(fs.stat(recovery))
    assert.deepEqual(await fs.readFile(marker), markerBefore)
    for (const section of CONTRACT.sections) await fs.stat(join(course, `offline-${section.code}.json`))

    const nextReplay = await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepared, immutable: immutable(),
      backupPath: join(reports, 'backup-3.json'), receiptPath: join(reports, 'receipt-3.json'),
    })
    assert.equal(nextReplay.commit.commitMarkerWrite, 'already_applied')
    await assert.rejects(fs.stat(recovery))
  } finally {
    ;(fs as any).unlink = originalUnlink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('receipt or commit failure restores all new sidecars and leaves no visibility marker', async () => {
  const originalLink = (fs as any).link
  for (const failureAt of [2, 8]) {
    const root = await fs.mkdtemp(join(tmpdir(), `recaps-write-${failureAt}-`))
    const reports = join(root, 'reports')
    let links = 0
    try {
      await fs.mkdir(reports)
      ;(fs as any).link = async (...args: any[]) => {
        if (String(args[1]).endsWith('.lock.owner.json')) return originalLink(...args)
        links += 1
        if (links === failureAt) throw new Error(`LINK_FAILURE_${failureAt}`)
        return originalLink(...args)
      }
      await assert.rejects(applyRecapCandidates({ sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()), immutable: immutable(), backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }), new RegExp(`LINK_FAILURE_${failureAt}`))
      const course = join(root, 'teacher-structure-candidates', '62')
      for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
      await assert.rejects(fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)))
      await assert.rejects(fs.stat(join(reports, 'receipt.json')))
    } finally {
      ;(fs as any).link = originalLink
      await fs.rm(root, { recursive: true, force: true })
    }
  }
})

fixedIngressTest('receipt write outcomes fail closed before any candidate sidecar write', async () => {
  const originalLink = (fs as any).link
  for (const afterLink of [false, true]) {
    const root = await fs.mkdtemp(join(tmpdir(), `recaps-receipt-${afterLink ? 'unknown' : 'failed'}-before-sidecars-`))
    const reports = join(root, 'reports')
    let links = 0
    try {
      await fs.mkdir(reports)
      ;(fs as any).link = async (...args: any[]) => {
        if (String(args[1]).endsWith('.lock.owner.json')) return originalLink(...args)
        links += 1
        if (links !== 2) return originalLink(...args)
        if (afterLink) {
          await originalLink(...args)
          throw new Error('RECEIPT_WRITE_UNKNOWN_OUTCOME')
        }
        throw new Error('RECEIPT_WRITE_FAILURE')
      }
      await assert.rejects(
        applyRecapCandidates({ sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()), immutable: immutable(), backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
        afterLink ? /GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED/ : /RECEIPT_WRITE_FAILURE/,
      )
      const course = join(root, 'teacher-structure-candidates', '62')
      for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
      if (afterLink) await fs.stat(join(reports, 'receipt.json'))
      else await assert.rejects(fs.stat(join(reports, 'receipt.json')))
      await assert.rejects(fs.stat(join(course, `.${CONTRACT.packageRef}.rollback-state`)))
    } finally {
      ;(fs as any).link = originalLink
      await fs.rm(root, { recursive: true, force: true })
    }
  }
})

fixedIngressTest('CJS reclaims receipt-created assets when arming the first recap recovery record fails', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-receipt-before-recovery-'))
  const reports = join(root, 'reports')
  const course = join(root, 'teacher-structure-candidates', '62')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const originalLink = (fs as any).link
  try {
    const [pdf, manifest] = await Promise.all([
      fs.readFile(join(ingressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(ingressRoot, CONTRACT.files.manifest)),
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
      applyRecapCandidates({
        sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()),
        immutable: { pdf: { ...immutable().pdf, sizeBytes: pdf.length, createdByThisRun: true }, manifest: { ...immutable().manifest, sizeBytes: manifest.length, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      }),
      /GRADE7_MATH_RECAPS_APPLY_ROLLBACK_FAILED/,
    )
    ;(fs as any).link = originalLink
    await Promise.all([fs.stat(join(reports, 'backup.json')), fs.stat(join(reports, 'receipt.json')), fs.stat(join(root, pdfRef)), fs.stat(join(root, manifestRef))])
    await Promise.all([
      assert.rejects(fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME))),
      assert.rejects(fs.stat(recovery)),
      ...CONTRACT.sections.map(section => assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))),
    ])

    await fs.unlink(join(root, manifestRef))
    assert.throws(
      () => rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /GRADE7_MATH_RECAPS_RECOVERY_ASSET_CONFLICT/,
    )
    await Promise.all([fs.stat(join(root, pdfRef)), assert.rejects(fs.stat(recovery))])
    await fs.writeFile(join(root, manifestRef), manifest)

    const recovered = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(recovered.removedCommit, false)
    assert.equal(recovered.resumed, false)
    assert.deepEqual(recovered.restored, [])
    assert.deepEqual(recovered.removedAssets.sort(), [manifestRef, pdfRef].sort())
    assert.deepEqual(recovered.retainedSharedAssets, [])
    await Promise.all([
      fs.stat(join(reports, 'receipt.json')), assert.rejects(fs.stat(join(root, pdfRef))), assert.rejects(fs.stat(join(root, manifestRef))), assert.rejects(fs.stat(recovery)),
      ...CONTRACT.sections.map(section => assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))),
    ])

    const retry = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(retry.removedCommit, false)
    assert.equal(retry.resumed, false)
    assert.deepEqual(retry.restored, [])
    assert.deepEqual(retry.removedAssets, [])
    await assert.rejects(fs.stat(recovery))
  } finally {
    ;(fs as any).link = originalLink
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('marker write failure preserves the same receipt and recovery record when sidecar restoration also fails', async () => {
  const originalLink = (fs as any).link
  const originalUnlink = (fs as any).unlink
  for (const afterLink of [false, true]) {
    const root = await fs.mkdtemp(join(tmpdir(), `recaps-marker-${afterLink ? 'unknown' : 'failed'}-recovery-`))
    const reports = join(root, 'reports')
    let links = 0
    try {
      await fs.mkdir(reports)
      ;(fs as any).link = async (...args: any[]) => {
        if (String(args[1]).endsWith('.lock.owner.json')) return originalLink(...args)
        links += 1
        if (links !== 8) return originalLink(...args)
        if (afterLink) {
          await originalLink(...args)
          throw new Error('MARKER_WRITE_UNKNOWN_OUTCOME')
        }
        throw new Error('MARKER_WRITE_FAILURE')
      }
      ;(fs as any).unlink = async (path: string, ...args: any[]) => {
        if (String(path).endsWith('offline-1-6.json')) throw new Error('SIDECAR_RESTORE_FAILURE')
        return originalUnlink(path, ...args)
      }
      await assert.rejects(
        applyRecapCandidates({ sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()), immutable: immutable(), backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
        /APPLY_ROLLBACK_FAILED/,
      )
      const course = join(root, 'teacher-structure-candidates', '62')
      const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
      await fs.stat(join(reports, 'backup.json'))
      await fs.stat(join(reports, 'receipt.json'))
      await assert.rejects(fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)))
      const state = JSON.parse(await fs.readFile(recovery, 'utf8'))
      assert.equal(state.action, 'grade7_math_recaps_review_candidate_rollback_recovery')
      assert.equal(state.phase, 'marker_absent')
      ;(fs as any).link = originalLink
      ;(fs as any).unlink = originalUnlink
      const resumed = await rollbackRecapCandidates(root, join(reports, 'backup.json'), join(reports, 'receipt.json')) as { resumed: boolean }
      assert.equal(resumed.resumed, true)
      for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
      await assert.rejects(fs.stat(recovery))
    } finally {
      ;(fs as any).link = originalLink
      ;(fs as any).unlink = originalUnlink
      await fs.rm(root, { recursive: true, force: true })
    }
  }
})

fixedIngressTest('candidate post-link failures preserve the same receipt and recovery record for first and partial writes', async () => {
  const originalLink = (fs as any).link
  const originalUnlink = (fs as any).unlink
  for (const failedLink of [4, 7]) {
    const root = await fs.mkdtemp(join(tmpdir(), `recaps-candidate-${failedLink}-unknown-recovery-`))
    const reports = join(root, 'reports')
    let links = 0
    try {
      await fs.mkdir(reports)
      ;(fs as any).link = async (...args: any[]) => {
        if (String(args[1]).endsWith('.lock.owner.json')) return originalLink(...args)
        links += 1
        if (links !== failedLink) return originalLink(...args)
        await originalLink(...args)
        throw new Error(`CANDIDATE_${failedLink}_UNKNOWN_OUTCOME`)
      }
      ;(fs as any).unlink = async (path: string, ...args: any[]) => {
        if (String(path).endsWith('offline-1-6.json')) throw new Error('SIDECAR_RESTORE_FAILURE')
        return originalUnlink(path, ...args)
      }
      await assert.rejects(
        applyRecapCandidates({ sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()), immutable: immutable(), backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
        /APPLY_ROLLBACK_FAILED/,
      )
      const course = join(root, 'teacher-structure-candidates', '62')
      const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
      await fs.stat(join(reports, 'receipt.json'))
      await fs.stat(recovery)
      await assert.rejects(fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)))
      ;(fs as any).link = originalLink
      ;(fs as any).unlink = originalUnlink
      const resumed = await rollbackRecapCandidates(root, join(reports, 'backup.json'), join(reports, 'receipt.json')) as { resumed: boolean }
      assert.equal(resumed.resumed, true)
      for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
      await assert.rejects(fs.stat(recovery))
    } finally {
      ;(fs as any).link = originalLink
      ;(fs as any).unlink = originalUnlink
      await fs.rm(root, { recursive: true, force: true })
    }
  }
})

test('source asset cleanup removes only immutable objects created by this run', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-assets-'))
  try {
    const incoming = join(root, 'incoming'), staging = join(root, 'staging'), source = join(root, 'source'), inputs = join(root, 'inputs')
    await Promise.all([fs.mkdir(incoming), fs.mkdir(staging), fs.mkdir(source), fs.mkdir(inputs)])
    const pdf = Buffer.from('%PDF-1.7\nrecaps'), manifest = Buffer.from('{"source":"recaps"}')
    const pdfPath = join(inputs, 'source.pdf'), manifestPath = join(inputs, 'manifest.json')
    await Promise.all([fs.writeFile(pdfPath, pdf), fs.writeFile(manifestPath, manifest)])
    const storage = new LocalDocumentVersionSourceStorage({ incomingRoot: incoming, stagingRoot: staging, sourceRoot: source, maxBytes: 1024 })
    const input = { pdf: { path: pdfPath, sizeBytes: pdf.length, sha256: digest(pdf) }, manifest: { path: manifestPath, sizeBytes: manifest.length, sha256: digest(manifest) } }
    const created = await stageRecapCandidateAssets(storage, incoming, input)
    assert.equal(created.pdf.createdByThisRun, true)
    assert.equal(created.manifest.createdByThisRun, true)
    await cleanupRecapCandidateAssets(storage, created)
    await assert.rejects(storage.resolveImmutablePath(created.pdf.storageObjectRef))
    await assert.rejects(storage.resolveImmutablePath(created.manifest.storageObjectRef))

    const first = await stageRecapCandidateAssets(storage, incoming, input)
    const second = await stageRecapCandidateAssets(storage, incoming, input)
    assert.equal(second.pdf.createdByThisRun, false)
    assert.equal(second.manifest.createdByThisRun, false)
    await cleanupRecapCandidateAssets(storage, second)
    await storage.resolveImmutablePath(first.pdf.storageObjectRef)
    await storage.resolveImmutablePath(first.manifest.storageObjectRef)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('import-time cleanup keeps an immutable object that a triangle sidecar already references', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-import-shared-asset-'))
  let locks: Awaited<ReturnType<typeof acquireFixedIngressAssetLocks>> | null = null
  try {
    const incoming = join(root, 'incoming'), staging = join(root, 'staging'), source = join(root, 'source'), inputs = join(root, 'inputs')
    await Promise.all([fs.mkdir(incoming), fs.mkdir(staging), fs.mkdir(source), fs.mkdir(inputs)])
    const pdf = Buffer.from('%PDF-1.7\nshared'), manifest = Buffer.from('{"source":"shared"}')
    const pdfPath = join(inputs, 'source.pdf'), manifestPath = join(inputs, 'manifest.json')
    await Promise.all([fs.writeFile(pdfPath, pdf), fs.writeFile(manifestPath, manifest)])
    const storage = new LocalDocumentVersionSourceStorage({ incomingRoot: incoming, stagingRoot: staging, sourceRoot: source, maxBytes: 1024 })
    const input = { pdf: { path: pdfPath, sizeBytes: pdf.length, sha256: digest(pdf) }, manifest: { path: manifestPath, sizeBytes: manifest.length, sha256: digest(manifest) } }
    locks = await acquireFixedIngressAssetLocks(source, [input.pdf.sha256, input.manifest.sha256], 'GRADE7_MATH_RECAPS')
    const created = await stageRecapCandidateAssets(storage, incoming, input, locks.sourceRoot)
    await fs.mkdir(join(source, 'teacher-structure-candidates', '777'), { recursive: true })
    await fs.writeFile(join(source, 'teacher-structure-candidates', '777', '690.json'), JSON.stringify({ payload: { source: { pdfHash: input.pdf.sha256, manifestHash: input.manifest.sha256 } } }))
    await cleanupRecapCandidateAssets(storage, created, locks.sourceRoot)
    await storage.resolveImmutablePath(created.pdf.storageObjectRef)
    await storage.resolveImmutablePath(created.manifest.storageObjectRef)
  } finally {
    if (locks) await releaseFixedIngressAssetLocks(locks)
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('deployment compensation resumes the same receipt after an interrupted immutable lock owner, then restores only this receipt and its new immutable assets', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-deploy-rollback-'))
  const reports = join(root, 'reports')
  try {
    await fs.mkdir(reports)
    const sourcePdf = await fs.readFile(join(ingressRoot, CONTRACT.files.pdf))
    const sourceManifest = await fs.readFile(join(ingressRoot, CONTRACT.files.manifest))
    const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
    const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
    await Promise.all([
      fs.mkdir(join(root, 'sha256', CONTRACT.pdfSha256.slice(0, 2)), { recursive: true }),
      fs.mkdir(join(root, 'sha256', CONTRACT.manifestSha256.slice(0, 2)), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), sourcePdf), fs.writeFile(join(root, manifestRef), sourceManifest)])
    const receipt = await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()),
      immutable: { pdf: { ...immutable().pdf, createdByThisRun: true }, manifest: { ...immutable().manifest, createdByThisRun: true } },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })
    assert.equal(receipt.commit.commitMarkerWrite, 'applied')
    assert.deepEqual(validatePrivateRecapCandidates({ sourceRoot: root, receiptPath: join(reports, 'receipt.json') }), { action: 'grade7_math_recaps_review_candidate_validate', courseId: 62, anchorLessonId: 690, sections: ['1-6', '2-5', '3-4', '5-4'], databaseWrites: 0 })
    await leaveInterruptedFixedIngressLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256])
    await leaveInterruptedCandidateLock(join(root, 'teacher-structure-candidates'), CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    const result = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(result.removedCommit, true)
    assert.deepEqual(result.restored, ['1-6', '2-5', '3-4', '5-4'])
    assert.deepEqual(result.removedAssets.sort(), [manifestRef, pdfRef].sort())
    assert.equal(result.databaseWrites, 0)
    const course = join(root, 'teacher-structure-candidates', '62')
    await assert.rejects(fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)))
    for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
    await assert.rejects(fs.stat(join(root, pdfRef)))
    await assert.rejects(fs.stat(join(root, manifestRef)))
    const retry = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(retry.removedCommit, false)
    assert.deepEqual(retry.restored, [])
    assert.equal(retry.resumed, false)
    await assert.rejects(fs.stat(join(course, `.${CONTRACT.packageRef}.rollback-state`)))
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('deployment compensation resumes the same receipt after marker removal when candidate restore or immutable cleanup fails', async () => {
  for (const failureKind of ['candidate', 'asset'] as const) {
    const root = await fs.mkdtemp(join(tmpdir(), `recaps-deploy-resume-${failureKind}-`))
    const reports = join(root, 'reports')
    const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
    const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
    const course = join(root, 'teacher-structure-candidates', '62')
    const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
    const originalUnlink = (nativeFs as any).unlinkSync
    try {
      const sourcePdf = await fs.readFile(join(ingressRoot, CONTRACT.files.pdf))
      const sourceManifest = await fs.readFile(join(ingressRoot, CONTRACT.files.manifest))
      await Promise.all([
        fs.mkdir(reports),
        fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
        fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
      ])
      await Promise.all([fs.writeFile(join(root, pdfRef), sourcePdf), fs.writeFile(join(root, manifestRef), sourceManifest)])
      await applyRecapCandidates({
        sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()),
        immutable: { pdf: { ...immutable().pdf, createdByThisRun: true }, manifest: { ...immutable().manifest, createdByThisRun: true } },
        backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
      })
      const failedName = failureKind === 'candidate' ? 'offline-1-6.json' : CONTRACT.manifestSha256
      let injected = false
      ;(nativeFs as any).unlinkSync = (path: string, ...args: any[]) => {
        if (!injected && String(path).endsWith(failedName)) {
          injected = true
          throw new Error(`INJECTED_${failureKind.toUpperCase()}_FAILURE`)
        }
        return originalUnlink(path, ...args)
      }
      assert.throws(
        () => rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
        new RegExp(`INJECTED_${failureKind.toUpperCase()}_FAILURE`),
      )
      ;(nativeFs as any).unlinkSync = originalUnlink
      assert.equal(await fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)).then(() => true).catch(() => false), false)
      const state = JSON.parse(await fs.readFile(recovery, 'utf8'))
      assert.equal(state.action, 'grade7_math_recaps_review_candidate_rollback_recovery')
      assert.equal(state.packageRef, CONTRACT.packageRef)
      assert.equal(state.phase === 'marker_removed' || state.phase === 'candidates_restored', true)
      const resumed = await rollbackRecapCandidates(root, join(reports, 'backup.json'), join(reports, 'receipt.json')) as { resumed: boolean }
      assert.equal(resumed.resumed, true)
      for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
      await assert.rejects(fs.stat(recovery))
      await assert.rejects(fs.stat(join(root, pdfRef)))
      await assert.rejects(fs.stat(join(root, manifestRef)))
    } finally {
      ;(nativeFs as any).unlinkSync = originalUnlink
      await fs.rm(root, { recursive: true, force: true })
    }
  }
})

fixedIngressTest('deployment compensation restores a durable recap after post-commit teardown fails', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-post-commit-teardown-'))
  const reports = join(root, 'reports')
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  let assetLocks: Awaited<ReturnType<typeof acquireFixedIngressAssetLocks>> | null = null
  let candidateLock: Awaited<ReturnType<typeof acquirePrivateTextbookCandidateLock>> | null = null
  try {
    const [sourcePdf, sourceManifest] = await Promise.all([
      fs.readFile(join(ingressRoot, CONTRACT.files.pdf)),
      fs.readFile(join(ingressRoot, CONTRACT.files.manifest)),
    ])
    await Promise.all([
      fs.mkdir(reports),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
      fs.mkdir(join(root, 'teacher-structure-candidates'), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), sourcePdf), fs.writeFile(join(root, manifestRef), sourceManifest)])
    assetLocks = await acquireFixedIngressAssetLocks(root, [CONTRACT.pdfSha256, CONTRACT.manifestSha256], 'GRADE7_MATH_RECAPS')
    candidateLock = await acquirePrivateTextbookCandidateLock(join(root, 'teacher-structure-candidates'), CONTRACT.packageRef, 'GRADE7_MATH_RECAPS')
    const receipt = await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()),
      immutable: { pdf: { ...immutable().pdf, createdByThisRun: true }, manifest: { ...immutable().manifest, createdByThisRun: true } },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'), heldLock: candidateLock,
    })
    assert.equal(receipt.commit.commitMarkerWrite, 'applied')
    await fs.stat(join(root, 'teacher-structure-candidates', '62', GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME))

    await assert.rejects(
      releaseRecapImportResources({
        assetLocks,
        candidateLock,
        disconnect: async () => { throw new Error('INJECTED_POST_COMMIT_TEARDOWN_FAILURE') },
      }),
      /INJECTED_POST_COMMIT_TEARDOWN_FAILURE/,
    )
    assetLocks = null
    candidateLock = null

    const result = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(result.removedCommit, true)
    assert.deepEqual(result.restored, ['1-6', '2-5', '3-4', '5-4'])
    assert.deepEqual(result.removedAssets.sort(), [manifestRef, pdfRef].sort())
    const course = join(root, 'teacher-structure-candidates', '62')
    await assert.rejects(fs.stat(join(course, GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME)))
    for (const section of CONTRACT.sections) await assert.rejects(fs.stat(join(course, `offline-${section.code}.json`)))
  } finally {
    if (candidateLock) await releasePrivateTextbookCandidateLock(candidateLock)
    if (assetLocks) await releaseFixedIngressAssetLocks(assetLocks)
    await fs.rm(root, { recursive: true, force: true })
  }
})

fixedIngressTest('recap rollback treats a completed shared-PDF and removed-manifest cleanup as idempotent', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-shared-asset-rollback-'))
  const reports = join(root, 'reports')
  const otherCourseId = 777
  const otherLessonId = 691
  const otherManifestHash = 'a'.repeat(64)
  try {
    const sourcePdf = await fs.readFile(join(ingressRoot, CONTRACT.files.pdf))
    const sourceManifest = await fs.readFile(join(ingressRoot, CONTRACT.files.manifest))
    const triangleIngress = await readTriangleFixedIngress(triangleIngressRoot)
    const otherCandidate = prepareTriangleCandidate(triangleIngress.candidateValue, sharedPdfOtherCandidateTarget())
    assert.equal(otherCandidate.source.pdfHash, CONTRACT.pdfSha256)
    otherCandidate.source.manifestHash = otherManifestHash
    const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
    const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
    await Promise.all([
      fs.mkdir(reports),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(join(root, manifestRef)), { recursive: true }),
      fs.mkdir(join(root, 'teacher-structure-candidates', String(otherCourseId)), { recursive: true }),
    ])
    await Promise.all([
      fs.writeFile(join(root, pdfRef), sourcePdf),
      fs.writeFile(join(root, manifestRef), sourceManifest),
      fs.writeFile(join(root, 'teacher-structure-candidates', String(otherCourseId), `${otherLessonId}.json`), JSON.stringify({
        schemaVersion: 1,
        courseId: otherCourseId,
        lessonId: otherLessonId,
        payloadHash: digest(JSON.stringify(otherCandidate)),
        payload: otherCandidate,
      })),
    ])
    const previousSourceRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
    try {
      const readback = await readPrivateStructureCandidate(otherCourseId, otherLessonId, {
        documentVersionRef: otherCandidate.source.bindingDocumentVersionRef,
        sectionVersionRef: otherCandidate.source.bindingSectionVersionRef,
      })
      assert.ok(readback)
      assert.equal(readback.source.pdfHash, CONTRACT.pdfSha256)
      assert.equal(readback.source.manifestHash, otherManifestHash)
    } finally {
      if (previousSourceRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
      else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousSourceRoot
    }
    await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()),
      immutable: { pdf: { ...immutable().pdf, createdByThisRun: true }, manifest: { ...immutable().manifest, createdByThisRun: true } },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })
    const result = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.deepEqual(result.removedAssets, [manifestRef])
    assert.deepEqual(result.retainedSharedAssets, [pdfRef])
    await fs.stat(join(root, pdfRef))
    await assert.rejects(fs.stat(join(root, manifestRef)))
    await assert.rejects(fs.stat(join(root, 'teacher-structure-candidates', '62', `.${CONTRACT.packageRef}.rollback-state`)))

    const retry = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
    assert.equal(retry.fileWrites, 0)
    assert.deepEqual(retry.removedAssets, [])
    assert.deepEqual(retry.retainedSharedAssets, [])
    await fs.stat(join(root, pdfRef))
    await assert.rejects(fs.stat(join(root, manifestRef)))

    await fs.writeFile(join(root, pdfRef), 'corrupted shared PDF')
    assert.throws(
      () => rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /GRADE7_MATH_RECAPS_ROLLBACK_IMMUTABLE_(?:INVALID|HASH_MISMATCH)/,
    )
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

fixedIngressTest('recap compensation resumes the same receipt after a pending asset becomes triangle-shared during interrupted cleanup', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-shared-asset-recovery-'))
  const reports = join(root, 'reports')
  const pdfRef = `sha256/${CONTRACT.pdfSha256.slice(0, 2)}/${CONTRACT.pdfSha256}`
  const manifestRef = `sha256/${CONTRACT.manifestSha256.slice(0, 2)}/${CONTRACT.manifestSha256}`
  const course = join(root, 'teacher-structure-candidates', '62')
  const recovery = join(course, `.${CONTRACT.packageRef}.rollback-state`)
  const manifestPath = join(root, manifestRef)
  const originalUnlink = (nativeFs as any).unlinkSync
  const originalRename = (nativeFs as any).renameSync
  try {
    const sourcePdf = await fs.readFile(join(ingressRoot, CONTRACT.files.pdf))
    const sourceManifest = await fs.readFile(join(ingressRoot, CONTRACT.files.manifest))
    await Promise.all([
      fs.mkdir(reports),
      fs.mkdir(dirname(join(root, pdfRef)), { recursive: true }),
      fs.mkdir(dirname(manifestPath), { recursive: true }),
    ])
    await Promise.all([fs.writeFile(join(root, pdfRef), sourcePdf), fs.writeFile(manifestPath, sourceManifest)])
    await applyRecapCandidates({
      sourceRoot: root, target: target(), candidates: prepareRecapCandidates(await recaps(), target()),
      immutable: { pdf: { ...immutable().pdf, createdByThisRun: true }, manifest: { ...immutable().manifest, createdByThisRun: true } },
      backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json'),
    })

    ;(nativeFs as any).unlinkSync = (path: string, ...args: any[]) => {
      if (String(path).endsWith(CONTRACT.manifestSha256)) throw new Error('INJECTED_MANIFEST_DELETE_FAILURE')
      return originalUnlink(path, ...args)
    }
    assert.throws(
      () => rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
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
      () => rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') }),
      /INJECTED_RECOVERY_WRITE_FAILURE/,
    )
    ;(nativeFs as any).renameSync = originalRename
    const shared = JSON.parse(await fs.readFile(recovery, 'utf8'))
    assert.deepEqual(shared.removingAssetRefs, [])
    assert.deepEqual(shared.retainedSharedAssetRefs, [manifestRef])

    const resumed = rollbackPrivateRecapCandidates({ sourceRoot: root, backupPath: join(reports, 'backup.json'), receiptPath: join(reports, 'receipt.json') })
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

test('shared asset cleanup fails closed for a malformed candidate sidecar or unsafe candidate root', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'recaps-asset-scan-invalid-'))
  const outside = await fs.mkdtemp(join(tmpdir(), 'recaps-asset-scan-outside-'))
  try {
    await fs.mkdir(join(root, 'teacher-structure-candidates', '62'), { recursive: true })
    await fs.writeFile(join(root, 'teacher-structure-candidates', '62', 'broken.json'), '{')
    assert.throws(() => privateCandidateAssetReferences(root, [CONTRACT.pdfSha256], 'GRADE7_MATH_RECAPS'), /GRADE7_MATH_RECAPS_CANDIDATE_SCAN_INVALID/)
    await fs.rm(join(root, 'teacher-structure-candidates'), { recursive: true })
    await fs.symlink(outside, join(root, 'teacher-structure-candidates'))
    assert.throws(() => privateCandidateAssetReferences(root, [CONTRACT.pdfSha256], 'GRADE7_MATH_RECAPS'), /GRADE7_MATH_RECAPS_CANDIDATE_ROOT_INVALID/)
  } finally {
    await Promise.all([fs.rm(root, { recursive: true, force: true }), fs.rm(outside, { recursive: true, force: true })])
  }
})

test('domestic release arms recap compensation before import and requires durable recovery artifacts', async () => {
  const release = await fs.readFile(resolve(__dirname, '../../deploy/scripts/deploy-domestic.sh'), 'utf8')
  const start = release.indexOf('# GRADE7_MATH_RECAPS_REVIEW_INGRESS_BEGIN')
  const end = release.indexOf('# GRADE7_MATH_RECAPS_REVIEW_INGRESS_END')
  assert.ok(start >= 0 && end > start, '缺少四段回顾与思考固定发布闸门')
  const gate = release.slice(start, end)
  assert.match(gate, /20261006-grade7-upper-math-recaps-review-candidate-v1/)
  assert.match(gate, /'manifest\.json', 'recaps\.json', 'source\.pdf'/)
  assert.match(gate, /actual\.length !== names\.length/)
  assert.match(gate, /!stat\.isFile\(\) \|\| stat\.isSymbolicLink\(\)/)
  assert.match(gate, /import-grade7-math-recaps-review-candidate\.ts --apply/)
  assert.match(gate, /--backup "\$grade7_math_recaps_candidate_backup"/)
  assert.match(gate, /--receipt "\$grade7_math_recaps_candidate_receipt"/)
  assert.match(gate, /grade7-math-recaps-review-rollback\.cjs" --validate/)
  assert.match(gate, /DOCUMENT_VERSION_SOURCE_ROOT="\$grade7_math_recaps_candidate_source_root" npx ts-node/)
  assert.match(gate, /install -m 600 "\$grade7_math_recaps_candidate_receipt" "\$grade7_math_recaps_candidate_marker"/)
  const markerMayExist = gate.indexOf('grade7_math_recaps_candidate_marker_may_exist=1')
  const markerInstall = gate.indexOf('install -m 600 "$grade7_math_recaps_candidate_receipt" "$grade7_math_recaps_candidate_marker"')
  assert.ok(markerMayExist >= 0 && markerMayExist < markerInstall, 'marker 复制前必须纳入 ERR 补偿')
  assert.match(gate, /const configured = loaded\.parsed\?\.DOCUMENT_VERSION_SOURCE_ROOT/)
  assert.doesNotMatch(gate, /--source(?:\s|$)|--manifest(?:\s|$)|\bscp\b|\bssh\b/)
  const imported = gate.indexOf('import-grade7-math-recaps-review-candidate.ts --apply')
  const armed = gate.indexOf('grade7_math_recaps_candidate_compensation_armed=1')
  assert.ok(armed >= 0 && imported > armed, '必须在调用导入器前武装备份回滚，覆盖导入器收尾失败窗口')
  const rollbackStart = release.indexOf('rollback_grade7_math_recaps_candidate()')
  const rollbackEnd = release.indexOf('\nrollback() {', rollbackStart)
  assert.ok(rollbackStart >= 0 && rollbackEnd > rollbackStart, '缺少四段候选的 ERR 补偿函数')
  const rollbackGate = release.slice(rollbackStart, rollbackEnd)
  assert.match(rollbackGate, /if \(\( grade7_math_recaps_candidate_compensation_armed != 1 \)\); then/)
  assert.match(rollbackGate, /if \[\[ ! -f "\$grade7_math_recaps_candidate_backup" \|\| -L "\$grade7_math_recaps_candidate_backup" \|\| ! -f "\$grade7_math_recaps_candidate_receipt" \|\| -L "\$grade7_math_recaps_candidate_receipt" \]\]; then/)
  const durableArtifacts = rollbackGate.indexOf('if [[ ! -f "$grade7_math_recaps_candidate_backup"')
  const rollbackInvocation = rollbackGate.indexOf('grade7-math-recaps-review-rollback.cjs')
  assert.ok(durableArtifacts >= 0 && rollbackInvocation > durableArtifacts, '仅普通备份和回执存在时才把补偿交给回执校验回滚器')
  assert.match(rollbackGate, /--backup "\$grade7_math_recaps_candidate_backup"/)
  assert.match(rollbackGate, /--receipt "\$grade7_math_recaps_candidate_receipt"/)
  assert.match(rollbackGate, /if \(\( grade7_math_recaps_candidate_marker_may_exist == 1 \)\); then\n      if ! rm -f -- "\$grade7_math_recaps_candidate_marker"/)
  assert.ok(release.indexOf('rollback_grade7_math_recaps_candidate\n  rollback_grade7_math_triangle_candidate') >= 0, '通用 ERR 回滚必须先补偿四段私有候选')
})

test('domestic release removes either review marker when install copies it then fails', async () => {
  const release = await fs.readFile(resolve(__dirname, '../../deploy/scripts/deploy-domestic.sh'), 'utf8')
  await assertMarkerCopyFailureCompensates(release, {
    gateStart: '# GRADE7_MATH_RECAPS_REVIEW_INGRESS_BEGIN',
    gateEnd: '# GRADE7_MATH_RECAPS_REVIEW_INGRESS_END',
    rollback: 'rollback_grade7_math_recaps_candidate',
    prefix: 'grade7_math_recaps_candidate',
  })
  await assertMarkerCopyFailureCompensates(release, {
    gateStart: '# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_BEGIN',
    gateEnd: '# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_END',
    rollback: 'rollback_grade7_math_triangle_candidate',
    prefix: 'grade7_math_triangle_candidate',
  })
})

test('domestic release fails closed when either fixed Grade 7 math review ingress is absent', async () => {
  const release = await fs.readFile(resolve(__dirname, '../../deploy/scripts/deploy-domestic.sh'), 'utf8')
  await assertMissingFixedIngressFailsClosed(release, {
    gateStart: '# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_BEGIN',
    gateEnd: '# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_END',
    rootVariable: 'grade7_math_triangle_candidate_root',
    markerVariable: 'grade7_math_triangle_candidate_marker',
    expectedError: /七上数学 1-1 私有候选既没有可校验回执，也没有固定完整 ingress/,
  })
  await assertMissingFixedIngressFailsClosed(release, {
    gateStart: '# GRADE7_MATH_RECAPS_REVIEW_INGRESS_BEGIN',
    gateEnd: '# GRADE7_MATH_RECAPS_REVIEW_INGRESS_END',
    rootVariable: 'grade7_math_recaps_candidate_root',
    markerVariable: 'grade7_math_recaps_candidate_marker',
    expectedError: /七上数学回顾与思考私有候选既没有可校验回执，也没有固定完整 ingress/,
  })
})
