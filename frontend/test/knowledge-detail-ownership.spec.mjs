import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function page() {
  const source = readFileSync(new URL('../src/views/admin/KnowledgeBase.vue', import.meta.url), 'utf8')
  const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const ast = ts.createSourceFile('page.ts', script, ts.ScriptTarget.Latest, true)
  const names = ['openDetail','closeDetail','refreshSourceBundles']
  const nodes = ast.statements.filter(n => (ts.isFunctionDeclaration(n) && names.includes(n.name?.text)) ||
    (ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ['detailRun','detailController','detailDisposed'].includes(d.name.getText(ast)))) ||
    (ts.isExpressionStatement(n) && ts.isCallExpression(n.expression) && n.expression.expression.getText(ast) === 'onBeforeUnmount'))
  const state = Object.fromEntries(['loading','detail','sourceBundles','view','selectedOutlineDocId','selectedPromptId'].map(k => [k,{ value: k === 'view' ? 'list' : null }]))
  const requests = [], errors = [], hooks = []
  const bindings = { ...state, AbortController, request: { get: (url, options) => new Promise((resolve,reject) => requests.push({url,options,resolve,reject})) },
    ElMessage: { error: e => errors.push(e) }, preferredOutlineDocument: docs => docs[0], refreshProcessing: async () => {},
    closeOutlinePreview() {}, processingDisposed: false, stopProcessingPoll() {}, processingPollTimer: undefined, clearTimeout, onBeforeUnmount: fn => hooks.push(fn) }
  const js = ts.transpileModule(nodes.map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const handlers = new Function(...Object.keys(bindings), `${js}; return {openDetail,closeDetail,refreshSourceBundles}`)(...Object.values(bindings))
  return { ...handlers, state, requests, errors, unmount: () => hooks.forEach(fn=>fn()) }
}
const tick = () => new Promise(resolve => setImmediate(resolve))
async function finish(p, index, id) {
  p.requests[index].resolve({id,documents:[],instructions:[]}); await tick()
  p.requests.findLast(r => r.url === `/knowledge-admin/${id}/source-bundles`).resolve([])
}
test('latest detail wins when cancelled old request resolves last', async () => {
  const p=page(), a=p.openDetail(1), b=p.openDetail(2)
  assert.equal(p.requests[0].options.signal.aborted,true)
  await finish(p,1,2); await b
  p.requests[0].resolve({id:1}); await a
  assert.equal(p.state.detail.value.id,2)
  assert.equal(p.requests.length,3)
})
test('old failure does not clear current detail or current loading', async () => {
  const p=page(), a=p.openDetail(1), b=p.openDetail(2)
  p.requests[0].reject(new Error('old')); await a
  assert.equal(p.state.loading.value,true); assert.deepEqual(p.errors,[])
  await finish(p,1,2); await b
  assert.equal(p.state.detail.value.id,2)
})
for (const leave of ['closeDetail','unmount']) test(`${leave} invalidates pending detail`, async () => {
  const p=page(), a=p.openDetail(1); p[leave]()
  p.requests[0].resolve({id:1}); await a
  assert.equal(p.state.view.value,'list'); assert.equal(p.state.detail.value,null)
  assert.equal(p.state.loading.value,false); assert.equal(p.requests.length,1)
})
for (const fail of [false,true]) test(`old bundle ${fail ? 'failure' : 'success'} cannot replace new bundles`, async () => {
  const p=page(), a=p.openDetail(1)
  p.requests[0].resolve({id:1,documents:[]}); await tick()
  const old=p.requests[1], b=p.openDetail(2)
  p.requests[2].resolve({id:2,documents:[]}); await tick()
  p.requests[3].resolve(['new']); await b
  if(fail) old.reject(new Error('old')); else old.resolve(['old'])
  await a
  assert.deepEqual(p.state.sourceBundles.value,['new'])
  assert.equal(p.state.detail.value.id,2)
})
test('current failure still returns to list with an error', async () => {
  const p=page(), a=p.openDetail(1); p.requests[0].reject(new Error('current')); await a
  assert.equal(p.state.view.value,'list'); assert.equal(p.state.loading.value,false)
  assert.equal(p.errors.length,1)
})

test('Grade 9 reviewable import requires both source and manifest and uses the narrow review mode', () => {
  const source = readFileSync(new URL('../src/views/admin/KnowledgeBase.vue', import.meta.url), 'utf8')
  for (const expected of [
    'isGrade9ReviewableTextbook',
    'reviewableSourceFile',
    'reviewableManifestFile',
    "formData.append('reviewMode', 'teacher_reviewable')",
    'documents/verified-import',
    '教材、教师复核页和 AI 教练可读取该版本',
  ]) assert.ok(source.includes(expected), `missing ${expected}`)
})
