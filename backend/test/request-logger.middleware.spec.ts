import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { RequestLoggerMiddleware, readCompatibilityAiRoute } from '../src/common/middleware/logger.middleware'

test('AI compatibility request logs retain only a route family tag', () => {
  const middleware = new RequestLoggerMiddleware()
  const logs: string[] = []
  ;(middleware as any).logger = { log: (message: string) => logs.push(message) }
  const response = Object.assign(new EventEmitter(), { statusCode: 200 })

  middleware.use(
    { method: 'POST', originalUrl: '/api/student/chat-sessions/41/messages?ignored=true' } as any,
    response as any,
    () => undefined,
  )
  response.emit('finish')

  assert.match(logs[0], /compat_ai_route=student_ai_v1/)
  assert.equal(readCompatibilityAiRoute('/api/student-v2/sessions/52/messages'), 'student_ai_v2')
  assert.equal(readCompatibilityAiRoute('/api/student/daily-tasks'), undefined)
})
