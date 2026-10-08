import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function page() {
  const source = readFileSync(new URL('../src/views/admin/KnowledgeBase.vue', import.meta.url), 'utf8')
  const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const ast = ts.createSourceFile('page.ts', script, ts.ScriptTarget.Latest, true)
  const names = ['openDetail','closeDetail','refreshSourceBundles','onReviewableSourceSelected','onReviewableManifestSelected','importReviewableTextbook']
  const nodes = ast.statements.filter(n => (ts.isFunctionDeclaration(n) && names.includes(n.name?.text)) ||
    (ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ['detailRun','detailController','detailDisposed','reviewableSelectionRun'].includes(d.name.getText(ast)))) ||
    (ts.isExpressionStatement(n) && ts.isCallExpression(n.expression) && n.expression.expression.getText(ast) === 'onBeforeUnmount'))
  const state = Object.fromEntries(['loading','detail','sourceBundles','view','selectedOutlineDocId','selectedPromptId','reviewableSourceFile','reviewableManifestFile','reviewableImporting'].map(k => [k,{ value: k === 'view' ? 'list' : k === 'reviewableImporting' ? false : null }]))
  const requests = [], posts = [], errors = [], successes = [], hooks = []
  class FormDataStub {
    values = new Map()
    append(key, value) { this.values.set(key, value) }
    get(key) { return this.values.get(key) }
  }
  const bindings = { ...state, AbortController, request: { get: (url, options) => new Promise((resolve,reject) => requests.push({url,options,resolve,reject})) },
    ElMessage: { error: e => errors.push(e), success: s => successes.push(s) }, preferredOutlineDocument: docs => docs[0], refreshProcessing: async () => {},
    closeOutlinePreview() {}, processingDisposed: false, stopProcessingPoll() {}, processingPollTimer: undefined, clearTimeout, onBeforeUnmount: fn => hooks.push(fn),
    reviewableSourceInput: { value: { value: '' } }, reviewableManifestInput: { value: { value: '' } }, FormData: FormDataStub }
  bindings.request.post = (url, body) => new Promise((resolve, reject) => posts.push({ url, body, resolve, reject }))
  const js = ts.transpileModule(nodes.map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const handlers = new Function(...Object.keys(bindings), `${js}; return {openDetail,closeDetail,refreshSourceBundles,onReviewableSourceSelected,onReviewableManifestSelected,importReviewableTextbook}`)(...Object.values(bindings))
  return { ...handlers, state, requests, posts, errors, successes, unmount: () => hooks.forEach(fn=>fn()) }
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

function selectReviewableFiles(p, sourceName, manifestName) {
  p.onReviewableSourceSelected({ target: { files: [{ name: sourceName }] } })
  p.onReviewableManifestSelected({ target: { files: [{ name: manifestName }] } })
}

test('late reviewable import preserves replacement files and does not refresh the current detail', async () => {
  const p = page()
  p.state.detail.value = { id: 9 }
  p.state.view.value = 'detail'
  selectReviewableFiles(p, 'old.pdf', 'old.json')
  const importing = p.importReviewableTextbook()
  assert.equal(p.posts[0].url, '/knowledge-admin/9/documents/verified-import')
  assert.equal(p.posts[0].body.get('source').name, 'old.pdf')
  assert.equal(p.posts[0].body.get('manifest').name, 'old.json')
  selectReviewableFiles(p, 'new.pdf', 'new.json')
  p.posts[0].resolve({ versionRef: 'old-version' })
  await importing
  assert.equal(p.state.reviewableSourceFile.value.name, 'new.pdf')
  assert.equal(p.state.reviewableManifestFile.value.name, 'new.json')
  assert.equal(p.state.reviewableImporting.value, false)
  assert.deepEqual(p.errors, [])
  assert.deepEqual(p.successes, [])
  assert.equal(p.requests.length, 0)
})

test('current reviewable import clears its submitted files and refreshes its fixed detail target', async () => {
  const p = page()
  p.state.detail.value = { id: 9 }
  p.state.view.value = 'detail'
  selectReviewableFiles(p, 'source.pdf', 'manifest.json')
  const importing = p.importReviewableTextbook()
  p.posts[0].resolve({ versionRef: 'ready-version' })
  await tick()
  assert.equal(p.state.reviewableSourceFile.value, null)
  assert.equal(p.state.reviewableManifestFile.value, null)
  assert.deepEqual(p.successes, ['教材正文已导入：ready-version'])
  assert.equal(p.requests[0].url, '/knowledge-admin/9')
  await finish(p, 0, 9)
  await importing
  assert.equal(p.state.detail.value.id, 9)
  assert.deepEqual(p.errors, [])
})

test('late reviewable import after leaving detail neither clears files nor reports a false failure', async () => {
  const p = page()
  p.state.detail.value = { id: 9 }
  p.state.view.value = 'detail'
  selectReviewableFiles(p, 'source.pdf', 'manifest.json')
  const importing = p.importReviewableTextbook()
  p.closeDetail()
  p.posts[0].resolve({ versionRef: 'ready-version' })
  await importing
  assert.equal(p.state.view.value, 'list')
  assert.equal(p.state.detail.value, null)
  assert.equal(p.state.reviewableSourceFile.value.name, 'source.pdf')
  assert.equal(p.state.reviewableManifestFile.value.name, 'manifest.json')
  assert.equal(p.state.reviewableImporting.value, false)
  assert.deepEqual(p.errors, [])
  assert.deepEqual(p.successes, [])
})
