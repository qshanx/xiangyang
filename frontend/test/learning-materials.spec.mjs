import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decodeLearningSourceCitations, projectLearningSourceReference } from '../src/modules/learning-materials.ts'

const hash = 'a'.repeat(64)
const v1 = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
const v2 = readFileSync(new URL('../src/views/student/AiTeacherV2.vue', import.meta.url), 'utf8')

test('来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数', () => {
  assert.deepEqual(projectLearningSourceReference({ documentRef: 'document:46', chunkRef: 'chunk:8', documentVersionRef: 'document-version:46:2', revisionRef: `sha256:${hash}` }), {
    documentRef: 'document:46', chunkRef: 'chunk:8', documentVersionRef: 'document-version:46:2', revisionRef: `sha256:${hash}`,
  })
  assert.deepEqual(projectLearningSourceReference({ documentId: 46, chunkId: 8, fileHash: hash }), {
    documentRef: 'document:46', chunkRef: 'chunk:8', revisionRef: `sha256:${hash}`,
  })
  assert.deepEqual(projectLearningSourceReference({ documentId: 46, chunkId: 0, fileHash: hash }), {
    documentRef: 'document:46', revisionRef: `sha256:${hash}`,
  })
  assert.deepEqual(projectLearningSourceReference({ documentId: 46, chunkId: 8, documentVersionId: 19, fileHash: hash }), {
    documentRef: 'document:46', chunkRef: 'chunk:8', documentVersionId: 19, revisionRef: `sha256:${hash}`,
  })
  assert.deepEqual(projectLearningSourceReference({ documentId: 46, chunkId: 8, documentVersionId: 19, documentVersionRef: 'document-version:46:2', fileHash: hash }), {
    documentRef: 'document:46', chunkRef: 'chunk:8', documentVersionId: 19, documentVersionRef: 'document-version:46:2', revisionRef: `sha256:${hash}`,
  })
  for (const invalid of [
    { documentId: 0, fileHash: hash },
    { documentId: 46, chunkId: -1, fileHash: hash },
    { documentId: 46, fileHash: hash.toUpperCase() },
    { documentRef: 'document:046', revisionRef: `sha256:${hash}` },
    { documentRef: 'document:46', revisionRef: `sha256:${hash}`, chunkRef: 'chunk:0' },
  ]) assert.equal(projectLearningSourceReference(invalid), null)
  assert.deepEqual(projectLearningSourceReference({ documentRef: 'document:46', revisionRef: `sha256:${hash}`, documentId: 0, fileHash: hash }), {
    documentRef: 'document:46', revisionRef: `sha256:${hash}`,
  })
})

test('来源显示卡片只保留完整、去重的安全快照', () => {
  assert.deepEqual(decodeLearningSourceCitations([
    { citationLabel: 'S1', documentId: 46, chunkId: 8, documentVersionId: 19, documentVersionRef: 'document-version:46:2', fileHash: hash, documentName: '教材.pdf', fileType: 'pdf', snippet: '原文' },
    { citationLabel: 'S1', documentId: 47, chunkId: 9, fileHash: hash, documentName: '重复', fileType: 'pdf', snippet: '原文' },
    { citationLabel: 'S2', documentRef: 'document:47', revisionRef: `sha256:${hash}`, documentName: '教材二.pdf', fileType: 'pdf', snippet: '' },
    { citationLabel: 'S3', documentId: 0, fileHash: hash, documentName: '无效', fileType: 'pdf', snippet: '原文' },
  ]), [
    { citationLabel: 'S1', documentRef: 'document:46', chunkRef: 'chunk:8', documentVersionId: 19, documentVersionRef: 'document-version:46:2', revisionRef: `sha256:${hash}`, documentName: '教材.pdf', fileType: 'pdf', snippet: '原文' },
    { citationLabel: 'S2', documentRef: 'document:47', revisionRef: `sha256:${hash}`, documentName: '教材二.pdf', fileType: 'pdf', snippet: '' },
  ])
})

test('V1/V2 source cards only consume shared decoded citations before canonical reads', () => {
  for (const source of [v1, v2]) {
    assert.match(source, /decodeLearningSourceCitations/)
    assert.doesNotMatch(source, /`document:\$\{source\.documentId\}`/)
    assert.doesNotMatch(source, /`sha256:\$\{source\.fileHash\}`/)
  }
  assert.doesNotMatch(v2, /source\.documentId/)
  assert.doesNotMatch(v2, /source\.chunkId/)
  assert.doesNotMatch(v2, /source\.fileHash/)
})
