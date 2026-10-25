import * as assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { StudentVoiceInputController } from '../src/student/student-voice-input.controller'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { StudentVoiceInputService } from '../src/student/student-voice-input.service'
import { HttpVoiceTranscriptionAdapter } from '../src/learning-core/adapters/ai-gateway/http-voice-transcription.adapter'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'

test('public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces', async () => {
  const names = ['STUDENT_VOICE_INPUT_TEST_ENABLED', 'STUDENT_VOICE_INPUT_TEST_USER_IDS', 'STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT']
  const saved = names.map(name => process.env[name])
  let noSpeech = true, app: any
  try {
    for (const [index, name] of names.entries()) process.env[name] = ['true', '7', '10'][index]
    const adapter = new HttpVoiceTranscriptionAdapter({ baseUrl: 'http://synthetic-gateway.invalid', accessSecret: 'synthetic' }, async url =>
      url.endsWith('/health') ? new Response(JSON.stringify({ transcriptionModels: ['doubao-asr'] }))
        : noSpeech ? new Response(JSON.stringify({ error: { code: 'no_speech', message: 'private upstream detail' } }), { status: 422 })
          : new Response(JSON.stringify({ text: '合成重新录音' })))
    const service = new StudentVoiceInputService({
      aiModel: { findFirst: async () => ({ modelCode: 'doubao-asr', timeoutMs: 5000 }) },
      chatSession: { findFirst: async () => ({ id: 31 }) }, wrongQuestion: { findFirst: async () => ({ id: 31 }) },
      photoStudySession: { findFirst: async () => ({ id: '00000000-0000-4000-8000-000000000031' }) },
    }, adapter)
    class VoiceHttpFixture {}
    Module({ controllers: [StudentVoiceInputController], providers: [{ provide: StudentVoiceInputService, useValue: service }] })(VoiceHttpFixture)
    app = await NestFactory.create(VoiceHttpFixture, { logger: false })
    app.use((req: any, _res: any, next: () => void) => { req.user = { id: 7, roles: ['student'], activeRole: 'student' }; next() })
    app.useGlobalFilters(new AllExceptionsFilter()); app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const url = await app.getUrl() + '/api/student/voice-input/transcriptions'
    for (const surface of ['ai_coach', 'wrong_question', 'photo_session']) {
      const send = () => {
        const form = new FormData(); form.set('surface', surface); form.set('contextId', surface === 'photo_session' ? '00000000-0000-4000-8000-000000000031' : '31')
        form.set('audio', new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' }), 'synthetic.webm')
        return fetch(url, { method: 'POST', body: form })
      }
      noSpeech = true
      const failed = await send(), body: any = await failed.json()
      assert.equal(failed.status, 400); assert.equal(body.code, 400); assert.equal(body.errorCode, 'no_speech')
      assert.match(body.message, /人声.*麦克风/); assert.equal(JSON.stringify(body).includes('private upstream'), false)
      noSpeech = false
      const retried = await send(); assert.equal(retried.status, 201); assert.deepEqual(await retried.json(), { text: '合成重新录音' })
    }
  } finally {
    await app?.close()
    for (const [index, name] of names.entries()) { if (saved[index] === undefined) delete process.env[name]; else process.env[name] = saved[index] }
  }
})

test('closing the HTTP response after upload aborts the upstream transcription signal', async () => {
  let resolve: (() => void) | undefined
  let signal: AbortSignal | undefined
  const service = {
    transcribe: async (_userId: number, input: any) => {
      signal = input.signal
      await new Promise<void>(done => { resolve = done })
      return { text: '不会发送给已关闭的客户端' }
    },
  }
  const controller = new StudentVoiceInputController(service as any)
  const req = Object.assign(new EventEmitter(), { user: { id: 7, roles: ['student'], activeRole: 'student' } })
  const res = Object.assign(new EventEmitter(), { writableEnded: false })
  const pending = controller.transcribe({} as Express.Multer.File, { surface: 'ai_coach', contextId: 31 }, req, res)
  await Promise.resolve()
  res.emit('close')
  assert.equal(signal?.aborted, true)
  resolve?.()
  await pending
})
