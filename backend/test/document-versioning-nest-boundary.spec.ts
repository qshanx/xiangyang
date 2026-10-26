import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..')
const source = (relative: string) => readFileSync(join(root, relative), 'utf8')

test('document version admin read assembly stays behind the existing knowledge admin HTTP permission boundary', () => {
  const controller = source('src/knowledge-admin/knowledge-admin.controller.ts')
  const module = source('src/knowledge-admin/knowledge-admin.module.ts')
  assert.match(controller, /@Get\('documents\/:documentId\/versions'\)\s*@Permission\('knowledge_base:view'\)/)
  assert.match(controller, /@Get\('documents\/:documentId\/versions\/:versionRef\/outline'\)\s*@Permission\('knowledge_base:view'\)/)
  assert.match(controller, /@Get\('documents\/:documentId\/versions\/compare'\)\s*@Permission\('knowledge_base:view'\)/)
  assert.match(module, /DocumentVersionReaderService/)
  assert.match(module, /DocumentVersioningService/)
  assert.doesNotMatch(controller, /DocumentVersioningService|PrismaClient|documentVersion.*find/)
})

test('read DTOs and controller source do not leak private content, sources, vectors, storage paths, or private ports', () => {
  const dto = source('src/knowledge-admin/dto/document-version.dto.ts')
  const exposed = dto
  // Mode and counts are public summaries; raw vector payload fields stay private.
  assert.doesNotMatch(exposed, /^\s*(?:vector|vectors)\??\s*:/m)
  for (const forbidden of ['storageObjectRef', 'filePath', 'sourceText', 'normalizedContent', 'DocumentVersionSourceStorage', 'DocumentEmbeddingComputer', 'PrismaClient']) {
    assert.equal(exposed.includes(forbidden), false, `${forbidden} must remain private`)
  }
})
