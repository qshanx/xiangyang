import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import Ajv from 'ajv'
import { encrypt } from '../src/common/crypto.util'
import { proxyFetch, type ProxyFetchOptions } from '../src/common/proxy-fetch'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { PhotoOfficialChatCompletionPort } from '../src/ai-models/adapters/photo-official-chat-completion.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoPageAgentService, PHOTO_PAGE_AGENT_TOOLS } from '../src/student/photo-study/photo-page-agent.service'
import { PHOTO_AGENT_VIEW_SCHEMA } from '../src/student/photo-study/photo-agent-contract'
import type { BatchView } from '../src/student/photo-study/photo-study.types'
import { coachToolFingerprint } from '../src/learning-core/coach-agent/coach-agent-runner'

const configFile = process.env.PHOTO_AGENT_REAL_CONFIG_FILE
const imageFile = process.env.PHOTO_AGENT_REAL_IMAGE_FILE
const endpoint = 'https://api.deepseek.com/v1/chat/completions'
// The user authorized only this registered ten-question sample, not arbitrary images.
const registeredImage = '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.runtime/photo-regression/rational-operations-10/prepared-20261020-final.jpg'

/** Observe only public response fields while forwarding the original byte stream and cancellation. */
function observeOfficialResponses(records: Array<Record<string, unknown>>) {
  return async (url: string, options?: ProxyFetchOptions): Promise<Response> => {
    assert.ok(url === endpoint, 'The real diagnostic must retain the authorized destination.')
    const started = Date.now(), tools = new Map<number, { id: string; name: string; arguments: string }>()
    const record: Record<string, any> = { responseNumber: records.length + 1, frames: 0, contentCharacters: 0, models: [], finishReasons: [], tools: [], done: false }
    records.push(record)
    let response: Response
    try { response = await proxyFetch(url, options) } catch (error) {
      record.fetchFailed = true; record.elapsedMs = Date.now() - started
      throw error
    }
    record.status = response.status
    if (!response.body) return response
    const decoder = new TextDecoder()
    let buffer = '', observed = 0
    const diagnoseTools = () => {
      record.toolDiagnostics = [...tools.values()].map(tool => {
        const definition = PHOTO_PAGE_AGENT_TOOLS.find(item => item.name === tool.name)
        let argumentsJsonValid = false, acceptedByPhotoDecoder = false
        try {
          const value = JSON.parse(tool.arguments)
          argumentsJsonValid = true
          acceptedByPhotoDecoder = !!definition && definition.decode(value) !== null
        } catch { /* Classify only; never log exceptions or alter provider bytes. */ }
        return { name: tool.name, argumentCharacters: tool.arguments.length, argumentsJsonValid,
          knownPhotoTool: !!definition, acceptedByPhotoDecoder }
      })
    }
    const capture = (line: string) => {
      if (!line.startsWith('data:')) return
      const text = line.slice(5).trim()
      if (text === '[DONE]') { record.done = true; record.elapsedMs = Date.now() - started; diagnoseTools(); return }
      let event: any
      try { event = JSON.parse(text) } catch { record.invalidJsonFrames = (record.invalidJsonFrames || 0) + 1; return }
      record.frames++
      if (record.firstFrameMs === undefined) record.firstFrameMs = Date.now() - started
      if (typeof event.model === 'string' && !record.models.includes(event.model)) record.models.push(event.model)
      if (event.usage && typeof event.usage === 'object') record.usage = Object.fromEntries(
        ['prompt_tokens', 'completion_tokens', 'total_tokens'].filter(key => Number.isSafeInteger(event.usage[key])).map(key => [key, event.usage[key]]))
      for (const choice of Array.isArray(event.choices) ? event.choices : []) {
        if (typeof choice.finish_reason === 'string') record.finishReasons.push(choice.finish_reason)
        if (typeof choice.delta?.content === 'string') record.contentCharacters += choice.delta.content.length
        for (const delta of Array.isArray(choice.delta?.tool_calls) ? choice.delta.tool_calls : []) {
          if (!Number.isSafeInteger(delta?.index)) continue
          const tool = tools.get(delta.index) || { id: '', name: '', arguments: '' }
          if (typeof delta.id === 'string') tool.id += delta.id
          if (typeof delta.function?.name === 'string') tool.name += delta.function.name
          if (typeof delta.function?.arguments === 'string') tool.arguments += delta.function.arguments
          tools.set(delta.index, tool)
        }
      }
      // Image data is never evidence, even if an upstream model unexpectedly echoes it.
      record.tools = [...tools.values()].map(tool => ({ ...tool, arguments: tool.arguments.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g, '[image data omitted]') }))
      if (record.finishReasons.length) diagnoseTools()
    }
    const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        try {
          observed += chunk.byteLength
          if (observed <= 1_000_000) {
            buffer += decoder.decode(chunk, { stream: true })
            const lines = buffer.split('\n'); buffer = lines.pop() || ''
            for (const line of lines) capture(line.replace(/\r$/, ''))
          } else record.captureTruncated = true
        } catch { record.captureFailed = true }
        controller.enqueue(chunk)
      },
      flush() {
        try { buffer += decoder.decode(); if (buffer.trim()) capture(buffer.replace(/\r$/, '')) } catch { record.captureFailed = true }
        record.elapsedMs = Date.now() - started
      },
    }))
    return new Response(stream, { status: response.status, statusText: response.statusText, headers: response.headers })
  }
}

