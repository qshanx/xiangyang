import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  localDateInTimezone,
  localDayBoundsUtc,
  resolveLearningTimezone,
} from '../src/learning-core/plan/implementation/local-learning-date'
import { PrismaLearningPlanStore } from '../src/learning-core/plan/adapters/prisma/prisma-learning-plan-store'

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

function createMockStore(options: { failOnItemKey?: string } = {}) {
  const state = {
    versions: [] as VersionRow[],
    items: [] as ItemRow[],
    locks: [] as Array<[number, number]>,
    nextVersionId: 1,
    nextItemId: 1,
  }

  function makeTransaction(target: { versions: VersionRow[]; items: ItemRow[] }) {
    return {
      $executeRawUnsafe: async (_query: string, key: number, learnerId: number) => {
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
            }
            return work(makeTransaction(staging)).then(result => {
              state.versions = staging.versions
              state.items = staging.items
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
    action: { kind: 'commit_and_start' as const, route: '/student/ai-teacher' },
    priorityTier: 6,
    rank: 1,
    role: 'main' as const,
    priorityReason: '学生自己选择的行动',
    scheduledFor: null,
    ...overrides,
  }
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
  assert.deepEqual(state.locks[0], [20260826, 8])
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
          candidateSnapshot: {},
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
      action: { kind: 'commit_and_start', route: '/student/ai-teacher' },
    },
    proposedFor: '2026-08-26T11:00:00.000Z',
    proposedAt: '2026-08-26T02:00:00.000Z',
    idempotencyKey: 'family-lock',
    commandFingerprint: 'fingerprint',
  })

  assert.deepEqual(lockCalls, [[
    'SELECT pg_advisory_xact_lock($1, $2)',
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
