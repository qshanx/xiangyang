import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'

const hash = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')

test('default source storage limit accepts the reviewed grade 3 textbook size', () => {
  const storage = new LocalDocumentVersionSourceStorage()
  assert.ok((storage as any).maxBytes >= 157_520_466)
})

async function fixture() {
  const root = await fs.mkdtemp(join(tmpdir(), 'issue107-source-'))
  const legacy = join(root, 'legacy')
  const incoming = join(root, 'incoming')
  const staging = join(root, 'staging')
  const objects = join(root, 'objects')
  await fs.mkdir(legacy); await fs.mkdir(incoming); await fs.mkdir(staging); await fs.mkdir(objects)
  const storage = new LocalDocumentVersionSourceStorage({ legacySourceRoot: legacy, incomingRoot: incoming, stagingRoot: staging, sourceRoot: objects, maxBytes: 32 })
  return { root, legacy, incoming, staging, objects, storage, dispose: () => fs.rm(root, { recursive: true, force: true }) }
}

test('backfill copies an audited legacy source into staging without deleting the original', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('legacy textbook')
    const digest = hash(bytes)
    const source = join(f.legacy, 'grade-8.pdf')
    await fs.writeFile(source, bytes)

    const staged = await f.storage.copyLegacyToStaging({
      legacyPath: 'grade-8.pdf', receiptScope: 'backfill-467', sha256: digest, sizeBytes: bytes.length,
    })

    assert.equal(staged.sha256, digest)
    assert.equal(staged.sizeBytes, bytes.length)
    assert.match(staged.storageObjectRef, /^staging\/backfill-467\/[0-9a-f-]+$/)
    assert.deepEqual(await fs.readFile(source), bytes)
    assert.deepEqual(await fs.readFile(join(f.staging, staged.storageObjectRef.slice('staging/'.length))), bytes)
  } finally { await f.dispose() }
})

test('backfill source copy fails closed on path escape, symlink, or audited hash drift', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('legacy textbook')
    const source = join(f.legacy, 'grade-8.pdf')
    await fs.writeFile(source, bytes)
    await fs.writeFile(join(f.root, 'outside.pdf'), bytes)
    await fs.symlink(source, join(f.legacy, 'linked.pdf'))
    const input = { receiptScope: 'backfill-467', sha256: hash(bytes), sizeBytes: bytes.length }

    await assert.rejects(f.storage.copyLegacyToStaging({ ...input, legacyPath: '../grade-8.pdf' }))
    await assert.rejects(f.storage.copyLegacyToStaging({ ...input, legacyPath: join(f.root, 'outside.pdf') }))
    await assert.rejects(f.storage.copyLegacyToStaging({ ...input, legacyPath: 'linked.pdf' }))
    await assert.rejects(f.storage.copyLegacyToStaging({ ...input, legacyPath: 'grade-8.pdf', sha256: '0'.repeat(64) }))
  } finally { await f.dispose() }
})

test('backfill accepts an audited absolute legacy path only when it remains inside the trusted root', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('legacy textbook')
    const source = join(f.legacy, 'grade-8.pdf')
    await fs.writeFile(source, bytes)
    const staged = await f.storage.copyLegacyToStaging({ legacyPath: source, receiptScope: 'backfill-467', sha256: hash(bytes), sizeBytes: bytes.length })
    assert.deepEqual(await fs.readFile(source), bytes)
    assert.deepEqual(await fs.readFile(join(f.staging, staged.storageObjectRef.slice('staging/'.length))), bytes)
  } finally { await f.dispose() }
})

test('verified textbook staging accepts the internal verified_import receipt scope', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('verified textbook')
    const source = join(await fs.realpath(f.incoming), 'book.pdf')
    await fs.writeFile(source, bytes)
    const staged = await f.storage.acceptStaging({ incomingPath: source, receiptScope: 'verified_import:58' })
    assert.match(staged.storageObjectRef, /^staging\/verified_import:58\/[0-9a-f-]+$/)
    assert.deepEqual(await fs.readFile(join(f.staging, staged.storageObjectRef.slice('staging/'.length))), bytes)
    await assert.rejects(fs.stat(source))
  } finally { await f.dispose() }
})

