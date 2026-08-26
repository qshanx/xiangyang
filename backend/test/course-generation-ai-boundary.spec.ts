import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { NestFactory } from '@nestjs/core'
import { CourseGenerationAiService } from '../src/courses-admin/course-generation-ai.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { CHAT_COMPLETION_PORT } from '../src/learning-core/ports/chat-completion.port'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { COURSES_ADMIN_CHAT_GATEWAY_ROUTING } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

test('Course generation uses a configured Gateway alias without exposing provider credentials', async () => {
  const requests: any[] = []
  const service = new CourseGenerationAiService(
    {
      aiModel: {
        findMany: async () => [{
          id: 7,
          name: '课程模型',
          provider: 'deepseek',
          modelCode: 'deepseek-chat',
          encryptedApiKey: 'must-not-be-read-on-gateway-path',
        }],
      },
    } as any,
    {} as any,
    {
      complete: async (request: any) => {
        requests.push(request)
        return { content: '{"teachingGoals":["目标一","目标二"]}' }
      },
    } as any,
    ChatGatewayRouting.fromEnv({
      COURSES_ADMIN_AI_GATEWAY_ENABLED: 'true',
      AI_GATEWAY_MODEL_ALIASES: JSON.stringify({
        'deepseek:deepseek-chat': 'course-generation-primary',
      }),
    }, 'COURSES_ADMIN_AI_GATEWAY_ENABLED'),
  )

  const result = await service.completeJson({
    systemPrompt: '只输出JSON。',
    userPrompt: '生成课程教学方案。',
    preferredModelId: 7,
    maxTokens: 4096,
    temperature: 0.7,
    timeoutMs: 60000,
  })

  assert.deepEqual(result, {
    content: '{"teachingGoals":["目标一","目标二"]}',
    modelName: '课程模型',
    transport: 'gateway',
  })
  assert.deepEqual(requests, [{
    modelAlias: 'course-generation-primary',
    messages: [
      { role: 'system', content: '只输出JSON。' },
      { role: 'user', content: '生成课程教学方案。' },
    ],
    maxTokens: 4096,
    temperature: 0.7,
    topP: 1,
  }])
})

test('Course workflows retain a shallow AI interface with no provider fetch or key handling', () => {
  const source = readFileSync(join(process.cwd(), 'src/courses-admin/courses-admin.service.ts'), 'utf8')

  assert.match(source, /courseGenerationAi\.completeJson\(/)
  assert.doesNotMatch(source, /\bfetch\(/)
  assert.doesNotMatch(source, /decrypt\(/)
  assert.doesNotMatch(source, /encryptedApiKey|apiEndpoint/)
})

test('Course generation provider starts without a custom fetcher provider', async () => {
  const app = await NestFactory.createApplicationContext({
    module: class CourseGenerationSmokeModule {},
    providers: [
      CourseGenerationAiService,
      { provide: 'PRISMA', useValue: {} },
      { provide: AdapterRegistry, useValue: {} },
      { provide: CHAT_COMPLETION_PORT, useValue: {} },
      { provide: COURSES_ADMIN_CHAT_GATEWAY_ROUTING, useValue: ChatGatewayRouting.fromEnv({}) },
    ],
  }, { logger: false })

  try {
    assert.ok(app.get(CourseGenerationAiService))
  } finally {
    await app.close()
  }
})
