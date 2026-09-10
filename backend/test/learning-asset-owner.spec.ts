import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrivateLearningAssetBlobStore, PrivateLearningAssetIngress } from '../src/learning-core/learning-asset/private-learning-asset-blob-store'

test('private ingress transfers a regular file and does not expose its path to the owner caller', async () => {
  const root = await mkdtemp(join(tmpdir(), 'issue49-owner-'))
  const ingressRoot = join(root, 'ingress'); const storageRoot = join(root, 'storage')
  await mkdir(ingressRoot); await mkdir(storageRoot)
  const candidate = join(ingressRoot, 'upload.bin'); await writeFile(candidate, 'asset bytes')
  const ingress = new PrivateLearningAssetIngress(ingressRoot, storageRoot)
  const receipt = await ingress.receive(candidate)
  assert.deepEqual(Object.keys(receipt), ['receipt'])
  assert.equal(typeof receipt.receipt, 'string')
  assert.equal(await new PrivateLearningAssetBlobStore(storageRoot).exists('upload.bin'), false)
  // A new ingress instance can recover the opaque receipt after process restart.
  assert.match(await new PrivateLearningAssetIngress(ingressRoot, storageRoot).keyFor(receipt), /^ingress-/)
})

test('ingress rejects symlinks and blob inspection detects content instead of trusting a declaration', async () => {
  const root = await mkdtemp(join(tmpdir(), 'issue49-owner-'))
  const ingressRoot = join(root, 'ingress'); const storageRoot = join(root, 'storage')
  await mkdir(ingressRoot); await mkdir(storageRoot)
  const source = join(ingressRoot, 'image'); await writeFile(source, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]))
  const ingress = new PrivateLearningAssetIngress(ingressRoot, storageRoot); const receipt = await ingress.receive(source)
  assert.equal((await new PrivateLearningAssetBlobStore(storageRoot).inspect(await ingress.keyFor(receipt), 'text/plain')).mime, 'image/png')
  await symlink(join(root, 'outside'), join(ingressRoot, 'link'))
  await assert.rejects(() => ingress.receive(join(ingressRoot, 'link')), /learning_asset_ingress_invalid/)
})

test('runtime owner stays isolated from paper, knowledge-admin, HTTP and legacy tutor modules', async () => {
  const text = await readFile(join(process.cwd(), 'src/learning-core/learning-asset/learning-asset-owner.ts'), 'utf8')
  // The asset-owned paper intake port is not a dependency on the PaperAssessment module.
  const imports = [...text.matchAll(/(?:from\s+|import\s*\(|require\s*\()['"]([^'"]+)['"]/g)].map(match => match[1])
  for (const path of imports) assert.doesNotMatch(path, /(?:^|\/)(?:paper|paper-assessment|knowledge-admin|student|learning-runtime|legacy-tutor)(?:\/|$)/i)
})

test('final key is deterministically recoverable from the private random staging key', async () => {
  const root = await mkdtemp(join(tmpdir(), 'issue49-owner-')); const storageRoot = join(root, 'storage')
  await mkdir(storageRoot)
  const store = new PrivateLearningAssetBlobStore(storageRoot)
  const stagingKey = 'ingress-90d05199-b9a8-4ff0-953d-16bdadc48641'
  assert.equal(store.finalKeyFor(stagingKey), store.finalKeyFor(stagingKey))
  assert.match(store.finalKeyFor(stagingKey), /^asset-[a-f0-9]{48}$/)
})
