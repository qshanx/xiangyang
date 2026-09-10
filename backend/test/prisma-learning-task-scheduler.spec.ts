import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearningTaskScheduler } from '../src/learning-core/adapters/prisma/prisma-learning-task-scheduler'
import { readFileSync } from 'node:fs'

test('initial mastery schedules a system-created spaced retest task', async () => {
  let upsertArgs: any
  const store: any = {
    chapter: {
      findUnique: async () => ({ id: 41, title: '代入消元法' }),
    },
    studyTasksDaily: {
      upsert: async (args: any) => {
        upsertArgs = args
        return { id: 77, taskDate: args.create.taskDate }
      },
    },
  }
  const scheduler = new PrismaLearningTaskScheduler(store, { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, localDate: async () => ({ localDate: '2026-08-27', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-26T16:00:00.000Z' }), scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-27', throughLocalDate: '2026-08-27', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 1 }), range: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-27', localEnd: '2026-08-27', periodStart: '2026-08-26T16:00:00.000Z', periodEnd: '2026-08-27T16:00:00.000Z', localDayCount: 1, policyVersion: 1 }) })

  const result = await scheduler.schedule({
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    cycleRef: 'learning-evidence:62',
    type: 'spaced_retest',
    dueAt: '2026-08-27T09:00:00.000Z',
  })

  assert.equal(result.taskRef, 'daily-task:77')
  assert.equal(result.dueAt, '2026-08-27T09:00:00.000Z')
  assert.deepEqual(upsertArgs.where, {
    userId_taskDate_sourceType_sourceId: {
      userId: 8,
      taskDate: new Date('2026-08-27T09:00:00.000Z'),
      sourceType: 'spaced_retest',
      sourceId: 62,
    },
  })
  assert.equal(upsertArgs.create.title, '复测：代入消元法')
  assert.equal(upsertArgs.create.taskType, 'review')
  assert.equal(upsertArgs.create.learningLocalDate, '2026-08-27')
  assert.equal(upsertArgs.create.learningTimezone, 'Asia/Shanghai')
})

test('two mastery cycles for one lesson receive distinct retest task identities', async () => {
  const keys: any[] = []
  const scheduler = new PrismaLearningTaskScheduler({
    chapter: {
      findUnique: async () => ({ id: 41, title: '代入消元法' }),
    },
    studyTasksDaily: {
      upsert: async (args: any) => {
        keys.push(args.where.userId_taskDate_sourceType_sourceId)
        return { id: keys.length + 76, taskDate: args.create.taskDate }
      },
    },
  }, { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, localDate: async input => ({ localDate: input.occurredAt.slice(0, 10), timezone: 'Asia/Shanghai', dayStartAt: `${input.occurredAt.slice(0, 10)}T00:00:00.000Z` }), scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-27', throughLocalDate: '2026-08-27', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 1 }), range: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-27', localEnd: '2026-08-27', periodStart: '2026-08-26T16:00:00.000Z', periodEnd: '2026-08-27T16:00:00.000Z', localDayCount: 1, policyVersion: 1 }) })

  const first = await scheduler.schedule({
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    cycleRef: 'learning-evidence:62',
    type: 'spaced_retest',
    dueAt: '2026-08-27T09:00:00.000Z',
  })
  const second = await scheduler.schedule({
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    cycleRef: 'learning-evidence:63',
    type: 'spaced_retest',
    dueAt: '2026-08-27T10:00:00.000Z',
  })

  assert.notEqual(first.taskRef, second.taskRef)
  assert.equal(keys[0].sourceId, 62)
  assert.equal(keys[1].sourceId, 63)
})

