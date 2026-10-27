import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { photoOfficialRoute } from '../src/ai-models/adapters/photo-official-chat-completion.adapter'
import { readVerifiedPhotoAgentCapability } from '../src/learning-core/coach-agent/coach-agent-capability'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { syntheticPhotoModel, syntheticPhotoProbeFetcher } from './fixtures/photo-agent-official'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL

test('official photo capability persists independently and fences revoke, reverify and concurrent configuration changes', { skip: !url, timeout: 60_000 }, async t => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const db = new PrismaClient({ datasources: { db: { url } } }), suffix = randomUUID(), fixture = syntheticPhotoModel()
  const operator = await db.user.create({ data: { username: `photo-probe-${suffix}`, password: 'synthetic-unused', name: '拍题合成核验员' } })
  const coachProof = { unrelatedCoachProof: 'must-stay-unchanged' }
  const model = await db.aiModel.create({ data: { name: `photo-probe-${suffix}`, provider: fixture.provider, modelCode: fixture.modelCode,
    encryptedApiKey: fixture.encryptedApiKey, maxTokensLimit: 8192, timeoutMs: 45000, connectionStatus: 1, agentCapability: coachProof } })
  let concurrentChange: (() => Promise<void>) | undefined
  const fake = syntheticPhotoProbeFetcher(async () => { await concurrentChange?.() })
  const adapters = new AdapterRegistry()
  const owner = new AiModelsService(db, adapters, undefined, undefined, fake.fetcher)
  const row = () => db.aiModel.findUniqueOrThrow({ where: { id: model.id } })
  const valid = async () => { const current = await row(), route = photoOfficialRoute(current); return readVerifiedPhotoAgentCapability(current, route.modelAlias, route.routeRevision) }
  const service = new StudentWrongQuestionAiAnalysisService(db, adapters, {} as any, ChatGatewayRouting.disabled(), fake.fetcher)
  const signal = new AbortController().signal
  try {
    assert.equal((await owner.testAgentCapability(model.id, true, operator.id, '127.0.0.1', 'photo')).success, true)
    const first = await valid()
    assert.ok(first); assert.equal(first.evidence.environment, 'configured-photo-official'); assert.equal(first.vision, true)
    assert.deepEqual((await row()).agentCapability, coachProof)
    const prepared = await service.preparePhotoPageAgent(signal)
    assert.equal(prepared.binding.modelId, model.id)
    await prepared.assertActive(signal)
    const projection = JSON.parse(JSON.stringify(await owner.findOne(model.id)))
    assert.equal(projection.photoAgentCapability.evidence.id, first.evidence.id)
    assert.equal(JSON.stringify(projection).includes(fixture.encryptedApiKey), false)
    assert.equal(JSON.stringify(projection).includes('synthetic-photo-agent-credential'), false)

    await owner.revokeAgentCapability(model.id, operator.id, '127.0.0.1', 'photo')
    assert.equal(await valid(), null); assert.deepEqual((await row()).agentCapability, coachProof)
    await assert.rejects(prepared.assertActive(signal), /配置或能力已改变/)
    assert.equal((await owner.findOne(model.id)).photoAgentCapability, null)

    assert.equal((await owner.testAgentCapability(model.id, true, operator.id, '127.0.0.1', 'photo')).success, true)
    assert.notEqual((await valid())!.evidence.id, first.evidence.id)
    await assert.rejects(prepared.assertActive(signal), /配置或能力已改变/)
    const second = await service.preparePhotoPageAgent(signal)
    await owner.update(model.id, { temperature: 0.42 } as any, operator.id, '127.0.0.1')
    assert.equal((await row()).photoAgentCapability, null)
    await assert.rejects(second.assertActive(signal), /配置或能力已改变/)

    concurrentChange = async () => { await db.aiModel.update({ where: { id: model.id }, data: { temperature: 0.43 } }) }
    assert.equal((await owner.testAgentCapability(model.id, true, operator.id, '127.0.0.1', 'photo')).success, false)
    assert.equal(await valid(), null)
    concurrentChange = undefined
    assert.equal((await owner.testAgentCapability(model.id, true, operator.id, '127.0.0.1', 'photo')).success, true)
    concurrentChange = async () => { await owner.revokeAgentCapability(model.id, operator.id, '127.0.0.1', 'photo') }
    assert.equal((await owner.testAgentCapability(model.id, true, operator.id, '127.0.0.1', 'photo')).success, false)
    assert.equal(await valid(), null)
    concurrentChange = undefined

    await db.aiModel.update({ where: { id: model.id }, data: { capability: 'transcription', photoAgentCapability: first as any } })
    assert.equal((await owner.findOne(model.id)).photoAgentCapability, null)
    const before = fake.requests.length
    assert.equal((await owner.testAgentCapability(model.id, true, operator.id, '127.0.0.1', 'photo')).success, false)
    assert.equal(fake.requests.length, before, 'non-chat purpose must fail before outbound requests')
    assert.equal((await row()).photoAgentCapability, null)
    assert.ok(await db.auditLog.count({ where: { userId: operator.id, action: 'test_photo_agent' } }) >= 1)
    t.diagnostic('Real isolated PostgreSQL persisted/reloaded independent photo proof, preserved coach proof, rejected stale in-flight binding and concurrent probe saves; model protocol is synthetic.')
  } finally {
    await db.auditLog.deleteMany({ where: { userId: operator.id } })
    await db.aiModel.delete({ where: { id: model.id } })
    await db.user.delete({ where: { id: operator.id } })
    await db.$disconnect()
  }
})
