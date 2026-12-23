import assert from 'node:assert/strict'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const testId = (name) => '[data-testid="wrong-question-review-' + name + '"]'

export async function checkWrongQuestionReview({
  page, base, headers, wrongBook, list, state, capture, correctThroughBook, perQuestion, evidence,
}) {
  const [early, normal, missed] = perQuestion
  const dashboard = base + '/student/dashboard'
  const resolvedBook = wrongBook + '?status=resolved'
  const checks = []
  const setClock = async (iso) => {
    const response = await fetch(base + '/api/acceptance/clock', {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ iso }),
    })
    assert.equal(response.status, 200)
    assert.equal((await response.json()).iso, iso)
  }
  const summary = async () => {
    const response = await fetch(base + '/api/student/wrong-questions/summary', { headers })
    assert.equal(response.status, 200)
    return (await response.json()).data
  }
  const rowFor = async (sample) => {
    const row = (await list()).find((item) => item.id === sample.wrongQuestionId)
    assert.ok(row)
    return row
  }
  const scheduleFor = async (sample) => {
    const schedule = (await rowFor(sample)).reviewSchedule
    assert.ok(schedule, 'review schedule for ' + sample.title)
    return schedule
  }
  const openFromBook = async (sample) => {
    await page.goto(resolvedBook)
    await page.waitForFunction(title => [...document.querySelectorAll('.question-row')].some(row => row.textContent.includes(title)), {}, sample.title)
    const clicked = await page.evaluate((title, selector) => {
      const row = [...document.querySelectorAll('.question-row')].find(item => item.textContent.includes(title))
      const button = row?.querySelector(selector)
      if (!button) return false
      button.scrollIntoView({ block: 'center' })
      button.click()
      return true
    }, sample.title, testId('start'))
    assert.ok(clicked, 'resolved row has independent review for ' + sample.title)
  }
  const expectForm = async (sample) => {
    await page.waitForSelector(testId('form'), { visible: true })
    assert.equal(new URL(page.url()).searchParams.get('review'), String(sample.wrongQuestionId))
    assert.match(await page.$eval('.question-detail .question-stem', node => node.textContent), new RegExp('合成样本' + sample.sample + '：'))
    assert.equal(await page.$('.answer-comparison'), null)
    assert.equal(await page.$('.notebook-detail-drawer [data-testid="learn-question"]'), null)
  }
  const submit = async (sample, answer) => {
    await expectForm(sample)
    await page.locator('label:has(input[name=correction-answer][value=' + answer + '])').click()
    const pathname = '/api/student/wrong-questions/' + sample.wrongQuestionId + '/review'
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === pathname && response.request().method() === 'POST')
    await page.locator(testId('form') + ' button[type=submit]').click()
    const response = await pending
    assert.ok(response.ok(), 'review HTTP ' + response.status() + ' ' + await response.text())
    await page.waitForSelector('.answer-comparison', { visible: true })
    const attempt = await state()
    assert.equal(attempt.wrongReviews.filter(review => review.wrongQuestionId === sample.wrongQuestionId).at(-1).reviewResult, Number(answer === 'C'))
  }
  const pauseForRecording = async (name) => {
    await capture('477-' + name)
    await delay(1000)
  }
  const clickReviewAction = async (name) => {
    const selector = testId(name)
    await page.$eval(selector, node => node.scrollIntoView({ block: 'center' }))
    await page.waitForFunction(target => {
      const element = document.querySelector(target)
      if (!element) return false
      const box = element.getBoundingClientRect()
      return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
    }, {}, selector)
    await page.locator(selector).click()
  }

  for (const sample of perQuestion) {
    assert.deepEqual(await scheduleFor(sample), {
      cycleId: sample.reviewId, firstDate: '2026-12-31', finalDate: '2027-01-04',
      completedThrough: 0, next: { round: 3, dueDate: '2026-12-31', isDue: false },
    })
  }
  assert.equal((await summary()).reviewDueCount ?? 0, 0)
  await page.goto(dashboard)
  await page.waitForSelector('#today-learning', { visible: true })
  assert.equal(await page.$(testId('home')), null)
  await capture('477-home-before-due')
  const recording = await page.screencast({ path: join(evidence, '477-wrong-question-review.webm'), fps: 12 })
  try {
    await openFromBook(early)
    await expectForm(early)
    assert.equal((await scheduleFor(early)).completedThrough, 0)
    await pauseForRecording('early-original-answer')
    await submit(early, 'C')
    const earlyPlan = await scheduleFor(early)
    assert.equal(earlyPlan.completedThrough, 3)
    assert.deepEqual(earlyPlan.next, { round: 7, dueDate: '2027-01-04', isDue: false })
    checks.push('提前回顾只完成第 3 天，保留原第 7 天日期')

    await setClock('2026-12-30T16:00:00.000Z')
    assert.equal((await summary()).reviewDueCount, 2)
    assert.equal((await scheduleFor(normal)).next.isDue, true)
    const dayThree = await summary()
    const dueRef = dayThree.nextReviewWrongRef
    const homeSample = [normal, missed].find(sample => dueRef === 'wrong-question:' + sample.wrongQuestionId)
    const overdue = [normal, missed].find(sample => sample !== homeSample)
    assert.ok(homeSample)
    assert.deepEqual(dayThree.nextReview, {
      title: homeSample.title, correctionDate: '2026-12-28', dueDate: '2026-12-31', round: 3, isDueToday: true,
    })
    await page.goto(dashboard)
    await page.waitForSelector(testId('home'), { visible: true })
    await page.waitForSelector(testId('today'), { visible: true })
    for (const scope of ['home', 'today']) {
      const href = await page.$eval(testId(scope), node => node.href)
      assert.equal(new URL(href).searchParams.get('review'), String(homeSample.wrongQuestionId))
    }
    const card = await page.$eval(testId('home-card'), node => node.textContent.replace(/\s+/g, ' '))
    assert.ok(card.includes(homeSample.title))
    assert.match(card, /2\s*题/)
    assert.match(card, /2026-12-28\s*订正/)
    assert.match(card, /第?\s*3\s*天.{0,24}今天到期|3\s*天前订正.{0,24}今天到期/)
    const allHref = await page.$eval(testId('all'), node => node.href)
    assert.equal(new URL(allHref).searchParams.get('reviewDue'), '1')
    await clickReviewAction('all')
    await page.waitForSelector(testId('due-list'), { visible: true })
    await page.waitForFunction(selector => document.querySelectorAll(selector).length === 2, {}, testId('due-item'))
    assert.equal(new URL(page.url()).searchParams.get('reviewDue'), '1')
    const displayedDue = await page.$$eval(testId('due-item'), rows => rows.map(row => ({
      id: Number(row.dataset.wrongQuestionId), text: row.textContent,
    })))
    assert.deepEqual(displayedDue.map(row => row.id).sort((a, b) => a - b),
      [homeSample.wrongQuestionId, overdue.wrongQuestionId].sort((a, b) => a - b))
    assert.ok(displayedDue.some(row => row.text.includes(homeSample.title)))
    assert.ok(displayedDue.some(row => row.text.includes(overdue.title)))
    assert.ok(!displayedDue.some(row => row.text.includes(early.title)))
    await pauseForRecording('all-due')
    await page.goto(dashboard)
    await page.waitForSelector(testId('home'), { visible: true })
    const mobile = await page.browserContext().newPage()
    try {
      await mobile.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
      await mobile.goto(base + '/student/mobile-tools')
      await mobile.waitForSelector(testId('home'), { visible: true })
      assert.ok((await mobile.$eval(testId('home-card'), node => node.textContent)).includes(homeSample.title))
      await mobile.screenshot({ path: join(evidence, '477-mobile-home-due.png') })
      await mobile.tap(testId('home'))
      await mobile.waitForSelector(testId('form'), { visible: true })
      assert.equal(new URL(mobile.url()).searchParams.get('review'), String(homeSample.wrongQuestionId))
      assert.equal((await summary()).reviewDueCount, 2)
    } finally {
      await mobile.close()
      await page.bringToFront()
    }
    await pauseForRecording('home-and-today-due')
    await clickReviewAction('home')
    await expectForm(homeSample)
    const beforeUnclear = await state()
    const prior = await scheduleFor(homeSample)
    const postReview = (answer, key) => fetch(base + '/api/student/wrong-questions/' + homeSample.wrongQuestionId + '/review', {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', 'idempotency-key': key },
      body: JSON.stringify({ answer, review: { cycleId: prior.cycleId, completedThrough: prior.completedThrough } }),
    })
    const invalid = await postReview('A,C', 'fixture-477-invalid')
    assert.equal(invalid.status, 400, await invalid.text())
    const setAnswerAvailability = async (available) => {
      const response = await fetch(base + '/api/acceptance/review-answer', {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ wrongQuestionId: homeSample.wrongQuestionId, available }),
      })
      assert.equal(response.status, 204)
    }
    await setAnswerAvailability(false)
    try {
      const ungraded = await postReview('C', 'fixture-477-ungradable')
      assert.equal(ungraded.status, 409, await ungraded.text())
    } finally {
      await setAnswerAvailability(true)
    }
    assert.deepEqual(await scheduleFor(homeSample), prior)
    assert.deepEqual((await state()).wrongReviews, beforeUnclear.wrongReviews)
    await pauseForRecording('due-original-without-answers')
    await submit(homeSample, 'C')
    const stale = await postReview('C', 'fixture-477-stale')
    assert.equal(stale.status, 409, await stale.text())
    await pauseForRecording('due-result-saved')
    assert.equal((await scheduleFor(homeSample)).completedThrough, 3)
    await clickReviewAction('return')
    await page.waitForSelector(testId('home'), { visible: true })
    assert.equal((await summary()).reviewDueCount, 1)
    await page.reload()
    await page.waitForSelector(testId('home'), { visible: true })
    assert.equal((await summary()).reviewDueCount, 1)
    assert.equal((await scheduleFor(overdue)).completedThrough, 0)
    checks.push('第 3 天的首页题数、原题、到期理由与全部到期列表互相对应，未判定保留周期，刷新后同步')

    await setClock('2027-01-03T16:00:00.000Z')
    await page.goto(dashboard)
    await page.waitForSelector(testId('today'), { visible: true })
    const daySeven = await summary()
    assert.equal(daySeven.reviewDueCount, 3)
    assert.equal(daySeven.nextReview.title, overdue.title)
    assert.equal(daySeven.nextReview.isDueToday, false)
    assert.match(await page.$eval(testId('home-card'), node => node.textContent), /已到期（2026-12-31）/)
    assert.equal((await scheduleFor(early)).next.round, 7)
    assert.equal((await scheduleFor(homeSample)).next.round, 7)
    await clickReviewAction('today')
    await submit(overdue, 'C')
    assert.equal((await scheduleFor(overdue)).completedThrough, 7)
    assert.equal((await scheduleFor(overdue)).next, null)
    assert.equal((await summary()).reviewDueCount, 2)
    assert.equal((await state()).wrongReviews.filter(review => review.wrongQuestionId === overdue.wrongQuestionId).length, 2)
    await pauseForRecording('merged-due-completed')
    checks.push('第 7 天仍欠两轮只显示一次，独立答对后同时清除')

    await openFromBook(homeSample)
    await submit(homeSample, 'C')
    assert.equal((await scheduleFor(homeSample)).completedThrough, 7)
    assert.equal((await summary()).reviewDueCount, 1)
    checks.push('第 3 天正常答对后，第 7 天正常答对完成第二轮')

    await openFromBook(early)
    await submit(early, 'A')
    const reopened = await rowFor(early)
    assert.equal(reopened.resolved, false)
    assert.equal(reopened.reviewSchedule, undefined)
    assert.equal((await summary()).reviewDueCount ?? 0, 0)
    await page.goto(wrongBook)
    await page.waitForSelector('.question-list .question-row', { visible: true })
    assert.equal(await correctThroughBook(), early.title)
    const rescheduled = await scheduleFor(early)
    assert.notEqual(rescheduled.cycleId, earlyPlan.cycleId)
    assert.equal(rescheduled.firstDate, '2027-01-07')
    assert.equal(rescheduled.finalDate, '2027-01-11')
    assert.equal(rescheduled.completedThrough, 0)
    await page.goto(resolvedBook)
    await page.waitForSelector(testId('dates'), { visible: true })
    await pauseForRecording('wrongbook-rescheduled')
    await page.goto(dashboard)
    await page.waitForSelector('#today-learning', { visible: true })
    assert.equal(await page.$(testId('home')), null)
    assert.equal(await page.$(testId('today')), null)
    assert.equal((await summary()).reviewDueCount ?? 0, 0)
    await pauseForRecording('home-cleared')
    checks.push('再次明确答错回到待订正，再次成功后按新的业务日重排，三个入口清除旧到期状态')
  } finally {
    await recording.stop()
  }
  return checks
}
