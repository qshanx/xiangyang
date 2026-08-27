import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  isLocalPaperAssessmentOcrEnabled,
  LocalPaperAssessmentOcr,
} from '../src/learning-core/adapters/ocr/local-paper-assessment-ocr'
import { PrivatePaperAssessmentUpload } from '../src/learning-core/adapters/upload/private-paper-assessment-upload'

test('local paper OCR sends one private upload only to the approved localhost endpoint', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'paper-ocr-'))
  await writeFile(join(directory, 'paper.pdf'), Buffer.from('private-paper-bytes'))
  let receivedUrl = ''
  let received = ''
  const fetchImpl = async (url: string | URL | Request, init?: RequestInit) => {
    receivedUrl = String(url)
    assert.equal(init?.redirect, 'error')
    assert.equal(new Headers(init?.headers).get('x-xiangyang-paper-assessment'), '1')
    const file = (init?.body as FormData).get('file')
    assert.ok(file instanceof Blob)
    received = Buffer.from(await file.arrayBuffer()).toString('utf8')
    return new Response(JSON.stringify({
        success: true,
        pages: 2,
        text: '--- 第 1 页 ---\n第一题草稿\n\n--- 第 2 页 ---\n第二题草稿',
      }), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  try {
    const adapter = new LocalPaperAssessmentOcr({
      uploadDirectory: directory,
      timeoutMs: 1_000,
      fetchImpl: fetchImpl as typeof fetch,
    })
    assert.deepEqual(await adapter.recognize({
      storageKey: 'paper.pdf',
      fileName: '数学试卷.pdf',
      mimeType: 'application/pdf',
    }), {
      status: 'completed',
      candidates: [
        { candidateRef: 'ocr-candidate:1', text: '第一题草稿', page: 1 },
        { candidateRef: 'ocr-candidate:2', text: '第二题草稿', page: 2 },
      ],
    })
    assert.equal(receivedUrl, 'http://localhost:3090/ocr')
    assert.equal(received, 'private-paper-bytes')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('local paper OCR is enabled only for the exact approved endpoint', () => {
  assert.equal(isLocalPaperAssessmentOcrEnabled('http://localhost:3090/ocr'), true)
  assert.equal(isLocalPaperAssessmentOcrEnabled('http://127.0.0.1:3090/ocr'), false)
  assert.equal(isLocalPaperAssessmentOcrEnabled('https://example.com/ocr'), false)
  assert.equal(isLocalPaperAssessmentOcrEnabled(undefined), false)
})

test('private paper uploads and OCR reject symlinks escaping the private directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'paper-private-'))
  const outsideDirectory = await mkdtemp(join(tmpdir(), 'paper-outside-'))
  const outsideFile = join(outsideDirectory, 'outside.pdf')
  const bytes = Buffer.from('must-not-leave-private-storage')
  await writeFile(outsideFile, bytes)
  await symlink(outsideFile, join(directory, 'linked.pdf'))
  let fetchCalled = false

  try {
    const upload = new PrivatePaperAssessmentUpload(directory)
    assert.equal(await upload.verify({
      storageKey: 'linked.pdf',
      contentHash: createHash('sha256').update(bytes).digest('hex'),
    }), false)

    const ocr = new LocalPaperAssessmentOcr({
      uploadDirectory: directory,
      fetchImpl: (async () => {
        fetchCalled = true
        throw new Error('must not send')
      }) as typeof fetch,
    })
    assert.deepEqual(await ocr.recognize({
      storageKey: 'linked.pdf',
      fileName: 'linked.pdf',
      mimeType: 'application/pdf',
    }), { status: 'failed' })
    assert.equal(fetchCalled, false)
  } finally {
    await rm(directory, { recursive: true, force: true })
    await rm(outsideDirectory, { recursive: true, force: true })
  }
})
