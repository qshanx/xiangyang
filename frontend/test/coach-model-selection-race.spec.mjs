import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

// Exercise the component's real async functions with controlled response ordering.
const source = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
const ast = ts.createSourceFile('coach.ts', source, ts.ScriptTarget.Latest, true)
const functions = ast.statements.filter(n => ts.isFunctionDeclaration(n) && ['selectModel', 'loadSessions'].includes(n.name.text)).map(n => n.getText(ast)).join('\n')
const code = ts.transpileModule(functions, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const ref = value => ({ value })
function fixture(put = async () => {}) {
  const pending = []
  const state = {
    modelSelectionVersion: 0, sessionsLoadRun: 0,
    modelSwitchPending: ref(false), availableModels: ref([{ id: 17 }, { id: 18 }]),
    selectedModelId: ref(17), currentSessionId: ref(1), showModelPanel: ref(true), modelSelectorRef: ref(null),
    request: { put }, ElMessage: { success() {}, error() {}, warning() {} }, coachModelLabel: s => s, nextTick: async () => {},
    getChatSessions: () => new Promise(resolve => pending.push(resolve)), sessions: ref([{ id: 1, selectedModel: { id: 17 } }]),
    learningProjects: ref([]), route: { query: {} }, isNewSessionDraft: ref(false), connectionError: ref(false),
  }
  vm.createContext(state); vm.runInContext(code, state)
  return { state, pending }
}
const old = () => ({ data: [{ id: 1, selectedModel: { id: 17 } }] })

test('refresh started before model switch cannot overwrite selection or cached session', async () => {
  const { state, pending } = fixture()
  const refresh = state.loadSessions()
  await state.selectModel(18)
  pending[0](old()); await refresh
  assert.equal(state.selectedModelId.value, 18)
  assert.equal(state.sessions.value[0].selectedModel.id, 18)
})

test('refresh started during model write remains stale after the write completes', async () => {
  let finishWrite
  const { state, pending } = fixture(() => new Promise(resolve => { finishWrite = resolve }))
  const change = state.selectModel(18)
  const refresh = state.loadSessions()
  finishWrite(); await change
  pending[0](old()); await refresh
  assert.equal(state.selectedModelId.value, 18)
})

test('model write failure preserves previous selection and releases switch control', async () => {
  const { state } = fixture(async () => { throw new Error('connection failed') })
  await state.selectModel(18)
  assert.equal(state.selectedModelId.value, 17)
  assert.equal(state.sessions.value[0].selectedModel.id, 17)
  assert.equal(state.modelSwitchPending.value, false)
})

test('older list response cannot overwrite a newer completed refresh', async () => {
  const { state, pending } = fixture()
  const older = state.loadSessions(), newer = state.loadSessions()
  pending[1]({ data: [{ id: 1, selectedModel: { id: 18 } }] }); await newer
  pending[0](old()); await older
  assert.equal(state.selectedModelId.value, 18)
})
