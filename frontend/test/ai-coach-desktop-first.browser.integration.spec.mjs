import assert from 'node:assert/strict'
import test from 'node:test'
import { chooseQuestionImage } from './helpers/question-image.mjs'

const base = process.env.TEST_BASE_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH
const options = { skip: !base || !chrome, timeout: 30_000 }
const student = {
  username: 'coach-start', name: '体验同学', maskedPhone: null, createdAt: '2026-09-01T00:00:00.000Z',
  accountStateVersion: 'A'.repeat(43), avatarPreset: 'sun',
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级', schoolName: '示范学校', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
}
const catalog = ['/student/account', '/student/available-ai-models', '/student/learning-projects', '/student/learning-materials', '/student/chat-sessions']
const sessions = [31, 32].map((id, i) => ({ id, title: ['三角形的三边关系', '等式的性质'][i], selectedKbIds: '[]', selectedModel: {id: 1}, totalMessages: 2, updatedAt: '2026-12-' + (17-i) + 'T08:00:00Z' }))
const sentence = '两条短边的长度之和，必须大于最长边。'
const ready = '.message-row.assistant .msg-text'
const input = '.chat-input'
async function openCoach(t, query = '', intercept = () => false) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  await page.setViewport({ width: 1280, height: 720 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token','synthetic-desktop'))
  const errors = [], metrics = [], posts = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setRequestInterception(true)
  page.on('request', async req => {
    const url = new URL(req.url())
    if (!url.pathname.startsWith('/api/')) return req.continue()
    const path = url.pathname.slice(4)
    const respond = (data, status = 200) => req.respond({ status, contentType:'application/json', body:JSON.stringify({ code: status, data }) })
    if (path === '/product-analytics/events') {
      const event = JSON.parse(req.postData())
      if (event.details?.metric === 'history_rendered') metrics.push(event.details)
    }
    if (path.endsWith('/messages/stream')) posts.push(req.postData())
    if (await intercept({ path, req, respond })) return
    const data = {
      '/auth/me': { activeRole: 'student', availableRoles: ['student'] },
      '/student/account': student,
      '/student/available-ai-models': [{id:1, label:'示例模型', usageTag:'通用'}],
      '/student/learning-materials': {materials:[]},
      '/student/chat-sessions': sessions,
      '/student/chat-sessions/31/messages': [{id:1,role:'user',content:'为什么不可以相等？'}, {id:2,role:'assistant',content:sentence}],
      '/student/chat-sessions/32/messages': [{id:3,role:'assistant',content:'等式两边同时加上同一个数。'}],
    }
    await respond(data[path] ?? [])
  })
  await page.goto(base + '/student/ai-teacher' + query, { waitUntil:'domcontentloaded' })
  return {page, errors, metrics, posts}
}
test('恢复时并行读取互不依赖的目录，历史内容出现之前不能提交新问题或提前计时', options, async t => {
  const started = new Set(), arrived = Promise.withResolvers(), gate = Promise.withResolvers()
  const history = Promise.withResolvers(), release = Promise.withResolvers()
  t.after(() => { gate.resolve(); release.resolve() })
  const { page, errors, metrics } = await openCoach(t, '?session=31', async ({path}) => {
    if (catalog.includes(path)) {
      started.add(path)
      if (started.size === catalog.length) arrived.resolve()
      await gate.promise
    }
    if (path.endsWith('/31/messages')) { history.resolve(); await release.promise }
    return false
  })
  await page.waitForSelector('.task-learning-banner', { visible:true })
  assert.equal(await page.$eval(input, el => el.getClientRects().length), 0)
  await arrived.promise
  assert.equal(metrics.length, 0)
  gate.resolve()
  await history.promise
  assert.equal(metrics.length, 0)
  assert.ok(await page.$eval('.send-btn', b => b.disabled))
  const reported = page.waitForRequest(r => r.url().endsWith('/product-analytics/events') && r.postData()?.includes('history_rendered'))
  release.resolve()
  await page.waitForSelector(ready)
  await reported
  assert.equal(metrics.length, 1)
  assert.equal(metrics[0].entry, 'chat_v1')
  assert.match(await page.$eval(ready, el=>el.textContent), /必须大于/)
  await page.click('.sidebar-new-chat')
  await page.waitForSelector('.coach-start')
  assert.deepEqual(errors, [])
  t.diagnostic('期望资源数 ' + started.size + '，全部发出后才解除阻塞，历史显示事件仅 1 次')
})

test('选句就近解释，撤销后保留草稿，练习需要本人确认发送', options, async t => {
  const {page, errors, posts, metrics} = await openCoach(t)
  await page.waitForSelector('.resume-study')
  assert.equal(metrics.length, 0)
  assert.ok(await page.evaluate(() => {
    const r = selector => document.querySelector(selector).getBoundingClientRect()
    return r('.composer-shell').bottom <= r('.welcome-actions').top && r('.welcome-actions').bottom < innerHeight &&
      !document.querySelector('.coach-join-class') && r('.student-account-trigger').left > innerWidth / 2 && document.documentElement.scrollWidth <= innerWidth
  }))
  await page.setViewport({ width: 1024, height: 768 })
  await page.waitForSelector('.coach-account-link', { visible: true })
  assert.ok(await page.evaluate(() => {
    const account = document.querySelector('.student-account-trigger').getBoundingClientRect()
    return account.left > innerWidth / 2 && account.right <= innerWidth &&
      !document.querySelector('.chat-header').innerText.includes('加入教学班')
  }))
  await page.click('.coach-account-link span')
  await page.waitForSelector('.student-account-menu', { visible: true })
  assert.deepEqual(await page.$$eval('.student-account-menu [role="menuitem"]', items => items.map(item => {
    const r = item.getBoundingClientRect()
    return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && item.textContent.trim()
  })), ['加入教学班', '我的教学班', '个人中心'])
  await page.click('.chat-header-title')
  await page.waitForSelector('.student-account-menu', { hidden: true })
  await page.setViewport({ width: 1280, height: 720 })
  await page.click('.resume-study')
  await page.waitForSelector(ready)
  await page.type(input, '请保留这句话。')
  await page.click('.student-account-trigger')
  await page.locator('.account-classes').click()
  await page.waitForSelector('.el-message-box', { visible: true })
  await page.locator('.el-message-box .el-button:not(.el-button--primary)').click()
  await page.waitForSelector('.el-message-box', { hidden: true })
  assert.equal(await page.$eval(input, el => el.value), '请保留这句话。')
  assert.equal(new URL(page.url()).pathname, '/student/ai-teacher')
  async function select() {
    const rect = await page.$eval(ready, el => {
      const range = document.createRange()
      range.selectNodeContents(el.querySelector('p') || el)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles:true }))
      return range.getBoundingClientRect().toJSON()
    })
    const button = await page.waitForSelector('.selection-explain', { visible:true })
    const box = await button.boundingBox()
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280 && box.y + box.height <= 720)
    assert.ok(box.x >= rect.right || box.y + box.height <= rect.top || box.y >= rect.bottom)
  }
  await select()
  await page.keyboard.press('Escape')
  await page.waitForSelector('.selection-explain', {hidden:true})
  await select()
  await page.click('.selection-explain')
  const quoted = await page.$eval(input, el => el.value)
  assert.ok(quoted.startsWith('请保留这句话。') && quoted.includes(sentence))
  await page.type(input, '只讲这里。')
  await page.click('.quote-note button')
  assert.equal(await page.$eval(input, el => el.value), '请保留这句话。只讲这里。')
  await page.click('.conv-select[aria-label="等式的性质"]')
  await page.waitForFunction(() => document.querySelector('.msg-text')?.textContent.includes('等式两边'))
  assert.equal(await page.$eval(input, el => el.value), '')
  await page.evaluate(() => [...document.querySelectorAll('.prompts button')].find(b => b.textContent === '自己试一题').click())
  assert.match(await page.$eval(input, el=>el.value), /先让我独立作答/)
  assert.deepEqual(posts, [])
  assert.deepEqual(errors, [])
})