test('verified textbook staging resolves configured roots when the request is handled', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'verified-textbook-runtime-roots-'))
  const incoming = join(root, 'incoming')
  const staging = join(root, 'staging')
  const objects = join(root, 'objects')
  const previousIncoming = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const previousStaging = process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT
  const previousObjects = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  try {
    await Promise.all([fs.mkdir(incoming), fs.mkdir(staging), fs.mkdir(objects)])
    delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    delete process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT
    delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    const storage = new LocalDocumentVersionSourceStorage()

    process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = incoming
    process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT = staging
    process.env.DOCUMENT_VERSION_SOURCE_ROOT = objects
    const trustedIncoming = await fs.realpath(incoming)
    const source = join(trustedIncoming, 'verified_textbook', 'book.json')
    await fs.mkdir(join(trustedIncoming, 'verified_textbook'))
    await fs.writeFile(source, 'reviewed textbook manifest')

    const staged = await storage.acceptStaging({ incomingPath: source, receiptScope: 'verified_import:62' })
    assert.deepEqual(await fs.readFile(join(staging, staged.storageObjectRef.slice('staging/'.length)), 'utf8'), 'reviewed textbook manifest')
  } finally {
    if (previousIncoming === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = previousIncoming
    if (previousStaging === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT = previousStaging
    if (previousObjects === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = previousObjects
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('local source storage only stages a trusted regular staging file into its content-addressed immutable ref', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('immutable document')
    const digest = hash(bytes)
    await fs.writeFile(join(f.staging, 'math.pdf'), bytes)
    const first = await f.storage.stageImmutable({ storageObjectRef: 'staging/math.pdf', sha256: digest, sizeBytes: bytes.length })
    const replay = await f.storage.stageImmutable({ storageObjectRef: 'staging/math.pdf', sha256: digest, sizeBytes: bytes.length })
    assert.deepEqual(first, { storageObjectRef: `sha256/${digest.slice(0, 2)}/${digest}`, sha256: digest, sizeBytes: bytes.length })
    assert.deepEqual(replay, first)
    assert.deepEqual(await fs.readFile(join(f.objects, first.storageObjectRef)), bytes)
  } finally { await f.dispose() }
})

test('local source storage rejects staging escapes, symlinks, non-files and size/hash mismatches', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('abc'); const digest = hash(bytes)
    await fs.writeFile(join(f.staging, 'ok.txt'), bytes)
    await fs.mkdir(join(f.staging, 'folder'))
    await fs.symlink(join(f.staging, 'ok.txt'), join(f.staging, 'link.txt'))
    await assert.rejects(f.storage.stageImmutable({ storageObjectRef: 'staging/../ok.txt', sha256: digest, sizeBytes: 3 }))
    await assert.rejects(f.storage.stageImmutable({ storageObjectRef: 'staging/link.txt', sha256: digest, sizeBytes: 3 }))
    await assert.rejects(f.storage.stageImmutable({ storageObjectRef: 'staging/folder', sha256: digest, sizeBytes: 3 }))
    await assert.rejects(f.storage.stageImmutable({ storageObjectRef: 'staging/ok.txt', sha256: digest, sizeBytes: 4 }))
    await assert.rejects(f.storage.stageImmutable({ storageObjectRef: 'staging/ok.txt', sha256: '0'.repeat(64), sizeBytes: 3 }))
  } finally { await f.dispose() }
})

test('cleanup needs a service authorization, affects only the exact immutable object, and is replay-safe', async () => {
  const f = await fixture()
  try {
    const bytes = Buffer.from('same hash'); const digest = hash(bytes)
    await fs.writeFile(join(f.staging, 'one.txt'), bytes)
    const object = await f.storage.stageImmutable({ storageObjectRef: 'staging/one.txt', sha256: digest, sizeBytes: bytes.length })
    await assert.rejects(f.storage.cleanupUnbound({ storageObjectRef: object.storageObjectRef, authorization: { storageObjectRef: object.storageObjectRef, authorizationRef: 'not-authorized' } }))
    const authorization = await f.storage.authorizeCleanup(object.storageObjectRef)
    await assert.rejects(f.storage.cleanupUnbound({ storageObjectRef: 'sha256/00/' + '0'.repeat(64), authorization }))
    await f.storage.cleanupUnbound({ storageObjectRef: object.storageObjectRef, authorization })
    await assert.rejects(f.storage.cleanupUnbound({ storageObjectRef: object.storageObjectRef, authorization }))
    await assert.rejects(fs.stat(join(f.objects, object.storageObjectRef)))
  } finally { await f.dispose() }
})
