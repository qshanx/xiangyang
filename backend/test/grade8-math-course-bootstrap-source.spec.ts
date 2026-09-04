import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { grade8MathReadySourceRefs } from '../src/courses-admin/grade8-math-course-bootstrap.service'

test('only accepts a Grade 8 math textbook knowledge base with ready, structured document versions', () => {
  assert.deepEqual(grade8MathReadySourceRefs({
    grade: { name: '八年级' }, subject: { name: '数学' },
    documents: [
      { currentReadyVersion: { versionRef: 'document-version:467:1', status: 'ready', outlines: [{ id: 1 }] } },
      { currentReadyVersion: null },
    ],
  }), ['document-version:467:1'])

  assert.throws(() => grade8MathReadySourceRefs({
    grade: { name: '七年级' }, subject: { name: '数学' }, documents: [],
  }), /GRADE8_MATH_COURSE_KNOWLEDGE_BASE_INVALID/)

  assert.throws(() => grade8MathReadySourceRefs({
    grade: { name: '八年级' }, subject: { name: '数学' },
    documents: [{ currentReadyVersion: { versionRef: 'document-version:467:1', status: 'ready', outlines: [] } }],
  }), /GRADE8_MATH_COURSE_SOURCE_SET_INVALID/)
})
