import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { NestFactory } from '@nestjs/core'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'

test('Student chat session provider resolves the Prisma token', async () => {
  const app = await NestFactory.createApplicationContext({
    module: class StudentChatSessionSmokeModule {},
    providers: [
      StudentChatSessionService,
      { provide: 'PRISMA', useValue: {} },
    ],
  }, { logger: false })

  try {
    assert.ok(app.get(StudentChatSessionService))
  } finally {
    await app.close()
  }
})
