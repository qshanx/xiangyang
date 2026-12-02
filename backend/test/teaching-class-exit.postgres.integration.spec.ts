import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { hash } from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { startTeachingClassExitHttp, syntheticBinding, syntheticPoint } from './fixtures/teaching-class-exit-http'

const databaseUrl = process.env.TEACHING_CLASS_EXIT_TEST_DATABASE_URL

test('教学班发布固定接收者，成员退出可继续旧任务，教师关闭后保留状态并拒绝作答', { skip: !databaseUrl }, async () => {
  const destination = new URL(databaseUrl!)
  assert.equal(destination.hostname, '127.0.0.1')
  assert.equal(destination.pathname, '/teaching_class_exit_test')
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  let app: Awaited<ReturnType<typeof startTeachingClassExitHttp>> | undefined
  try {
    const salt = randomUUID().slice(0, 8)
    await db.role.createMany({ data: ['teacher', 'student'].map(name => ({ name, displayName: name })), skipDuplicates: true })
    const roles = await db.role.findMany({ where: { name: { in: ['teacher', 'student'] } } })
    const password = 'only-for-isolated-506'
    const passwordHash = await hash(password, 4)
    const grade = await db.grade.create({ data: { code: 'exit-' + salt, name: '合成年级' } })
    const account = (name: string, role: string) => db.user.create({ data: {
      name, username: salt + '-' + name, password: passwordHash,
      roles: { create: { roleId: roles.find(item => item.name === role)!.id } },
    } })
    const owner = await account('owner', 'teacher')
    const outsider = await account('outsider', 'teacher')
    const first = await account('first', 'student')
    const second = await account('second', 'student')
    const late = await account('late', 'student')
    app = await startTeachingClassExitHttp(db)
    const origin = app.origin
    async function call(path: string, expected: number, token?: string, data?: object, key = randomUUID() as string) {
      const response = await fetch(origin + '/api' + path, {
        method: data === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: data === undefined ? undefined : JSON.stringify(data),
      })
      const result = await response.json()
      assert.equal(response.status, expected, path + ' ' + JSON.stringify(result))
      return result.data ?? result
    }
    const login = async (username: string, role: string) =>
      (await call('/auth/login', 201, undefined, { username, password, role })).accessToken as string
    const ownerToken = await login(owner.username, 'teacher')
    const outsiderToken = await login(outsider.username, 'teacher')
    const firstToken = await login(first.username, 'student')
    const secondToken = await login(second.username, 'student')
    const lateToken = await login(late.username, 'student')
    const classId = (await call('/teacher/class-setup/classes', 201, ownerToken, { name: '合成教学班', gradeId: grade.id })).id as number
    const add = '/teacher/class-setup/classes/' + classId + '/students'
    const publish = '/teacher/classes/' + classId + '/learning-tasks'
    const remove = (studentId: number) => add + '/' + studentId + '/remove'
    const leave = '/student/teaching-classes/' + classId + '/leave'
    const history = '/student/teaching-class-tasks'
    await call(add, 201, ownerToken, { studentIds: [first.id, second.id] })
    const scheduledFor = new Date().toISOString()
    const guidance = { reason: '合成任务发布测试', estimatedMinutes: 5, completionCriteria: '完成任务', nextStep: '开始练习' }
    const original = { title: '课内发布快照', taskType: 'practice', scheduledFor, ...guidance, bindingRef: syntheticBinding, knowledgePointRef: syntheticPoint }
    const firstPublishKey = randomUUID()
    const originalPublication = await call(publish, 201, ownerToken, original, firstPublishKey)
    assert.equal(originalPublication.learnerCount, 2)
    await call(add, 201, ownerToken, { studentIds: [late.id] })
    const replay = await call(publish, 201, ownerToken, original, firstPublishKey)
    assert.equal(replay.learnerCount, 2)
    assert.equal(replay.replayed, true)
    assert.deepEqual((await call(history, 200, lateToken)).tasks, [])

    async function contentOnly(title: string) {
      const key = randomUUID()
      const published = await app!.intervention.dispatch({
        type: 'assign', actor: { actorId: 'teacher:' + owner.id, role: 'teacher' },
        context: { idempotencyKey: key, requestId: key, correlationId: key, occurredAt: new Date().toISOString() },
        classRef: 'class:' + classId, title, taskType: 'practice', guidance, scheduledFor,
        contractVersion: 2, kind: 'content_only', contentSelection: { kind: 'versioned', documentVersionRef: 'document-version:1' },
        knowledgePointTargets: [],
      })
      return Number(published.publicationRef.split(':')[1])
    }
    const firstTaskPublication = await contentOnly('退出后应继续，关闭后禁止')
    const secondTaskPublication = await contentOnly('退出后的另一旧任务')
    const taskPath = (taskId: number) => '/student/learning-tasks/daily-task:' + taskId + '/learning-round'
    const readTask = (studentId: number, publicationId: number) => db.studyTasksDaily.findFirstOrThrow({
      where: { userId: studentId, sourceType: 'teacher_assignment', sourceId: publicationId },
    })
    const completed = await readTask(second.id, firstTaskPublication)
    async function openRound(taskId: number, token: string) {
      const path = taskPath(taskId)
      const preview = await call(path + '-preview', 200, token)
      return call(path, 201, token, { expectedGoalVersion: preview.goalVersion })
    }
    const completePath = (roundRef: string) => '/student/learning-rounds/' + roundRef.split(':')[1] + '/complete-teacher-task'
    const completedRound = await openRound(completed.id, secondToken)
    await call(completePath(completedRound.roundRef), 201, secondToken, { expectedRoundVersion: completedRound.roundVersion })
    assert.equal((await readTask(second.id, firstTaskPublication)).status, 'completed')
    const completionFacts = await db.learningEvidenceRecord.count({ where: { sourceRef: 'daily-task:' + completed.id } })
    assert.ok(completionFacts > 0)

    assert.equal((await call('/student/teaching-classes', 200, firstToken))[0].id, classId)
    await call(leave, 403, outsiderToken, {})
    await call(remove(second.id), 403, outsiderToken, {})
    assert.deepEqual(await call(leave, 200, firstToken, {}), { left: true })
    assert.deepEqual(await call(leave, 200, firstToken, {}), { left: true })
    assert.deepEqual(await call(remove(second.id), 200, ownerToken, {}), { left: true })
    assert.deepEqual(await call('/student/teaching-classes', 200, firstToken), [])
    const authorized = await call('/teacher/learning-students', 200, ownerToken)
    assert.deepEqual(authorized.learners.map((row: { learnerRef: string }) => row.learnerRef), ['student:' + late.id])
    assert.equal(await db.classStudent.count({ where: { classId, status: 0 } }), 2)
    await contentOnly('退出后只发给现有成员')
    assert.equal((await call(history, 200, firstToken)).tasks.some((row: { title: string }) => row.title === '退出后只发给现有成员'), false)
    assert.equal((await call(history, 200, lateToken)).tasks.some((row: { title: string }) => row.title === '退出后只发给现有成员'), true)

    const task = await readTask(first.id, firstTaskPublication)
    const retained = await readTask(first.id, secondTaskPublication)
    const stillEnrolled = await readTask(late.id, firstTaskPublication)
    assert.equal((await call(history, 200, firstToken)).tasks.find((row: { taskId: number }) => row.taskId === task.id).status, 'pending')
    const activeRound = await openRound(task.id, firstToken)
    const departed = '/teacher/learning-task-publications/' + firstTaskPublication + '/departed-tasks'
    const close = (id: number) => departed + '/' + id + '/close'
    await call(departed, 403, outsiderToken)
    await call(close(task.id), 403, firstToken, {})
    await call(close(completed.id), 409, ownerToken, {})
    await call(close(stillEnrolled.id), 404, ownerToken, {})
    await call(close(retained.id), 404, ownerToken, {})
    const before = await call(departed, 200, ownerToken)
    assert.deepEqual(before.tasks, [{ taskId: task.id, learnerName: first.name, status: 'pending' }])

    await call(remove(late.id), 200, ownerToken, {})
    assert.deepEqual(await call(close(task.id), 200, ownerToken, {}), { status: 'closed' })
    assert.deepEqual(await call(close(task.id), 200, ownerToken, {}), { status: 'closed' })
    const historyRow = (await call(history, 200, firstToken)).tasks.find((row: { taskId: number }) => row.taskId === task.id)
    assert.equal(historyRow.status, 'closed')
    assert.equal(historyRow.canContinue, false)
    const closed = await call(completePath(activeRound.roundRef), 409, firstToken, { expectedRoundVersion: activeRound.roundVersion })
    assert.equal(closed.details.reason, 'teacher_task_closed')
    assert.equal((await call(taskPath(task.id) + '-preview', 409, firstToken)).details.reason, 'teacher_task_closed')
    assert.equal((await call('/student/learning-rounds/current', 200, firstToken)).round, null)
    const nextRound = await openRound(retained.id, firstToken)
    assert.notEqual(nextRound.roundRef, activeRound.roundRef)
    assert.equal((await readTask(first.id, firstTaskPublication)).status, 'skipped')
    assert.equal((await readTask(late.id, firstTaskPublication)).status, 'pending')
    assert.equal(await db.learningEvidenceRecord.count({ where: { sourceRef: 'daily-task:' + completed.id } }), completionFacts)

    const raceClass = (await call('/teacher/class-setup/classes', 201, ownerToken, { name: '发布等待退出', gradeId: grade.id })).id as number
    await call('/teacher/class-setup/classes/' + raceClass + '/students', 201, ownerToken, { studentIds: [first.id, late.id] })
    const racingPublish = '/teacher/classes/' + raceClass + '/learning-tasks'
    const racingInput = { title: '发布必须使用最新成员名单', taskType: 'practice', scheduledFor, ...guidance }
    let reachedLock = false
    let pendingPublication: Promise<{ error?: unknown }> | undefined
    await db.$transaction(async tx => {
      await tx.$queryRawUnsafe('SELECT id FROM public.classes WHERE id = $1 FOR SHARE', raceClass)
      pendingPublication = call(racingPublish, 403, ownerToken, racingInput).then(() => ({}), error => ({ error }))
      // The publish request has resolved its initial authorized roster when it waits for this row.
      for (let attempt = 0; attempt < 100 && !reachedLock; attempt++) {
        const [row] = await db.$queryRawUnsafe<Array<{ waiting: boolean }>>(
          "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE '%FROM public.classes%FOR NO KEY UPDATE%') AS waiting",
        )
        reachedLock = row.waiting
        if (!reachedLock) await delay(15)
      }
      if (reachedLock) await tx.classStudent.updateMany({ where: { classId: raceClass, studentId: late.id }, data: { status: 0 } })
    })
    assert.equal(reachedLock, true)
    const result = await pendingPublication
    if (result?.error) throw result.error
    assert.equal(await db.teacherTaskPublication.count({ where: { classId: raceClass } }), 0)
    const afterRace = await call(racingPublish, 201, ownerToken, racingInput)
    assert.equal(afterRace.learnerCount, 1)

  } finally {
    await app?.app.close()
    await db.$disconnect()
  }
})
