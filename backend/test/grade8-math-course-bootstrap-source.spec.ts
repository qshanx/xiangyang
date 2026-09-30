import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { grade8MathReadySourceRefs, studentTextbookReadySourceRefs } from '../src/courses-admin/grade8-math-course-bootstrap.service'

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

test('accepts ready textbook sources for Grade 7/8 math and English only', () => {
  assert.deepEqual(studentTextbookReadySourceRefs({
    name: '【教材】八年级上册数学鲁教版（五·四学制）', grade: { name: '八年级' }, subject: { name: '数学' },
    documents: [{ currentReadyVersion: { versionRef: 'document-version:469:1', status: 'ready', outlines: [{ id: 2 }] } }],
  }), ['document-version:469:1'])

  assert.deepEqual(studentTextbookReadySourceRefs({
    grade: { name: '七年级' }, subject: { name: '英语' },
    documents: [{ currentReadyVersion: { versionRef: 'document-version:468:1', status: 'ready', outlines: [{ id: 1 }] } }],
  }), ['document-version:468:1'])

  assert.throws(() => studentTextbookReadySourceRefs({
    grade: { name: '高中' }, subject: { name: '英语' }, documents: [],
  }), /STUDENT_TEXTBOOK_COURSE_KNOWLEDGE_BASE_INVALID/)

})
