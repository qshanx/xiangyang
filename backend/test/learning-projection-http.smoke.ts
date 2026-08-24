import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { CommonModule } from '../src/common/common.module'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import {
  LEARNING_PROJECTION,
  type LearningProjection,
  type LearningProjectionQuery,
  type LearningProjectionResult,
} from '../src/learning-core/public/v1'
import { StudentLearningProjectionController } from '../src/student/student-learning-projection.controller'
import { ParentLearningProjectionController } from '../src/parent/parent-learning-projection.controller'
import { TeacherLearningProjectionController } from '../src/teacher/teacher-learning-projection.controller'

async function assertProjectionHttpResponse(options: {
  url: string
  token: string
  requestId: string
  correlationId: string
  expected: LearningProjectionResult
}): Promise<void> {
  const response = await fetch(options.url, {
    headers: {
      authorization: `Bearer ${options.token}`,
      'x-request-id': options.requestId,
      'x-correlation-id': options.correlationId,
    },
  })

  assert.equal(response.status, 200)
  const body = await response.json() as {
    code: number
    message: string
    data: LearningProjectionResult
    timestamp: string
  }
  assert.equal(body.code, 200)
  assert.equal(body.message, '操作成功')
  assert.deepEqual(body.data, options.expected)
  assert.ok(!Number.isNaN(Date.parse(body.timestamp)))
}

test('real HTTP authenticates and serializes student, parent and teacher learning insight routes', async () => {
  const jwtSecret = 'student-learning-projection-http-smoke-secret'
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = jwtSecret

  const queries: LearningProjectionQuery[] = []
  const studentProjectionResult: LearningProjectionResult = {
    view: 'learner_insight',
    learnerRef: 'student:8',
    scope: 'learner_full',
    status: 'insufficient_data',
    sourceVersion: 0,
    asOf: null,
    correlationId: 'cycle-http-smoke-1',
    freshness: 'current',
    accessAuditRef: 'audit:smoke-1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 0,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [],
    evidenceRefs: [],
  }
  const parentProjectionResult: LearningProjectionResult = {
    view: 'learner_insight',
    learnerRef: 'student:8',
    scope: 'guardian_summary',
    status: 'insufficient_data',
    sourceVersion: 0,
    asOf: null,
    correlationId: 'cycle-parent-http-smoke-1',
    freshness: 'current',
    accessAuditRef: 'audit:parent-smoke-1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 0,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [],
  }
  const teacherProjectionResult: LearningProjectionResult = {
    view: 'learner_insight',
    learnerRef: 'student:8',
    scope: 'instructor_summary',
    status: 'insufficient_data',
    sourceVersion: 0,
    asOf: null,
    correlationId: 'cycle-teacher-http-smoke-1',
    freshness: 'current',
    accessAuditRef: 'audit:teacher-smoke-1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 0,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [],
    evidenceRefs: [],
    teachingScope: {
      assignments: [{ classRef: 'class:5', coverage: 'class_summary' }],
      fieldPolicy: 'learning_summary_without_private_content',
    },
  }
  const projection: LearningProjection = {
    read: async query => {
      queries.push(query)
      if (query.actor.role === 'parent') return parentProjectionResult
      if (query.actor.role === 'teacher') return teacherProjectionResult
      return studentProjectionResult
    },
  }

  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const rolesByUserId = new Map<number, 'student' | 'parent' | 'teacher'>([
    [8, 'student'],
    [3, 'parent'],
    [21, 'teacher'],
  ])
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { id: number } }) => {
        const role = rolesByUserId.get(where.id)
        return role
          ? {
              id: where.id,
              username: `${role}${where.id}`,
              name: role === 'student' ? '学生八' : role === 'parent' ? '家长三' : '教师二十一',
              status: 1,
              tokenVersion: 1,
              roles: [{ role: { name: role, permissions: [] } }],
            }
          : null
      },
    },
  }

  @Module({
    imports: [CommonModule, PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [
      StudentLearningProjectionController,
      ParentLearningProjectionController,
      TeacherLearningProjectionController,
    ],
    providers: [
      JwtStrategy,
      { provide: 'PRISMA', useValue: prisma },
      { provide: LEARNING_PROJECTION, useValue: projection },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
    ],
  })
  class LearningProjectionHttpSmokeModule {}

  const app = await NestFactory.create(LearningProjectionHttpSmokeModule, {
    logger: false,
  })
  app.setGlobalPrefix('api')

  try {
    await app.listen(0, '127.0.0.1')
    const address = app.getHttpServer().address() as AddressInfo
    const url = `http://127.0.0.1:${address.port}/api/student/learning-insight`

    const unauthenticated = await fetch(url)
    assert.equal(unauthenticated.status, 401)
    assert.equal(queries.length, 0)

    const token = new JwtService({ secret: jwtSecret }).sign({
      sub: 8,
      username: 'student8',
      tver: 1,
    })
    await assertProjectionHttpResponse({
      url,
      token,
      requestId: 'request-http-smoke-1',
      correlationId: 'cycle-http-smoke-1',
      expected: studentProjectionResult,
    })
    assert.deepEqual(queries, [{
      view: 'learner_insight',
      actor: { actorId: 'student:8', role: 'student' },
      learnerRef: 'student:8',
      context: {
        requestId: 'request-http-smoke-1',
        correlationId: 'cycle-http-smoke-1',
        occurredAt: queries[0].context.occurredAt,
      },
    }])

    const parentToken = new JwtService({ secret: jwtSecret }).sign({
      sub: 3,
      username: 'parent3',
      tver: 1,
    })
    await assertProjectionHttpResponse({
      url: `http://127.0.0.1:${address.port}/api/parent/children/8/learning-insight`,
      token: parentToken,
      requestId: 'request-parent-http-smoke-1',
      correlationId: 'cycle-parent-http-smoke-1',
      expected: parentProjectionResult,
    })
    assert.deepEqual(queries[1], {
      view: 'learner_insight',
      actor: { actorId: 'parent:3', role: 'parent' },
      learnerRef: 'student:8',
      context: {
        requestId: 'request-parent-http-smoke-1',
        correlationId: 'cycle-parent-http-smoke-1',
        occurredAt: queries[1].context.occurredAt,
      },
    })

    const teacherToken = new JwtService({ secret: jwtSecret }).sign({
      sub: 21,
      username: 'teacher21',
      tver: 1,
    })
    await assertProjectionHttpResponse({
      url: `http://127.0.0.1:${address.port}/api/teacher/students/8/learning-insight`,
      token: teacherToken,
      requestId: 'request-teacher-http-smoke-1',
      correlationId: 'cycle-teacher-http-smoke-1',
      expected: teacherProjectionResult,
    })
    assert.deepEqual(queries[2], {
      view: 'learner_insight',
      actor: { actorId: 'teacher:21', role: 'teacher' },
      learnerRef: 'student:8',
      context: {
        requestId: 'request-teacher-http-smoke-1',
        correlationId: 'cycle-teacher-http-smoke-1',
        occurredAt: queries[2].context.occurredAt,
      },
    })
  } finally {
    await app.close()
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})
