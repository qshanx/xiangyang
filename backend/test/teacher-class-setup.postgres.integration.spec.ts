import 'reflect-metadata'
import { randomUUID } from 'node:crypto'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException, INestApplication, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NextFunction, Request, Response } from 'express'
import { PrismaClient } from '@prisma/client'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { PermissionGuard } from '../src/auth/guards/permission.guard'
import { ClassesController } from '../src/classes/classes.controller'
import { ClassesService } from '../src/classes/classes.service'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { TeacherClassSetupController } from '../src/teacher/teacher-class-setup.controller'
import { TeacherClassSetupService } from '../src/teacher/teacher-class-setup.service'
import { UsersService } from '../src/users/users.service'

const databaseUrl = process.env.TEACHING_CLASS_TEST_DATABASE_URL

test('教学班成员在教师工作区生效，行政班入口无法读取或改写这份关系', { skip: !databaseUrl }, async () => {
  const url = new URL(databaseUrl!)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/xiangyang_regression')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID().slice(0, 12)
  const ids: number[] = []
  let gradeId: number | undefined
  let app: INestApplication | undefined

  try {
    const teacherRole = await prisma.role.upsert({
      where: { name: 'teacher' }, update: {}, create: { name: 'teacher', displayName: '教师' },
    })
    const studentRole = await prisma.role.upsert({
      where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' },
    })
    async function createUser(name: string, roleId: number) {
      const user = await prisma.user.create({
        data: { name, username: `class504-${name}-${suffix}`, password: 'isolated-fixture', roles: { create: { roleId } } },
      })
      ids.push(user.id)
      return user
    }
    const owner = await createUser('owner', teacherRole.id)
    const other = await createUser('other', teacherRole.id)
    const learner = await createUser('learner', studentRole.id)
    await prisma.studentProfile.create({ data: { userId: learner.id } })
    gradeId = (await prisma.grade.create({ data: { name: `Grade ${suffix}`, code: `tc-${suffix}` } })).id

    const setup = new TeacherClassSetupService(prisma)
    const administrative = new ClassesService(prisma)
    const users = new UsersService(prisma)
    const access = new PrismaLearningAccessRelations(prisma as any)
    @Module({
      controllers: [TeacherClassSetupController, ClassesController],
      providers: [
        { provide: TeacherClassSetupService, useValue: setup },
        { provide: ClassesService, useValue: administrative },
        { provide: APP_GUARD, useClass: ActiveRoleGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    })
    class TeachingClassTestModule {}

    app = await NestFactory.create(TeachingClassTestModule, { logger: false })
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    app.use((req: Request, _res: Response, next: NextFunction) => {
      const actor = req.headers['x-test-actor']
      const user = actor === 'administrator'
        ? { id: owner.id, activeRole: 'admin_super', roles: ['admin_super'] }
        : { id: actor === 'other' ? other.id : owner.id, activeRole: 'teacher', roles: ['teacher'] }
      Object.assign(req, { user })
      next()
    })
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const classSetup = '/teacher/class-setup'
    const name = `Class ${suffix}`

    async function call(path: string, status: number, actor: string, method = 'GET', data?: object) {
      const response = await fetch(base + path, {
        method,
        headers: { 'x-test-actor': actor, 'content-type': 'application/json' },
        body: data && JSON.stringify(data),
      })
      const result = await response.json()
      assert.equal(response.status, status, JSON.stringify(result))
      return result
    }
    const input = { name, gradeId }
    const owned = await call(classSetup + '/classes', 201, 'owner', 'POST', input) as { id: number }
    const separate = await call(classSetup + '/classes', 201, 'other', 'POST', input) as { id: number }
    await call(classSetup + '/classes', 400, 'owner', 'POST', input)
    const sharedName = await call('/classes', 201, 'administrator', 'POST', input) as { id: number }
    await call(classSetup + '/classes', 403, 'administrator', 'POST', input)
    await call(classSetup + '/classes', 403, 'administrator')
    const administrativeClasses = await call(`/classes?keyword=${suffix}`, 200, 'administrator') as { list: Array<{ id: number }> }
    assert.deepEqual(administrativeClasses.list.map(row => row.id), [sharedName.id])
    await call(`/classes/${owned.id}`, 404, 'administrator')
    const otherClasses = await call(classSetup + '/classes', 200, 'other') as Array<{ id: number }>
    assert.deepEqual(otherClasses.map(row => row.id), [separate.id])
    const candidates = await call(`${classSetup}/students?keyword=${encodeURIComponent(learner.username)}`, 200, 'owner')
    assert.deepEqual(candidates, [{ id: learner.id, name: learner.name, username: learner.username }])

    const join = `${classSetup}/classes/${owned.id}/students`
    const selection = { studentIds: [learner.id] }
    await call(join, 403, 'other', 'POST', selection)
    await call(join, 403, 'administrator', 'POST', selection)
    const joins = await Promise.all([
      call(join, 201, 'owner', 'POST', selection),
      call(join, 201, 'owner', 'POST', selection),
    ]) as Array<{ added: number }>
    assert.deepEqual(joins.map(result => result.added).sort(), [0, 1])
    const classes = await call(classSetup + '/classes', 200, 'owner') as Array<{ students: Array<{ id: number }> }>
    assert.deepEqual(classes[0]?.students.map(student => student.id), [learner.id])
    const roster = await access.captureAuthorizedClassRoster(`teacher:${owner.id}`, `class:${owned.id}`)
    assert.deepEqual(roster.learnerRefs, [`student:${learner.id}`])
    assert.equal((await access.captureAuthorizedClassRoster(`teacher:${other.id}`, `class:${owned.id}`)).classActive, false)

    await call(`/classes/${owned.id}/students/${learner.id}`, 404, 'administrator', 'DELETE')
    await call(`/classes/${owned.id}`, 404, 'administrator', 'PATCH', { name: 'another' })
    await assert.rejects(users.update(learner.id, { classId: owned.id }), BadRequestException)
    assert.equal((await users.update(learner.id, { classId: sharedName.id })).classInfo?.id, sharedName.id)
    await users.update(learner.id, { classId: null })
    assert.equal((await users.findOne(learner.id)).classInfo, null)
    assert.equal(await prisma.classStudent.count({ where: { classId: owned.id, studentId: learner.id, status: 1 } }), 1)
  } finally {
    try {
      await app?.close()
      if (gradeId !== undefined) {
        await prisma.class.deleteMany({ where: { gradeId } })
        await prisma.grade.delete({ where: { id: gradeId } })
      }
      await prisma.userRole.deleteMany({ where: { userId: { in: ids } } })
      await prisma.user.deleteMany({ where: { id: { in: ids } } })
    } finally {
      await prisma.$disconnect()
    }
  }
})