/** Read only the authorized pair; never load the file into process.env or evaluate shell syntax. */
async function authorizedConfig(path: string) {
  assert.ok(path.endsWith('/.local-staging/agent-gateway.env'), 'Only the authorized local gateway config may be used.')
  assert.equal((await stat(path)).mode & 0o077, 0, 'The authorized model config must be private.')
  const values = new Map<string, string>()
  for (const line of (await readFile(path, 'utf8')).split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?(LOCAL_COACH_PROVIDER_KEY|LOCAL_COACH_ENDPOINT)\s*=\s*(.*?)\s*$/)
    if (!match) continue
    assert.equal(values.has(match[1]), false, 'Duplicate authorized config field.')
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    values.set(match[1], value)
  }
  // Boolean assertion avoids printing configured values on failure.
  assert.ok(values.get('LOCAL_COACH_ENDPOINT')?.replace(/\/+$/, '') === endpoint, 'Only the fixed official DeepSeek destination is authorized.')
  const key = values.get('LOCAL_COACH_PROVIDER_KEY') || ''
  assert.ok(key.length >= 10 && !/\s/.test(key) && !key.includes('placeholder'), 'Authorized provider credential is missing or malformed.')
  values.clear()
  return key
}

function publicResult(batch: BatchView) {
  return {
    revision: batch.revision,
    pages: batch.pages.map(page => ({ id: page.id, agent: page.agent })),
    candidates: batch.candidates.map(candidate => ({
      id: candidate.id, revision: candidate.revision, status: candidate.status, selected: candidate.selected,
      source: candidate.source, review: candidate.review, error: candidate.error,
      card: candidate.card ? { title: candidate.card.title, type: candidate.card.type, subject: candidate.card.subject,
        options: candidate.card.options, userAnswer: candidate.card.userAnswer } : null,
    })),
  }
}

const object = (value: unknown): Record<string, any> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {}
/** Reviewable allowlist: never spread database JSON or retain question/answer material here. */
function proofEvidence(value: unknown) {
  const proof = object(value), source = object(proof.evidence), modelVersion = object(source.modelVersion)
  return {
    protocolVersion: proof.protocolVersion, alias: proof.alias, configFingerprint: proof.configFingerprint,
    routePolicyFingerprint: proof.routeRevision, verifiedAt: proof.verifiedAt,
    tools: proof.tools, streaming: proof.streaming, vision: proof.vision, actualModel: proof.actualModel,
    evidence: { version: source.version, id: source.id, probeVersion: source.probeVersion, sampleVersion: source.sampleVersion,
      environment: source.environment, configuredModel: source.configuredModel,
      modelVersion: { source: modelVersion.source, assurance: modelVersion.assurance, value: modelVersion.value } },
  }
}

