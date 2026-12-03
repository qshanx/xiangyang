import assert from 'node:assert/strict'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const reflection = (name) => '[data-testid="wrong-question-reflection-' + name + '"]'
const rowSelector = (id) => reflection('item-' + id)

export async function checkWrongQuestionReflection({
  page, base, headers, wrongBook, list, state, capture, perQuestion, evidence, login,
}) {
  const [dueCorrect, repeatedWrong, previewOnly] = perQuestion.map(item => item.wrongQuestionId)
  const dashboard = base + '/student/dashboard'
  const summaryPath = '/api/student/wrong-questions/summary'
  const reflectionPath = '/api/student/wrong-questions/reflection'
  const checks = []

  async function request(path, { method = 'GET', body, authorization = headers, idempotencyKey } = {}) {
    return fetch(base + path, {
      method,
      headers: { ...authorization, ...(body && { 'content-type': 'application/json' }),
        ...(idempotencyKey && { 'idempotency-key': idempotencyKey }) },
      ...(body && { body: JSON.stringify(body) }),
    })
  }
  async function data(path) {
    const response = await request(path)
    assert.equal(response.status, 200, path + ' ' + response.status)
    return (await response.json()).data
  }
  async function click(selector) {
    await page.waitForSelector(selector, { visible: true })
    await page.$eval(selector, node => node.scrollIntoView({ block: 'center' }))
    await page.waitForFunction(target => {
      const element = document.querySelector(target)
      if (!element) return false
      const box = element.getBoundingClientRect()
      return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
    }, {}, selector)
    await page.locator(selector).click()
  }
  async function waitRange(range) {
    await page.waitForFunction(value => new URL(location.href).searchParams.get('reflection') === value, {}, range)
    await page.waitForSelector(reflection('range-' + range), { visible: true })
  }
  async function switchRange(range) {
    await click(reflection('range-' + range))
    await waitRange(range)
  }
  async function getRange(range) {
    const result = await data(reflectionPath + '?range=' + range)
    assert.equal(result.range, range)
    assert.equal(result.today, '2026-12-28')
    assert.equal(new Set(result.items.map(item => item.id)).size, result.items.length)
    assert.ok(result.items.every(item => !Object.hasOwn(item, 'correctAnswer') && !Object.hasOwn(item, 'analysis')))
    return result
  }
  async function openQuestion(id) {
    await click(rowSelector(id) + ' ' + reflection('practice'))
    await page.waitForSelector(reflection('form'), { visible: true })
    assert.equal(new URL(page.url()).searchParams.get('review'), String(id))
    assert.equal(await page.$('.answer-comparison'), null)
  }
  async function submit(id, answer, status) {
    await click('label:has(input[name=correction-answer][value=' + answer + '])')
    const path = '/api/student/wrong-questions/' + id + '/review'
    const pendingResponse = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST')
    await click(reflection('form') + ' button[type=submit]')
    const response = await pendingResponse
    const body = await response.json()
    assert.equal(response.status(), 201, JSON.stringify(body))
    const receipt = body.data.reflection
    assert.equal(receipt.status, status)
    assert.equal(receipt.submittedAnswer, answer)
    assert.ok(Number.isSafeInteger(receipt.id))
    await page.waitForSelector(reflection('result') + '[data-status="' + status + '"]', { visible: true })
    return { body: body.data, receipt, path, idempotencyKey: response.request().headers()['idempotency-key'],
      payload: JSON.parse(response.request().postData()) }
  }
  async function snap(name) {
    await capture('683-' + name)
    await delay(1200)
  }

  const clock = await request('/api/acceptance/clock', { method: 'POST', body: { iso: '2026-12-27T17:00:00.000Z' } })
  assert.equal(clock.status, 200)
  const seed = await request('/api/acceptance/reflection-fixtures', { method: 'POST' })
  assert.equal(seed.status, 200, 'synthetic time and pending control')
  const { todayId, olderOnlyId } = await seed.json()
  assert.ok(Number.isSafeInteger(todayId))
  assert.ok(Number.isSafeInteger(olderOnlyId))
  const alternate = await login('test475-other', wrongBook)
  try {
    const isolated = await request(reflectionPath + '?range=month', { authorization: alternate.headers })
    assert.equal(isolated.status, 200)
    assert.deepEqual((await isolated.json()).data.items, [])
    const crossed = await request('/api/student/wrong-questions/' + dueCorrect + '/review', {
      method: 'POST', authorization: alternate.headers, idempotencyKey: 'fixture-683-wrong-owner',
      body: { reflection: true, answer: 'C' },
    })
    assert.equal(crossed.status, 404)
  } finally {
    await alternate.context.close()
    await page.bringToFront()
  }
  assert.equal((await request(reflectionPath + '?range=year')).status, 400)
  assert.equal((await data(summaryPath)).reviewDueCount, 3)
  await page.goto(wrongBook)
  await page.waitForSelector(reflection('entry'), { visible: true })
  const recording = await page.screencast({ path: join(evidence, '683-active-reflection.webm'), fps: 12 })
  try {
    await click(reflection('entry'))
    await waitRange('today')
    await page.waitForSelector(rowSelector(todayId), { visible: true })
    const today = await getRange('today')
    assert.deepEqual(today.items.map(item => item.id), [todayId])
    assert.equal(today.recommendedId, todayId)
    await page.waitForSelector(reflection('recommended'), { visible: true })
    await snap('today-new-question')

    await switchRange('week')
    const week = await getRange('week')
    assert.ok(week.items.some(item => item.id === dueCorrect && item.section === 'history'))
    assert.ok(!week.items.some(item => item.id === olderOnlyId))
    await page.waitForSelector(rowSelector(dueCorrect), { visible: true })
    await snap('week-history')

    await switchRange('month')
    await page.waitForSelector(rowSelector(previewOnly), { visible: true })
    const month = await getRange('month')
    assert.equal(month.items.length, 5)
    assert.equal(month.items.find(item => item.id === olderOnlyId).reason, 'unpracticed')
    assert.equal(month.items.find(item => item.id === repeatedWrong).collectedAt.slice(0, 10), '2026-12-07')
    const beforePreview = await state()
    await click(rowSelector(previewOnly) + ' ' + reflection('preview'))
    await page.waitForSelector('.notebook-detail-drawer', { visible: true })
    const shown = await page.$eval('.notebook-detail-drawer', node => node.textContent)
    assert.ok(shown.includes(perQuestion.find(item => item.wrongQuestionId === previewOnly).title))
    await click('.notebook-detail-drawer details[aria-label="答案解析"] > summary')
    assert.ok(await page.$('.notebook-detail-drawer details[aria-label="答案解析"][open]'))
    await snap('read-only-preview')
    await click('.notebook-detail-drawer [aria-label="关闭错题详情"]')
    await page.waitForSelector('.notebook-detail-drawer', { hidden: true })
    await openQuestion(previewOnly)
    await click(reflection('return'))
    await waitRange('month')
    assert.deepEqual((await state()).wrongReviews, beforePreview.wrongReviews)
    assert.equal((await data(summaryPath)).reviewDueCount, 3)
    checks.push('三段时间共用真实历史，浏览资料或打开原题无写入')

    await openQuestion(dueCorrect)
    const correct = await submit(dueCorrect, 'C', 'correct')
    assert.equal(correct.body.isCorrect, true)
    assert.ok(correct.payload.review)
    assert.equal((await data(summaryPath)).reviewDueCount, 2)
    const after = (await list()).find(item => item.id === dueCorrect)
    assert.equal(after.reviewSchedule.completedThrough, 3)
    const replay = await request(correct.path, { method: 'POST', idempotencyKey: correct.idempotencyKey, body: correct.payload })
    assert.equal(replay.status, 201)
    assert.deepEqual((await replay.json()).data.reflection, correct.receipt)
    const stale = await request(correct.path, { method: 'POST', idempotencyKey: 'fixture-683-previous-open-tab',
      body: { answer: 'C', review: correct.payload.review } })
    assert.equal(stale.status, 409)
    assert.equal((await state()).wrongReviews.filter(item => item.wrongQuestionId === dueCorrect).length, 2)
    await snap('correct-result')
    await click(reflection('return'))
    await waitRange('month')
    assert.equal((await getRange('today')).items.find(item => item.id === dueCorrect).section, 'history')
    await page.goto(dashboard)
    await page.waitForSelector('[data-testid="wrong-question-review-home-card"]', { visible: true })
    assert.match(await page.$eval('[data-testid="wrong-question-review-home-card"]', node => node.textContent), /2\s*题/)
    await snap('home-reminder-decreased')
    checks.push('主动复盘答对同题同步首页提醒，重放和已打开的其他入口只完成一次')

    await page.goto(wrongBook + '?reflection=month')
    await waitRange('month')
    await openQuestion(repeatedWrong)
    const wrong = await submit(repeatedWrong, 'A', 'incorrect')
    assert.equal(wrong.body.isCorrect, false)
    assert.equal((await list()).find(item => item.id === repeatedWrong).resolved, false)
    await click(reflection('return'))
    await waitRange('month')
    await switchRange('today')
    await page.waitForSelector(rowSelector(repeatedWrong), { visible: true })
    const repeat = (await getRange('today')).items.find(item => item.id === repeatedWrong)
    assert.equal(repeat.latestReview.status, 'incorrect')
    assert.equal(repeat.section, 'review')
    assert.equal(repeat.reason, 'repeated_wrong')
    await snap('old-question-wrong-today')
    checks.push('20 天前收录的题今天再答错，今天显示一次并保留服务端回执')

    const stateBeforeUnknown = (await state()).wrongRows.find(item => item.id === todayId)
    await openQuestion(todayId)
    const unknown = await submit(todayId, 'B', 'pending')
    assert.equal(unknown.body.isCorrect, null)
    assert.equal(Object.hasOwn(unknown.body, 'correctAnswer'), false)
    assert.equal(await page.$('.answer-comparison'), null)
    assert.deepEqual((await state()).wrongRows.find(item => item.id === todayId), stateBeforeUnknown)
    await snap('pending-result')
    await click(reflection('return'))
    await waitRange('today')
    await page.reload()
    await page.waitForSelector(rowSelector(todayId), { visible: true })
    const recent = (await getRange('today')).items.find(item => item.id === todayId)
    assert.deepEqual(recent.latestReview, unknown.receipt)
    assert.equal((await data(summaryPath)).reviewDueCount, 1)
    await snap('result-after-refresh')
    checks.push('缺正式判分依据保存待确认和作答，刷新后可见且不影响原题及到期')

    const mobile = await page.browserContext().newPage()
    try {
      await mobile.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
      await mobile.goto(wrongBook)
      await mobile.waitForSelector(reflection('entry'), { visible: true })
      await mobile.tap(reflection('entry'))
      await mobile.waitForSelector(rowSelector(repeatedWrong), { visible: true })
      await mobile.screenshot({ path: join(evidence, '683-mobile-today.png') })
      await mobile.tap(reflection('range-week'))
      await mobile.waitForFunction(() => new URL(location.href).searchParams.get('reflection') === 'week')
      await mobile.waitForSelector(rowSelector(dueCorrect), { visible: true })
    } finally {
      await mobile.close()
      await page.bringToFront()
    }
    checks.push('移动端可从错题本进入主动复盘并切换日期范围')
  } finally {
    await recording.stop()
  }
  return checks
}
