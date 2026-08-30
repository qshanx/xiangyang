import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  localDateInTimezone,
  localDayBoundsUtc,
  resolveLearningTimezone,
} from '../src/learning-core/plan/implementation/local-learning-date'
import { PrismaLearningPlanStore } from '../src/learning-core/plan/adapters/prisma/prisma-learning-plan-store'
import { PrismaStudentChoiceCandidateSource } from '../src/learning-core/plan/adapters/prisma/prisma-student-choice-plan-candidate'
import { PrismaTaskPlanCandidateSource } from '../src/learning-core/plan/adapters/prisma/prisma-task-plan-candidate'
import { LearningCoreError } from '../src/learning-core/public/v1'

/**
 * 窄 store mock：模拟 PostgreSQL 事务语义（暂存写入、出错整体回滚），
 * 验证版本链并发锁、首版并发去重与已存版本不可就地改写。
 */

type VersionRow = {
  id: number
  learnerId: number
  localDate: string
  timezone: string
  version: number
  changeReason: string
}

type ItemRow = {
  id: number
  planVersionId: number
  candidateKey: string
  sourceType: string
  sourceSnapshot: unknown
  title: string
  description: string | null
  action: unknown
  priorityTier: number
  rank: number
  role: string
  priorityReason: string
  existingTaskId: number | null
  materializedTaskId: number | null
  scheduledFor: Date | null
}

type ChoiceRow = {
  id: number
  learnerId: number
  localDate: string
  timezone: string
  candidateKey: string
  candidateSnapshot: unknown
  idempotencyKey: string
  commandFingerprint: string
  materializedTaskId: number | null
  consumedAt: Date | null
}

