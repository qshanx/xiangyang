import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

const { CONTRACTS, validateRecapsReceipt, verifyTextbookReviewIngress } = require('../../deploy/scripts/verify-grade7-math-review-ingress.cjs')

type FixtureContract = {
  kind: 'triangle'
  packageRef: string
  ingressDir: string
  marker: string
  maximumReceiptBytes: number
  files: Array<{ name: string; sha256: string; sizeBytes: number; bytes: Buffer }>
}

const sha256 = (value: Buffer) => createHash('sha256').update(value).digest('hex')
const storageRef = (hash: string) => `sha256/${hash.slice(0, 2)}/${hash}`

function contract(packageRef: string, suffix: string): FixtureContract {
  const files = [
    ['candidate.json', `candidate:${suffix}`],
    ['manifest.json', `manifest:${suffix}`],
    ['source.pdf', `pdf:${suffix}`],
  ].map(([name, value]) => {
    const bytes = Buffer.from(value)
    return { name, bytes, sha256: sha256(bytes), sizeBytes: bytes.length }
  })
  return { kind: 'triangle', packageRef, ingressDir: `ingress-${suffix}`, marker: `marker-${suffix}.json`, maximumReceiptBytes: 64 * 1024, files }
}

function validRecapsReceipt(value: any) {
  const pdf = value.files.find((file: any) => file.name === 'source.pdf')
  const manifest = value.files.find((file: any) => file.name === 'manifest.json')
  const target = {
    courseId: 1,
    anchorLessonId: 2,
    contentDocumentVersionRef: 'document-version:1:1',
    bindingDocumentVersionRef: 'document-version:1:1',
    bindingSectionVersionRef: 'document-section-version:1:1',
  }
  const sections = ['1-6', '2-5', '3-4', '5-4']
  return {
    action: 'grade7_math_recaps_review_candidate_import',
    packageRef: value.packageRef,
    applied: true,
    databaseWrites: 0,
    target,
    candidateWrites: sections.map((sectionCode, index) => ({ sectionCode, candidateWrite: 'already_applied', appliedEnvelopeHash: `${index + 1}`.repeat(64) })),
    source: {
      pdf: { sha256: pdf.sha256, storageObjectRef: storageRef(pdf.sha256), sizeBytes: pdf.sizeBytes, createdByThisRun: false },
      manifest: { sha256: manifest.sha256, storageObjectRef: storageRef(manifest.sha256), sizeBytes: manifest.sizeBytes, createdByThisRun: false },
      identity: { pdfSha256: pdf.sha256, manifestSha256: manifest.sha256, ...target, sourceMode: 'manifest' },
    },
    backup: { entries: sections.map((sectionCode, index) => ({ sectionCode, appliedEnvelopeHash: `${index + 1}`.repeat(64), previousEnvelopeHash: null })) },
    commit: { candidateRelativePath: '1/offline-1-6-2-5-3-4-5-4.commit.json', commitHash: 'c'.repeat(64), commitMarkerWrite: 'already_applied' },
  }
}

function validTriangleReceipt(value: FixtureContract) {
  const pdf = value.files.find(file => file.name === 'source.pdf')!
  const manifest = value.files.find(file => file.name === 'manifest.json')!
  return {
    action: 'grade7_math_triangle_review_candidate_import',
    packageRef: value.packageRef,
    applied: true,
    databaseWrites: 0,
    candidateWrite: 'already_applied',
    target: {
      courseId: 1,
      lessonId: 2,
      knowledgeBaseId: 3,
      contentDocumentVersionRef: 'document-version:1:1',
      bindingDocumentVersionRef: 'document-version:1:1',
      bindingSectionVersionRef: 'document-section-version:1:1',
    },
    structure: { sectionCode: '1-1', title: '认识三角形', themes: 5, knowledgePoints: 18, questions: 34, status: 'pending_human_review' },
    source: {
      pdf: { sha256: pdf.sha256, storageObjectRef: storageRef(pdf.sha256), sizeBytes: pdf.sizeBytes, createdByThisRun: false },
      manifest: { sha256: manifest.sha256, storageObjectRef: storageRef(manifest.sha256), sizeBytes: manifest.sizeBytes, createdByThisRun: false },
    },
    backup: { appliedEnvelopeHash: 'a'.repeat(64), previousEnvelopeHash: null },
  }
}

function withFixture(run: (root: string, ingressParent: string, markerParent: string, contracts: FixtureContract[]) => void) {
  const root = mkdtempSync(join(tmpdir(), 'textbook-release-preflight-'))
  const ingressParent = join(root, 'ingress')
  const markerParent = join(root, 'markers')
  const contracts = [contract('test-triangle-a', 'a'), contract('test-triangle-b', 'b')]
  try {
    mkdirSync(ingressParent)
    mkdirSync(markerParent)
    run(root, ingressParent, markerParent, contracts)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function writeIngress(ingressParent: string, value: FixtureContract) {
  const directory = join(ingressParent, value.ingressDir)
  mkdirSync(directory)
  for (const file of value.files) writeFileSync(join(directory, file.name), file.bytes)
}

test('release preflight accepts only fixed complete ingress files and reports no paths or hashes', () => {
  withFixture((_root, ingressParent, markerParent, contracts) => {
    contracts.forEach(value => writeIngress(ingressParent, value))
    const result = verifyTextbookReviewIngress({ ingressParent, markerParent, contracts })
    assert.deepEqual(result, {
      event: 'textbook_review_ingress_preflight',
      packages: contracts.map(value => ({ packageRef: value.packageRef, source: 'ingress' })),
    })
    assert.doesNotMatch(JSON.stringify(result), /ingress-|marker-|sha256/)
  })
})

test('a valid restricted receipt replaces the ingress requirement, while an invalid receipt fails closed', () => {
  withFixture((_root, ingressParent, markerParent, contracts) => {
    for (const value of contracts) writeFileSync(join(markerParent, value.marker), JSON.stringify(validTriangleReceipt(value)))
    assert.deepEqual(verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }).packages.map((item: any) => item.source), ['marker', 'marker'])

    writeIngress(ingressParent, contracts[0])
    writeFileSync(join(markerParent, contracts[0].marker), '{')
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_MARKER_INVALID/)

    writeFileSync(join(markerParent, contracts[0].marker), `${JSON.stringify(validTriangleReceipt(contracts[0]))}${' '.repeat(64 * 1024)}`)
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_MARKER_INVALID/)

    rmSync(join(markerParent, contracts[0].marker))
    symlinkSync(join(ingressParent, contracts[0].ingressDir, 'candidate.json'), join(markerParent, contracts[0].marker))
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_MARKER_INVALID/)
  })
})

