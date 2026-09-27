import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
test('手机新建本保留失败输入，刷新后按本查看，点题先详情再学习', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({width:390,height:844})
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'notebook-test'))
    const books = [{id:1,name:'数学',count:1}]
    let questionBookId = 1
    let fail = true
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      let data = []
      if (path === '/api/auth/me') data = {activeRole:'student',availableRoles:['student']}
      if (path === '/api/student/wrong-question-notebooks') {
        if (r.method() === 'POST') {
          if (fail) { fail = false; return void r.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'暂时无法创建，请重试'})}) }
          data = {id:2,name:JSON.parse(r.postData()).name,count:0}; books.push(data)
        } else data = books
      }
      if (path === '/api/student/wrong-question-notebooks/2/questions') {
        assert.deepEqual(JSON.parse(r.postData()).wrongQuestionIds, [12])
        questionBookId = 2; books[0].count = 0; books[1].count = 1; data = books[1]
      }
      if (path === '/api/student/wrong-questions') data = [{id:12,questionId:12,notebookId:questionBookId,subject:'数学',title:'计算 2 + 3',resolved:false,wrongCount:1}]
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('[aria-label="新建错题本"]', {visible:true})
    await page.click('[aria-label="新建错题本"]')
    await page.type('[aria-label="错题本名称"]', '分数专项')
    await page.click('[data-testid="create-notebook-submit"]')
    await page.waitForSelector('[data-testid="notebook-error"]')
    assert.equal(await page.$eval('[aria-label="错题本名称"]', e => e.value), '分数专项')
    await page.click('[data-testid="create-notebook-submit"]')
    await page.waitForFunction(() => location.search.includes('notebook=2'))
    await page.waitForSelector('.list-empty', {visible:true})
    await page.reload()
    await page.waitForSelector('.list-empty', {visible:true})
    assert.match(await page.$eval('.mobile-list-heading', e => e.textContent), /分数专项/)
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('[data-notebook-id="1"]', {visible:true})
    await page.click('[data-notebook-id="1"]')
    await page.waitForSelector('.question-row', {visible:true})
    await page.click('.question-row')
    await page.waitForSelector('[aria-label="查看错题"]', {visible:true})
    assert.equal(new URL(page.url()).pathname, '/student/wrong-book')
    await page.click('[data-testid="move-question-menu"]')
    await page.focus('[aria-label="移入错题本"]')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '更多' && document.activeElement?.getAttribute('aria-expanded') === 'false')
    await page.keyboard.press('Escape')
    await page.waitForSelector('[aria-label="查看错题"]', {hidden:true})
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    await page.click('.question-row')
    await page.waitForSelector('[aria-label="查看错题"]', {visible:true})
    await page.click('[data-testid="move-question-menu"]')
    await page.select('[aria-label="移入错题本"]', '2')
    await page.click('[data-testid="move-question-submit"]')
    await page.waitForFunction(() => document.querySelector('[data-testid="question-notebook"]')?.textContent.includes('分数专项'))
    await page.click('[aria-label="关闭错题详情"]')
    await page.waitForSelector('[aria-label="查看错题"]', {hidden:true})
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    await page.waitForSelector('.list-empty', {visible:true})
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('[data-notebook-id="2"]', {visible:true})
    await page.click('[data-notebook-id="2"]')
    await page.waitForSelector('.question-row', {visible:true})
    await page.click('.question-row')
    await page.waitForSelector('[data-testid="learn-question"]', {visible:true})
    for (const width of [320,390,430,768,1024,1440]) {
      await page.setViewport({width,height:844})
      await page.waitForFunction(() => !!document.querySelector('[data-testid="learn-question"]')?.closest('.el-drawer__footer') === (innerWidth <= 768))
      await page.waitForFunction(() => {const r = document.querySelector('.notebook-detail-drawer').getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && (innerWidth > 768 || r.left <= 1)})
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 无横向溢出`)
      assert.equal(await page.$eval('[data-testid="learn-question"]', e => e.getBoundingClientRect().height >= 44), true)
      assert.equal(await page.$eval('[data-testid="learn-question"]', e => !!e.closest('.el-drawer__footer')), width <= 768)
      if (width > 768) assert.equal(await page.$eval('.desktop-analysis', e => e.open), false)
    }
    await page.setViewport({width:390,height:844})
    await page.waitForFunction(() => {const r = document.querySelector('.notebook-detail-drawer').getBoundingClientRect(); return r.left >= -1 && r.left <= 1 && r.right <= innerWidth + 1})
    if (process.env.MOBILE_RELEASE_ARTIFACTS) {
      await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, {recursive:true})
      await page.screenshot({path:join(process.env.MOBILE_RELEASE_ARTIFACTS, 'notebook-question-detail.png')})
    }
    await page.click('[data-testid="learn-question"]')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher/wrong-question/12')
    await page.waitForSelector('.page-status[role=alert]')
    await page.click('.coach-header button')
    await page.waitForSelector('[aria-label="查看错题"]', {visible:true})
    assert.match(page.url(), /notebook=2/)
  } finally { await browser.close() }
})