function createMockStore(options: { failOnItemKey?: string; failOnChoiceCreate?: boolean } = {}) {
  const state = {
    versions: [] as VersionRow[],
    items: [] as ItemRow[],
    choices: [] as ChoiceRow[],
    locks: [] as Array<[number, number]>,
    lockQueries: [] as string[],
    nextVersionId: 1,
    nextItemId: 1,
    nextChoiceId: 1,
  }

  function makeTransaction(target: { versions: VersionRow[]; items: ItemRow[]; choices: ChoiceRow[] }) {
    return {
      $executeRawUnsafe: async (query: string, key: number, learnerId: number) => {
        state.lockQueries.push(query)
        state.locks.push([key, learnerId])
      },
      learningPlanVersion: {
        findFirst: async ({ where }: any) => {
          const rows = target.versions
            .filter(row => row.learnerId === where.learnerId && row.localDate === where.localDate)
            .sort((left, right) => right.version - left.version)
          const row = rows[0]
          return row ? { ...row, items: target.items.filter(item => item.planVersionId === row.id) } : null
        },
        create: async ({ data }: any) => {
          const row: VersionRow = {
            id: state.nextVersionId++,
            learnerId: data.learnerId,
            localDate: data.localDate,
            timezone: data.timezone,
            version: data.version,
            changeReason: data.changeReason,
          }
          target.versions.push(row)
          const items = (data.items?.create || []).map((item: any) => {
            if (options.failOnItemKey && item.candidateKey === options.failOnItemKey) {
              throw new Error('simulated_item_insert_failure')
            }
            const itemRow: ItemRow = {
              id: state.nextItemId++,
              planVersionId: row.id,
              candidateKey: item.candidateKey,
              sourceType: item.sourceType,
              sourceSnapshot: item.sourceSnapshot ?? null,
              title: item.title,
              description: item.description ?? null,
              action: item.action,
              priorityTier: item.priorityTier,
              rank: item.rank,
              role: item.role,
              priorityReason: item.priorityReason,
              existingTaskId: item.existingTaskId ?? null,
              materializedTaskId: null,
              scheduledFor: item.scheduledFor ?? null,
            }
            target.items.push(itemRow)
            return itemRow
          })
          return { ...row, items }
        },
      },
      learningPlanItem: {
        findUnique: async ({ where }: any) => (
          target.items.find(item => item.id === where.id) || null
        ),
        update: async ({ where, data }: any) => {
          const item = target.items.find(entry => entry.id === where.id)
          if (!item) throw new Error('item_not_found')
          Object.assign(item, data)
          return item
        },
      },
      familyAgreement: {
        create: async () => { throw new Error('not_used') },
        findFirst: async () => null,
        findUnique: async () => null,
        findMany: async () => [],
        updateMany: async () => ({ count: 0 }),
        update: async () => ({}),
      },
      studentPlanChoice: {
        findUnique: async ({ where }: any) => {
          const byIdempotency = where.learnerId_idempotencyKey
          if (byIdempotency) return target.choices.find(choice => (
            choice.learnerId === byIdempotency.learnerId
              && choice.idempotencyKey === byIdempotency.idempotencyKey
          )) || null
          const byCandidate = where.learnerId_localDate_candidateKey
          if (byCandidate) return target.choices.find(choice => (
            choice.learnerId === byCandidate.learnerId
              && choice.localDate === byCandidate.localDate
              && choice.candidateKey === byCandidate.candidateKey
          )) || null
          return target.choices.find(choice => choice.id === where.id) || null
        },
        findMany: async ({ where }: any) => target.choices.filter(choice => (
          choice.learnerId === where.learnerId
            && choice.localDate === where.localDate
            && (where.consumedAt === undefined || choice.consumedAt === where.consumedAt)
        )),
        create: async ({ data }: any) => {
          if (options.failOnChoiceCreate) throw new Error('simulated_choice_insert_failure')
          if (target.choices.some(choice => choice.learnerId === data.learnerId && choice.idempotencyKey === data.idempotencyKey)
            || target.choices.some(choice => choice.learnerId === data.learnerId && choice.localDate === data.localDate && choice.candidateKey === data.candidateKey)) {
            throw Object.assign(new Error('unique violation'), { code: 'P2002' })
          }
          const choice: ChoiceRow = {
            id: state.nextChoiceId++, learnerId: data.learnerId, localDate: data.localDate,
            timezone: data.timezone, candidateKey: data.candidateKey, candidateSnapshot: data.candidateSnapshot,
            idempotencyKey: data.idempotencyKey, commandFingerprint: data.commandFingerprint,
            materializedTaskId: null, consumedAt: null,
          }
          target.choices.push(choice)
          return choice
        },
        update: async ({ where, data }: any) => {
          const choice = target.choices.find(entry => entry.id === where.id)
          if (!choice) throw new Error('choice_not_found')
          Object.assign(choice, data)
          return choice
        },
      },
    }
  }

  return {
    state,
    store: {
      // 事务按咨询锁语义串行执行：后到事务先等前一个提交，再在最新快照上暂存写入。
      $transaction: (() => {
        let queue: Promise<unknown> = Promise.resolve()
        return (work: (transaction: unknown) => Promise<unknown>) => {
          const run = queue.then(() => {
            const staging = {
              versions: state.versions.map(row => ({ ...row })),
              items: state.items.map(row => ({ ...row })),
              choices: state.choices.map(row => ({ ...row })),
            }
            return work(makeTransaction(staging)).then(result => {
              state.versions = staging.versions
              state.items = staging.items
              state.choices = staging.choices
              return result
            })
          })
          queue = run.catch(() => undefined)
          return run
        }
      })(),
      ...makeTransaction(state),
    },
  }
}

function newItem(overrides: Record<string, unknown> = {}) {
  return {
    candidateKey: 'choice:1',
    sourceType: 'student_choice' as const,
    sourceSnapshot: {},
    title: '自选练习',
    description: null,
    action: { kind: 'commit_plan_item' as const, target: reinforcementTarget() },
    priorityTier: 6,
    rank: 1,
    role: 'main' as const,
    priorityReason: '学生自己选择的行动',
    scheduledFor: null,
    ...overrides,
  }
}

