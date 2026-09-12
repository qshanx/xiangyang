import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('failed navigation synchronizes pending before enabling another action', async () => {
  const source = await readFile(new URL('../src/views/student/WrongQuestionCoach.vue', import.meta.url), 'utf8')
  const post = source.slice(source.indexOf('async function post('), source.indexOf('async function dialogueControl('))
    .replace('path: string, body: any, label: string', 'path, body, label').replace('catch (e: any)', 'catch (e)')
  const busy = { value: false }, error = { value: '' }, conflict = { value: false }
  let synced = false
  const request = {
    post: async () => { throw { response: { status: 503, data: { message: 'invalid payload' } } } },
    get: async () => { assert.equal(busy.value, true); return { dialoguePending: { action: 'navigate', requestId: 'original' } } },
  }
  const run = new Function('request', 'busy', 'error', 'conflict', 'apply', `
    const disposed=false, base='/coaching', busyLabel={value:''};
    const captureSessionEpoch=()=>1, isSessionEpochCurrent=()=>true;
    const loadPracticeHistory=async()=>{}, scrollConversation=async()=>{};
    ${post}; return post('/action', {action:'navigate'}, 'loading');`)
  assert.equal(await run(request, busy, error, conflict, response => {
    assert.equal(response.dialoguePending.requestId, 'original'); synced = true
  }), false)
  assert.equal(synced, true)
  assert.equal(busy.value, false)
})
