import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = readFileSync(join(process.cwd(), 'prisma/seed-demo-three-role.ts'), 'utf8')

test('three-role demo seed is isolated and provides one pending daily task and local Ollama model', () => {
  assert.match(source, /DEMO_DATABASE = 'xiangyang_demo_1900'/)
  assert.match(source, /DEMO_SEED_CONFIRM !== DEMO_CONFIRMATION/)
  assert.match(source, /prisma\.studyTasksDaily\.upsert/)
  assert.match(source, /userId_taskDate_sourceType_sourceId/)
  assert.match(source, /taskType: 'review'/)
  assert.match(source, /title: '完成今日数学复习'/)
  assert.match(source, /status: 'pending'/)
  assert.match(source, /learningTimezone: 'Asia\/Shanghai'/)
  assert.match(source, /const demoTask = await prisma\.studyTasksDaily\.upsert/)
  assert.match(source, /studentId=\$\{user\.id\} taskId=\$\{demoTask\.id\}/)
  assert.match(source, /import \{ encrypt \} from '\.\.\/src\/common\/crypto\.util'/)
  assert.match(source, /encrypt\('ollama-local-demo-token'\)/)
  assert.match(source, /provider: 'ollama'/)
  assert.match(source, /modelCode: 'gemma4:latest'/)
  assert.match(source, /apiEndpoint: null/)
  assert.match(source, /maxTokensLimit: 2048/)
  assert.match(source, /isActive: 1/)
  assert.match(source, /allowStudentSelect: 1/)
  assert.match(source, /isDefault: 1/)
  assert.match(source, /DEMO_MODEL_ALIAS = 'ollama:gemma4:latest'/)
  assert.match(source, /modelAlias=\$\{DEMO_MODEL_ALIAS\}/)
  assert.doesNotMatch(source, /prisma\.collaborationReminder/)
  assert.doesNotMatch(source, /prisma\.parentChild/)
})
