import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ReadAloudAudioStore } from '../src/student/read-aloud-audio-store'
import { createHash } from 'node:crypto'

test('durable read-aloud reuses completed audio across instances and rejects expired or corrupt files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'read-aloud-'))
  const rows = new Map<string, any>()
  const prisma = { readAloudAudio: {
    findUnique: async ({ where }: any) => rows.get(where.cacheKey),
    upsert: async ({ where, create, update }: any) => rows.set(where.cacheKey, rows.has(where.cacheKey) ? update : create),
    findMany: async () => [],
    deleteMany: async () => ({}),
  } }
  const key = 'a'.repeat(64)
  try {
    const first = new ReadAloudAudioStore(prisma, root)
    await first.put(key, 7, { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' })
    const restarted = new ReadAloudAudioStore(prisma, root)
    assert.deepEqual(await restarted.get(key, 7), { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' })
    assert.equal(await restarted.get(key, 8), undefined, 'owner isolation')
    rows.get(key).expiresAt = new Date(0)
    assert.equal(await restarted.get(key, 7), undefined, 'expired audio must not be returned')
    rows.get(key).expiresAt = new Date(Date.now() + 60_000)
    rows.get(key).sha256 = '0'.repeat(64)
    assert.equal(await restarted.get(key, 7), undefined, 'corruption must regenerate')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('service restart reuses persisted audio while rechecking message ownership', async () => {
  const { StudentReadAloudService } = await import('../src/student/student-read-aloud.service')
  const root = await mkdtemp(join(tmpdir(), 'read-aloud-service-'))
  const oldRoot = process.env.LEARNING_ASSET_STORAGE_ROOT
  process.env.LEARNING_ASSET_STORAGE_ROOT = root
  const rows = new Map<string, any>()
  let calls = 0
  const prisma = {
    chatMessage: { findFirst: async ({ where }: any) => where.session.userId === 7 ? { content: 'Hello world.', createdAt: new Date(0) } : null },
    readAloudAudio: {
      findUnique: async ({ where }: any) => rows.get(where.cacheKey),
      upsert: async ({ where, create }: any) => rows.set(where.cacheKey, create),
      findMany: async () => [], deleteMany: async () => ({ count: 0 }),
    },
  }
  const speech = { synthesize: async () => { calls++; return { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' } } }
  const body = { sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: new Date(0).toISOString() }
  try {
    await new StudentReadAloudService(prisma, speech).synthesize(7, 31, body)
    const restarted = new StudentReadAloudService(prisma, speech)
    await restarted.synthesize(7, 31, body)
    assert.equal(calls, 1, 'restart must not re-synthesize')
    await assert.rejects(() => restarted.synthesize(8, 31, body))
    assert.equal(calls, 1)
  } finally {
    if (oldRoot === undefined) delete process.env.LEARNING_ASSET_STORAGE_ROOT
    else process.env.LEARNING_ASSET_STORAGE_ROOT = oldRoot
    await rm(root, { recursive: true, force: true })
  }
})

test('failed metadata write leaves no audio behind and private object keys cannot escape storage', async () => {
  const { readdir } = await import('node:fs/promises')
  const root = await mkdtemp(join(tmpdir(), 'read-aloud-failure-'))
  const key = 'b'.repeat(64)
  const prisma = { readAloudAudio: {
    findUnique: async () => ({ ownerId: 7, objectKey: '../private', status: 'ready', expiresAt: new Date(Date.now()+60_000), sizeBytes: 2 }),
    findMany: async () => [],
    upsert: async () => { throw new Error('database unavailable') },
  } }
  try {
    const store = new ReadAloudAudioStore(prisma, root)
    assert.equal(await store.get(key, 7), undefined)
    await assert.rejects(() => store.put(key, 7, { audio: new Uint8Array([1, 2]), contentType: 'audio/wav' }))
    assert.deepEqual(await readdir(join(root, '.read-aloud')), [])
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('British voice ignores legacy durable audio for both chat and wrongbook, then reuses the new audio', async () => {
  const { StudentReadAloudService } = await import('../src/student/student-read-aloud.service')
  const root = await mkdtemp(join(tmpdir(), 'read-aloud-british-'))
  const previousRoot = process.env.LEARNING_ASSET_STORAGE_ROOT
  process.env.LEARNING_ASSET_STORAGE_ROOT = root
  const content = 'She goes to school every day.'
  const rows = new Map<string, any>()
  const prisma = {
    chatMessage: { findFirst: async () => ({ content, createdAt: new Date(0) }) },
    wrongQuestion: { findFirst: async () => ({ coachingState: { learningMap: { content } } }) },
    readAloudAudio: {
      findUnique: async ({ where }: any) => rows.get(where.cacheKey),
      upsert: async ({ where, create }: any) => rows.set(where.cacheKey, create),
      findMany: async () => [], deleteMany: async () => ({ count: 0 }),
    },
  }
  // Exact pre-migration cache identity, independent of the current service version.
  const legacyKey = createHash('sha256').update(['7', content, 'en-GB', process.env.AI_GATEWAY_TTS_MODEL_ALIAS || 'student-en-gb', 'visible-english-v1:voice-v1'].join('\n')).digest('hex')
  let calls = 0
  const speech = { synthesize: async () => { calls++; return { audio: new Uint8Array([2, 3]), contentType: 'audio/mpeg' } } }
  const body = { sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: new Date(0).toISOString() }
  try {
    await new ReadAloudAudioStore(prisma, root).put(legacyKey, 7, { audio: new Uint8Array([8, 9]), contentType: 'audio/mpeg' })
    const chat = await new StudentReadAloudService(prisma, speech).synthesize(7, 31, body)
    assert.deepEqual([...chat.audio], [2, 3], 'must regenerate, not return the previous voice')
    assert.notEqual(chat.etag, legacyKey)
    const restarted = new StudentReadAloudService(prisma, speech)
    const blocks = await restarted.wrongQuestionBlocks(7, 12, 'learning-map')
    const wrongbook = await restarted.synthesizeWrongQuestion(7, 12, { sourceType: 'wrong_question', sourceRef: 'learning-map', readableBlockRef: 'english-block:0', contentVersion: blocks.contentVersion })
    assert.deepEqual([...wrongbook.audio], [2, 3])
    assert.equal(wrongbook.etag, chat.etag)
    assert.equal(calls, 1, 'both entry points share the new durable cache after restart')
  } finally {
    if (previousRoot === undefined) delete process.env.LEARNING_ASSET_STORAGE_ROOT
    else process.env.LEARNING_ASSET_STORAGE_ROOT = previousRoot
    await rm(root, { recursive: true, force: true })
  }
})
