import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Exercise the page's actual handlers with state/IO boundaries replaced, not a duplicate implementation.
const page = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
const script = page.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
const ast = ts.createSourceFile('coach.ts', script, ts.ScriptTarget.Latest, true)
function handler(name, bindings, source = ast) {
  const declaration = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name)
  assert.ok(declaration, `${name} must remain a real page handler`)
  const js = ts.transpileModule(declaration.getText(source), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(bindings), `${js}; return ${name}`)(...Object.values(bindings))
}

test('editing preserves Shift+Enter and IME composition, only plain Enter sends', () => {
  const calls = []
  const onKey = handler('handleEditKeydown', { confirmEdit: index => calls.push(index), cancelEdit: () => calls.push('cancel') })
  const event = (key, extras = {}) => ({ key, preventDefault() { calls.push('prevent') }, ...extras })
  onKey(event('Enter', { shiftKey: true }), 2)
  onKey(event('Enter', { isComposing: true }), 2)
  assert.deepEqual(calls, [])
  onKey(event('Enter'), 2)
  assert.deepEqual(calls, ['prevent', 2])
  onKey(event('Escape'), 2)
  assert.deepEqual(calls.slice(-2), ['prevent', 'cancel'])
})

test('edited re-question preserves history and forwards original attachments without using composer draft', async () => {
  const attachment = { fileName: 'test.txt', url: '/uploads/test.txt', type: 'txt' }
  const messages = { value: [{ role: 'user', content: '原问题', attachments: [attachment] }, { role: 'assistant', content: '原回答' }] }
  const original = JSON.stringify(messages.value)
  const editingMessageId = { value: 0 }, editContent = { value: ' 修改后的问题 ' }
  let sent
  await handler('confirmEdit', {
    messages, editingMessageId, editContent,
    isLoading: { value: false }, isCreatingSession: { value: false }, sessionHistoryState: { value: 'ready' },
    contextMutationPending: () => false, sendMessage: async payload => { sent = payload },
  })(0)
  assert.equal(JSON.stringify(messages.value), original)
  assert.deepEqual(sent, { content: '修改后的问题', attachments: [attachment] })
  assert.equal(editingMessageId.value, null)
})

test('selecting the current loaded conversation closes the narrow-screen history panel', async () => {
  const mobileHistoryOpen = { value: true }
  await handler('switchSession', {
    isCreatingSession: { value: false }, contextMutationPending: () => false,
    currentSessionId: { value: 7 }, sessionHistoryState: { value: 'ready' }, mobileHistoryOpen,
  })(7)
  assert.equal(mobileHistoryOpen.value, false)
})

test('draft protection covers unsaved edits, failed photos and composer-owned drafts', () => {
  let dirty = false
  const state = { userInput: { value: '' }, pendingAttachments: { value: [] }, isUploading: { value: false }, photoTransfers: { value: [] },
    editingMessageId: { value: 0 }, editContent: { value: '原问题' }, messages: { value: [{ content: '原问题' }] }, composer: { hasUnsent: () => dirty } }
  const check = handler('hasUnsentDraft', state)
  assert.equal(check(), false)
  state.editContent.value = '修改'; assert.equal(check(), true)
  state.editingMessageId.value = null
  state.photoTransfers.value.push({ failed: true })
  assert.equal(check(), true, '上传失败的图片仍可重试，离开时需要提醒')
  state.photoTransfers.value = []
  assert.equal(check(), false, '移除图片后不再有待发内容')
  dirty = true; assert.equal(check(), true)
})

test('refresh warning only prevents unloading when unsent content exists', () => {
  let dirty = false, prevented = false
  const event = { preventDefault() { prevented = true } }
  const guard = handler('protectDraftBeforeUnload', { hasUnsentDraft: () => dirty })
  guard(event); assert.equal(prevented, false)
  dirty = true; guard(event); assert.equal(prevented, true); assert.equal(event.returnValue, '')
})

test('leaving stays on cancel and only proceeds after explicit confirmation', async () => {
  for (const accepted of [false, true]) {
    const guard = handler('confirmDraftLeave', {
      hasUnsentDraft: () => true, draftLeaveConfirmationPending: false,
      ElMessageBox: { confirm: async () => { if (!accepted) throw new Error('cancel') } },
    })
    assert.equal(await guard(), accepted)
  }
})

test('coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft', async () => {
  const layout = readFileSync(new URL('../src/layout/StudentLayout.vue', import.meta.url), 'utf8')
  const source = ts.createSourceFile('layout.ts', layout.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1], ts.ScriptTarget.Latest, true)
  const calls = []
  const route = { path: '/student/ai-teacher', query: { session: '841' } }
  const go = handler('goTo', {
    isAiTeacherRoute: { value: true }, isPhotoCaptureRoute: { value: false }, route,
    router: { push: async path => { calls.push(path); route.query = {} } }, navigateTo: () => calls.push('reset'),
  }, source)
  const event = { button: 0, preventDefault() {} }
  await go(event, '/student/dashboard')
  assert.deepEqual(calls, ['/student/dashboard'])
  route.query = { session: '841' }
  await go(event, '/student/ai-teacher')
  assert.deepEqual(calls, ['/student/dashboard', '/student/ai-teacher', 'reset'])
})
