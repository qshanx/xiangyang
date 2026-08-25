import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaGuardianLearningOverviewSource } from '../src/learning-core/projection/adapters/prisma/prisma-guardian-learning-overview-source'

test('Prisma guardian overview source returns only normalized dashboard inputs', async () => {
  const source = new PrismaGuardianLearningOverviewSource({
    user: {
      findUnique: async () => ({
        id: 8,
        name: '小明',
        studentProfile: { grade: { name: '八年级' } },
      }),
    },
    studyTasksDaily: {
      findMany: async () => [{
        id: 77,
        title: '复测：代入消元法',
        description: null,
        status: 'pending',
        taskDate: new Date('2026-08-25T00:00:00.000Z'),
      }],
    },
    learningEvidenceRecord: {
      findMany: async () => [{
        behaviorType: 'practice_submitted',
        knowledgePointRefs: ['knowledge-point:12'],
        result: { score: 67, correct: false },
      }],
    },
    knowledgePoint: {
      findMany: async () => [{
        id: 12,
        name: '代入消元法',
        chapter: { title: '二元一次方程组' },
      }],
    },
  })

  assert.deepEqual(await source.read({
    learnerRef: 'student:8',
    taskDateFrom: '2026-08-25T00:00:00.000Z',
    taskDateUntil: '2026-09-02T00:00:00.000Z',
    evidenceSince: '2026-07-26T00:00:00.000Z',
  }), {
    learnerRef: 'student:8',
    child: { displayName: '小明', gradeName: '八年级' },
    tasks: [{
      taskRef: 'daily-task:77',
      title: '复测：代入消元法',
      description: null,
      status: 'pending',
      scheduledFor: '2026-08-25T00:00:00.000Z',
    }],
    facts: [{
      behaviorType: 'practice_submitted',
      knowledgePointRefs: ['knowledge-point:12'],
      result: { score: 67, correct: false },
    }],
  })
  assert.deepEqual(await source.findKnowledgePoints({ knowledgePointRefs: ['knowledge-point:12'] }), [{
    knowledgePointRef: 'knowledge-point:12',
    displayName: '代入消元法',
    chapterTitle: '二元一次方程组',
  }])
})
