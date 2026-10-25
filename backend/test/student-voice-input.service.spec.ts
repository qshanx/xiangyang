import { afterEach, test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common'
import { StudentVoiceInputService } from '../src/student/student-voice-input.service'
import { VoiceTranscriptionError } from '../src/learning-core/ports/voice-transcription.port'

test('no speech is a retryable input failure and releases the active recording on every surface', async () => {
  enableVoiceTest()
  const photoSessionId = '00000000-0000-4000-8000-000000000031'
  for (const surface of ['ai_coach', 'wrong_question', 'photo_session'] as const) {
    let noSpeech = true
    const service = new StudentVoiceInputService({
      chatSession: { findFirst: async () => ({ id: 31 }) },
      wrongQuestion: { findFirst: async () => ({ id: 31 }) },
      photoStudySession: { findFirst: async () => ({ id: photoSessionId }) },
      aiModel: { findFirst: async () => ({ modelCode: 'doubao-asr', timeoutMs: 5_000 }) },
    }, { transcribe: async () => {
      if (noSpeech) throw new VoiceTranscriptionError('no_speech', '没有识别到人声，请检查麦克风后重新录音')
      return { text: '重新录音成功' }
    } })
    const input = { surface, contextId: surface === 'photo_session' ? photoSessionId : 31, file: audioFile() }
    await assert.rejects(() => service.transcribe(7, input), (error: any) => {
      assert.equal(error.getStatus(), 400)
      assert.equal(error.getResponse().code, 'no_speech')
      return true
    })
    noSpeech = false
    assert.deepEqual(await service.transcribe(7, input), { text: '重新录音成功' })
  }
})

const originalEnabled = process.env.STUDENT_VOICE_INPUT_TEST_ENABLED
const originalUsers = process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS
const originalDailyLimit = process.env.STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT
const flush = async () => { for (let index = 0; index < 6; index++) await Promise.resolve() }

function enableVoiceTest(users = '7') {
  process.env.STUDENT_VOICE_INPUT_TEST_ENABLED = 'true'
  process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS = users
  process.env.STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT = '10'
}

afterEach(restoreEnvironment)

test('student voice input transcribes only an owned coach session and does not persist the audio', async () => {
  enableVoiceTest()
  let sessionQuery: any
  let modelQuery: any
  let transcriptionRequest: any
  const service = new StudentVoiceInputService({
    chatSession: {
      findFirst: async (query: any) => {
        sessionQuery = query
        return { id: 31 }
      },
    },
    wrongQuestion: { findFirst: async () => null },
    aiModel: {
      findFirst: async (query: any) => {
        modelQuery = query
        return { modelCode: 'student-zh-asr', timeoutMs: 33_000 }
      },
    },
  }, {
    transcribe: async (request: any) => {
      transcriptionRequest = request
      return { text: '我想用费曼方法讲一遍' }
    },
  })

  const result = await service.transcribe(7, {
    surface: 'ai_coach',
    contextId: '31',
    file: audioFile(),
  })

  assert.deepEqual(result, { text: '我想用费曼方法讲一遍' })
  assert.deepEqual(sessionQuery, { where: { id: 31, userId: 7 }, select: { id: true } })
  assert.deepEqual(modelQuery, {
    where: { capability: 'transcription', isActive: 1, isDefault: 1 },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { modelCode: true, timeoutMs: true },
  })
  assert.deepEqual({ ...transcriptionRequest, signal: undefined }, {
    modelAlias: 'student-zh-asr',
    audio: Buffer.from([1, 2, 3]),
    fileName: 'voice.webm',
    contentType: 'audio/webm',
    language: 'zh',
    timeoutMs: 5_000,
    signal: undefined,
  })
  assert.ok(transcriptionRequest.signal instanceof AbortSignal)
})

test('student voice input blocks a user outside the temporary test list before checking any learning record', async () => {
  enableVoiceTest()
  let queried = false
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => { queried = true; return { id: 31 } } },
    wrongQuestion: { findFirst: async () => { queried = true; return { id: 31 } } },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
  }, { transcribe: async () => ({ text: '不应调用' }) })

  await assert.rejects(
    () => service.transcribe(8, { surface: 'wrong_question', contextId: 31, file: audioFile() }),
    error => error instanceof ForbiddenException,
  )
  assert.equal(queried, false)
})

test('student voice input refuses an unowned wrong question', async () => {
  enableVoiceTest()
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => null },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
  }, { transcribe: async () => ({ text: '不应调用' }) })

  await assert.rejects(
    () => service.transcribe(7, { surface: 'wrong_question', contextId: 31, file: audioFile() }),
    error => error instanceof NotFoundException,
  )
})

