import * as assert from 'node:assert/strict'
import { test } from 'node:test'

const { parseArguments } = require('../scripts/import-verified-textbook.cjs') as { parseArguments: (values: string[]) => Record<string, unknown> }

test('production textbook importer accepts a positive target document ID', () => {
  assert.deepEqual(parseArguments(['--knowledge-base-id', '56', '--source', 'book.pdf', '--manifest', 'manifest.json', '--target-document-id', '392']), {
    knowledgeBaseId: 56, source: 'book.pdf', manifest: 'manifest.json', targetDocumentId: 392,
  })
})

test('production textbook importer rejects an invalid target document ID', () => {
  for (const targetDocumentId of ['0', '-1', '1.2', 'invalid']) {
    assert.throws(() => parseArguments(['--knowledge-base-id=56', '--source=book.pdf', '--manifest=manifest.json', `--target-document-id=${targetDocumentId}`]), /target-document-id/)
  }
})