function reinforcementTarget() {
  return { kind: 'reinforcement_practice' as const, lessonRef: 'lesson:12', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5' }
}

function newChoice(overrides: Record<string, unknown> = {}) {
  return {
    learnerRef: 'student:8',
    localDate: '2026-08-26',
    timezone: 'Asia/Shanghai',
    candidateKey: 'course:lesson:21',
    snapshot: {
      sourceType: 'course_next_lesson' as const,
      title: '课程课时',
      description: null,
      action: { kind: 'commit_plan_item' as const, target: { kind: 'course_lesson' as const, lessonRef: 'lesson:21' } },
    },
    idempotencyKey: 'choice-key-1',
    commandFingerprint: 'choice-fingerprint-1',
    ...overrides,
  }
}

const candidateRequest = {
  learnerRef: 'student:8',
  localDate: '2026-08-26',
  timezone: 'Asia/Shanghai',
  dayStartAt: '2026-08-25T16:00:00.000Z',
  dayEndAt: '2026-08-26T16:00:00.000Z',
  now: '2026-08-26T08:00:00.000Z',
}

test('学生本地日期由 IANA 时区决定，不用 UTC 零点代替业务日界', () => {
  const timezone = resolveLearningTimezone()
  assert.equal(timezone, 'Asia/Shanghai')
  // UTC 2026-08-26 16:00 已是上海 2026-08-27 00:00
  assert.equal(localDateInTimezone(new Date('2026-08-26T15:59:59.000Z'), timezone), '2026-08-26')
  assert.equal(localDateInTimezone(new Date('2026-08-26T16:00:00.000Z'), timezone), '2026-08-27')

  const bounds = localDayBoundsUtc('2026-08-26', timezone)
  // 区间为 [start, end) 左闭右开
  assert.equal(bounds.start.toISOString(), '2026-08-25T16:00:00.000Z')
  assert.equal(bounds.end.toISOString(), '2026-08-26T16:00:00.000Z')
})

test('并发首版创建：事务锁串行化，只产生一个 initial 版本', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)

  const [first, second] = await Promise.all([
    planStore.createNextVersion({
      learnerRef: 'student:8',
      localDate: '2026-08-26',
      timezone: 'Asia/Shanghai',
      changeReason: 'initial',
      items: [newItem()],
    }),
    planStore.createNextVersion({
      learnerRef: 'student:8',
      localDate: '2026-08-26',
      timezone: 'Asia/Shanghai',
      changeReason: 'initial',
      items: [newItem({ title: '并发另一份' })],
    }),
  ])

  assert.equal(state.versions.length, 1)
  assert.equal(first.planRef, second.planRef)
  assert.equal(first.version, 1)
  assert.equal(state.locks.length, 2)
  // 计划版本以 learner + 负 YYYYMMDD 形成专属锁域；不同业务日不互相串行，
  // 也不会和自主选择的 learner + 正 YYYYMMDD 锁键碰撞。
  assert.deepEqual(state.locks[0], [8, -20260826])
  assert.deepEqual(state.lockQueries, [
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
  ])
})

test('Prisma 计划版本咨询锁只接受真实 Gregorian 本地日期，不把格式正确的无效日期当锁键', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)

  await assert.rejects(
    planStore.createNextVersion({
      learnerRef: 'student:8', localDate: '2026-02-30', timezone: 'Asia/Shanghai',
      changeReason: 'initial', items: [newItem()],
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  assert.deepEqual(state.locks, [])
})

test('后续版本递增且不就地改写已存版本的排序与项目', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)

  const first = await planStore.createNextVersion({
    learnerRef: 'student:8',
    localDate: '2026-08-26',
    timezone: 'Asia/Shanghai',
    changeReason: 'initial',
    items: [newItem({ candidateKey: 'a', rank: 1 })],
  })
  const second = await planStore.createNextVersion({
    learnerRef: 'student:8',
    localDate: '2026-08-26',
    timezone: 'Asia/Shanghai',
    changeReason: 'urgent_teacher_task',
    items: [
      newItem({ candidateKey: 'teacher-task:publication:1', sourceType: 'teacher_assignment', rank: 1, priorityTier: 1 }),
      newItem({ candidateKey: 'a', rank: 2, role: 'optional' }),
    ],
  })

  assert.equal(state.versions.length, 2)
  assert.equal(second.version, 2)
  assert.equal(second.changeReason, 'urgent_teacher_task')
  const firstItems = state.items.filter(item => item.planVersionId === Number(first.planRef.split(':')[1]))
  assert.equal(firstItems.length, 1)
  assert.equal(firstItems[0].rank, 1)
  assert.equal(firstItems[0].candidateKey, 'a')

  const current = await planStore.readCurrentVersion({ learnerRef: 'student:8', localDate: '2026-08-26' })
  assert.equal(current?.version, 2)
  assert.equal(current?.items.length, 2)
  assert.equal(current?.items[0].taskRef, undefined)
  const teacherItem = current?.items.find(item => item.candidateKey === 'teacher-task:publication:1')
  assert.equal(teacherItem?.priorityTier, 1)
})