test('same learner and cycle repairs a pre-migration retest schedule and revision atomically', async () => {
  const existing = { id: 77, taskDate: new Date('2026-08-26T16:00:00.000Z'), title: '复测：代入消元法', description: '系统根据本轮初步掌握结果自动安排，请完成复测以确认稳定掌握。', learningLocalDate: '2026-08-27', learningTimezone: 'Asia/Shanghai' }
  const repaired = { ...existing, taskDate: new Date('2026-08-28T09:00:00.000Z'), learningLocalDate: '2026-08-28' }
  let creates = 0; let lookup: any; let update: any
  const scheduler = new PrismaLearningTaskScheduler({ chapter: { findUnique: async () => ({ id: 41, title: '代入消元法' }) }, studyTasksDaily: { findFirst: async (input: any) => { lookup = input; return existing }, create: async () => { creates += 1; return existing }, update: async (input: any) => { update = input; return repaired } } } as any, { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 1 }), range: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-28', localEnd: '2026-08-28', periodStart: '2026-08-27T16:00:00.000Z', periodEnd: '2026-08-28T16:00:00.000Z', localDayCount: 1, policyVersion: 1 }) })
  const result = await scheduler.schedule({ learnerRef: 'student:8', unitRef: 'lesson:41', cycleRef: 'learning-evidence:62', type: 'spaced_retest', dueAt: '2026-08-28T09:00:00.000Z' })
  assert.deepEqual(result, { taskRef: 'daily-task:77', dueAt: '2026-08-28T09:00:00.000Z' }); assert.equal(creates, 0)
  assert.deepEqual(lookup.where, { userId: 8, sourceType: 'spaced_retest', sourceId: 62 })
  assert.deepEqual(update.data, { title: existing.title, description: existing.description, taskDate: new Date('2026-08-28T09:00:00.000Z'), learningLocalDate: '2026-08-28', learningTimezone: 'Asia/Shanghai' })
})

test('concurrent same-cycle create recovers only the matching learner source identity', async () => {
  const stable = { id: 78, taskDate: new Date('2026-08-28T09:00:00.000Z'), title: '复测：代入消元法', description: '系统根据本轮初步掌握结果自动安排，请完成复测以确认稳定掌握。', learningLocalDate: '2026-08-28', learningTimezone: 'Asia/Shanghai' }
  let lookups = 0
  const store: any = {
    chapter: { findUnique: async () => ({ id: 41, title: '代入消元法' }) },
    studyTasksDaily: {
      findFirst: async (input: any) => {
        assert.deepEqual(input.where, { userId: 8, sourceType: 'spaced_retest', sourceId: 62 })
        return ++lookups === 1 ? null : stable
      },
      create: async () => { const error: any = new Error('unique'); error.code = 'P2002'; throw error },
      update: async () => stable,
    },
    $transaction: async (work: any) => work(store),
  }
  const policy: any = { localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 1 }) }
  const result = await new PrismaLearningTaskScheduler(store, policy).schedule({ learnerRef: 'student:8', unitRef: 'lesson:41', cycleRef: 'learning-evidence:62', type: 'spaced_retest', dueAt: '2026-08-28T09:00:00.000Z' })
  assert.deepEqual(result, { taskRef: 'daily-task:78', dueAt: '2026-08-28T09:00:00.000Z' })
  assert.equal(lookups, 2)
})

test('retest scheduler consumes only the LearningPlan public calendar policy seam', () => {
  const source = readFileSync('src/learning-core/adapters/prisma/prisma-learning-task-scheduler.ts', 'utf8')
  const runtime = readFileSync('src/learning-runtime/learning-runtime.nest-module.ts', 'utf8')
  assert.match(source, /plan\/public\/v1/)
  assert.doesNotMatch(source, /plan\/implementation/)
  assert.match(runtime, /new InterventionLearningTaskScheduler\(intervention, evidence\)/)
  const intervention = readFileSync('src/learning-core/intervention/intervention.nest-module.ts', 'utf8')
  assert.match(intervention, /LEARNING_CALENDAR_POLICY/)
  assert.doesNotMatch(runtime, /new PrismaLearningTaskScheduler/)
})
