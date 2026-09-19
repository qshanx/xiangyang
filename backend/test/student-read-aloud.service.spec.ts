import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentReadAloudService } from '../src/student/student-read-aloud.service'

test('student read-aloud resolves only the owned assistant English paragraph', async () => {
  let query: any
  let spoken: any
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async (input: any) => {
        query = input
        return {
          content: '注意 watches 的结尾。\n\nMy brother watches TV after dinner.\n\n[AI_COACH_QUESTION]{"answer":"hidden"}',
          createdAt: new Date('2026-09-19T08:00:00.000Z'),
        }
      },
    },
  }, {
    synthesize: async (request: any) => {
      spoken = request
      return { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' }
    },
  })

  const result = await service.synthesize(7, 31, {
    sourceType: 'assistant_message',
    sourceRef: 'chat-message:81',
    readableBlockRef: 'english-paragraph:0',
    contentVersion: '2026-09-19T08:00:00.000Z',
  })

  assert.deepEqual(query.where, { id: 81, sessionId: 31, role: 'assistant', session: { userId: 7 } })
  assert.deepEqual(spoken, {
    modelAlias: '',
    text: 'My brother watches TV after dinner.',
    voice: 'bf_emma',
    locale: 'en-GB',
  })
  assert.deepEqual([...result.audio], [1, 2])
  assert.match(result.etag, /^[a-f0-9]{64}$/)
})

test('student read-aloud rejects a stale content version before it calls speech', async () => {
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }),
    },
  }, {
    synthesize: async () => { throw new Error('must not call speech') },
  })

  await assert.rejects(
    () => service.synthesize(7, 31, {
      sourceType: 'assistant_message',
      sourceRef: 'chat-message:81',
      readableBlockRef: 'english-paragraph:0',
      contentVersion: '2026-09-19T07:00:00.000Z',
    }),
    /朗读内容已更新/,
  )
})
