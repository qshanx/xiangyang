import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { checkWrongQuestionReview } from './wrong-question-scheduled-review.check.mjs'
import { checkWrongQuestionReflection } from './wrong-question-active-reflection.check.mjs'

const root = fileURLToPath(new URL('../..', import.meta.url))
const candidateDist = join(root, 'frontend/dist')
const backend = join(root, 'backend')
const evidence = process.env.CORE_CI_ARTIFACTS
const mode = process.argv[2]
assert.ok(['regression', 'smoke', 'scheduled-review', 'active-reflection'].includes(mode) && process.argv.length === 3, 'choose a wrong-question acceptance mode')
assert.ok(evidence, 'artifact directory required')
const regression = mode === 'regression'
const scheduledReview = mode === 'scheduled-review'
const activeReflection = mode === 'active-reflection'
const timetableFixture = scheduledReview || activeReflection
const questionCount = regression ? 10 : timetableFixture ? 3 : 1
const pendingCount = questionCount + Number(regression)
const require = createRequire(join(root, 'frontend/package.json'))
const puppeteer = require('puppeteer-core')
const child = spawn(process.execPath, ['--require', 'ts-node/register/transpile-only', 'test/fixtures/coach-card-wrongbook-server.ts'], {
  cwd: backend,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: {
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    COACH_AGENT_BROWSER_DATABASE_URL: process.env.COACH_AGENT_BROWSER_DATABASE_URL,
    CORE_CI_FRONTEND_DIST: candidateDist,
    CORE_CI_WRONG_QUESTION_REVIEW: timetableFixture ? '1' : '0',
    CORE_CI_WRONG_QUESTION_REFLECTION: activeReflection ? '1' : '0',
    JWT_SECRET: 'synthetic-coach-card-wrongbook-only',
  },
})
let browser
let stderr = '', stdout = ''
child.stderr.setEncoding('utf8').on('data', data => { stderr += data })
child.stdout.setEncoding('utf8').on('data', data => { stdout += data })
await mkdir(evidence, { recursive: true })
const savedText = '已加入错题本。'
try {
  for (let i = 0; i < 190 && !stdout.includes('COACH_CARD_WRONGBOOK_READY'); i++) {
    if (child.exitCode !== null) break
    await delay(70)
  }
  const port = stdout.match(/COACH_CARD_WRONGBOOK_READY (\d+)/)?.[1]
  assert.ok(port, stderr)
  const base = 'http://127.0.0.1:' + port
  const fixture = await (await fetch(base + '/api/acceptance/fixture')).json()
  const unsigned = await fetch(base + '/api/student/wrong-questions')
  assert.equal(unsigned.status, 401)
  const fakeToken = await fetch(base + '/api/student/wrong-questions', { headers: { authorization: 'Bearer synthetic.fake.local' } })
  assert.equal(fakeToken.status, 401)
  browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true })
  const errors = [], submissions = [], httpStatuses = []
  let page
  const wrongBook = base + '/student/wrong-book'
  const coach = `${base}/student/ai-teacher?session=${fixture.gradingSessionId}`
  const login = async (username, redirect) => {
    const context = await browser.createBrowserContext()
    const signedIn = await context.newPage()
    await signedIn.setViewport({ width: 1400, height: 1000 })
    signedIn.setDefaultTimeout(14000)
    signedIn.on('pageerror', error => errors.push(error.message))
    signedIn.on('request', request => {
      if (request.method() === 'POST' && request.url().includes('/messages/stream') && request.postData()?.includes('[AI_COACH_ANSWER]'))
        submissions.push({ path: new URL(request.url()).pathname, headers: request.headers(), body: request.postData() })
    })
    signedIn.on('response', response => {
      const networkUrl = new URL(response.url())
      if (networkUrl.pathname.startsWith('/api/auth/') || networkUrl.pathname.includes('/wrong-questions'))
        httpStatuses.push({ method: response.request().method(), path: networkUrl.pathname, status: response.status() })
    })
    await signedIn.goto(base + '/login?redirect=' + encodeURIComponent(new URL(redirect).pathname + new URL(redirect).search))
    assert.equal(await signedIn.evaluate(() => localStorage.getItem('xy-token')), null)
    await signedIn.locator('#login-account').fill(username)
    await signedIn.locator('#login-password').fill('Local475SyntheticTest!')
    const authReply = signedIn.waitForResponse(response => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST')
    await signedIn.locator('.login-form button[type=submit]').click()
    const response = await authReply
    if (!response.ok()) throw Error('HTTP ' + response.status() + ' ' + await response.text())
    const auth = (await response.json()).data
    assert.equal(auth.activeRole, 'student')
    assert.equal(auth.userInfo.id, username === 'test475-owner' ? fixture.studentId : fixture.otherStudentId)
    await signedIn.waitForFunction(() => localStorage.getItem('xy-token')?.split('.').length === 3)
    return { context, page: signedIn, headers: { authorization: 'Bearer ' + auth.accessToken } }
  }
  const first = await login('test475-owner', coach)
  page = first.page
  let headers = first.headers
  const state = async () => {
    const reply = await fetch(base + '/api/acceptance/state', { headers })
    if (reply.status !== 200) throw Error('HTTP ' + reply.status + ' ' + await reply.text())
    return (await reply.json()).data
  }
  const list = async () => {
    const reply = await fetch(base + '/api/student/wrong-questions', { headers })
    assert.equal(reply.status, 200)
    return (await reply.json()).data
  }
  const wrongTimes = new Map()
  const verifyWrongTime = (snapshot, row) => {
    const answer = snapshot.gradingMessages.find(message => message.id === row.sourceId)
    assert.ok(answer?.role === 'user' && answer.sessionId === fixture.gradingSessionId
      && /AI_COACH_ANSWER/.test(answer.content), `wrong row ${row.id} links to its submitted answer`)
    assert.equal(row.lastOccurredAt, answer.createdAt, 'wrong occurrence time equals the stored answer time')
    assert.equal(row.lastWrongAt, answer.createdAt, 'last wrong time equals the stored answer time')
    const previous = wrongTimes.get(row.id)
    if (previous) assert.ok(answer.createdAt > previous.latestWrongAt, 'a later wrong answer advances time')
    wrongTimes.set(row.id, {
      firstStoredAt: previous?.firstStoredAt ?? row.createdAt,
      firstAnswerMessageId: previous?.firstAnswerMessageId ?? answer.id,
      firstWrongAt: previous?.firstWrongAt ?? answer.createdAt,
      latestWrongAt: answer.createdAt,
    })
  }
  const before = await state()
  assert.deepEqual(before.wrongRows, [])
  assert.deepEqual(before.gradingMessages, [])
  await page.waitForSelector('.chat-input')
  const waitChat = () => page.waitForFunction(() => {
    const input = document.querySelector('.chat-input')
    return input && !input.readOnly && !input.disabled
  })
  const capture = async (name, text) => {
    if (text) await page.evaluate((match) => {
      const row = [...document.querySelectorAll('.message-row.assistant')].filter(node => node.textContent.includes(match)).at(-1)
      row?.scrollIntoView({ block: 'center' })
    }, text)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.screenshot({ path: join(evidence, name + '.png') })
  }
  const selectInCard = async (number, index) => {
    await page.waitForFunction((sample, answerIndex) => {
      const card = [...document.querySelectorAll('.ai-coach-question-card')].find(el => el.textContent.includes('合成样本' + sample + '：'))
      const input = card?.querySelectorAll('input[type=radio]')[answerIndex]
      const label = input?.closest('label')
      if (!label || input.matches(':disabled')) return false
      label.scrollIntoView({ block: 'center' })
      label.click()
      return true
    }, {}, number, index)
    await page.waitForFunction(sample => {
      const card = [...document.querySelectorAll('.ai-coach-question-card')].find(el => el.textContent.includes('合成样本' + sample + '：'))
      const button = card?.querySelector('button.ai-coach-submit')
      if (!button || !card.querySelector('input[type=radio]:checked') || button.disabled) return false
      button.scrollIntoView({ block: 'center' })
      button.click()
      return true
    }, {}, number)
    await page.waitForFunction(() => document.querySelector('.chat-input')?.readOnly || document.querySelector('.chat-input')?.disabled, { timeout: 2000 }).catch(() => {})

  }
  const generate = async number => {
    await waitChat()
    await page.locator('.chat-input').fill(`请生成一道三角形合成单选题，样本${number}，我要在题卡选择答案`)
    await page.keyboard.press('Enter')
    await page.waitForFunction(text => [...document.querySelectorAll('.ai-coach-question-card')].some(card => card.textContent.includes(text)), {}, `合成样本${number}：`)
    await waitChat()
  }
  for (const number of regression ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14] : timetableFixture ? [1, 2, 3] : [1]) {
    await generate(number)
    await selectInCard(number, number === 11 ? 2 : 0)
    await waitChat()
    const graded = await state()
    const message = graded.gradingMessages.at(-1).content
    const expected = number <= 10 ? savedText : number === 11 ? '这次选择正确' : number === 12 ? '本次作答待核对' : '原因待确认'
    assert.ok(message.includes(expected), `sample ${number}: ${message}`)
    if (number === 14) assert.doesNotMatch(message, /已加入错题本/)
    assert.equal(graded.wrongRows.length, Math.min(number, questionCount), `wrong rows after sample ${number}`)
    if (number <= questionCount) verifyWrongTime(graded, graded.wrongRows.at(-1))
    await page.waitForFunction(text => [...document.querySelectorAll('.message-row.assistant')].at(-1)?.textContent?.includes(text), {}, expected)
    if (number === 1 || number >= 10) await capture(`475-candidate-chat-${number}`, expected)
    console.log('Sample', number, 'verified;', graded.wrongRows.length, 'wrong rows')
  }
  const complete = await state()
  await page.goto(wrongBook)
  await page.waitForFunction(count => document.querySelectorAll('.question-row').length === count, {}, questionCount)
  await capture('wrongbook-pending')
  await page.goto(coach)
  await waitChat()
  const listBody = await list()
  assert.equal(listBody.length, questionCount)
  assert.ok(complete.wrongRows.every(row => row.userAnswer === 'A' && row.correctAnswer === 'C' && row.errorOccurrenceCount === 1 && row.isMastered === 0 && row.sourceType === 'private_coach_card'))
  assert.equal(complete.modelRequests.length, regression ? 13 : questionCount)
  let formal
  if (regression) {
    const request = submissions[0]
    const { authorization, 'content-type': contentType, 'idempotency-key': idempotencyKey, 'x-request-id': requestId } = request.headers
    assert.ok(idempotencyKey, 'real browser idempotency header')
    const retried = await fetch(base + request.path, { method: 'POST', body: request.body, headers: {
      authorization, 'content-type': contentType, 'idempotency-key': idempotencyKey, ...(requestId ? { 'x-request-id': requestId } : {}),
    } })
    const replay = await retried.text()
    assert.ok(retried.ok, "same-key replay must succeed")
    assert.match(replay, /已加入错题本/)
    assert.deepEqual((await state()).wrongRows, complete.wrongRows)
    const secondAttempt = await fetch(base + request.path, { method: 'POST', body: request.body, headers: {
      authorization, 'content-type': contentType, 'idempotency-key': 'issue475-new-explicit-attempt',
    } })
    assert.match(await secondAttempt.text(), /已加入错题本/)
    const repeated = await state()
    assert.equal(repeated.wrongRows.length, 10)
    assert.equal(repeated.wrongRows[0].errorOccurrenceCount, 2)
    verifyWrongTime(repeated, repeated.wrongRows[0])
    await generate(13)
    await fetch(base + '/api/acceptance/fail-initial-final', { method: 'POST', headers })
    await selectInCard(13, 0)
    await waitChat()
    const failed = await state()
    assert.equal(failed.wrongRows.length, 10)
    assert.equal(failed.gradingMessages.at(-1).contentType, 'process_failed')
    assert.doesNotMatch(failed.gradingMessages.at(-1).content, /已加入错题本/)
    await capture('475-candidate-write-rollback', '把两个加数按个位对齐')
    const failedRequest = submissions.at(-1)
    const failureRetry = await fetch(base + failedRequest.path, { method: 'POST', body: failedRequest.body, headers: {
      authorization, 'content-type': contentType, 'idempotency-key': failedRequest.headers['idempotency-key'],
    } })
    assert.match(await failureRetry.text(), /已加入错题本/)
    const afterRetry = await state()
    assert.equal(afterRetry.wrongRows.length, 11)
    verifyWrongTime(afterRetry, afterRetry.wrongRows.at(-1))
    assert.equal(afterRetry.gradingMessages.at(-1).id, failed.gradingMessages.at(-1).id)
    assert.equal(afterRetry.gradingMessages.at(-1).contentType, null)
    const questionPath = base + '/api/student/questions/' + repeated.wrongRows[0].questionId
    assert.equal((await fetch(questionPath, { headers })).status, 200)
    const alternate = await login('test475-other', wrongBook)
    assert.equal((await fetch(questionPath, { headers: alternate.headers })).status, 404)
    assert.deepEqual((await (await fetch(base + '/api/student/wrong-questions', { headers: alternate.headers })).json()).data, [])
    await alternate.page.waitForFunction(() => document.body.innerText.includes('还没有收录错题'))
    await alternate.context.close()
    formal = await (await fetch(base + '/api/acceptance/formal-review', { method: 'POST', headers })).json()
    assert.deepEqual(formal.decisions, { approve: 'not_found', reject: 'not_found', retire: 'not_found' })
    assert.deepEqual(formal.persisted, { status: 0, reviewStatus: 'pending_review', reviewVersion: 0 })
    assert.deepEqual(formal.privateBank, { status: 0, courseId: null })
    assert.equal(formal.oldReview, 'rejected')
    assert.equal((await fetch(base + '/api/student/questions/' + formal.oldQuestionId, { headers })).status, 200)
  }
  await page.reload()
  await page.waitForFunction(text => document.body.innerText.includes(text), {}, savedText)
  await capture('475-candidate-chat-reload', savedText)
  await page.goto(wrongBook)
  await page.waitForFunction(count => document.querySelectorAll('.question-row').length === count, {}, pendingCount)
  await capture(regression ? '475-candidate-after-fault-retry-in-wrongbook' : '475-smoke-wrongbook-pending-after-reload')
  await first.context.close()
  const second = await login('test475-owner', wrongBook)
  assert.notEqual(second.headers.authorization, first.headers.authorization, 'independent login new signed token')
  page = second.page
  headers = second.headers
  await page.waitForFunction(count => document.querySelectorAll('.question-row').length === count, {}, pendingCount)
  await capture(`475-auth-relogin-${pendingCount}-pending`)
  const pendingProjection = await list()
  assert.equal(pendingProjection.length, pendingCount)
  const nextTitle = () => page.$eval('.question-detail .question-stem', node => node.textContent.trim())
  const correctThroughBook = async () => {
    await page.locator('.question-list .question-row').click()
    await page.waitForSelector('input[name=correction-answer][value=C]', { visible: true })
    assert.equal(await page.$('.notebook-detail-drawer [data-testid=learn-question]'), null)
    const title = await nextTitle()
    await page.locator('label:has(input[name=correction-answer][value=C])').click()
    const responsePending = page.waitForResponse(response => /\/api\/student\/wrong-questions\/\d+\/review$/.test(response.url()) && response.request().method() === 'POST')
    await page.locator('.review-workspace form button[type=submit]').click()
    const reviewResponse = await responsePending
    if (!reviewResponse.ok()) throw Error('HTTP ' + reviewResponse.status() + ' ' + await reviewResponse.text())
    await page.waitForFunction(() => document.body.innerText.includes('本题已订正') && document.body.innerText.includes('原作答'))
    const response = await page.$eval('.answer-comparison', node => node.textContent)
    assert.match(response, /本次作答C/)
    assert.match(response, /正确答案C/)
    assert.match(response, /原作答A/)
    return title
  }
  const correctedTitles = new Set()
  if (timetableFixture) {
    const response = await fetch(base + '/api/acceptance/clock', {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ iso: activeReflection ? '2026-12-24T16:00:00.000Z' : '2026-12-27T16:00:00.000Z' }),
    })
    assert.equal(response.status, 200)
  }
  for (let index = 0; index < pendingCount; index++) {
    const title = await correctThroughBook()
    assert.ok(!correctedTitles.has(title), title)
    correctedTitles.add(title)
    if (index === 0 || index === pendingCount - 1) await capture(`475-ui-correction-${index + 1}`)
    const progress = await state()
    assert.equal(progress.wrongRows.filter(row => row.correctionStatus === 'resolved').length, index + 1)
    await page.locator('.detail-top .back-button').click()
    await page.waitForFunction(count => document.querySelectorAll('.question-row').length === count, {}, pendingCount - index - 1)
  }
  await second.context.close()
  const third = await login('test475-owner', wrongBook + '?status=resolved')
  assert.notEqual(third.headers.authorization, second.headers.authorization, 'post-correction login yields new token')
  page = third.page
  headers = third.headers
  await page.waitForFunction(count => document.querySelectorAll('.question-row').length === count, {}, pendingCount)
  await capture(`475-ui-${pendingCount}-resolved-after-reload`)
  await page.locator('.question-list button.question-row, .question-list article.question-row .review-row-actions .quiet').click()
  await page.waitForFunction(() => {
    const bounds = document.querySelector('.notebook-detail-drawer [data-testid=learn-question]')?.getBoundingClientRect()
    return bounds && bounds.left > 0 && bounds.right < innerWidth - 10
  })
  assert.equal(await page.$('input[name=correction-answer]'), null)
  assert.equal(await page.$eval('.notebook-detail-drawer [data-testid=learn-question]', node=>node.textContent.trim()), '跟着学习')
  await capture('475-ui-resolved-review-still-opens-drawer')
  const final = await state()
  assert.equal(final.wrongRows.length, pendingCount)
  assert.ok(final.wrongRows.every(row => row.correctionStatus === 'resolved' && row.wrongCount === 0 && row.isMastered === 0))
  assert.equal(final.wrongRows[0].errorOccurrenceCount, regression ? 2 : 1)
  const corpus = await list()
  assert.ok(corpus.every(row => row.resolved && row.canCorrectOriginal === undefined))
  assert.equal(final.wrongReviews.length, pendingCount)
  const perQuestion = pendingProjection.map(row => {
    const saved = final.wrongRows.find(item => item.id === row.id)
    const review = final.wrongReviews.filter(item => item.wrongQuestionId === row.id)
    assert.ok(saved && saved.questionId === row.questionId && saved.userId === fixture.studentId)
    assert.equal(saved.userAnswer, 'A')
    assert.equal(saved.correctAnswer, 'C')
    assert.equal(saved.sourceType, 'private_coach_card')
    assert.match(saved.sourceContextRef, new RegExp('^coach-card:' + fixture.studentId + ':[0-9]+$'))
    const cardMessageId = Number(saved.sourceContextRef.split(':').at(-1))
    const card = final.gradingMessages.find(message => message.id === cardMessageId)
    assert.ok(card?.role === 'assistant' && card.sessionId === fixture.gradingSessionId && card.content.includes(row.title))
    const answer = final.gradingMessages.find(message => message.id === saved.sourceId)
    assert.ok(answer?.role === 'user' && answer.sessionId === fixture.gradingSessionId && answer.sequence > card.sequence)
    assert.match(answer.content, /AI_COACH_ANSWER/)
    assert.ok(saved.errorReasonDetail)
    const times = wrongTimes.get(row.id)
    assert.ok(times)
    assert.equal(row.createdAt, times.firstStoredAt)
    assert.equal(answer.createdAt, times.latestWrongAt)
    assert.equal(row.canCorrectOriginal, true)
    assert.ok(correctedTitles.has(row.title))
    assert.ok(Array.isArray(row.options) && row.options.length === 3)
    assert.equal(review.length, 1)
    assert.equal(review[0].userId, fixture.studentId)
    assert.equal(review[0].reviewResult, 1)
    assert.equal(saved.correctionStatus, 'resolved')
    assert.equal(saved.isMastered, 0)
    const expected = row.title.match(/计算 (\d+) \+ (\d+) 的结果/)
    const values = row.options.map(v => String(v.text ?? v.content ?? v.value ?? v.label))
    if (expected) assert.equal(values[2], String(Number(expected[1]) + Number(expected[2])))
    else assert.equal(values[2], 'AC')
    assert.notEqual(values[0], values[2])
    return { sample: Number(row.title.match(/合成样本(\d+)：/)[1]), title: row.title, sessionId: fixture.gradingSessionId,
      stemOptions: values, wrongQuestionId: row.id, questionId: row.questionId, cardContext: saved.sourceContextRef, cardMessageId, answerMessageId: saved.sourceId,
      learnerAnswer: saved.userAnswer, correctAnswer: saved.correctAnswer, ...times, analysis: saved.errorReasonDetail,
      reLoginRead: true, correctionStatus: saved.correctionStatus, reviewId: review[0].id, reviewResult: review[0].reviewResult,
      knowledgePointStatus: row.knowledgePointStatus, isMastered: saved.isMastered }
  }).sort((a, b) => a.sample - b.sample)
  assert.equal(perQuestion.filter(row => row.sample <= questionCount).length, questionCount)
  assert.equal(new Set(perQuestion.map(row => row.questionId)).size, pendingCount)
  assert.deepEqual(final.loginLogs.map(log => log.userId), [
    fixture.studentId, ...(regression ? [fixture.otherStudentId] : []), fixture.studentId, fixture.studentId,
  ])
  assert.equal(new Set(final.loginLogs.map(log => log.status)).size, 1)
  await writeFile(join(evidence, '475-auth-per-question.json'), JSON.stringify({ perQuestion, authLog: final.loginLogs }, null, 2))
  if (regression) {
    const legacy = await (await fetch(base + '/api/acceptance/seed-legacy-control', { method: 'POST', headers })).json()
    assert.ok(legacy.questionId && legacy.wrongQuestionId)
    await page.goto(wrongBook)
    await page.waitForFunction(() => document.body.innerText.includes('以前收录的普通练习题'))
    const legacyProjection = (await list()).find(row => row.id === legacy.wrongQuestionId)
    assert.equal(legacyProjection.canCorrectOriginal, undefined)
    await page.locator('.question-list .question-row').click()
    await page.waitForFunction(() => {
      const bounds = document.querySelector('.notebook-detail-drawer [data-testid=learn-question]')?.getBoundingClientRect()
      return bounds && bounds.left > 0 && bounds.right < innerWidth - 10
    })
    assert.equal(await page.$('input[name=correction-answer]'), null)
    assert.match(await page.$eval('.notebook-detail-drawer', node => node.textContent), /以前收录的普通练习题/)
    await capture('475-auth-legacy-pending-still-opens-drawer')
  }
  const hash = async (path) => createHash('sha256').update(await readFile(path)).digest('hex')
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const reviewChecks = scheduledReview ? await checkWrongQuestionReview({
    page, base, headers, wrongBook, list, state, capture, correctThroughBook, perQuestion, evidence,
  }) : activeReflection ? await checkWrongQuestionReflection({
    page, base, headers, wrongBook, list, state, capture, perQuestion, evidence, login,
  }) : null
  const result = {
    version: 1,
    issue: activeReflection ? 683 : scheduledReview ? 477 : 475,
    mode,
    sha: git('rev-parse', 'HEAD'),
    tree: git('rev-parse', 'HEAD^{tree}'),
    worktreeDirty: Boolean(git('status', '--porcelain', '--untracked-files=normal')),
    learningRoundSurface: process.env.VITE_AI_LEARNING_ROUND_SURFACE ?? null,
    frontendIndexSha256: await hash(join(candidateDist, 'index.html')),
    backendEntrypointSha256: await hash(join(backend, 'dist/student/student.controller.js')),
    model: 'controlled-loopback',
    planned: questionCount,
    executed: questionCount,
    collected: questionCount,
    restored: questionCount,
    corrected: questionCount,
    failed: 0,
    unexecuted: 0,
    perQuestion,
    authenticatedLogins: final.loginLogs,
    ...(reviewChecks && { reviewChecks }),
    unsigned: unsigned.status,
    forged: fakeToken.status,
    formal,
    regressionBoundaries: regression ? ['correct', 'unclear', 'false-ack', 'replay', 'new-error', 'write-rollback', 'owner', 'legacy'] : [],
    errors,
    httpStatuses,
  }
  assert.deepEqual(errors, [])
  await writeFile(join(evidence, 'result.json'), JSON.stringify(result, null, 2) + '\n')
  console.log(`#${result.issue} ${mode}: ${questionCount}/${questionCount} 收录、重进与订正，失败 0。证据见 ${evidence}/result.json`)
} catch (error) {
  const openPages = (await Promise.all(browser?.browserContexts().map(ctx => ctx.pages()) ?? [])).flat()
  const page = openPages.filter(p => !p.isClosed()).at(-1)
  if (page) {
    console.error('Browser state at failure:', page.url(), (await page.evaluate(() => document.body.innerText)).slice(-2500))
    await page.screenshot({ path: join(evidence, 'failed-last-page.png') })
  }
  throw error
} finally {
  await browser?.close()
  const exited = once(child, 'exit')
  if (child.exitCode === null) { child.kill('SIGTERM'); await exited }
  await writeFile(join(evidence, 'server.log'), stdout + stderr)
}