async function persistedEvidence(db: PrismaClient, modelId: number, userId: number, batchId: string, responses: Array<Record<string, unknown>>) {
  const model = await db.aiModel.findUniqueOrThrow({ where: { id: modelId }, select: { id: true, photoAgentCapability: true } })
  const pages = await db.photoStudyPage.findMany({ where: { batchId }, select: { id: true, agentState: true }, orderBy: { order: 'asc' } })
  const proof = proofEvidence(model.photoAgentCapability)
  const records = await Promise.all(pages.map(async page => {
    const state = object(page.agentState), binding = object(state.binding)
    const receipts = await db.photoStudyReceipt.findMany({
      where: { userId, operation: { in: [`page:transcribe:${page.id}`, `page:tool:${page.id}`] } },
      select: { id: true, operation: true, requestId: true, fingerprint: true, result: true }, orderBy: { id: 'asc' },
    })
    const calls = responses.flatMap(response => (Array.isArray(response.tools) ? response.tools : []).flatMap((raw: unknown) => {
      const tool = object(raw), definition = PHOTO_PAGE_AGENT_TOOLS.find(item => item.name === tool.name)
      if (!definition || typeof tool.id !== 'string' || typeof tool.arguments !== 'string') return []
      let decoded: unknown
      try { decoded = definition.decode(JSON.parse(tool.arguments)) } catch { return [] }
      if (decoded === null) return []
      const argsFingerprint = coachToolFingerprint(tool.name, decoded)
      const requestId = createHash('sha256').update(JSON.stringify({ runId: state.runId, callId: tool.id })).digest('hex')
      const receipt = receipts.find(item => item.operation === `page:tool:${page.id}` && item.requestId === requestId && item.fingerprint === argsFingerprint)
      return [{ responseNumber: response.responseNumber, name: tool.name, callId: tool.id, argsFingerprint, requestId,
        persistedReceiptId: receipt?.id ?? null, matchesPersistedReceipt: !!receipt }]
    }))
    return { pageId: page.id, runId: state.runId, requestId: state.requestId, status: state.status,
      batchRevision: state.batchRevision, deadlineAt: state.deadlineAt,
      binding: { version: binding.version, modelId: binding.modelId, capability: proofEvidence(binding.capability) },
      receipts: receipts.map(receipt => { const result = object(receipt.result); return {
        id: receipt.id, operation: receipt.operation, requestId: receipt.requestId, fingerprint: receipt.fingerprint,
        result: { runId: result.runId, status: result.status, candidateCount: result.candidateCount },
      } }), calls,
    }
  }))
  return { capturedAt: new Date().toISOString(), modelId: model.id, capability: proof, pages: records }
}

