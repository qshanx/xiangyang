import * as assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { LearningAssetCleanupWorker } from '../src/learning-core/learning-asset/learning-asset-cleanup-worker'
import { LearningAssetOwner } from '../src/learning-core/learning-asset/learning-asset-owner'
import { PrivateLearningAssetBlobStore, PrivateLearningAssetIngress } from '../src/learning-core/learning-asset/private-learning-asset-blob-store'
import { PrismaLearningAssetStore } from '../src/learning-core/learning-asset/prisma-learning-asset-store'

const databaseUrl = process.env.ISSUE49_DATABASE_URL
const crashCase = process.env.ISSUE49_CRASH_CASE
const payload = process.env.ISSUE49_CRASH_PAYLOAD ? JSON.parse(process.env.ISSUE49_CRASH_PAYLOAD) : null

async function child() {
  const blobs = new PrivateLearningAssetBlobStore(payload.storageRoot)
  if (crashCase === 'ingress') {
    const ingress = new PrivateLearningAssetIngress(payload.ingressRoot, payload.storageRoot)
    await writeFile(payload.source, 'child ingress'); await writeFile(payload.ref, JSON.stringify(await ingress.receive(payload.source)))
  } else if (crashCase === 'reject') {
    const prisma = new PrismaClient({ datasources: { db: { url: payload.databaseUrl } } })
    const ingress = new PrivateLearningAssetIngress(payload.ingressRoot, payload.storageRoot)
    const owner = new LearningAssetOwner(new PrismaLearningAssetStore(prisma), blobs, ingress)
    await writeFile(payload.source, 'unsupported'); const ref = await ingress.receive(payload.source)
    await assert.rejects(owner.withOwnerTransaction(scope => owner.stage(scope, { actor: { role: 'student', actorId: `student:${payload.ownerId}` }, idempotencyKey: payload.key, displayName: 'reject.bin', declaredMimeType: 'application/octet-stream', ingressRef: ref })))
    await prisma.$disconnect()
  } else if (crashCase === 'final') {
    await blobs.promote(payload.key)
  } else if (crashCase === 'intent') {
    const prisma = new PrismaClient({ datasources: { db: { url: payload.databaseUrl } } })
    const store = new PrismaLearningAssetStore(prisma)
    await store.transaction(tx => store.createCleanupIntent(tx, payload.intent)); await prisma.$disconnect()
  } else process.exitCode = 1
  process.kill(process.pid, 'SIGKILL')
}

function crash(kind: string, value: Record<string, unknown>) {
  return new Promise<void>((resolve, reject) => {
    const process = fork(__filename, [], { execArgv: ['--require', 'ts-node/register'], env: { ...global.process.env, ISSUE49_CRASH_CASE: kind, ISSUE49_CRASH_PAYLOAD: JSON.stringify(value) }, stdio: 'ignore' })
    process.once('error', reject); process.once('exit', (_code, signal) => signal === 'SIGKILL' ? resolve() : reject(new Error(`${kind} crash child did not terminate`)))
  })
}

const rejects = (promise: Promise<unknown>) => assert.rejects(promise, (error: any) => error?.code === 'P2003' || /foreign key|restrict|target/i.test(error?.message || ''))

