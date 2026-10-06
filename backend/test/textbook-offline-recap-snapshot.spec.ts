import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const courseId = 701
const recapCodes = ['1-6', '2-5', '3-4', '5-4'] as const
const pdfHash = '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea'
const manifestHash = 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f'
const source = {
  pdfSha256: pdfHash, manifestSha256: manifestHash,
  contentDocumentVersionRef: 'document-version:91:1', bindingDocumentVersionRef: 'document-version:91:1',
  bindingSectionVersionRef: 'document-section-version:document-outline-version:document-version:91:1:1:1.1', sourceMode: 'manifest' as const,
}

const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')

function recapPayload(sectionCode: string) {
  return {
    schemaVersion: 1, sectionCode, title: '回顾与思考', batchId: `recap:${sectionCode}`, status: 'pending_human_review',
    source: {
      pdfHash, pdfDocumentId: 92, manifestHash,
      contentDocumentVersionRef: source.contentDocumentVersionRef, bindingDocumentVersionRef: source.bindingDocumentVersionRef,
      bindingSectionVersionRef: source.bindingSectionVersionRef, bindingScope: 'course_source_anchor',
    },
    blocks: [{ key: 'b', pageNumber: 46, role: 'review', column: '回顾与思考', text: '请回顾本章内容。', sourceText: '请回顾本章内容。', figureKeys: [], state: 'source_checked' }],
    figures: [], knowledgePoints: [], questions: [], issues: [],
  }
}

async function writeCommittedRecaps(directory: string) {
  await mkdir(directory, { recursive: true })
  const entries: { sectionCode: string; candidateFilename: string; envelopeSha256: string }[] = []
  for (const sectionCode of recapCodes) {
    const payload = recapPayload(sectionCode)
    const envelope = { schemaVersion: 1, courseId, lessonId: null, sectionCode, anchorLessonId: 21, payloadHash: sha256(JSON.stringify(payload)), payload }
    const bytes = Buffer.from(JSON.stringify(envelope))
    await writeFile(join(directory, `offline-${sectionCode}.json`), bytes)
    entries.push({ sectionCode, candidateFilename: `offline-${sectionCode}.json`, envelopeSha256: sha256(bytes) })
  }
  const markerPath = join(directory, 'offline-1-6-2-5-3-4-5-4.commit.json')
  await writeFile(markerPath, JSON.stringify({
    schemaVersion: 1, action: 'grade7_math_recaps_review_candidate_commit', packageRef: 'grade7-upper-math-recaps-review-candidate-v1',
    courseId, anchorLessonId: 21, source, entries,
  }))
  return markerPath
}

test('recap reader hides the whole package when a sidecar changes during its snapshot', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-recap-snapshot-'))
  const previousRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  const directory = join(root, 'teacher-structure-candidates', String(courseId))
  const fsPromises = require('node:fs/promises')
  const nativeReadFile = fsPromises.readFile
  try {
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
    await writeCommittedRecaps(directory)

    // Install the reader before the storage module loads. The direct endpoint
    // lookup reads 1-6 once; after the four package reads finish, a deployment
    // replaces 5-4. The stability pass must reject the whole package.
    let candidateReads = 0, replacementApplied = false
    fsPromises.readFile = async (path: any, ...args: any[]) => {
      const bytes = await nativeReadFile(path, ...args)
      if (recapCodes.some(sectionCode => String(path).endsWith(`/offline-${sectionCode}.json`)) && ++candidateReads === recapCodes.length + 1) {
        replacementApplied = true
        await writeFile(join(directory, 'offline-5-4.json'), '{')
      }
      return bytes
    }
    const storage = await import('../src/courses-admin/textbook-structure-candidate-storage')
    assert.equal(await storage.readPrivateOfflineStructureCandidate(courseId, '1-6'), null)
    assert.equal(replacementApplied, true)
    assert.equal(await storage.readPrivateGrade7RecapStructureCandidates(courseId), null)
    assert.equal((await storage.readPrivateOtherOfflineStructureCandidates(courseId)).size, 0)
  } finally {
    fsPromises.readFile = nativeReadFile
    if (previousRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousRoot
    await rm(root, { recursive: true, force: true })
  }
})

