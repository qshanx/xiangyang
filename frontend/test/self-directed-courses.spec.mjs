import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeSelfDirectedCourses } from '../src/modules/self-directed-courses.ts'

test('自主学习入口只接受授权课程的安全展示字段', () => {
  assert.deepEqual(decodeSelfDirectedCourses([{
    id: 8,
    projectId: 4,
    name: '初中数学基础',
    subject: '数学',
    grade: '初一',
    totalLessons: 12,
    completedLessons: 3,
    progress: 25,
    lastStudy: null,
    receivedAt: '2026-08-29T00:00:00.000Z',
  }]), [{
    id: 8,
    name: '初中数学基础',
    subject: '数学',
    grade: '初一',
    totalLessons: 12,
    completedLessons: 3,
    progress: 25,
  }])
})