if (crashCase) void child()
else test('issue #49A PostgreSQL lifecycle: owner FK, locks, leases and crash recovery', { timeout: 90_000 }, async t => {
  if (!databaseUrl) return t.skip('ISSUE49_DATABASE_URL is required')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } }); const tag = `issue49-${randomUUID()}`
  const root = await mkdtemp(join(tmpdir(), `${tag}-`)); const ingressRoot = join(root, 'ingress'); const storageRoot = join(root, 'storage')
  await mkdir(ingressRoot, { mode: 0o700 }); await mkdir(storageRoot, { mode: 0o700 }); await chmod(ingressRoot, 0o700); await chmod(storageRoot, 0o700)
  const blobs = new PrivateLearningAssetBlobStore(storageRoot); const ingress = new PrivateLearningAssetIngress(ingressRoot, storageRoot); const store = new PrismaLearningAssetStore(prisma); const owner = new LearningAssetOwner(store, blobs, ingress)
  const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生', isSystem: 1 } })
  const user = (name: string) => prisma.user.create({ data: { username: `${tag}-${name}`, password: 'test', name, roles: { create: { roleId: role.id } } } })
  const [one, two] = await Promise.all([user('one'), user('two')]); const actor = (id: number) => ({ role: 'student' as const, actorId: `student:${id}` })
  const asset = (ownerId: number, key = `asset-${randomUUID()}`, purpose = 'tutor_attachment') => prisma.learningAsset.create({ data: { publicRef: randomUUID(), ownerId, purpose, originalName: 'test.txt', detectedType: 'text', detectedMime: 'text/plain', sizeBytes: 1, sha256: 'a'.repeat(64), privateObjectKey: key, status: 'staged', expiresAt: new Date(Date.now() + 86_400_000) } })
  try {
    // receipt→asset, usage→asset, cleanup→asset/receipt each use the same owner in their composite FK; every edge is Restrict.
    const direct = await asset(one.id, `${tag}-direct`)
    const receipt = await prisma.learningAssetStageReceipt.create({ data: { ownerId: one.id, idempotencyKey: `${tag}-receipt`, fingerprint: 'b'.repeat(64), assetId: direct.id, phase: 'committed', finalKey: direct.privateObjectKey } })
    await rejects(prisma.learningAssetStageReceipt.create({ data: { ownerId: two.id, idempotencyKey: `${tag}-cross-r`, fingerprint: 'c'.repeat(64), assetId: direct.id, phase: 'committed', finalKey: direct.privateObjectKey } }))
    await rejects(prisma.learningAssetUsage.create({ data: { ownerId: two.id, assetId: direct.id, usageRef: `${tag}-cross-u`, status: 'active' } }))
    await rejects(prisma.learningAssetCleanupIntent.create({ data: { intentRef: randomUUID(), ownerId: two.id, assetId: direct.id, targetKind: 'asset_final', targetKey: direct.privateObjectKey, reason: 'cross', notBefore: new Date(), availableAt: new Date(), authorizationHash: 'd'.repeat(64), status: 'pending' } }))
    await rejects(prisma.learningAssetCleanupIntent.create({ data: { intentRef: randomUUID(), ownerId: two.id, receiptId: receipt.id, targetKind: 'quarantine', targetKey: 'bad', reason: 'cross', notBefore: new Date(), availableAt: new Date(), authorizationHash: 'd'.repeat(64), status: 'pending' } }))
    await rejects(prisma.learningAsset.delete({ where: { id: direct.id } })); await rejects(prisma.user.delete({ where: { id: one.id } }))
    await rejects(prisma.learningAssetCleanupIntent.create({ data: { intentRef: randomUUID(), ownerId: one.id, assetId: direct.id, targetKind: 'asset_final', targetKey: 'substitution', reason: 'bad', notBefore: new Date(), availableAt: new Date(), authorizationHash: 'e'.repeat(64), status: 'pending' } }))

    const source = join(ingressRoot, 'one.txt'); await writeFile(source, 'one')
    const staged = await owner.withOwnerTransaction(async scope => owner.stage(scope, { actor: actor(one.id), idempotencyKey: `${tag}-same`, displayName: 'one.txt', declaredMimeType: 'text/plain', ingressRef: await ingress.receive(source) }))
    const replay = await owner.withOwnerTransaction(scope => owner.stage(scope, { actor: actor(one.id), idempotencyKey: `${tag}-same`, displayName: 'ignored', declaredMimeType: 'text/plain', ingressRef: { receipt: 'ingress-receipt-no-replay-needed.json' } }))
    assert.deepEqual({ assetRef: replay.assetRef, replayed: replay.replayed }, { assetRef: staged.assetRef, replayed: true })
    await owner.withOwnerTransaction(scope => owner.claimUsage(scope, { actor: actor(one.id), assetRef: staged.assetRef, usageRef: `${tag}-usage` }))
    await assert.rejects(owner.withOwnerTransaction(scope => owner.claimUsage(scope, { actor: actor(one.id), assetRef: staged.assetRef, usageRef: `${tag}-usage-2` })), /invalid_state|P2002/)
    await assert.rejects(owner.withOwnerTransaction(scope => owner.readStaged(scope, { actor: actor(two.id), assetRef: staged.assetRef })), /not_found|forbidden/)

    const reviewedAsset = await asset(one.id, `${tag}-reviewed`, 'paper_intake'); await writeFile(join(storageRoot, reviewedAsset.privateObjectKey), 'reviewed')
    const reviewedAttemptRef = `reviewed-whole-paper:${randomUUID()}`
    const reviewedIntake = { actor: { role: 'teacher' as const, actorId: `teacher:${one.id}` }, learnerRef: `student:${one.id}`, attemptRef: reviewedAttemptRef, assetRef: reviewedAsset.publicRef, expectedContentHash: 'a'.repeat(64), context: { requestId: `${tag}-request`, correlationId: `${tag}-correlation`, occurredAt: new Date().toISOString() } }
    assert.deepEqual(await owner.admitReviewedWholePaperIntake(reviewedIntake), { assetRef: reviewedAsset.publicRef, replayed: false })
    assert.deepEqual(await owner.admitReviewedWholePaperIntake(reviewedIntake), { assetRef: reviewedAsset.publicRef, replayed: true })
    await assert.rejects(owner.admitReviewedWholePaperIntake({ ...reviewedIntake, expectedContentHash: 'b'.repeat(64) }), /idempotency_conflict/)
    const otherReviewedAsset = await asset(two.id, `${tag}-reviewed-other`, 'paper_intake'); await writeFile(join(storageRoot, otherReviewedAsset.privateObjectKey), 'reviewed other')
    await assert.rejects(owner.admitReviewedWholePaperIntake({ ...reviewedIntake, learnerRef: `student:${two.id}`, assetRef: otherReviewedAsset.publicRef, actor: { role: 'teacher', actorId: `teacher:${two.id}` } }), /idempotency_conflict/)
    assert.equal(await prisma.learningAssetUsage.count({ where: { usageRef: reviewedAttemptRef } }), 1)
    await owner.revokeReviewedWholePaperIntake({ actor: reviewedIntake.actor, learnerRef: `student:${one.id}`, attemptRef: reviewedAttemptRef, reason: 'reviewed_whole_paper_cancelled', context: reviewedIntake.context })
    await assert.rejects(owner.admitReviewedWholePaperIntake(reviewedIntake), /learning_asset_invalid_state/)

    const refs = await Promise.all(['a', 'b'].map(async name => { const source = join(ingressRoot, `race-${name}`); await writeFile(source, name); return ingress.receive(source) }))
    const stagedRace = await Promise.allSettled(refs.map(ref => owner.withOwnerTransaction(scope => owner.stage(scope, { actor: actor(two.id), idempotencyKey: `${tag}-race`, displayName: 'race.txt', declaredMimeType: 'text/plain', ingressRef: ref }))))
    assert.ok(stagedRace.some(result => result.status === 'fulfilled')); assert.equal(await prisma.learningAsset.count({ where: { ownerId: two.id, originalName: 'race.txt' } }), 1)
    const stagedRow = await prisma.learningAsset.findFirstOrThrow({ where: { publicRef: staged.assetRef } }); await prisma.learningAsset.update({ where: { id: stagedRow.id }, data: { status: 'delete_pending' } })
    const cleanup = await store.transaction(tx => store.createCleanupIntent(tx, { ownerId: one.id, targetKind: 'asset_final', targetKey: stagedRow.privateObjectKey, assetId: stagedRow.id, reason: `${tag}-cleanup`, notBefore: new Date() }))
    const claims = await Promise.all([store.claimDue(new Date(), new Date(Date.now() + 60_000), 1_000), store.claimDue(new Date(), new Date(Date.now() + 60_000), 1_000)])
    assert.equal(claims.flat().filter(row => row.id === cleanup.id).length, 1)
    await prisma.learningAssetCleanupIntent.update({ where: { id: cleanup.id }, data: { status: 'leased', leaseUntil: new Date(Date.now() - 1) } })
    assert.equal((await store.claimDue(new Date(), new Date(Date.now() + 60_000), 1_000)).filter(row => row.id === cleanup.id).length, 1)

    const refPath = join(root, 'ref.json'); await crash('ingress', { ingressRoot, storageRoot, source: join(ingressRoot, 'crash-ingress'), ref: refPath })
    const fresh = new LearningAssetOwner(store, blobs, new PrivateLearningAssetIngress(ingressRoot, storageRoot))
    const crashIngressRef = JSON.parse(await readFile(refPath, 'utf8'))
    assert.ok((await fresh.withOwnerTransaction(scope => fresh.stage(scope, { actor: actor(two.id), idempotencyKey: `${tag}-crash-ingress`, displayName: 'crash.txt', declaredMimeType: 'text/plain', ingressRef: crashIngressRef }))).assetRef)
    await crash('reject', { ingressRoot, storageRoot, source: join(ingressRoot, 'reject'), databaseUrl, ownerId: two.id, key: `${tag}-reject` }); assert.equal(await prisma.learningAsset.count({ where: { ownerId: two.id, originalName: 'reject.bin' } }), 0)
    const stagingKey = `ingress-${randomUUID()}`; await writeFile(join(storageRoot, stagingKey), 'rename crash')
    const precommit = await prisma.learningAssetStageReceipt.create({ data: { ownerId: two.id, idempotencyKey: `${tag}-final`, fingerprint: 'f'.repeat(64), phase: 'receiving', stagingKey, leaseUntil: new Date(Date.now() - 1) } })
    await crash('final', { storageRoot, key: stagingKey }); await fresh.reconcile(new Date()); assert.equal((await prisma.learningAssetStageReceipt.findUniqueOrThrow({ where: { id: precommit.id } })).phase, 'failed')
    const intentAsset = await asset(two.id); await writeFile(join(storageRoot, intentAsset.privateObjectKey), 'delete after crash'); await prisma.learningAsset.update({ where: { id: intentAsset.id }, data: { status: 'delete_pending' } })
    await crash('intent', { databaseUrl, storageRoot, intent: { ownerId: two.id, targetKind: 'asset_final', targetKey: intentAsset.privateObjectKey, assetId: intentAsset.id, reason: `${tag}-intent`, notBefore: new Date() } })
    await new LearningAssetCleanupWorker(store, blobs).drain(); assert.equal(await blobs.exists(intentAsset.privateObjectKey), false)
  } finally { await prisma.$disconnect(); await rm(root, { recursive: true, force: true }) }
})
