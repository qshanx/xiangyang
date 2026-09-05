import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { verifiedTextbookReadySourceRefs } from '../src/courses-admin/verified-textbook-course-bootstrap.service'

const readySource = {
  isActive: 1,
  grade: { name: '七年级' },
  subject: { name: '英语' },
  documents: [{ currentReadyVersion: { versionRef: 'document-version:12:3', status: 'ready', outlines: [{ id: 1 }] } }],
}

test('verified textbook course bootstrap accepts only an active textbook knowledge base with ready outlines', () => {
  assert.deepEqual(verifiedTextbookReadySourceRefs(readySource), ['document-version:12:3'])
  assert.throws(() => verifiedTextbookReadySourceRefs({ ...readySource, isActive: 0 }), /VERIFIED_TEXTBOOK_COURSE_KNOWLEDGE_BASE_INACTIVE/)
  assert.throws(() => verifiedTextbookReadySourceRefs({ ...readySource, documents: [{ currentReadyVersion: { versionRef: 'document-version:12:3', status: 'ready', outlines: [] } }] }), /VERIFIED_TEXTBOOK_COURSE_SOURCE_SET_INVALID/)
})
