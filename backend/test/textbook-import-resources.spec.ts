import * as assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  assertSafeApiBase,
  discoverCanonicalResources,
  isTargetVectorAuditReady,
  selectIndexableResources,
} from '../scripts/import-textbook-resources'

test('云端导入默认拒绝明文 HTTP，本机回环地址仍可用', () => {
  assert.doesNotThrow(() => assertSafeApiBase('http://127.0.0.1:3001/api', false))
  assert.doesNotThrow(() => assertSafeApiBase('https://school.example.com/api', false))
  assert.throws(() => assertSafeApiBase('http://school.example.com/api', false), /HTTPS/)
  assert.doesNotThrow(() => assertSafeApiBase('http://school.example.com/api', true))
})

test('导入审计必须确认当前模型和维度的向量已经就绪', () => {
  assert.equal(isTargetVectorAuditReady({
    eligibleChunks: 430,
    compatibleEmbeddings: 430,
    targetEmbeddingModel: 'bge-m3',
    targetEmbeddingDimension: 1024,
    targetEmbeddingReady: true,
  }), true)
  assert.equal(isTargetVectorAuditReady({
    eligibleChunks: 430,
    compatibleEmbeddings: 0,
    targetEmbeddingModel: 'bge-m3',
    targetEmbeddingDimension: 1024,
    targetEmbeddingReady: false,
  }), false)
  assert.equal(isTargetVectorAuditReady({ chunks: 430, embeddings: 430 }), false)
})

test('教材资源清单保留正式教材与唯一资料，并优先选择知识总结副本', async () => {
  const root = await mkdtemp(join(tmpdir(), 'xiangyang-textbooks-'))
  const summaryDir = join(root, '数学七年级下册', '知识总结')
  const practiceDir = join(root, '数学七年级下册', '专项练习')
  const examDir = join(root, '数学七年级下册', '单元测试')
  await Promise.all([
    mkdir(summaryDir, { recursive: true }),
    mkdir(practiceDir, { recursive: true }),
    mkdir(examDir, { recursive: true }),
  ])

  await Promise.all([
    writeFile(join(root, '数学七年级下册', '【教材】数学七年级下册.pdf'), 'formal-textbook'),
    writeFile(join(summaryDir, '第七章知识清单.docx'), 'same-summary-content'),
    writeFile(join(practiceDir, '第七章知识清单.docx'), 'same-summary-content'),
    writeFile(join(examDir, '第七章基础卷（解析版）.docx'), 'unique-exam-content'),
    writeFile(join(root, '数学七年级下册', '七年级下册数学知识库.txt'), 'derived-text'),
    writeFile(join(root, '数学七年级下册', '资料包.zip'), 'archive'),
  ])

  const resources = await discoverCanonicalResources(root)

  assert.deepEqual(
    resources.map(resource => [resource.category, resource.relativePath]),
    [
      ['教材', '数学七年级下册/【教材】数学七年级下册.pdf'],
      ['知识总结', '数学七年级下册/知识总结/第七章知识清单.docx'],
      ['单元测试', '数学七年级下册/单元测试/第七章基础卷（解析版）.docx'],
    ],
  )
})

test('向量索引只选择正式教材、解析版知识总结和解析版单元测试', async () => {
  const root = await mkdtemp(join(tmpdir(), 'xiangyang-indexable-'))
  const summaryDir = join(root, '数学七年级下册', '知识总结')
  const examDir = join(root, '数学七年级下册', '单元测试')
  await Promise.all([
    mkdir(summaryDir, { recursive: true }),
    mkdir(examDir, { recursive: true }),
  ])
  await Promise.all([
    writeFile(join(root, '数学七年级下册', '【教材】数学七年级下册.pdf'), 'formal-textbook'),
    writeFile(join(summaryDir, '第七章知识清单（原卷版）.docx'), 'summary-original'),
    writeFile(join(summaryDir, '第七章知识清单（解析版）.docx'), 'summary-answer'),
    writeFile(join(examDir, '第七章基础卷（答案版）.docx'), 'exam-answer'),
    writeFile(join(examDir, '第七章基础卷（解析版）.docx'), 'exam-explanation'),
  ])

  const resources = selectIndexableResources(await discoverCanonicalResources(root))

  assert.deepEqual(
    resources.map(resource => resource.fileName),
    [
      '【教材】数学七年级下册.pdf',
      '第七章知识清单（解析版）.docx',
      '第七章基础卷（解析版）.docx',
    ],
  )
})
