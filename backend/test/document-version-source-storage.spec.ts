import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'

const hash = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')

async function fixture() {
  const root = await fs.mkdtemp(join(tmpdir(), 'issue107-source-'))
  const staging = join(root, 'staging')
  const objects = join(root, 'objects')
  await fs.mkdir(staging); await fs.mkdir(objects)
  const storage = new LocalDocumentVersionSourceStorage({ stagingRoot: staging, sourceRoot: objects, maxBytes: 32 })
  return { root, staging, objects, storage, dispose: () => fs.rm(root, { recursive: true, force: true }) }
}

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
