import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseVerifiedTextbookImportArguments } from '../src/knowledge-admin/verified-textbook-import.cli'

test('compiled textbook importer accepts a positive target document ID', () => {
  assert.deepEqual(parseVerifiedTextbookImportArguments(['--knowledge-base-id', '56', '--source', 'book.pdf', '--manifest', 'manifest.json', '--target-document-id', '392']), {
    knowledgeBaseId: 56, source: 'book.pdf', manifest: 'manifest.json', targetDocumentId: 392,
  })
})

test('compiled textbook importer rejects an invalid target document ID', () => {
  for (const targetDocumentId of ['0', '-1', '1.2', 'invalid']) {
    assert.throws(() => parseVerifiedTextbookImportArguments(['--knowledge-base-id=56', '--source=book.pdf', '--manifest=manifest.json', `--target-document-id=${targetDocumentId}`]), /target-document-id/)
  }
})

test('compiled importer requires paired structured inputs', () => {
  const base = ['--knowledge-base-id=63', '--source=book.pdf', '--manifest=manifest.json']
  assert.throws(() => parseVerifiedTextbookImportArguments([...base, '--book-package=book.json']), /必须成对/)
  assert.equal(parseVerifiedTextbookImportArguments([...base, '--book-package=book.json', '--question-cards=cards.json']).questionCards, 'cards.json')
})
