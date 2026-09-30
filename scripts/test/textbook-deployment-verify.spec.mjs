import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { validateConfig, verify } from '../textbook-deployment-verify.mjs'

const sha = value => createHash('sha256').update(value).digest('hex')
const suite = { cases: Array.from({ length: 5 }, (_, index) => ({ id: `case-${index}`, knowledgeBaseId: 56, documentId: 392, expected: { answerMustContain: ['教材事实'], source: { documentId: 392, ...(index === 4 ? { mustBeEmpty: true } : { required: true }) } } })) }
const base = { baseUrl: 'https://example.test', knowledgeBaseId: 56, documentId: 392, courseId: 58,
  expectedPointCount: 18, sourcePath: '/missing.pdf', sourceSha256: sha('pdf'), manifestPath: '/missing.json',
  manifestSha256: sha('manifest'), backupPath: '/missing.dump', expectedVersionRef: 'document-version:392:1',
  codeSha: 'a'.repeat(40), deploymentRunUrl: 'https://github.com/qshanx/xiangyang/actions/runs/1' }

test('没有足量真实问答或用例引用其他教材时拒绝验收', () => {
  assert.throws(() => validateConfig(base, { cases: suite.cases.slice(0, 4) }), /至少需要 5/)
  assert.throws(() => validateConfig(base, { cases: [...suite.cases.slice(0, 4), { ...suite.cases[4], documentId: 391 }] }), /不一致/)
  assert.throws(() => validateConfig(base, { cases: Array.from({ length: 5 }, (_, index) => ({ ...suite.cases[0], id: `weak-${index}` })) }), /事实题和 1 个无依据拒答题/)
})

test('服务器原件哈希不一致时停止在文件阶段，不访问生产 API', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'textbook-deploy-'))
  const sourcePath = join(dir, 'book.pdf')
  const manifestPath = join(dir, 'manifest.json')
  const backupPath = join(dir, 'database.dump')
  const manifest = JSON.stringify({ source: { sha256: sha('pdf') } })
  await Promise.all([writeFile(sourcePath, 'wrong pdf'), writeFile(manifestPath, manifest), writeFile(backupPath, 'backup')])
  const config = { ...base, sourcePath, manifestPath, backupPath, manifestSha256: sha(manifest) }
  const result = await verify(config, suite, { adminToken: 'admin', studentToken: 'student', fetchImpl: () => { throw new Error('不能访问网络') } })
  assert.equal(result.status, 'FAIL')
  assert.match(result.checks.serverFiles.reason, /SHA-256 不匹配/)
  assert.equal(result.checks.health, undefined)
})