test('student voice input remains closed when the temporary test list is missing or empty', async () => {
  enableVoiceTest('')
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => ({ id: 31 }) },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
  }, { transcribe: async () => ({ text: '不应调用' }) })

  assert.deepEqual(await service.availability(7), { enabled: false, maxSeconds: 60 })
  await assert.rejects(
    () => service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() }),
    error => error instanceof ForbiddenException,
  )
})

test('an active database model remains unavailable until its gateway alias is healthy', async () => {
  enableVoiceTest()
  let reserved = false
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
    $queryRawUnsafe: async () => { reserved = true; return [{ user_id: 7 }] },
  }, {
    isModelAvailable: async () => false,
    transcribe: async () => ({ text: '不应调用' }),
  })
  assert.deepEqual(await service.availability(7), { enabled: false, maxSeconds: 60, reason: 'temporarily_unavailable' })
  await assert.rejects(
    () => service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() }),
    error => error instanceof ForbiddenException,
  )
  assert.equal(reserved, false)
})

test('explicit all-student rollout retains the shutdown, model, quota and ownership gates', async () => {
  enableVoiceTest('*')
  let modelAvailable = true
  let remaining = true
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => null },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 5_000 }) },
    $queryRawUnsafe: async () => [{ request_count: remaining ? 0 : 10 }],
  }, {
    isModelAvailable: async () => modelAvailable,
    transcribe: async () => { throw new Error('must not call upstream') },
  })
  for (const userId of [7, 8, 900001]) {
    assert.equal((await service.availability(userId)).enabled, true)
  }
  await assert.rejects(
    () => service.transcribe(8, { surface: 'ai_coach', contextId: 31, file: audioFile() }),
    error => error instanceof NotFoundException,
  )
  remaining = false
  assert.equal((await service.availability(8)).enabled, false)
  remaining = true
  modelAvailable = false
  assert.equal((await service.availability(8)).enabled, false)
  modelAvailable = true
  process.env.STUDENT_VOICE_INPUT_TEST_ENABLED = 'false'
  assert.equal((await service.availability(8)).enabled, false)
  process.env.STUDENT_VOICE_INPUT_TEST_ENABLED = 'true'
  process.env.STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT = '0'
  assert.equal((await service.availability(8)).enabled, false)
})

test('client cancellation is forwarded to the active upstream transcription request', async () => {
  enableVoiceTest()
  let resolve: ((value: { text: string }) => void) | undefined
  let signal: AbortSignal | undefined
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
  }, { transcribe: async (request: any) => {
    signal = request.signal
    return await new Promise(done => { resolve = done })
  } })
  const controller = new AbortController()
  const pending = service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile(), signal: controller.signal })
  await flush()
  controller.abort()
  assert.equal(signal?.aborted, true)
  resolve?.({ text: '不会回填到已取消页面' })
  await assert.rejects(pending, error => error instanceof Error)
})

test('a student cannot run two transcription requests at the same time', async () => {
  enableVoiceTest()
  let resolve: ((value: { text: string }) => void) | undefined
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
  }, { transcribe: async () => await new Promise(done => { resolve = done }) })
  const first = service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() })
  await flush()
  await assert.rejects(
    () => service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() }),
    error => error instanceof ConflictException,
  )
  resolve?.({ text: '第一段完成' })
  await first
})

test('daily limit is reserved atomically before sending audio upstream', async () => {
  enableVoiceTest()
  process.env.STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT = '1'
  let statement = ''
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
    $queryRawUnsafe: async (sql: string) => {
      if (sql.includes('student_voice_input_active_tasks')) return [{ user_id: 7 }]
      statement = sql
      return []
    },
  }, { transcribe: async () => ({ text: '不应调用' }) })
  await assert.rejects(
    () => service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() }),
    error => error instanceof ForbiddenException,
  )
  assert.match(statement, /ON CONFLICT \(user_id, usage_date\)/)
  assert.match(statement, /request_count < \$2/)
})