test('triangle receipt rejects missing and invalid immutable source sizes before a release starts', () => {
  withFixture((_root, ingressParent, markerParent, contracts) => {
    const invalidReceipts = [
      (receipt: any) => { delete receipt.source.pdf.sizeBytes },
      (receipt: any) => { receipt.source.manifest.sizeBytes = 0 },
      (receipt: any) => { receipt.source.pdf.sizeBytes = '1' },
      (receipt: any) => { receipt.source.manifest.sizeBytes += 1 },
      (receipt: any) => { receipt.source.pdf.createdByThisRun = 'false' },
    ]
    for (const makeInvalid of invalidReceipts) {
      const receipt = validTriangleReceipt(contracts[0])
      makeInvalid(receipt)
      writeFileSync(join(markerParent, contracts[0].marker), JSON.stringify(receipt))
      writeFileSync(join(markerParent, contracts[1].marker), JSON.stringify(validTriangleReceipt(contracts[1])))
      assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /GRADE7_MATH_TRIANGLE_REVIEW_RECEIPT_INVALID/)
    }
  })
})

test('the recap receipt accepts the existing private-review contract and rejects a reordered candidate', () => {
  const recaps = CONTRACTS.find((value: any) => value.kind === 'recaps')
  const receipt = validRecapsReceipt(recaps)
  assert.doesNotThrow(() => validateRecapsReceipt(receipt, recaps))
  receipt.candidateWrites[1].sectionCode = '1-6'
  assert.throws(() => validateRecapsReceipt(receipt, recaps), /GRADE7_MATH_RECAPS_REVIEW_RECEIPT_INVALID/)

  const wrongSize = validRecapsReceipt(recaps)
  wrongSize.source.pdf.sizeBytes += 1
  assert.throws(() => validateRecapsReceipt(wrongSize, recaps), /GRADE7_MATH_RECAPS_REVIEW_RECEIPT_INVALID/)

  const wrongCreationFlag = validRecapsReceipt(recaps)
  ;(wrongCreationFlag.source.manifest as any).createdByThisRun = 'false'
  assert.throws(() => validateRecapsReceipt(wrongCreationFlag, recaps), /GRADE7_MATH_RECAPS_REVIEW_RECEIPT_INVALID/)
})

test('missing, extra, mismatched, and linked ingress entries stop before a release can start', () => {
  withFixture((_root, ingressParent, markerParent, contracts) => {
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_INGRESS_UNAVAILABLE/)

    writeIngress(ingressParent, contracts[0])
    writeIngress(ingressParent, contracts[1])
    writeFileSync(join(ingressParent, contracts[0].ingressDir, 'unexpected.json'), '{}')
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_INGRESS_LAYOUT_INVALID/)

    rmSync(join(ingressParent, contracts[0].ingressDir, 'unexpected.json'))
    writeFileSync(join(ingressParent, contracts[0].ingressDir, 'candidate.json'), 'changed')
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_INGRESS_HASH_MISMATCH/)

    writeFileSync(join(ingressParent, contracts[0].ingressDir, 'candidate.json'), contracts[0].files[0].bytes)
    rmSync(join(ingressParent, contracts[0].ingressDir, 'manifest.json'))
    symlinkSync(join(ingressParent, contracts[0].ingressDir, 'candidate.json'), join(ingressParent, contracts[0].ingressDir, 'manifest.json'))
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_INGRESS_FILE_INVALID/)
  })
})

test('linked ingress and marker parent directories are rejected before their children are read', () => {
  withFixture((root, ingressParent, markerParent, contracts) => {
    const linkedIngressParent = join(root, 'linked-ingress')
    symlinkSync(ingressParent, linkedIngressParent)
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent: linkedIngressParent, markerParent, contracts }), /TEXTBOOK_REVIEW_INGRESS_PARENT_INVALID/)

    const linkedMarkerParent = join(root, 'linked-markers')
    symlinkSync(markerParent, linkedMarkerParent)
    assert.throws(() => verifyTextbookReviewIngress({ ingressParent, markerParent: linkedMarkerParent, contracts }), /TEXTBOOK_REVIEW_MARKER_PARENT_INVALID/)
  })
})

test('domestic deployment invokes the preflight before storage, archive, dependencies, and database backup', () => {
  const source = readFileSync(resolve(__dirname, '../../deploy/scripts/deploy-domestic.sh'), 'utf8')
  const position = source.indexOf('verify-grade7-math-review-ingress.cjs')
  assert.ok(position >= 0)
  for (const later of ['release_retention_prepare_storage', 'git -C "$PROJECT_DIR" archive', 'npm ci', 'scripts/backup-postgres.ts']) {
    assert.ok(position < source.indexOf(later), `${later} must remain after textbook ingress preflight`)
  }
})
