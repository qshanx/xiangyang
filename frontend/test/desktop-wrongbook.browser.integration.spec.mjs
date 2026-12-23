import { includeMobile } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
const pendingQuestions = [
  ['解方程：2(x + 3) = 14。', '一元一次方程'],
  ['分解因式：x² − 6x + 9。', '完全平方公式'],
  ['若 y = x² − 4x + 1，求 y 的最小值。', '二次函数'],
  ['两条直角边长分别为 3 和 4，求斜边长。', '勾股定理'],
  ['已知 3a = 2b，求 a 与 b 的比。', '比例'],
  ['化简：3(2x − 1) − 2(x + 4)。', '整式的加减'],
].map(([title, label], i) => ({
  id: i + 1, questionId: i + 1, notebookId: 1, title, subject: '数学', createdAt: '2026-11-09T08:00:00Z',
  resolved: false, wrongCount: 1, knowledgePoints: [label], knowledgePointStatus: 'matched',
}))

test('桌面错题分页限制题卡渲染并保留筛选、详情、收藏和跨页整理', {
  skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 40_000,
}, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 900 })
    page.setDefaultTimeout(6_000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrongbook-pagination-fixture'))
    const questions = Array.from({ length: 85 }, (_, index) => {
      const id = index + 1
      return { ...pendingQuestions[0], id, questionId: id, title: `分页样题 ${id}：计算 $x+${id}$`, resolved: id > 55,
        subject: id % 2 ? '数学' : '英语', notebookId: id % 2 ? 1 : 2,
        errorOccurrenceCount: id === 55 ? 2 : 1,
        catalogKnowledgePoints: [{ ref: `knowledge-point:${id % 2 + 1}`, name: id % 2 ? '整式' : '词类' }],
      }
    })
    const saved = [{ id: '00000000-0000-4000-8000-000000000001', notebookId: 1, createdAt: '2026-11-08T00:00:00Z',
      batchId: '00000000-0000-4000-8000-000000000010', batchRevision: 1, revision: 1, sessionId: null,
      card: { title: '收藏样题', type: 'fill_blank', subject: '数学', options: [], userAnswer: '' },
      assessment: { verdict: 'correct', correctAnswer: '', analysis: '' },
    }]
    await page.setRequestInterception(true)
    page.on('request', req => {
      const path = new URL(req.url()).pathname
      if (!path.startsWith('/api/')) return void req.continue()
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-questions' ? questions
        : path === '/api/student/photo-study/saved-questions' ? saved
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 1, name: '样例一', count: 43 }, { id: 2, name: '样例二', count: 42 }] : []
      void req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const rows = '.question-list .question-row'
    const readRows = () => page.$$eval(rows, items => items.map(row => row.innerText))
    const assertPage = async (current, count, total) => {
      await page.waitForFunction(current => (new URL(location.href).searchParams.get('page') || '1') === String(current), {}, current)
      assert.equal((await readRows()).length, count)
      assert.match(await page.$eval('.book-pagination span', span => span.textContent), new RegExp(`第 ${current} / .*共 ${total} 题`))
    }
    await page.goto(base + '/student/wrong-book')
    await page.waitForSelector(rows, { visible: true })
    assert.equal((await readRows()).length, 24)
    assert.match((await readRows())[0], /分页样题 55/)
    assert.match(await page.$eval('.statuses button:first-child', button => button.textContent), /55/)
    await page.click('.book-pagination button:last-child')
    await assertPage(2, 24, 55)
    const secondPage = await readRows()
    await page.click(rows)
    await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    await page.click('[aria-label="关闭错题详情"]')
    await page.waitForSelector('[aria-label="查看错题"]', { hidden: true })
    await assertPage(2, 24, 55)
    assert.deepEqual(await readRows(), secondPage)

    await page.$eval('.book-toolbar', toolbar => toolbar.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.waitForFunction(() => {
      const toggle = document.querySelector('.filter-toggle')
      const box = toggle.getBoundingClientRect()
      return toggle.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    })
    await page.click('.filter-toggle')
    await page.waitForFunction(() => {
      const picker = document.querySelector('.notebook-picker .el-select__wrapper')
      if (!picker) return false
      const { x, y, width, height } = picker.getBoundingClientRect()
      return picker.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    })
    await page.click('.notebook-picker .el-select__wrapper')
    await page.waitForSelector('[data-testid=list-archive-start]:not(:disabled)', { visible: true })
    await page.waitForFunction(() => !document.querySelector('.wrongbook-picker-menu[class*="enter-active"]'))
    await page.click('[data-testid=list-archive-start]')
    await page.waitForSelector('.list-archive', { visible: true })
    await page.waitForSelector(rows, { visible: true })
    await page.click(rows)
    await page.click('.book-pagination button:last-child')
    await assertPage(3, 7, 55)
    await page.click(rows)
    assert.match(await page.$eval('.list-archive strong', element => element.textContent), /已选 2 题/)
    await page.click('[data-testid=list-archive-cancel]')
    await page.click('.statuses button:nth-child(2)')
    await assertPage(1, 24, 30)
    await page.click('.book-pagination button:last-child')
    await assertPage(2, 6, 30)
    await page.click('.statuses button:nth-child(3)')
    await page.waitForSelector('.saved-question-section .question-row', { visible: true })
    assert.equal(new URL(page.url()).searchParams.has('page'), false)
    assert.match((await readRows())[0], /收藏样题/)

    await page.click('.statuses button:first-child')
    await assertPage(1, 24, 55)
    const chooseFilterOption = async (picker, label) => {
      if (await page.$('.filter-toggle[aria-expanded=false]')) await page.click('.filter-toggle')
      await page.click(picker + ' input[role=combobox]')
      await page.waitForSelector(picker + ' .wrongbook-picker-menu [role=option]', { visible: true })
      await page.$$eval(picker + ' [role=option]', (options, label) => options.find(option => option.textContent.trim().startsWith(label)).click(), label)
      // 上一个下拉框退场时仍会挡住下面的知识点选择框。
      await page.waitForSelector(picker + ' .wrongbook-picker-menu', { hidden: true })
    }
    await page.click('.book-pagination button:last-child')
    await assertPage(2, 24, 55)
    await chooseFilterOption('.notebook-picker', '样例一（个人本）')
    await assertPage(1, 24, 28)
    await page.click('.book-pagination button:last-child')
    await assertPage(2, 4, 28)
    await chooseFilterOption('.notebook-picker', '数学（学科）')
    await assertPage(1, 24, 28)
    await chooseFilterOption('.notebook-picker', '全部错题本')
    await assertPage(1, 24, 55)
    await page.click('.book-pagination button:last-child')
    await assertPage(2, 24, 55)
    await chooseFilterOption('.knowledge-point-picker', '整式')
    await assertPage(1, 24, 28)

    if (!includeMobile) return
    await page.setViewport({ width: 390, height: 850 })
    await page.goto(base + '/student/wrong-book?book=list&status=pending')
    await page.waitForSelector(rows, { visible: true })
    assert.equal((await readRows()).length, 55)
    assert.equal(await page.$('.book-pagination'), null)
  } finally { await browser.close() }
})
test('电脑端错题本保留入口', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width:1440, height:1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'desktop-book-fixture'))
    let fail = true
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path === '/api/student/wrong-questions' && fail) return void r.respond({ status:503, contentType:'application/json', body:JSON.stringify({message:'测试断网'}) })
      const data = path === '/api/auth/me' ? { activeRole:'student', availableRoles:['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{id:1,name:'数学',count:pendingQuestions.length}]
        : path === '/api/student/wrong-questions' ? pendingQuestions : []
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('.page-message[role=alert]', {visible:true})
    fail = false
    await page.click('.page-message button')
    await page.waitForSelector('.question-list .question-row', {visible:true})
    await page.waitForSelector('.book-toolbar .upload', {visible:true})
    for (const width of [1024,1440]) {
    await page.setViewport({width,height:1000})
    assert.equal(await page.$eval('.mobile-book-overview', e => getComputedStyle(e).display), 'none')
    await page.waitForSelector('.book-toolbar .upload', {visible:true})
    assert.equal(await page.$$eval('.statuses button', els => els.filter(e => e.getBoundingClientRect().width > 0).length), 3)
    assert.equal(await page.$$eval('.statuses button,.filter-toggle,.book-toolbar .upload,.book-toolbar .reflection-entry', nodes => new Set(nodes.map(n => Math.round(n.getBoundingClientRect().top + n.offsetHeight / 2))).size), 1)
    assert.equal(await page.$('.book-toolbar .start-correction,.book-toolbar .source-history-toggle'), null)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 桌面无横向溢出`)
    }
    await page.setViewport({ width:1920, height:1000 })
    const layout = () => page.$eval('.wrongbook-page', element => {
      const { clientWidth } = element.parentElement
      const { paddingLeft, paddingRight } = getComputedStyle(element.parentElement)
      const { width, left } = element.getBoundingClientRect()
      return { width, left: left - element.parentElement.getBoundingClientRect().left, paddingLeft: parseFloat(paddingLeft), availableWidth: clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) }
    })
    const assertLayout = ({ width, left, paddingLeft, availableWidth }, label) => {
      assert.equal(width, 1140, `${label}保持原宽度`)
      assert.equal(paddingLeft, 36, `${label}保持原页边距`)
      const expectedLeft = paddingLeft + (availableWidth - width) / 2
      assert.ok(Math.abs(left - expectedLeft) < 1, `${label}应居中，左侧间距应为 ${expectedLeft}px，实际 ${left}px`)
    }
    assertLayout(await layout(), '待订正')
    const positions = await page.$$eval('.question-list .question-row', rows => rows.map(row => {
      const { left, top } = row.getBoundingClientRect()
      return { left, top }
    }))
    assert.equal(positions.filter(({ top }) => top === positions[0].top).length, 3)
    const toolbarLeft = await page.$eval('.book-toolbar', element => element.getBoundingClientRect().left)
    assert.equal(positions[0].left, toolbarLeft, '筛选栏和题卡左边对齐')
    if (process.env.CORE_CI_ARTIFACTS) {
      await mkdir(process.env.CORE_CI_ARTIFACTS, {recursive:true})
      await page.mouse.move(0, 0)
      await page.screenshot({path:join(process.env.CORE_CI_ARTIFACTS, 'wrongbook-pending-previous-layout-1920.png'), fullPage:true})
    }
    await page.click('.statuses button:nth-child(3)')
    await page.waitForSelector('.statuses button:nth-child(3)[aria-pressed="true"]')
    assertLayout(await layout(), '收藏题')
    await page.click('.statuses button:first-child')
    await page.waitForSelector('.statuses button:first-child[aria-pressed="true"]')
    assertLayout(await layout(), '切回待订正')
  } finally { await browser.close() }
})

test('桌面待订正可以重做本人可信的原生题卡，普通题保留题目详情入口', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(7000)
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'desktop-correction-fixture'))
    const options = [{ label: 'A', content: '1' }, { label: 'C', content: '2' }]
    const title = '可信合成题：1 + 1 = ?'
    const native = { ...pendingQuestions[0], title, options, questionType: 'single_choice', canCorrectOriginal: true, userAnswer: 'A' }
    const second = { ...native, id: 3, questionId: 3, title: '第二题：2 + 0 = ?' }
    const regular = { ...pendingQuestions[1], title: '旧普通练习题' }
    const extra = Array.from({ length: 12 }, (_, i) => ({ ...regular, id: 10 + i, questionId: 10 + i }))
    const submissions = []
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      if (path === '/api/student/wrong-questions') data = [...extra, native, second, regular]
      if (path === '/api/student/questions/3') data = { id: 3, title: second.title, type: 'single_choice', options }
      if (path === '/api/student/questions/1') data = { id: 1, title, type: 'single_choice', options }
      if (path === '/api/student/wrong-questions/1/review') {
        submissions.push({ body: JSON.parse(request.postData()), key: request.headers()['idempotency-key'] })
        data = { isCorrect: true, resolved: true, wrongCount: 0, correctAnswer: 'C', analysis: '1 加 1 等于 2。', isMastered: 0 }
      }
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(base + '/student/wrong-book')
    await page.waitForSelector('.question-list .question-row', { visible: true })
    const target = '.question-list .question-row:nth-child(13)'
    await page.$eval(target, el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const listTop = () => page.$eval('.content-body', el => el.scrollTop)
    const before = await listTop()
    assert.ok(before > 0)
    await page.click(target)
    await page.waitForSelector('input[name=correction-answer][value=C]', { visible: true })
    await page.click('label:has(input[name=correction-answer][value=C])')
    await page.click('.review-workspace form button[type=submit]')
    await page.waitForFunction(() => document.querySelector('.review-result')?.textContent.includes('本题已订正'))
    assert.deepEqual(submissions.map(item => item.body), [{ answer: 'C' }])
    assert.match(submissions[0].key, /^[a-f0-9-]{36}$/)
    await page.click('.result-actions .primary')
    await page.waitForFunction(() => document.querySelector('.question-detail .question-stem')?.textContent.includes('第二题'))
    await page.waitForSelector('input[name=correction-answer][value=C]', { visible: true })
    assert.equal(await page.$('.notebook-detail-drawer.open'), null)
    await page.click('.detail-top .back-button')
    await page.waitForFunction(() => document.querySelectorAll('.question-list .question-row').length === 14)
    assert.ok(Math.abs(await listTop() - before) <= 1, '返回原来的滚动位置')
    await page.click('.question-list .question-row:nth-child(14)')
    await page.waitForSelector('.notebook-detail-drawer [data-testid=learn-question]', { visible: true })
    assert.equal(await page.$eval('.notebook-detail-drawer [data-testid=learn-question]', node => node.textContent.trim()), '跟着学习')
    assert.equal(await page.$('.review-workspace form'), null)
  } finally { await browser.close() }
})