test('shared active-task storage blocks a second server instance for the same student', async () => {
  enableVoiceTest()
  const activeUsers = new Set<number>()
  let resolve: ((value: { text: string }) => void) | undefined
  const prisma = {
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
    $queryRawUnsafe: async (sql: string, userId: number) => {
      if (sql.includes('student_voice_input_active_tasks')) {
        if (activeUsers.has(userId)) return []
        activeUsers.add(userId)
        return [{ user_id: userId }]
      }
      return [{ request_count: 1 }]
    },
    $executeRawUnsafe: async (_sql: string, userId: number) => { activeUsers.delete(userId) },
  }
  const firstService = new StudentVoiceInputService(prisma, { transcribe: async () => await new Promise(done => { resolve = done }) })
  const secondService = new StudentVoiceInputService(prisma, { transcribe: async () => ({ text: '不应调用' }) })
  const first = firstService.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() })
  await flush()
  await assert.rejects(
    () => secondService.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() }),
    error => error instanceof ConflictException,
  )
  assert.equal(activeUsers.has(7), true)
  resolve?.({ text: '完成' })
  await first
})

test('disabling the active transcription model aborts an in-flight upstream request', async () => {
  enableVoiceTest()
  let modelChecks = 0
  let resolve: ((value: { text: string }) => void) | undefined
  let signal: AbortSignal | undefined
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) },
    wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => {
      modelChecks++
      return modelChecks === 1 ? { modelCode: 'student-zh-asr', timeoutMs: 45_000 } : null
    } },
  }, { transcribe: async (request: any) => {
    signal = request.signal
    return await new Promise(done => { resolve = done })
  } })
  const pending = service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile() })
  await new Promise(done => setTimeout(done, 650))
  assert.equal(signal?.aborted, true)
  resolve?.({ text: '不会在已禁用后交给客户端' })
  await assert.rejects(pending, error => error instanceof Error)
})

function audioFile() {
  return {
    buffer: Buffer.from([1, 2, 3]),
    size: 3,
    mimetype: 'audio/webm;codecs=opus',
    originalname: 'voice.webm',
  } as Express.Multer.File
}

function restoreEnvironment() {
  setEnvironment('STUDENT_VOICE_INPUT_TEST_ENABLED', originalEnabled)
  setEnvironment('STUDENT_VOICE_INPUT_TEST_USER_IDS', originalUsers)
  setEnvironment('STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT', originalDailyLimit)
}

function setEnvironment(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

test('cancellation while the gateway health check waits never reserves capacity or starts transcription', async () => {
  enableVoiceTest()
  let resolveHealth: (value: boolean) => void = () => {}
  let reserved = 0, upstream = 0
  const service = new StudentVoiceInputService({
    chatSession: { findFirst: async () => ({ id: 31 }) }, wrongQuestion: { findFirst: async () => null },
    aiModel: { findFirst: async () => ({ modelCode: 'student-zh-asr', timeoutMs: 45_000 }) },
    $queryRawUnsafe: async () => { reserved++; return [{ user_id: 7 }] },
  }, { isModelAvailable: async (_model: string, signal?: AbortSignal) => await new Promise(resolve => { resolveHealth = value => resolve(value); signal?.addEventListener('abort', () => resolve(false), { once: true }) }), transcribe: async () => { upstream++; return { text: '不应调用' } } })
  const controller = new AbortController()
  const pending = service.transcribe(7, { surface: 'ai_coach', contextId: 31, file: audioFile(), signal: controller.signal })
  await flush(); controller.abort(); resolveHealth(true)
  await assert.rejects(pending, error => error instanceof Error)
  assert.equal(reserved, 0); assert.equal(upstream, 0)
})

test('photo voice uses the owned active session before collection and rejects unowned history', async () => {
 enableVoiceTest()
 const id='b1e1bcdb-5db1-4e0e-8fa0-40a8dfe21a67'
 let owned=true, query:any, calls=0
 const service=new StudentVoiceInputService({
  photoStudySession:{findFirst:async (value:any)=>{query=value;return owned?{id}:null}},
  aiModel:{findFirst:async()=>({modelCode:'student-zh-asr',timeoutMs:5000})},
 },{transcribe:async()=>{calls++;return {text:'我的讲解'}}})
 assert.deepEqual(await service.transcribe(7,{surface:'photo_session',contextId:id,file:audioFile()}),{text:'我的讲解'})
 assert.deepEqual(query,{where:{id,userId:7,candidate:{batch:{userId:7},status:{not:'superseded'}}},select:{id:true}})
 owned=false
 await assert.rejects(()=>service.transcribe(7,{surface:'photo_session',contextId:id,file:audioFile()}),error=>error instanceof NotFoundException)
 assert.equal(calls,1)
 await assert.rejects(()=>service.transcribe(7,{surface:'photo_session',contextId:'31',file:audioFile()}),/上下文无效/)
})
