import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { ref, watch } from 'vue'

function page() {
  const text = readFileSync(new URL('../src/views/admin/KnowledgeBase.vue', import.meta.url), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const ast = ts.createSourceFile('page.ts', text, ts.ScriptTarget.Latest, true)
  const nodes = ast.statements.filter(n =>
    (ts.isFunctionDeclaration(n) && ['refreshProcessing', 'stopProcessingPoll'].includes(n.name?.text)) ||
    (ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ['processingPollTimer','processingRun','processingController','processingDisposed'].includes(d.name.getText(ast)))) ||
    (ts.isExpressionStatement(n) && ts.isCallExpression(n.expression) && (n.expression.expression.getText(ast) === 'onBeforeUnmount' || (n.expression.expression.getText(ast) === 'watch' && n.getText(ast).includes('stopProcessingPoll')))))
  const view = ref('detail'), detail = ref({ id: 1, documents: [{ id: 10 }] }), processingByDocument = ref({})
  const requests = [], timers = new Map(), hooks = [], stops = []
  let id = 0
  const bindings = { view, detail, processingByDocument, AbortController, closeOutlinePreview() {}, detailDisposed: false, closeDetail() {},
    request: { get: (url, options) => new Promise(resolve => requests.push({ resolve, options })) },
    setTimeout: fn => { timers.set(++id, fn); return id }, clearTimeout: id => timers.delete(id),
    watch: (...args) => stops.push(watch(...args)), onBeforeUnmount: fn => hooks.push(fn) }
  const js = ts.transpileModule(nodes.map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const refresh = new Function(...Object.keys(bindings), `${js}; return refreshProcessing`)(...Object.values(bindings))
  return { view, detail, processingByDocument, requests, timers, refresh, unmount() { hooks.forEach(fn => fn()); stops.forEach(fn => fn()) } }
}
for (const leave of ['unmount', 'list', 'switch']) {
  test(`processing poll ignores late responses after ${leave}`, async () => {
    const p = page(), pending = p.refresh()
    if (leave === 'unmount') p.unmount()
    else if (leave === 'list') p.view.value = 'list'
    else p.detail.value = { id: 2, documents: [{ id: 20 }] }
    assert.equal(p.requests[0].options.signal.aborted, true)
    p.requests[0].resolve({ data: { status: 'processing' } }); await pending
    assert.equal(p.timers.size, 0)
    assert.deepEqual(p.processingByDocument.value, {})
    p.unmount()
  })
}
test('current processing schedules one poll; a completed refresh clears it', async () => {
  const p = page(), first = p.refresh()
  p.requests[0].resolve({ data: { status: 'processing' } }); await first
  assert.equal(p.timers.size, 1)
  const next = p.refresh()
  assert.equal(p.timers.size, 0)
  p.requests[1].resolve({ data: { status: 'completed' } }); await next
  assert.equal(p.timers.size, 0)
  assert.equal(p.processingByDocument.value[10].status, 'completed')
  p.unmount()
})
test('new refresh wins when an aborted old transport still resolves', async () => {
  const p = page(), first = p.refresh(), second = p.refresh()
  p.requests[1].resolve({ data: { status: 'completed' } }); await second
  p.requests[0].resolve({ data: { status: 'processing' } }); await first
  assert.equal(p.processingByDocument.value[10].status, 'completed')
  assert.equal(p.timers.size, 0)
  p.unmount()
  await p.refresh()
  assert.equal(p.requests.length, 2)
})