test('电脑端大图失败后可单独重试，保留图片和文字，再粘贴、拖入或取消', options, async t => {
  let writes = 0, reads = 0
  const held = Promise.withResolvers()
  const { page, posts, errors } = await openCoach(t, '', async ({path, req, respond}) => {
    if (path.startsWith('/student/chat-images/')) {
      reads++
      await req.respond({ status:200, contentType:'image/png', body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS1cAAAAASUVORK5CYII=', 'base64') })
      return true
    }
    if (path !== '/student/upload') return false
    const n = ++writes
    if (n === 1) await respond(null, 503)
    else if (n === 3) held.resolve(req)
    else await respond({ type:'image', url:'/student/chat-images/1790000000000-' + n + '.jpeg', fileName:'original.jpg', mimeType:'image/jpeg', size:3400000 })
    return true
  })
  await page.waitForSelector('.coach-start')
  await page.type(input, '题目草稿')
  const file = '.photo-file-input'
  await chooseQuestionImage(page, 'invalid', file)
  await page.waitForSelector('.photo-transfer.failed')
  assert.equal(writes,0)
  await page.click('.photo-transfer button:last-child')
  const original = await chooseQuestionImage(page, 'large', file)
  assert.ok(original > 10 * 1024 * 1024)
  await page.waitForSelector('.photo-transfer.failed')
  const prepared = await page.$eval('.photo-transfer img', async el => {
    const blob = await (await fetch(el.src)).blob()
    return { size:blob.size, type:blob.type }
  })
  assert.equal(prepared.type, 'image/jpeg')
  assert.ok(prepared.size <= 8 * 1024 * 1024)
  assert.ok(await page.$eval('.send-btn', b=>b.disabled))
  await page.click('.photo-transfer.failed button:first-of-type')
  await page.waitForFunction(() => document.querySelector('.pending-photo img')?.naturalWidth === 2300)
  assert.equal(writes, 2)
  assert.equal(reads, 0, '上传完成不从远端重复下载刚刚选中的图')
  assert.equal(await page.$eval(input, el=>el.value), '题目草稿')
  await page.click('.pending-att-remove')
  async function pasteOrDrop(kind) {
    await page.$eval(input, async (el, kind) => {
      const blob = await new Promise(done => document.createElement('canvas').toBlob(done))
      const files = new DataTransfer()
      files.items.add(new File([blob], 'small.png', {type:'image/png'}))
      el.dispatchEvent(kind === 'paste'
        ? new ClipboardEvent('paste', {clipboardData:files,bubbles:true,cancelable:true})
        : new DragEvent('drop', {dataTransfer:files,bubbles:true,cancelable:true}))
    }, kind)
  }
  await pasteOrDrop('paste')
  const transfer = await held.promise
  await page.click('.photo-transfer button')
  await page.waitForSelector('.photo-transfer', {hidden:true})
  await transfer.respond({status:200,contentType:'application/json',body:JSON.stringify({data:{type:'image',url:'/stale.png'}})}).catch(()=>{})
  await page.waitForSelector('.upload-photo:not(:disabled)')
  assert.equal(await page.$('.pending-att-item'), null)
  await pasteOrDrop('drop')
  await page.waitForSelector('.pending-photo')
  assert.equal(writes,4)
  await page.click('.conv-select[aria-label="等式的性质"]')
  await page.waitForSelector(ready)
  assert.equal(await page.$('.pending-att-item'),null)
  assert.equal(await page.$eval(input, el => el.value), '')
  await page.click('.sidebar-new-chat')
  await page.waitForSelector('.pending-photo')
  assert.equal(await page.$eval(input, el => el.value), '题目草稿')
  assert.deepEqual(posts,[])
  assert.deepEqual(errors,[])
  t.diagnostic('大图 ' + original + ' → ' + prepared.size + ' bytes，单项重试、取消、粘贴、拖入、切换草稿均已核对')
})

test('同一页面快速换对话，迟到的历史不覆盖新选择，也不重复记时', options, async t => {
  const first = Promise.withResolvers()
  const {page, metrics, errors} = await openCoach(t, '?session=31', async ({path, respond}) => {
    if (!path.endsWith('/31/messages')) return false
    first.resolve(respond)
    return true
  })
  const oldResponse = await first.promise
  const reported = page.waitForRequest(r => r.url().endsWith('/product-analytics/events') && r.postData()?.includes('history_rendered'))
  await page.locator('.conv-select[aria-label="等式的性质"]').click()
  await reported
  await oldResponse([{id:9,role:'assistant',content:'过期回答'}])
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  assert.equal(new URL(page.url()).searchParams.get('session'), '32')
  assert.match(await page.$eval(ready, el=>el.textContent), /等式两边/)
  assert.equal(metrics.length,1)
  assert.deepEqual(errors,[])
})