test('同一重排并发且计划等价时，在咨询锁临界区只创建一个新版本', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)
  await planStore.createNextVersion({
    learnerRef: 'student:8',
    localDate: '2026-08-26',
    timezone: 'Asia/Shanghai',
    changeReason: 'initial',
    items: [newItem({ candidateKey: 'choice:1' })],
  })

  const request = {
    learnerRef: 'student:8',
    localDate: '2026-08-26',
    timezone: 'Asia/Shanghai',
    changeReason: 'urgent_teacher_task' as const,
    items: [
      newItem({
        candidateKey: 'teacher-task:publication:1',
        sourceType: 'teacher_assignment',
        priorityTier: 1,
        rank: 1,
      }),
      newItem({ candidateKey: 'choice:1', rank: 2, role: 'optional' }),
    ],
  }
  const [first, second] = await Promise.all([
    planStore.createNextVersion(request),
    planStore.createNextVersion(request),
  ])

  assert.equal(state.versions.length, 2)
  assert.equal(first.planRef, second.planRef)
  assert.equal(first.version, 2)
})

test('家庭约定幂等锁只绑定一条 SQL 和两个整数参数', async () => {
  const lockCalls: unknown[][] = []
  const store = {
    $transaction: async (work: (transaction: unknown) => Promise<unknown>) => work({
      $executeRawUnsafe: async (...args: unknown[]) => { lockCalls.push(args) },
      familyAgreement: {
        findFirst: async () => null,
        create: async () => ({
          id: 1,
          parentId: 3,
          learnerId: 8,
          candidateKey: 'choice:1',
          candidateSnapshot: {
            sourceType: 'student_choice',
            title: '自选练习',
            description: null,
            action: { kind: 'commit_plan_item', target: reinforcementTarget() },
          },
          proposedFor: new Date('2026-08-26T11:00:00.000Z'),
          confirmedFor: null,
          status: 'proposed',
          stateVersion: 1,
          commandFingerprint: 'fingerprint',
          proposedAt: new Date('2026-08-26T02:00:00.000Z'),
          statusChangedAt: null,
          confirmedAt: null,
          materializedTaskId: null,
        }),
      },
    }),
  }
  const planStore = new PrismaLearningPlanStore(store as any)

  await planStore.createOrReplayAgreement({
    parentRef: 'parent:3',
    learnerRef: 'student:8',
    candidateKey: 'choice:1',
    snapshot: {
      sourceType: 'student_choice',
      title: '自选练习',
      description: null,
      action: { kind: 'commit_plan_item', target: reinforcementTarget() },
    },
    proposedFor: '2026-08-26T11:00:00.000Z',
    proposedAt: '2026-08-26T02:00:00.000Z',
    idempotencyKey: 'family-lock',
    commandFingerprint: 'fingerprint',
  })

  assert.deepEqual(lockCalls, [[
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
    20260827,
    8,
  ]])
})

