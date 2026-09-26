import * as assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { StudentVoiceInputController } from '../src/student/student-voice-input.controller'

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
