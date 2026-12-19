import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
test('电脑端收藏题铺满列表，抽屉只显示一组选项并能继续学习', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'saved-verdict-fixture'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const saved = ['correct', 'wrong', 'pending'].map((verdict, index) => ({
        id: `00000000-0000-4000-8000-00000000000${index + 1}`, notebookId: 1, createdAt: '2026-11-08T00:00:00.000Z',
        batchId: '00000000-0000-4000-8000-000000000010', batchRevision: 1, revision: 1, sessionId: '00000000-0000-4000-8000-000000000011',
        card: index === 0
          ? { title: '方程 2(x + 3) = 14 的解是什么？\nA. x = 2\nB. x = 3\nC. x = 4\nD. x = 5', type: 'single_choice', subject: '数学', options: ['x = 2', 'x = 3', 'x = 4', 'x = 5'].map((content, i) => ({ label: 'ABCD'[i], content })), userAnswer: '' }
          : { title: index === 1 ? '分解因式：x² − 6x + 9。' : '求函数 y = x² − 4x + 1 的最小值。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '' },
        assessment: { verdict, correctAnswer: '', analysis: '' },
      }))
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 1, name: '数学本', count: 0 }]
        : path === '/api/student/photo-study/saved-questions' ? saved : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/wrong-book?book=list&status=saved&notebook=1`)
    await page.waitForSelector('[aria-label="收藏题"] .card-status', { visible: true })
    assert.deepEqual(await page.$$eval('[aria-label="收藏题"] .card-status', nodes => nodes.map(node => node.textContent.trim())), ['收藏题 · 答对', '收藏题 · 答错', '收藏题 · 待判断'])
    const positions = await page.$$eval('[aria-label="收藏题"] .question-row', nodes =>
      nodes.map(node => { const { left, right, top } = node.getBoundingClientRect(); return { left, right, top } }),
    )
    const bounds = await page.$eval('.question-list', node => { const { left, right } = node.getBoundingClientRect(); return { left, right } })
    assert.ok(positions.every(({ top }) => Math.abs(top - positions[0].top) < 2), '收藏题沿原有三列排列')
    assert.ok(Math.abs(positions[0].left - bounds.left) < 2 && Math.abs(positions.at(-1).right - bounds.right) < 2, '收藏题使用整个列表宽度')
    assert.equal(await page.$eval('[aria-label="收藏题"] .card-stem', node => node.textContent.trim()), '方程 2(x + 3) = 14 的解是什么？')
    const artifacts = process.env.CORE_CI_ARTIFACTS
    if (artifacts) {
      await mkdir(artifacts, { recursive: true })
      await page.screenshot({ path: join(artifacts, 'wrongbook-saved-desktop.png') })
    }
    await page.click('[aria-label="收藏题"] .question-row')
    await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    assert.equal(await page.$eval('[aria-label="查看错题"] > .rich-copy', node => node.textContent.trim()), '方程 2(x + 3) = 14 的解是什么？')
    assert.deepEqual(await page.$$eval('.desktop-drawer-option', nodes => nodes.map(node => node.textContent.replace(/\s/g, ''))), ['A.x=2', 'B.x=3', 'C.x=4', 'D.x=5'])
    assert.equal(await page.$eval('[data-testid=learn-question]', node => node.textContent.trim()), '跟着学习')
    if (artifacts) {
      await page.waitForFunction(() => {
        const drawer = document.querySelector('.notebook-detail-drawer')
        return drawer && !drawer.classList.contains('el-drawer-fade-enter-active')
          && Math.abs(drawer.getBoundingClientRect().right - innerWidth) < 2
      })
      await page.screenshot({ path: join(artifacts, 'wrongbook-drawer-desktop.png') })
    }
    await page.click('[data-testid=learn-question]')
    await page.waitForFunction(() => location.pathname.endsWith('/photo-study/sessions/00000000-0000-4000-8000-000000000011'))
  } finally { await browser.close() }
})

test('电脑端收藏未读到时不报零或空列表，重试仅读取，辅导失败不混入列表', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(6000)
    await page.setViewport({ width: 1366, height: 768 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'saved-read-fixture'))
    const saved = {
      id: '00000000-0000-4000-8000-000000000001', notebookId: null, createdAt: '2026-11-08T00:00:00.000Z',
      batchId: '00000000-0000-4000-8000-000000000010', batchRevision: 1, revision: 1, sessionId: null,
      card: { title: '求长方形的周长。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '' },
      assessment: { verdict: 'pending', correctAnswer: '', analysis: '' },
    }
    const questions = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1, questionId: i + 1, title: '已读到的错题 ' + (i + 1), subject: '数学',
      createdAt: saved.createdAt, resolved: false, wrongCount: 1,
    }))
    const requests = []
    const firstRead = Promise.withResolvers()
    const controlledReads = [fail => firstRead.resolve(fail)]
    let empty = false
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const fail = () => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '请求暂时失败' }) })
      if (path === '/api/student/photo-study/saved-questions') {
        requests.push(request.method())
        if (controlledReads.length) return controlledReads.shift()(fail)
      }
      if (path === '/api/student/photo-study/candidates/' + saved.id + '/teacher') {
        requests.push(request.method())
        return void fail()
      }
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-questions' ? questions
        : path === '/api/student/photo-study/saved-questions' && !empty ? [saved] : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const counts = () => page.$$eval('.statuses button span', nodes => nodes.map(node => node.textContent.trim()))
    const section = '.saved-question-section'
    await page.goto(base + '/student/wrong-book?status=saved', { waitUntil: 'domcontentloaded' })
    const failRead = await firstRead.promise
    await page.waitForSelector('[aria-label="收藏题目录"]', { visible: true })
    const loading = await counts()
    const loadingText = await page.$eval('.question-list', node => node.innerText)
    await failRead()
    await page.waitForSelector(section + ' [role=alert]', { visible: true })
    assert.deepEqual(await counts(), ['25', '0', '—', '—'])
    assert.equal(await page.$('.question-list .list-empty'), null)
    assert.deepEqual(loading, ['25', '0', '—', '—'])
    assert.match(loadingText, /正在读取收藏题/)
    assert.doesNotMatch(loadingText, /没有符合条件|还没有收录/)
    await page.click('.statuses button:last-child')
    await page.waitForSelector('.question-list > .question-row', { visible: true })
    assert.match(await page.$eval('.question-list > .question-row', node => node.innerText), /已读到的错题/)
    assert.doesNotMatch(await page.$eval('.book-pagination', node => node.innerText), /共\s*25\s*题/)
    await page.click('.statuses button:nth-child(3)')
    await page.waitForSelector('[aria-label="收藏题目录"] [role=alert] button', { visible: true })
    await page.click(section + ' [role=alert] button')
    await page.waitForSelector(section + ' .question-row', { visible: true })
    assert.deepEqual(requests, ['GET', 'GET'])
    assert.deepEqual(await counts(), ['25', '0', '1', '26'])
    assert.equal(await page.$(section + ' [role=alert]'), null)
    await page.click(section + ' .question-row')
    await page.waitForSelector('[data-testid=learn-question]', { visible: true })
    const openCoach = async () => {
      await page.locator('[data-testid=learn-question]').click()
      await page.waitForFunction(() => document.querySelector('.notebook-detail-drawer [role=alert]')?.innerText.includes('辅导暂时无法打开'))
    }
    await openCoach()
    assert.deepEqual(requests, ['GET', 'GET', 'POST', 'GET'])
    assert.deepEqual(await counts(), ['25', '0', '1', '26'])
    assert.equal(await page.$(section + ' [role=alert]'), null)

    // 打开失败后的回读也失败，列表重试过程中仍可重新打开保留的题目。
    const retry = Promise.withResolvers()
    controlledReads.push(fail => void fail(), fail => retry.resolve(fail))
    await openCoach()
    await page.waitForSelector(section + ' [role=alert]', { visible: true })
    await page.locator('[aria-label="关闭错题详情"]').click()
    await page.waitForSelector('.notebook-detail-drawer', { hidden: true })
    await page.click(section + ' [role=alert] button')
    const failRetry = await retry.promise
    await page.waitForSelector(section + ' [role=status]', { visible: true })
    await page.click(section + ' .question-row')
    await openCoach()
    assert.deepEqual(requests.slice(4), ['POST', 'GET', 'GET', 'POST', 'GET'])
    assert.deepEqual(await counts(), ['25', '0', '1', '26'])
    const lateResponse = page.waitForResponse(r => r.url().endsWith('/saved-questions') && r.status() === 503)
    await failRetry()
    await (await lateResponse).text()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(await counts(), ['25', '0', '1', '26'], '迟到的旧失败不能推翻后一次成功读取')
    assert.equal(await page.$(section + ' [role=alert]'), null)
    empty = true
    await page.goto(base + '/student/wrong-book?status=saved')
    await page.waitForSelector('.question-list .list-empty', { visible: true })
    assert.deepEqual(await counts(), ['25', '0', '0', '25'])
    assert.equal(await page.$(section + ' [role=alert]'), null)
  } finally { await browser.close() }
})
