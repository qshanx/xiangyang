import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { AxiosError } from 'axios'
import { beginSessionTransition, completeSessionTransition, invalidateSessionEpoch } from '../src/modules/auth-session.ts'

// Load the full production module; only resolve Vite's alias/environment for Node.
async function setup() {
  invalidateSessionEpoch()
  const values = new Map([['xy-token', 'old-token'], ['xy-refresh-token', 'refresh'], ['xy-role', 'student']])
  globalThis.localStorage = { getItem: key => values.get(key) ?? null, removeItem: key => values.delete(key), setItem: (key, value) => values.set(key, value) }
  const redirects = []
  globalThis.window = { location: { pathname: '/student', search: '', hash: '', replace: url => redirects.push(url) } }
  const source = readFileSync(new URL('../src/api/request.ts', import.meta.url), 'utf8')
    .replace("'axios'", JSON.stringify(import.meta.resolve('axios')))
    .replace("'@/modules/auth-session'", JSON.stringify(new URL('../src/modules/auth-session.ts', import.meta.url).href))
    .replace("'@/modules/teaching-class-invitation'", JSON.stringify(new URL('../src/modules/teaching-class-invitation.ts', import.meta.url).href))
    .replace('import.meta.env.VITE_API_BASE_URL', 'undefined')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}#${Math.random()}`)
  let invalidations = 0
  module.setSessionInvalidationHandler(() => { invalidations++ })
  async function pending(url = '/student/profile') {
    let rejectRequest, started
    const ready = new Promise(resolve => { started = resolve })
    const response = module.default.get(url, { adapter: config => new Promise((_, reject) => { rejectRequest = () => reject(new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, { status: 401, data: {}, config })); started() }) })
    await ready
    return async () => { rejectRequest(); await assert.rejects(response, /Unauthorized/) }
  }
  return { values, redirects, pending, invalidations: () => invalidations }
}

for (const scenario of ['completed role switch', 'role switch in progress', 'new login token']) {
  test(`old 401 cannot invalidate ${scenario}`, async () => {
    const context = await setup()
    const fail = await context.pending()
    if (scenario === 'new login token') context.values.set('xy-token', 'new-token')
    else {
      const transition = beginSessionTransition()
      if (scenario === 'completed role switch') completeSessionTransition(transition, () => context.values.set('xy-token', 'new-token'))
    }
    const expected = new Map(context.values)
    await fail()
    assert.deepEqual(context.values, expected)
    assert.equal(context.invalidations(), 0)
    assert.deepEqual(context.redirects, [])
  })
}

test('current authenticated 401 clears credentials and notifies once', async () => {
  const context = await setup()
  await (await context.pending())()
  assert.equal(context.values.size, 0)
  assert.equal(context.invalidations(), 1)
  assert.deepEqual(context.redirects, ['/login?redirect=%2Fstudent'])
})

test('current role-switch request 401 still invalidates the session', async () => {
  const context = await setup()
  beginSessionTransition()
  await (await context.pending('/auth/active-role'))()
  assert.equal(context.values.size, 0)
  assert.equal(context.invalidations(), 1)
})

test('login rejection stays with the form', async () => {
  const context = await setup()
  await (await context.pending('/auth/login'))()
  assert.equal(context.values.get('xy-token'), 'old-token')
  assert.equal(context.invalidations(), 0)
  assert.deepEqual(context.redirects, [])
})