test('recap reader hides the whole package when its commit marker changes during the snapshot', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-recap-marker-snapshot-'))
  const previousRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  const directory = join(root, 'teacher-structure-candidates', String(courseId))
  const fsPromises = require('node:fs/promises')
  const nativeReadFile = fsPromises.readFile
  try {
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
    const markerPath = await writeCommittedRecaps(directory)
    let markerReads = 0, markerChanged = false
    fsPromises.readFile = async (path: any, ...args: any[]) => {
      const bytes = await nativeReadFile(path, ...args)
      if (String(path).endsWith('/offline-1-6-2-5-3-4-5-4.commit.json') && ++markerReads === 1) {
        markerChanged = true
        await writeFile(markerPath, '{')
      }
      return bytes
    }
    const storage = await import('../src/courses-admin/textbook-structure-candidate-storage')
    assert.equal(await storage.readPrivateGrade7RecapStructureCandidates(courseId), null)
    assert.equal(markerChanged, true)
    assert.equal(await storage.readPrivateOfflineStructureCandidate(courseId, '1-6'), null)
    assert.equal((await storage.readPrivateOtherOfflineStructureCandidates(courseId)).size, 0)
  } finally {
    fsPromises.readFile = nativeReadFile
    if (previousRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousRoot
    await rm(root, { recursive: true, force: true })
  }
})

test('recap reader hides the whole package when a sidecar changes after its confirmed read', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-recap-terminal-snapshot-'))
  const previousRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  const directory = join(root, 'teacher-structure-candidates', String(courseId))
  const fsPromises = require('node:fs/promises')
  const nativeReadFile = fsPromises.readFile
  try {
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
    await writeCommittedRecaps(directory)
    let candidateReads = 0, replacementApplied = false
    fsPromises.readFile = async (path: any, ...args: any[]) => {
      const bytes = await nativeReadFile(path, ...args)
      if (recapCodes.some(sectionCode => String(path).endsWith(`/offline-${sectionCode}.json`)) && ++candidateReads === recapCodes.length * 2) {
        replacementApplied = true
        await writeFile(join(directory, 'offline-5-4.json'), '{')
      }
      return bytes
    }
    const storage = await import('../src/courses-admin/textbook-structure-candidate-storage')
    assert.equal(await storage.readPrivateGrade7RecapStructureCandidates(courseId), null)
    assert.equal(replacementApplied, true)
  } finally {
    fsPromises.readFile = nativeReadFile
    if (previousRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousRoot
    await rm(root, { recursive: true, force: true })
  }
})

test('recap reader hides the whole package when the importer lock begins after sidecar confirmation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-recap-lock-snapshot-'))
  const previousRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  const candidatesRoot = join(root, 'teacher-structure-candidates')
  const directory = join(candidatesRoot, String(courseId))
  const fsPromises = require('node:fs/promises')
  const nativeReadFile = fsPromises.readFile
  try {
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
    await writeCommittedRecaps(directory)
    let candidateReads = 0, lockApplied = false
    fsPromises.readFile = async (path: any, ...args: any[]) => {
      const bytes = await nativeReadFile(path, ...args)
      if (recapCodes.some(sectionCode => String(path).endsWith(`/offline-${sectionCode}.json`)) && ++candidateReads === recapCodes.length * 2) {
        lockApplied = true
        await writeFile(join(candidatesRoot, '.grade7-upper-math-recaps-review-candidate-v1.lock.owner.json'), '{}')
      }
      return bytes
    }
    const storage = await import('../src/courses-admin/textbook-structure-candidate-storage')
    assert.equal(await storage.readPrivateGrade7RecapStructureCandidates(courseId), null)
    assert.equal(lockApplied, true)
  } finally {
    fsPromises.readFile = nativeReadFile
    if (previousRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousRoot
    await rm(root, { recursive: true, force: true })
  }
})
