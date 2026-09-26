import { afterEach, test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ForbiddenException, NotFoundException } from '@nestjs/common'
import { StudentVoiceInputService } from '../src/student/student-voice-input.service'

const originalEnabled = process.env.STUDENT_VOICE_INPUT_TEST_ENABLED
const originalUsers = process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS

afterEach(restoreEnvironment)

test('student voice input transcribes only an owned coach session and does not persist the audio', async () => {
  process.env.STUDENT_VOICE_INPUT_TEST_ENABLED = 'true'
  process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS = '7'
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
  assert.deepEqual(transcriptionRequest, {
    modelAlias: 'student-zh-asr',
    audio: Buffer.from([1, 2, 3]),
    fileName: 'voice.webm',
    contentType: 'audio/webm',
    language: 'zh',
    timeoutMs: 33_000,
  })
})

test('student voice input blocks a user outside the temporary test list before checking any learning record', async () => {
  process.env.STUDENT_VOICE_INPUT_TEST_ENABLED = 'true'
  process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS = '7'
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
  process.env.STUDENT_VOICE_INPUT_TEST_ENABLED = 'true'
  process.env.STUDENT_VOICE_INPUT_TEST_USER_IDS = ''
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
}

function setEnvironment(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}
