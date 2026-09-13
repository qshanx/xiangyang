import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('pausing sends unsent draft and resuming restores it', async () => {
  const source = await readFile(new URL('../src/views/student/WrongQuestionCoach.vue', import.meta.url), 'utf8')
  const control = source.slice(source.indexOf('async function dialogueControl('), source.indexOf('async function continueDialogue(')).replace('action: string', 'action')
  const input = { value: 'AB=DF，我准备证明两个三角形全等。' }
  const original = input.value, snapshot = { value: { version: 1, dialoguePractice: { status: 'active' } } }
  const post = async (_path, body) => {
    if (body.action === 'dialogue_pause') { assert.equal(body.message, original); snapshot.value.dialoguePractice.draftAnswer = body.message }
    return true
  }
  const run = new Function('input', 'snapshot', 'post', `const busy={value:false}; let requestId='', requestText=''; const load=async()=>{}; ${control}; return dialogueControl;`)(input, snapshot, post)
  await run('dialogue_pause')
  await run('dialogue_resume')
  assert.equal(input.value, original)
})

test('practice follow-up uses action endpoint and retains its draft and request identity on failure', async () => {
  const source = await readFile(new URL('../src/views/student/WrongQuestionCoach.vue', import.meta.url), 'utf8')
  const send = source.slice(source.indexOf('async function send()'), source.indexOf('function handleComposerKeydown('))
    .replaceAll('import.meta.env.VITE_API_BASE_URL', "'/api'").replaceAll('catch (e: any)', 'catch (e)')
  const input = { value: '继续练习，请换一个角度检验这个知识点。' }
  const calls = []
  const post = async (path, body) => { calls.push({ path, body }); return calls.length > 1 }
  const run = new Function('input', 'post', `
    const snapshot={value:{version:7,dialoguePractice:{status:'active'}}};
    const pendingImage={value:null}, busy={value:false}, error={value:''}, conflict={value:false}, streamedReply={value:''}, busyLabel={value:''};
    const captureSessionEpoch=()=>1, isSessionEpochCurrent=()=>true, disposed=false;
    const localStorage={getItem:()=>''}, sessionStorage=localStorage;
    const fetch=async()=>{throw new Error('practice was sent to chat-only stream')};
    const load=async()=>{}, scrollConversation=async()=>{};
    let requestId='', requestText='', activeStream=null;
    ${send}
    return async()=>{await send(); return {requestId,requestText,error:error.value}};
  `)(input, post)
  const first = await run()
  assert.equal(calls.length, 1, 'practice must not use the chat-only stream endpoint')
  assert.equal(calls[0].path, '/action')
  assert.equal(calls[0].body.action, 'dialogue_chat')
  assert.equal(input.value, calls[0].body.message)
  assert.ok(first.requestId)
  await run()
  assert.equal(calls[1].body.requestId, calls[0].body.requestId)
  assert.equal(input.value, '')
})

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
