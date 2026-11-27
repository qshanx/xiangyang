import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Execute the actual page handlers and unmount hook; network/URL/browser effects are controlled.
function page(kind) {
  const admin = kind === 'admin'
  const file = admin ? 'admin/KnowledgeBase.vue' : 'student/AiTeacherV2.vue'
  const script = readFileSync(new URL(`../src/views/${file}`, import.meta.url), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const ast = ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true)
  const names = admin ? ['openOutlinePage', 'closeOutlinePreview'] : ['openSource', 'closeSourcePreview', 'releaseSourceBlob']
  const nodes = ast.statements.filter(n => (ts.isFunctionDeclaration(n) && names.includes(n.name?.text)) || (ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ['readerRun', 'readerController', 'sourcePreviewRun', 'sourcePreviewController'].includes(d.name.getText(ast)))) || (ts.isExpressionStatement(n) && ts.isCallExpression(n.expression) && n.expression.expression.getText(ast) === 'onBeforeUnmount'))
  const state = Object.fromEntries((admin ? ['openingOutlinePage','readerLoading','readerBlobUrl','readerDocumentId','readerVersionRef','readerPage'] : ['sourceFileUrl','selectedSource','sourcePreviewContent','sourcePreviewError','openingSourceKey','sourcePreviewLoading']).map(k => [k, { value: '' }]))
  const requests = [], created = [], revoked = [], errors = [], hooks = []
  const pending = (path, options) => new Promise((resolve, reject) => requests.push({ path, options, resolve, reject }))
  const bindings = { ...state, request: { get: pending }, learningMaterialsHttpAdapter: { preview: pending, file: pending }, URL: { createObjectURL: blob => { created.push(blob); return `blob:${blob}` }, revokeObjectURL: url => revoked.push(url) }, ElMessage: { error: message => errors.push(message) }, console: { warn() {} }, sourceKey: source => source.documentRef, onBeforeUnmount: hook => hooks.push(hook), detailDisposed: false, closeDetail() {}, processingPollTimer: undefined, processingDisposed: false, stopProcessingPoll() {}, clearTimeout, AbortController }
  const js = ts.transpileModule(nodes.map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const handlers = new Function(...Object.keys(bindings), `${js}; return {open: ${admin ? 'openOutlinePage' : 'openSource'}, close: ${admin ? "typeof closeOutlinePreview === 'function' ? closeOutlinePreview : () => {}" : 'closeSourcePreview'}}`)(...Object.values(bindings))
  return { state, requests, created, revoked, errors, ...handlers, unmount: () => hooks.forEach(fn => fn()) }
}
const source = id => ({ documentRef: id, chunkRef: 'chunk', revisionRef: 'r1', fileType: 'pdf', snippet: id })

for (const kind of ['admin', 'student']) {
  const start = (p, id) => kind === 'admin' ? p.open({ id }, id === 'A' ? 1 : 2) : p.open(source(id))
  const settle = (p, start, id) => { if (kind === 'admin') p.requests[start].resolve(id); else { p.requests[start].resolve({ content: id }); p.requests[start + 1].resolve(id) } }
  test(`${kind}: newer preview wins even if cancelled transport resolves late`, async () => {
    const p = page(kind), a = start(p, 'A'), b = start(p, 'B')
    assert.equal(p.requests.length, kind === 'admin' ? 2 : 4)
    settle(p, kind === 'admin' ? 1 : 2, 'B'); await b
    settle(p, 0, 'A'); await a
    assert.deepEqual(p.created, ['B'])
    assert.equal((p.state.readerBlobUrl || p.state.sourceFileUrl).value, 'blob:B')
  })
  test(`${kind}: unmount invalidates pending success without creating URLs`, async () => {
    const p = page(kind), a = start(p, 'A')
    p.unmount(); settle(p, 0, 'A'); await a
    assert.deepEqual(p.created, [])
  })
  test(`${kind}: old failure cannot clear current loading or show an error`, async () => {
    const p = page(kind), a = start(p, 'A'), b = start(p, 'B')
    p.requests[0].reject(new Error('old failure')); await a
    assert.deepEqual(p.errors, [])
    assert.equal((p.state.readerLoading || p.state.sourcePreviewLoading).value, true)
    settle(p, kind === 'admin' ? 1 : 2, 'B'); await b
  })
  test(`${kind}: closing releases loaded URL and invalidates pending work`, async () => {
    const p = page(kind), a = start(p, 'A'); settle(p, 0, 'A'); await a
    p.close()
    assert.deepEqual(p.revoked, ['blob:A'])
    const offset = p.requests.length, b = start(p, 'B'); p.close(); settle(p, offset, 'B'); await b
    assert.deepEqual(p.created, ['A'])
  })
}


test('admin: page changes in a loaded document reuse its URL and release it once', async () => {
  const p = page('admin'), load = p.open({ id: 'A' }, 1)
  p.requests[0].resolve('A'); await load
  await p.open({ id: 'A' }, 7)
  assert.equal(p.requests.length, 1)
  assert.equal(p.state.readerPage.value, 7)
  assert.equal(p.state.readerBlobUrl.value, 'blob:A')
  p.close(); p.unmount()
  assert.deepEqual(p.revoked, ['blob:A'])
})

test('admin: versioned page switches fetch only the selected physical page and keep the version', async () => {
  const p = page('admin')
  const document = { id: 523, versionRef: 'document-version:523:1' }
  const first = p.open(document, 12)
  const next = p.open(document, 16)
  assert.deepEqual(p.requests.map(request => request.path), [
    '/knowledge-admin/documents/523/pages/12', '/knowledge-admin/documents/523/pages/16',
  ])
  assert.ok(p.requests.every(request => request.options.params.versionRef === document.versionRef))
  assert.equal(p.requests[0].options.signal.aborted, true)
  assert.equal(p.requests[1].options.signal.aborted, false)
  const page16 = { type: 'image/png', toString: () => 'page16' }
  p.requests[1].resolve(page16)
  await next
  p.requests[0].resolve({ type: 'image/png' })
  await first
  assert.equal(p.state.readerPage.value, 16)
  assert.equal(p.state.readerBlobUrl.value, 'blob:page16')
  assert.deepEqual(p.created, [page16])
})