test('物化回写只更新关联任务，不改变排序与版本', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)
  const version = await planStore.createNextVersion({
    learnerRef: 'student:8',
    localDate: '2026-08-26',
    timezone: 'Asia/Shanghai',
    changeReason: 'initial',
    items: [newItem()],
  })
  const itemRef = version.items[0].itemRef

  await planStore.markItemMaterialized(itemRef, 'daily-task:88')

  const reread = await planStore.readCurrentVersion({ learnerRef: 'student:8', localDate: '2026-08-26' })
  assert.equal(reread?.version, 1)
  assert.equal(reread?.items[0].taskRef, 'daily-task:88')
  assert.equal(state.versions.length, 1)
})

test('Prisma 读取拒绝带 route、额外键或畸形 stable ref 的 action JSON', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)
  await planStore.createNextVersion({
    learnerRef: 'student:8', localDate: '2026-08-26', timezone: 'Asia/Shanghai',
    changeReason: 'initial', items: [newItem()],
  })
  state.items[0].action = {
    kind: 'enter_task',
    target: { kind: 'teacher_task', taskRef: 'daily-task:01', route: '/student/ai-teacher' },
  }
  await assert.rejects(
    planStore.readCurrentVersion({ learnerRef: 'student:8', localDate: '2026-08-26' }),
    (error: unknown) => error instanceof Error && error.message.includes('学习计划动作快照无效'),
  )
})

test('版本创建中途失败时事务整体回滚，不留半成品版本', async () => {
  const { state, store } = createMockStore({ failOnItemKey: 'bad:item' })
  const planStore = new PrismaLearningPlanStore(store as any)

  await assert.rejects(
    planStore.createNextVersion({
      learnerRef: 'student:8',
      localDate: '2026-08-26',
      timezone: 'Asia/Shanghai',
      changeReason: 'initial',
      items: [newItem(), newItem({ candidateKey: 'bad:item', rank: 2, role: 'optional' })],
    }),
    /simulated_item_insert_failure/,
  )

  assert.equal(state.versions.length, 0)
  assert.equal(state.items.length, 0)
  const current = await planStore.readCurrentVersion({ learnerRef: 'student:8', localDate: '2026-08-26' })
  assert.equal(current, null)
})

test('Prisma 自主选择在 learner/localDate 咨询锁中重放、冲突并收敛不同幂等键', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)

  const [first, second] = await Promise.all([
    planStore.createOrReplayStudentChoice(newChoice({ idempotencyKey: 'choice-key-a', commandFingerprint: 'fingerprint-a' })),
    planStore.createOrReplayStudentChoice(newChoice({ idempotencyKey: 'choice-key-b', commandFingerprint: 'fingerprint-b' })),
  ])

  assert.equal(state.choices.length, 1)
  assert.equal(first.choice.choiceRef, second.choice.choiceRef)
  assert.equal(first.replayed, false)
  assert.equal(second.replayed, true)
  assert.deepEqual(state.locks.slice(-2), [[8, 20260826], [8, 20260826]])
  assert.deepEqual(state.lockQueries.slice(-2), [
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
  ])

  const replay = await planStore.createOrReplayStudentChoice(newChoice({ idempotencyKey: 'choice-key-a', commandFingerprint: 'fingerprint-a' }))
  assert.equal(replay.replayed, true)
  assert.equal(replay.choice.choiceRef, first.choice.choiceRef)
  await assert.rejects(
    planStore.createOrReplayStudentChoice(newChoice({ idempotencyKey: 'choice-key-a', commandFingerprint: 'different-input', candidateKey: 'course:lesson:22' })),
    (error: unknown) => error instanceof Error && error.message.includes('幂等键'),
  )
})

