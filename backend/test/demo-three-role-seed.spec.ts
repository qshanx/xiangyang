import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = readFileSync(join(process.cwd(), 'prisma/seed-demo-three-role.ts'), 'utf8')

test('three-role demo seed is isolated and provides one pending daily task without prebuilt reminders', () => {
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
  assert.doesNotMatch(source, /prisma\.collaborationReminder/)
  assert.doesNotMatch(source, /prisma\.parentChild/)
})
