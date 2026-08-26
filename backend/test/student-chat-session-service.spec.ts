import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { NestFactory } from '@nestjs/core'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting, STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { CHAT_COMPLETION_PORT } from '../src/learning-core/ports/chat-completion.port'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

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

test('Student wrong-question analysis starts without a custom fetcher provider', async () => {
  const app = await NestFactory.createApplicationContext({
    module: class StudentWrongQuestionAnalysisSmokeModule {},
    providers: [
      StudentWrongQuestionAiAnalysisService,
      { provide: 'PRISMA', useValue: {} },
      { provide: AdapterRegistry, useValue: {} },
      { provide: CHAT_COMPLETION_PORT, useValue: {} },
      {
        provide: STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING,
        useValue: ChatGatewayRouting.fromEnv({}),
      },
    ],
  }, { logger: false })

  try {
    assert.ok(app.get(StudentWrongQuestionAiAnalysisService))
  } finally {
    await app.close()
  }
})