/** Opt-in real provider test; no model response, business service or database writes are stubbed. */
test('real official photo Agent verifies vision/tools then persists the registered page and restores it', {
  skip: !(configFile && imageFile && process.env.PHOTO_STUDY_TEST_DATABASE_URL), timeout: 180_000,
}, async t => {
  const runId = randomUUID(), startedAt = new Date().toISOString(), started = Date.now()
  const directory = process.env.CORE_CI_ARTIFACTS
    ? resolve(process.env.CORE_CI_ARTIFACTS, 'photo-agent-real') : resolve(__dirname, '../../.runtime/photo-agent-real')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const artifact = resolve(directory, `${runId}.json`)
  const evidence: Record<string, unknown> = { runId, startedAt, provider: 'deepseek', configuredModel: 'deepseek-flash',
    environment: 'isolated-postgresql-real-official-provider', recognitionBudgetMs: 45_000,
    status: 'running', qualityAssessment: 'Transcription and verdicts require human comparison with the registered sample; protocol success alone is not mathematical acceptance.' }
  const responses: Array<Record<string, unknown>> = []
  evidence.upstreamResponses = responses
  const observedFetch = observeOfficialResponses(responses)
  let db: PrismaClient | undefined, userId: number | undefined, modelId: number | undefined, batchId: string | undefined
  const references: PhotoReferenceService[] = []
  let stage = 'configuration', failed = false
  try {
    evidence.sourceSha256 = Object.fromEntries(await Promise.all([
      'src/student/photo-study/photo-page-agent.service.ts', 'src/student/photo-study/photo-agent-contract.ts',
      'src/student/photo-study/photo-study.service.ts', 'src/student/photo-study/photo-reference.service.ts', 'src/student/student-wrong-question-ai-analysis.service.ts',
      'src/learning-core/coach-agent/coach-agent-runner.ts', 'src/learning-core/coach-agent/coach-agent-capability.ts',
      'src/ai-models/ai-models.service.ts', 'src/ai-models/adapters/photo-official-chat-completion.adapter.ts',
    ].map(async file => [file, createHash('sha256').update(await readFile(resolve(__dirname, '..', file))).digest('hex')])))
    const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
    assert.ok(url, 'The isolated photo PostgreSQL URL is required.')
    assert.equal(new URL(url).hostname, '127.0.0.1')
    assert.equal(new URL(url).pathname, '/photo_study_test')
    assert.ok(await realpath(imageFile!) === await realpath(registeredImage), 'Only the specifically authorized registered image may be sent.')
    process.env.ENCRYPTION_KEY ||= `photo-real-isolated-${randomUUID()}`
    const encryptedKey = encrypt(await authorizedConfig(configFile!))
    const image = await readFile(registeredImage)
    assert.ok(image.length > 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff, 'The registered sample must be a JPEG.')
    evidence.imageSha256 = createHash('sha256').update(image).digest('hex')
    evidence.imageBytes = image.length
    stage = 'isolated-setup'
    db = new PrismaClient({ datasources: { db: { url } } })
    const user = await db.user.create({ data: { username: `photo-real-${runId}`, password: 'synthetic-unused', name: '真实模型合成验收账号' } })
    userId = user.id
    const model = await db.aiModel.create({ data: { name: `photo-real-${runId}`, provider: 'deepseek', modelCode: 'deepseek-flash',
      apiEndpoint: endpoint, encryptedApiKey: encryptedKey, capability: 'chat', isActive: 1, isDefault: 1,
      sortOrder: -2_147_483_648, connectionStatus: 1, maxTokensLimit: 8192, temperature: 0.2, topP: 1, timeoutMs: 45_000 } })
    modelId = model.id
    const adapters = new AdapterRegistry(), models = new AiModelsService(db, adapters, undefined, undefined, observedFetch)
    stage = 'real-image-tool-probe'
    const probeStarted = Date.now()
    const probe = await models.testAgentCapability(model.id, true, user.id, '127.0.0.1', 'photo')
    evidence.probeElapsedMs = Date.now() - probeStarted
    evidence.capability = { success: probe.success, message: probe.message, ...('capability' in probe && probe.capability ? {
      tools: probe.capability.tools, streaming: probe.capability.streaming, vision: probe.capability.vision,
      actualModel: probe.capability.actualModel, verifiedAt: probe.capability.verifiedAt,
      environment: probe.capability.evidence.environment, evidenceId: probe.capability.evidence.id,
      routeRevision: probe.capability.routeRevision,
    } : {}) }
    assert.equal(probe.success, true, 'The real official image/tool probe did not pass; see the private evidence file.')
    const currentModel = await db.aiModel.findUniqueOrThrow({ where: { id: model.id } })
    const port = new PhotoOfficialChatCompletionPort(currentModel, adapters, observedFetch)
    const ai = new StudentWrongQuestionAiAnalysisService(db, adapters, port, ChatGatewayRouting.disabled(), observedFetch)
    const prepared = await ai.preparePhotoPageAgent(new AbortController().signal)
    assert.equal(prepared.binding.modelId, model.id, 'Photo intake must select the exact freshly verified model.')
    const notebooks = new StudentNotebooksService(db, createPrismaWrongQuestionNotebookOwner(db))
    const owner = createPrismaPhotoCollectionOwner(db)
    const refs = new PhotoReferenceService(db, ai); references.push(refs)
    const photos = new PhotoStudyService(db, notebooks, owner, undefined, refs)
    const agent = new PhotoPageAgentService(db, ai, photos, refs)
    stage = 'real-page-upload'
    let batch = await photos.createBatch(user.id, 'collect', randomUUID(), null, 'batch')
    batchId = batch.id
    batch = await photos.savePage(user.id, batch.id, { mimetype: 'image/jpeg', buffer: image } as Express.Multer.File, randomUUID())
    batch = await photos.acquisition(user.id, batch.id, 'end', batch.revision, randomUUID())
    stage = 'real-page-transcribe'
    const transcribeStarted = Date.now()
    batch = await agent.transcribe(user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() })
    evidence.transcribeElapsedMs = Date.now() - transcribeStarted
    evidence.result = publicResult(batch)
    stage = 'persisted-reload'
    const reloadRefs = new PhotoReferenceService(db, ai); references.push(reloadRefs)
    const restarted = new PhotoStudyService(db, notebooks, owner, undefined, reloadRefs)
    const restored = await restarted.readBatch(user.id, batch.id)
    evidence.restored = publicResult(restored)
    const persisted = await persistedEvidence(db, model.id, user.id, batch.id, responses)
    evidence.persistedProtocol = persisted
    assert.equal(persisted.pages[0].binding.modelId, model.id)
    assert.deepEqual(persisted.pages[0].binding.capability, persisted.capability, 'Persisted page must bind the independently stored photo proof.')
    assert.ok(persisted.pages[0].calls.some(call => call.name === 'propose_page_questions' && call.matchesPersistedReceipt), 'The observed real tool call must have its matching committed receipt.')
    const validate = new Ajv({ strict: false }).compile(PHOTO_AGENT_VIEW_SCHEMA)
    assert.equal(validate(JSON.parse(JSON.stringify(restored))), true, 'The actual restored provider projection violates its public schema.')
    assert.deepEqual(publicResult(restored), publicResult(batch), 'Reload must preserve the real model result.')
    assert.equal(restored.pages[0].agent?.status, 'ready', 'Real page recognition did not produce a ready result; see the private evidence file.')
    assert.equal(restored.candidates.length, 10, 'The registered ten-question sample must produce ten candidates.')
    assert.ok(restored.candidates.every(candidate => candidate.source?.kind === 'whole_page' && candidate.source.pageId === batch.pages[0].id
      && candidate.review?.decision === 'pending' && candidate.regions.length === 0), 'Whole-page source and pending review must survive reload.')
    assert.equal(await db.wrongQuestion.count({ where: { userId: user.id } }), 0, 'Transcription must not create formal wrong questions.')
    evidence.status = 'passed'
  } catch (error) {
    failed = true
    evidence.status = 'failed'
    evidence.failedStage = stage
    // Arbitrary upstream/Prisma exception messages can include request arguments; never retain them.
    evidence.errorType = error instanceof Error && /^[A-Za-z]+$/.test(error.name) ? error.name : 'Error'
  } finally {
    for (const refs of references) {
      try { await refs.onModuleDestroy() } catch { failed = true; evidence.status = 'failed'; evidence.referenceShutdownFailed = true }
    }
    if (db) {
      if (modelId !== undefined && userId !== undefined && batchId && !evidence.persistedProtocol) {
        try { evidence.persistedProtocol = await persistedEvidence(db, modelId, userId, batchId, responses) }
        catch { failed = true; evidence.status = 'failed'; evidence.persistedEvidenceCaptureFailed = true }
      }
      try {
        // Remove the encrypted credential even when later business cleanup fails.
        if (modelId !== undefined) await db.aiModel.deleteMany({ where: { id: modelId } })
        if (batchId) {
          await db.photoStudyCandidate.deleteMany({ where: { batchId } })
          await db.photoStudyPage.deleteMany({ where: { batchId } })
          await db.photoStudyBatch.deleteMany({ where: { id: batchId } })
        }
        if (userId !== undefined) {
          await db.photoStudyReceipt.deleteMany({ where: { userId } })
          await db.auditLog.deleteMany({ where: { userId } })
          await db.studentWrongQuestionNotebook.deleteMany({ where: { userId } })
          await db.user.deleteMany({ where: { id: userId } })
        }
        evidence.cleanupSucceeded = true
      } catch {
        failed = true; evidence.status = 'failed'; evidence.cleanupSucceeded = false
      } finally { await db.$disconnect() }
    }
    evidence.elapsedMs = Date.now() - started
    evidence.finishedAt = new Date().toISOString()
    await writeFile(artifact, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    t.diagnostic(`Private real-model evidence: ${artifact}`)
  }
  assert.equal(failed, false, 'Real photo Agent acceptance failed; consult the private evidence file for stage, capability and restored result.')
})