test('Prisma 自主选择按本地日期隔离，并在消费后持久关联任务', async () => {
  const { state, store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)
  const first = await planStore.createOrReplayStudentChoice(newChoice())
  const second = await planStore.createOrReplayStudentChoice(newChoice({
    localDate: '2026-08-27', idempotencyKey: 'choice-key-next-day', commandFingerprint: 'choice-fingerprint-next-day',
  }))

  assert.notEqual(first.choice.choiceRef, second.choice.choiceRef)
  assert.equal(state.choices.length, 2)
  await planStore.markStudentChoiceMaterialized({
    choiceRef: first.choice.choiceRef,
    taskRef: 'daily-task:88',
    consumedAt: '2026-08-26T08:00:00.000Z',
  })
  const stored = await planStore.listStudentChoices({ learnerRef: 'student:8', localDate: '2026-08-26' })
  assert.equal(stored[0].materializedTaskRef, 'daily-task:88')
  assert.equal(stored[0].consumedAt, '2026-08-26T08:00:00.000Z')
  assert.equal((await planStore.listStudentChoices({ learnerRef: 'student:8', localDate: '2026-08-27' }))[0].consumedAt, null)
})

test('Prisma 自主选择咨询锁只接受真实 Gregorian 本地日期，不把格式正确的无效日期当锁键', async () => {
  const { store } = createMockStore()
  const planStore = new PrismaLearningPlanStore(store as any)
  await assert.rejects(
    planStore.createOrReplayStudentChoice(newChoice({ localDate: '2026-02-30' })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('Prisma 自主选择创建失败时事务不留下半成品', async () => {
  const { state, store } = createMockStore({ failOnChoiceCreate: true })
  const planStore = new PrismaLearningPlanStore(store as any)
  await assert.rejects(planStore.createOrReplayStudentChoice(newChoice()), /simulated_choice_insert_failure/)
  assert.equal(state.choices.length, 0)
})

test('生产 choice candidate source 对畸形快照失败关闭，只投影未消费的严格 action', async () => {
  let query: any
  const source = new PrismaStudentChoiceCandidateSource({
    studentPlanChoice: {
      findMany: async (args: any) => {
        query = args
        return [{
        id: 1, candidateKey: 'course:lesson:21', candidateSnapshot: {
          sourceType: 'course_next_lesson', title: '课程课时', description: null,
          action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:21', route: '/student/lesson/21' } },
        },
        }]
      },
    },
  } as any)
  await assert.rejects(source.collect(candidateRequest), /student_choice_invalid_snapshot/)
  assert.deepEqual(query.where, { learnerId: 8, localDate: '2026-08-26', consumedAt: null })

  const valid = new PrismaStudentChoiceCandidateSource({
    studentPlanChoice: {
      findMany: async () => [{
        id: 2, candidateKey: 'course:lesson:21', candidateSnapshot: newChoice().snapshot,
      }],
    },
  } as any)
  const candidates = await valid.collect(candidateRequest)
  assert.equal(candidates.length, 1)
  assert.equal(candidates[0].candidateKey, 'student-choice:2')
})

test('五题强化任务只经 selection business key 恢复原计划项，不能构造第二个候选', async () => {
  const source = new PrismaTaskPlanCandidateSource({
    studyTasksDaily: { findMany: async () => [{
      id: 81, taskType: 'practice', sourceType: 'reinforcement_practice', sourceId: 41,
      title: '五题强化练习', description: null, status: 'pending', taskDate: new Date('2026-08-26T00:00:00.000Z'),
    }] },
    questionSelectionDecision: { findMany: async () => [{ id: 41, learnerId: 8, businessKey: 'plan-item:17' }] },
    learningPlanItem: { findMany: async () => [{
      id: 17, candidateKey: 'unmastered:knowledge-point:5', sourceType: 'unmastered_reinforcement',
      title: '巩固练习：分数乘法', description: null, scheduledFor: null,
      action: { kind: 'commit_plan_item', target: reinforcementTarget() },
    }] },
  } as any)
  const candidates = await source.collect(candidateRequest)
  assert.deepEqual(candidates, [{
    candidateKey: 'unmastered:knowledge-point:5', sourceType: 'unmastered_reinforcement',
    sourceSnapshot: { planItemRef: 'plan-item:17', taskRef: 'daily-task:81' },
    title: '巩固练习：分数乘法', description: null, scheduledFor: '2026-08-26T00:00:00.000Z', dueAt: null,
    existingTaskRef: 'daily-task:81',
    action: { kind: 'enter_task', target: reinforcementTarget() },
  }])
})
