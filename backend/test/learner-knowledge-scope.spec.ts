import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { StudentController } from '../src/student/student.controller'

test('学生只能通过 ContentCatalog 公共边界读取已授权教材的知识点', async () => {
  const accessCalls: unknown[] = []
  const courseQueries: unknown[] = []
  const catalog = new PrismaContentCatalog({
    knowledgeBase: {
      findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }),
    },
    course: {
      findMany: async (query: unknown) => {
        courseQueries.push(query)
        return [{
          id: 7,
          name: '七年级上册数学',
          chapters: [{
            id: 11,
            title: '有理数',
            knowledgePoints: [{ id: 19, name: '有理数的分类' }],
          }],
        }]
      },
    },
  } as any, {
    canAccess: async (request: unknown) => { accessCalls.push(request); return true },
  })

  assert.deepEqual(await catalog.listLearnerKnowledgeScopes({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
  }), [{
    courseRef: 'course:7',
    courseTitle: '七年级上册数学',
    lessonRef: 'lesson:11',
    lessonTitle: '有理数',
    knowledgePointRef: 'knowledge-point:19',
    displayName: '有理数的分类',
  }])
  assert.deepEqual(accessCalls, [{ actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:46' }])
  assert.equal(courseQueries.length, 1)
})

test('知识点 HTTP 适配器不直接读取 Prisma', async () => {
  const calls: unknown[] = []
  const scopes = [{
    courseRef: 'course:7', courseTitle: '七年级上册数学', lessonRef: 'lesson:11', lessonTitle: '有理数', knowledgePointRef: 'knowledge-point:19', displayName: '有理数的分类',
  }]
  const controller = new (StudentController as any)(
    {}, {}, {}, {}, {}, {},
    { listLearnerKnowledgeScopes: async (query: unknown) => { calls.push(query); return scopes } },
  ) as StudentController

  assert.deepEqual(await controller.getKnowledgeBaseLearningScope(46, { user: { id: 8 } }), scopes)
  assert.deepEqual(calls, [{ requesterRef: 'student:8', contentRef: 'knowledge-base:46' }])
})
