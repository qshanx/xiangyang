import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createLearningMaterialsHttpAdapter, decodeLearningSourceCitations, projectLearningSourceReference } from '../src/modules/learning-materials.ts'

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


function sourceUrlAdapter(fileUrl) {
  return createLearningMaterialsHttpAdapter({
    list: async () => null, outline: async () => null, availability: async () => null,
    preview: async () => null, file: async () => new Blob(['legacy']),
    ...(fileUrl ? { fileUrl } : {}),
  })
}

test('短期来源URL复用同一canonical文档、哈希、历史版本与取消信号', async () => {
  const calls = [], abort = new AbortController()
  const adapter = sourceUrlAdapter(async (...args) => { calls.push(args); return { url: '/api/student/source-files/46?ticket=synthetic', expiresInSeconds: 300 } })
  assert.equal(await adapter.fileUrl('document:46', `sha256:${hash}`, abort.signal, 19), '/api/student/source-files/46?ticket=synthetic')
  assert.deepEqual(calls, [['document:46', `sha256:${hash}`, abort.signal, 19]])
  assert.equal(await adapter.fileUrl('document:46', `sha256:${hash}`), '/api/student/source-files/46?ticket=synthetic')
  assert.deepEqual(calls[1], ['document:46', `sha256:${hash}`, undefined, undefined])
  const legacy = sourceUrlAdapter()
  assert.equal(legacy.fileUrl, undefined)
  assert.equal(await (await legacy.file('document:46', `sha256:${hash}`)).text(), 'legacy')
})

test('短期来源URL不接受非法引用或历史版本，且校验在I/O之前', async () => {
  let calls = 0
  const adapter = sourceUrlAdapter(async () => { ++calls; return {} })
  for (const args of [
    ['document:046', `sha256:${hash}`], ['document:46', 'sha256:bad'],
    ['document:46', `sha256:${hash}`, undefined, 0],
    ['document:46', `sha256:${hash}`, undefined, NaN],
    ['document:46', `sha256:${hash}`, undefined, 1.5],
  ]) await assert.rejects(adapter.fileUrl(...args), /learning_materials_invalid_source_ref/)
  assert.equal(calls, 0)
})

test('短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段', async () => {
  const urls = [
    'https://evil.example/api/student/source-files/46?ticket=x',
    '//evil.example/api/student/source-files/46?ticket=x',
    '/api/student/source-files/47?ticket=x', '/api/student/source-files/046?ticket=x',
    '/api/student/source-files/46?ticket=', '/api/student/source-files/46?ticket=%20',
    '/api/student/source-files/46?token=x', '/api/student/source-files/46?ticket=x&ticket=y',
    '/api/student/source-files/46?ticket=x&other=y', '/api/student/source-files/46?ticket=x#page=3',
  ]
  for (const url of urls) {
    const adapter = sourceUrlAdapter(async () => ({ url, expiresInSeconds: 300 }))
    await assert.rejects(adapter.fileUrl('document:46', `sha256:${hash}`), /learning_materials_invalid_response/, url)
  }
  for (const expiresInSeconds of [0, -1, NaN, Infinity, '300', undefined]) {
    const adapter = sourceUrlAdapter(async () => ({ url: '/api/student/source-files/46?ticket=synthetic', expiresInSeconds }))
    await assert.rejects(adapter.fileUrl('document:46', `sha256:${hash}`), /learning_materials_invalid_response/)
  }
})
