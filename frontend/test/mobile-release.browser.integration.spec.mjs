import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
test('错题本首屏加载失败可重试，窄屏和桌面各自保留入口', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width:320, height:740 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-book-fixture'))
    let fail = true
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path === '/api/student/wrong-questions' && fail) return void r.respond({ status:503, contentType:'application/json', body:JSON.stringify({message:'测试断网'}) })
      const data = path === '/api/auth/me' ? { activeRole:'student', availableRoles:['student'] } : path === '/api/student/wrong-question-notebooks' ? [{id:1,name:'数学',count:0}] : []
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('.page-message[role=alert]', {visible:true})
    assert.match(await page.$eval('.mobile-book-statuses', e => e.textContent), /—/)
    assert.equal(await page.$eval('.mobile-book-statuses button', e => e.disabled), true)
    assert.equal(await page.$eval('.mobile-capture-button', e => e.disabled), false, '列表断网仍允许拍题')
    fail = false
    await page.click('.page-message button')
    await page.waitForFunction(() => !document.querySelector('.mobile-book-statuses button').disabled)
    assert.match(await page.$eval('.mobile-book-statuses', e => e.textContent), /0 道/)
    for (const viewport of [{width:320,height:740},{width:390,height:844},{width:430,height:932},{width:667,height:375}]) {
      await page.setViewport(viewport)
      assert.equal(await page.$eval('.book-toolbar', e => getComputedStyle(e).display), 'none', '手机首页不显示桌面筛选区')
      assert.equal(await page.$eval('.mobile-book-overview', e => getComputedStyle(e).display), 'block', '手机保留简约分本首页')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.equal(await page.$eval('.mobile-capture-button', e => getComputedStyle(e).position), 'static')
      await page.click('.mobile-subject-book')
      await page.waitForSelector('.list-empty', {visible:true})
      await page.click('.mobile-list-heading button')
      await page.waitForSelector('.mobile-book-overview', {visible:true})
    }
    for (const width of [1024,1440]) {
    await page.setViewport({width,height:1000})
    assert.equal(await page.$eval('.mobile-book-overview', e => getComputedStyle(e).display), 'none')
    await page.waitForSelector('.book-toolbar .upload', {visible:true})
    assert.equal(await page.$$eval('.statuses button', els => els.filter(e => e.getBoundingClientRect().width > 0).length), 4)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 桌面无横向溢出`)
    }
  } finally { await browser.close() }
})
test('手机错题首屏拍照、状态、学科分本，进入列表后点题学习', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-mint-fixture'))
    const sourceImage = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 500; canvas.height = 700
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 500, 700)
      ctx.fillStyle = '#243b30'; ctx.font = '28px sans-serif'; ctx.fillText('计算 2 + 3 = ?', 40, 80)
      return canvas.toDataURL('image/png').split(',')[1]
    }), 'base64')
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path.endsWith('/source-image')) return void r.respond({ status:200, contentType:'image/png', body:sourceImage })
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{id:1,name:'数学',count:108},{id:2,name:'语文',count:0},{id:3,name:'英语',count:0},{id:4,name:'科学',count:1}]
        : path === '/api/student/wrong-questions' ? Array.from({ length: 110 }, (_, i) => ({ id: 12 + i, questionId: 12 + i, notebookId:i === 109 ? null : i === 108 ? 4 : 1, subject: i === 109 ? '' : i === 108 ? '科学' : '数学', title: '计算 2 + 3', hasSourceImage:true, correctAnswer:'5', analysis:'从 2 开始，再向后数 3 个数，得到 5。\n\n'.repeat(16) + '解析结束。', resolved: i === 107, wrongCount: 1, knowledgePoints: ['加法'] })) : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('.question-row')
    // Older mobile engines apply layout containment to inline-size containers.
    await page.addStyleTag({ content: '.wrongbook-page { contain: layout inline-size; }' })
    const cameraVisible = await page.$eval('.mobile-capture-button', e => {
      const r = e.getBoundingClientRect()
      return r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })
    assert.ok(cameraVisible, '110 道错题的首屏必须可见且能点中拍错题按钮')
    assert.equal(await page.$eval('.book-workspace', e => getComputedStyle(e).display), 'none', '首屏不展开题目列表')
    assert.match(await page.$eval('.mobile-book-statuses', e => e.textContent), /109 道/)
    assert.match(await page.$eval('.mobile-book-grid', e => e.textContent), /未分类/)
    await page.click('.mobile-capture-button')
    await page.waitForFunction(() => location.pathname === '/student/photo-study')
    assert.equal(new URL(page.url()).searchParams.get('notebook'), null, '从全部错题录入时不静默归入第一本')
    await page.goBack()
    await page.waitForSelector('.mobile-capture-button')
    await page.goto(`${base}/student/wrong-book?notebook=unfiled`)
    await page.waitForSelector('.mobile-capture-button')
    await page.click('.mobile-capture-button')
    await page.waitForFunction(() => location.pathname === '/student/photo-study')
    assert.equal(new URL(page.url()).searchParams.get('notebook'), null, '从未归档录入时保留总错题本入口')
    await page.goBack()
    await page.waitForSelector('.mobile-capture-button')
    if (process.env.MOBILE_RELEASE_ARTIFACTS) { await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, { recursive: true }); await page.screenshot({ path: join(process.env.MOBILE_RELEASE_ARTIFACTS, 'student-wrongbook-home.png') }) }
    await page.click('.mobile-book-statuses button:nth-child(2)')
    await page.waitForSelector('.question-row', { visible:true })
    assert.equal(await page.$$('.question-row').then(es => es.length), 1)
    await page.goBack()
    await page.waitForSelector('.mobile-book-overview', { visible:true })
    await page.click('.mobile-subject-book[data-notebook-id="4"]')
    await page.waitForSelector('.question-row', { visible:true })
    assert.equal(await page.$$('.question-row').then(es => es.length), 1)
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('.mobile-book-overview', { visible:true })
    await page.click('.mobile-subject-book[data-notebook-id="2"]')
    await page.waitForSelector('.list-empty', { visible:true })
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('.mobile-book-overview', { visible:true })
    await page.click('.mobile-book-statuses button')
    await page.waitForSelector('.question-row', { visible:true })
    // The previous button position becomes a row: do not measure its mouse hover color as the resting mobile card.
    await page.mouse.move(0, 0)
    assert.equal(await page.$eval('.question-row', e => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)', '手机题卡不继承桌面绿色选中底色')
    assert.equal(await page.$eval('.book-toolbar', e => getComputedStyle(e).borderTopWidth), '0px', '筛选区不再套桌面卡片边框')
    if (process.env.MOBILE_RELEASE_ARTIFACTS) { await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, { recursive: true }); await page.screenshot({ path: join(process.env.MOBILE_RELEASE_ARTIFACTS, 'student-wrongbook.png') }) }
    assert.equal(await page.$$eval('.statuses button', els => els.filter(e => e.getBoundingClientRect().width > 0).length), 3)
    assert.equal(await page.$('.header-actions .subject-filter'), null)
    await page.click('.notebook-picker input')
    await page.type('.notebook-picker input', '数学')
    await page.waitForFunction(() => [...document.querySelectorAll('.wrongbook-picker-menu [role=option]')].filter(e => e.getBoundingClientRect().height).length === 2)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.click('.question-row')
    await page.waitForSelector('[data-testid="learn-question"]', {visible:true})
    await page.click('.notebook-analysis > summary')
    await page.waitForSelector('.notebook-analysis[open]')
    assert.ok(await page.$eval('.notebook-analysis[open] .rich-copy', e => e.getBoundingClientRect().height > 0), '解析收进折叠，点开后完整显示')
    assert.equal(await page.$$eval('.notebook-question-detail details', es => es.some(e => e.textContent.includes('原作答') && e.getBoundingClientRect().height > 0)), false)
    for (const width of [320, 390]) {
      await page.setViewport({ width, height: 640 })
      assert.ok(await page.$eval('[data-testid="learn-question"]', e => { const r=e.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight }), '学习入口固定在可见区域')
      assert.equal(await page.$eval('[data-testid="learn-question"]', e => getComputedStyle(e).backgroundColor), 'rgb(225, 242, 233)', '手机主按钮使用浅绿色')
      await page.$eval('.notebook-detail-drawer .el-drawer__body', e => { e.scrollTop = e.scrollHeight })
      assert.ok(await page.$eval('.notebook-analysis', e => e.getBoundingClientRect().bottom <= document.querySelector('[data-testid="learn-question"]').getBoundingClientRect().top), '解析末尾不被学习按钮遮挡')
      await page.$eval('.notebook-detail-drawer .el-drawer__body', e => { e.scrollTop = 0 })
    }
    await page.click('.source-image-fold > summary')
    await page.waitForSelector('[aria-label="放大查看原图"]', { visible: true })
    await page.click('[aria-label="放大查看原图"]')
    await page.waitForSelector('[aria-label="查看错题原图"][open]')
    await page.click('[aria-label="查看错题原图"] button')
    await page.waitForSelector('[aria-label="查看错题原图"][open]', { hidden:true })
    if (process.env.MOBILE_RELEASE_ARTIFACTS) await page.screenshot({ path:join(process.env.MOBILE_RELEASE_ARTIFACTS, 'wrongbook-detail-compact.png') })
    await page.click('[data-testid="learn-question"]')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher/wrong-question/12')
  } finally { await browser.close() }
})
test('手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 390, height: 844 })
    await page.setRequestInterception(true)
    page.on('request', r => new URL(r.url()).pathname.startsWith('/api/')
      ? void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { messages: [], remaining: 3 } }) })
      : void r.continue())
    await page.goto(base)
    await page.waitForSelector('.mobile-bottom-navigation')
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['学习教练', '错题本', '工具', '我的'])
    await page.waitForSelector('.chat-input', { visible: true })
    await page.click('.mobile-bottom-navigation button:nth-child(3)')
    await page.waitForSelector('.mobile-tools-page', { visible: true })
    await page.goBack()
    await page.waitForSelector('.chat-input', { visible: true })
  } finally { await browser.close() }
})
test('手机从官网进入独立四栏首页，游客登录后不返回旧体验布局', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    let signedIn = false
    await page.setViewport({ width: 390, height: 844 })
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      assert.ok(signedIn || !path.startsWith('/api/student/'), '游客不能请求学生私有数据')
      let data = path.startsWith('/api/home-coach/') ? { messages: [], remaining: 3 } : []
      if (path === '/api/auth/login') { signedIn = true; data = { accessToken: 'mobile-login-fixture', activeRole: 'student', availableRoles: ['student'] } }
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const width of [320, 390, 667]) {
      await page.setViewport({ width, height: width === 667 ? 375 : 844 })
      await page.goto(base)
      await page.waitForSelector('.chat-input', { visible: true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.ok(await page.$eval('.mobile-bottom-navigation', e => e.getBoundingClientRect().bottom <= innerHeight + 1))
      assert.ok(await page.$eval('.composer-shell', e => e.getBoundingClientRect().bottom <= document.querySelector('.mobile-bottom-navigation').getBoundingClientRect().top + 1))
      await page.click('.mobile-bottom-navigation button:nth-child(3)')
      await page.waitForSelector('.mobile-tools-page', { visible: true })
      await page.goBack()
      await page.waitForSelector('.chat-input', { visible: true })
    }
    await page.setViewport({ width: 390, height: 844 })
    const shots = process.env.MOBILE_RELEASE_ARTIFACTS
    if (shots) {
      await mkdir(shots, { recursive: true })
      await page.screenshot({ path: join(shots, 'public-mobile-chat.png') })
      await page.click('.mobile-bottom-navigation button:nth-child(3)')
      await page.waitForSelector('.mobile-tools-page', { visible: true })
      await page.screenshot({ path: join(shots, 'public-mobile-tools.png') })
      await page.goBack()
      await page.waitForSelector('.chat-input', { visible: true })
    }
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['学习教练', '错题本', '工具', '我的'])
    assert.equal(await page.$('.home-navigation'), null, '不再套用桌面三栏体验导航')
    await page.click('.mobile-bottom-navigation button:nth-child(4)')
    await page.waitForSelector('.mobile-guest-profile', { visible: true })
    await page.click('.mobile-guest-profile button')
    await page.waitForSelector('#login-account', { visible: true })
    assert.equal(await page.$eval('.register-link', e => e.getAttribute('href')), '/register', '首页注册返回学习首页，不误入体验对话')
    await page.type('#login-account', 'synthetic-student')
    await page.type('#login-password', 'synthetic-password')
    await page.click('.el-dialog button[type=submit]')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher')
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['学习教练', '错题本', '工具', '我的'])
    await page.goto(base)
    await page.waitForSelector('.chat-input', { visible: true })
    if (shots) await page.screenshot({ path: join(shots, 'student-mobile-chat.png') })
    assert.equal(await page.$('.home-navigation'), null)
  } finally { await browser.close() }
})

test('手机四栏与拍题入口复用最新流程，桌面仍为今日学习', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token', 'mobile-release-fixture')
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
        getUserMedia: () => Promise.reject(new DOMException('Synthetic fixture has no camera', 'NotAllowedError')),
      } })
    })
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      const data = path === '/api/auth/me' ? { id: 999, name: '手机验收', activeRole: 'student', availableRoles: ['student'], permissions: [] } : path === '/api/student/account' ? { name:'手机验收',capabilities:{},enrollment:{status:'available',gradeRef:'grade:6',gradeName:'六年级'} } : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const width of [320, 390, 667]) {
      await page.setViewport({ width, height: width === 667 ? 375 : 844 })
      await page.goto(`${base}/student/dashboard`)
      await page.waitForSelector('.mobile-bottom-navigation')
      assert.equal(new URL(page.url()).pathname, '/student/ai-teacher')
      assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['学习教练', '错题本', '工具', '我的'])
      await page.click('.mobile-bottom-navigation button:nth-child(3)')
      await page.waitForSelector('.mobile-tools-page', { visible: true })
      assert.equal(await page.$('.mobile-tools-page input[type=file]'), null, '工具页不再承担拍照上传')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.deepEqual(await page.$$eval('.primary-tools button', els => els.map(e => e.textContent.trim())), ['词汇学习', '今日安排'])
      assert.deepEqual(await page.$$eval('.entry-grid button', els => els.map(e => e.textContent.trim())), ['我的课程', '测试中心'])
      await page.click('.primary-tools button')
      await page.waitForSelector('.vocabulary-coach', { visible:true })
      assert.equal(new URL(page.url()).pathname, '/student/ai-teacher/vocabulary', '工具页复用背单词正式路由，不另造模块')
      await page.goBack()
      await page.waitForSelector('.mobile-tools-page', { visible:true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.equal(await page.$('.camera-dock'), null, '拍题入口只保留在错题本')
      await page.click('.mobile-bottom-navigation button:nth-child(2)')
      await page.waitForSelector('.mobile-capture-button')
      await page.click('.mobile-book-statuses button')
      await page.waitForSelector('.mobile-list-heading', { visible:true })
      await page.click('.notebook-picker input')
      await page.type('.notebook-picker input', '数学')
      await page.keyboard.press('Escape')
      assert.equal(await page.$('.mobile-search-row'), null)
      assert.equal(await page.$eval('.mobile-bottom-navigation [aria-current=page]', e => e.textContent.trim()), '错题本')
    }
    await page.setViewport({ width: 1440, height: 1000 })
    await page.goto(`${base}/student/mobile-tools`)
    await page.waitForFunction(() => location.pathname === '/student/dashboard')
    assert.equal(await page.$eval('.mobile-bottom-navigation', e => getComputedStyle(e).display), 'none')
    assert.ok(await page.$('.student-global-search'), '保留电脑端搜索')
  } finally { await browser.close() }
})

test('手机错题本进入整页收录，独立多图拍题保持原图和刷新恢复可用', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless:true, args:['--no-sandbox'] })
  const temp = await mkdtemp(join(tmpdir(),'mobile-release-'))
  const source = join(temp,'question.png'), secondSource = join(temp,'question-2.png')
  const batchId = 'mobile-batch-fixture', pageId = 'mobile-page-fixture', candidateId = 'mobile-candidate-fixture'
  const card = { title: '计算 2 + 3', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }
  let batch = null, image, secondImage
  const writes = [], unexpected = []
  let page, checkpoint = 'create page'
  const events = [], pageErrors = []
  const record = event => { events.push({at:Date.now(),checkpoint,...event}); if(events.length>60)events.shift() }
  const unhandled = error => console.error(JSON.stringify({case:'mobile-multi-image-review-unhandled',checkpoint,error:error?.message,events,pageErrors,writes:writes.map(item=>item.path)}))
  process.on('unhandledRejection',unhandled)
  // Confirm the explicit refresh and bind its new GET, not the collection follow-up.
  async function confirmedReload(options) {
    let navigated=false
    const requests=new Set(),dialogs=[],dialogErrors=[]
    const onNavigation=frame=>{if(frame===page.mainFrame())navigated=true}
    const onRequest=request=>{if(navigated&&request.method()==='GET'&&request.url().endsWith(`/batches/${batchId}`))requests.add(request)}
    const onDialog=dialog=>{dialogs.push(dialog.type());void (dialog.type()==='beforeunload'?dialog.accept():dialog.dismiss()).catch(error=>dialogErrors.push(error.message))}
    page.on('framenavigated',onNavigation);page.on('request',onRequest);page.on('dialog',onDialog)
    try {
      const [response]=await Promise.all([page.waitForResponse(response=>requests.has(response.request())),page.reload(options)])
      assert.ok(dialogs.every(type=>type==='beforeunload'),'只有学生明确刷新产生的离页确认可以接受')
      assert.deepEqual(dialogErrors,[])
      assert.equal(response.status(),200)
      return response
    } finally {page.off('framenavigated',onNavigation);page.off('request',onRequest);page.off('dialog',onDialog)}
  }
  try {
    page=await browser.newPage();page.setDefaultTimeout(8000)
    page.on('pageerror',error=>{pageErrors.push(error.message);if(pageErrors.length>5)pageErrors.shift()})
    page.on('requestfailed',request=>record({event:'requestfailed',path:new URL(request.url()).pathname,error:request.failure()?.errorText}))
    page.on('framenavigated',frame=>{if(frame===page.mainFrame())record({event:'navigation',path:new URL(frame.url()).pathname})})
    await page.evaluateOnNewDocument(()=>{
      localStorage.setItem('xy-token','mobile-release-fixture')
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
        getUserMedia: () => Promise.reject(new DOMException('Synthetic fixture has no camera', 'NotAllowedError')),
      } })
    })
    const generatedImages = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 240; canvas.height = 160
      const context = canvas.getContext('2d')
      context.fillStyle = '#fff'; context.fillRect(0, 0, 240, 160)
      context.fillStyle = '#000'; context.font = '24px sans-serif'; context.fillText('2 + 3 = ?', 20, 80)
      const first = canvas.toDataURL('image/png').split(',')[1]
      context.fillText('page 2', 20, 130)
      return [first, canvas.toDataURL('image/png').split(',')[1]]
    })
    image = Buffer.from(generatedImages[0], 'base64')
    secondImage = Buffer.from(generatedImages[1], 'base64')
    await writeFile(source, image)
    await writeFile(secondSource, secondImage)
    await page.setRequestInterception(true)
    page.on('request',r=>{
      const path=new URL(r.url()).pathname
      if(!path.startsWith('/api/'))return void r.continue()
      record({event:'request',method:r.method(),path})
      let data=[]
      if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
      if(path==='/api/student/wrong-question-notebooks')data=[{id:7,name:'数学',count:0}]
      const photoPath = path.replace('/api/student/photo-study', '')
      if(path.startsWith('/api/student/photo-study/')){
        if(r.method() === 'POST' || r.method() === 'PATCH') writes.push({ path: photoPath, body: photoPath.endsWith('/pages') ? null : JSON.parse(r.postData()) })
        if(photoPath==='/saved-questions' && r.method()==='GET'){
          data=[]
        }else if(photoPath==='/draft' && r.method()==='GET'){
          data=null
        }else if(photoPath==='/drafts' && r.method()==='GET'){
          data={items:[],nextOffset:null}
        }else if(photoPath==='/batches' && r.method()==='POST'){
          batch={id:batchId,revision:1,contractVersion:2,acquisitionStatus:'collecting',decisionRevision:1,collectionStyle:'batch',mode:JSON.parse(r.postData()).mode,targetNotebookId:null,status:'draft',pages:[],candidates:[]};data=batch
        }else if(photoPath===`/batches/${batchId}/pages` && r.method()==='POST'){
          batch={...batch,revision:batch.revision+1,pages:[...batch.pages,{id:batch.pages.length ? `${pageId}-2` : pageId,order:batch.pages.length+1,width:240,height:160}]};data={...batch,uploadedPageId:batch.pages.at(-1).id}
        }else if(photoPath===`/batches/${batchId}/intention` && r.method()==='POST'){
          const body=JSON.parse(r.postData());assert.equal(body.expectedRevision,batch.revision);assert.ok(body.requestId)
          batch={...batch,revision:batch.revision+1,mode:body.mode};data=batch
        }else if(photoPath===`/batches/${batchId}/acquisition` && r.method()==='POST'){
          const body=JSON.parse(r.postData());assert.equal(body.expectedRevision,batch.revision);assert.ok(body.requestId)
          batch={...batch,revision:batch.revision+1,acquisitionStatus:body.action==='resume' ? 'collecting' : 'ended'};data=batch
        }else if(/^\/pages\/[^/]+\/image$/.test(photoPath) && r.method()==='GET'){
          return void r.respond({status:200,contentType:'image/png',body:photoPath.split('/')[2]===pageId ? image : secondImage})
        }else if(/^\/pages\/[^/]+\/locate$/.test(photoPath) && r.method()==='POST'){
          const locatedPageId=photoPath.split('/')[2]
          const id=locatedPageId===pageId ? candidateId : `${candidateId}-2`
          batch={...batch,revision:batch.revision+1,candidates:[...batch.candidates,{id,revision:1,regions:[{pageId:locatedPageId,rect:{x:10,y:30,width:220,height:80}}],selected:true,status:'located',card:null,wrongQuestionId:null,sessionId:null,verification:null,recognitionEvidence:null,error:null}]};data=batch
        }else if(/^\/candidates\/[^/]+\/recognize$/.test(photoPath) && r.method()==='POST'){
          const id=photoPath.split('/')[2]
          const current=batch.candidates.find(item=>item.id===id);assert.equal(JSON.parse(r.postData()).expectedRevision,current.revision)
          const candidate={...current,revision:current.revision+2,status:'ready',card,rawCard:card,verification:null,recognitionEvidence:{complete:true,missing:[],answerStatus:'blank',source:'image'}}
          batch={...batch,revision:batch.revision+2,candidates:batch.candidates.map(item=>item.id===id ? candidate : item)};data=candidate
        }else if(/^\/candidates\/[^/]+\/verify$/.test(photoPath) && r.method()==='POST'){
          const id=photoPath.split('/')[2],body=JSON.parse(r.postData()),current=batch.candidates.find(item=>item.id===id)
          assert.equal(body.expectedRevision,current.revision);assert.equal(body.expectedBatchRevision,batch.revision);assert.equal(batch.acquisitionStatus,'ended');assert.ok(body.requestId)
          assert.deepEqual(body.verification,{complete:true,structureConfirmed:true,missing:[],answerStatus:'blank',source:'image'})
          batch={...batch,revision:batch.revision+1,candidates:batch.candidates.map(item=>item.id===id ? {...item,revision:item.revision+1,verification:body.verification} : item)};data=batch
        }else if(photoPath===`/batches/${batchId}/collect` && r.method()==='POST'){
          const body=JSON.parse(r.postData());assert.equal(body.expectedBatchRevision,batch.revision);assert.equal(body.targetNotebookId,null);assert.ok(body.requestId)
          assert.deepEqual(body.candidates,batch.candidates.map(item=>({id:item.id,expectedRevision:item.revision})));assert.ok(batch.candidates.every(item=>item.verification?.complete&&item.verification.structureConfirmed&&!item.verification.missing.length))
          batch={...batch,revision:batch.revision+1,status:'completed',candidates:batch.candidates.map((item,index)=>({...item,revision:item.revision+1,status:'collected',wrongQuestionId:71+index}))};data=batch.candidates.map(item=>({candidateId:item.id,wrongQuestionId:item.wrongQuestionId,error:null}))
        }else if(photoPath===`/batches/${batchId}` && r.method()==='PATCH'){
          const body=JSON.parse(r.postData());assert.equal(body.expectedRevision,batch.revision);assert.ok(body.requestId)
          batch={...batch,revision:batch.revision+1,targetNotebookId:body.targetNotebookId};data=batch
        }else if(photoPath===`/batches/${batchId}/presentation` && r.method()==='POST'){
          batch={...batch,revision:batch.revision+1,viewState:JSON.parse(r.postData()).viewState};data=batch
        }else if(photoPath===`/batches/${batchId}` && r.method()==='GET'){
          data=batch
        }else{
          unexpected.push(`${r.method()} ${path}`)
          return void r.respond({status:404,contentType:'application/json',body:JSON.stringify({message:'Unexpected photo fixture request'})})
        }
      }
      if(path==='/api/student/wrong-question-uploads' || path.includes('/coaching'))unexpected.push(`${r.method()} ${path}`)
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.setViewport({width:390,height:844})
    checkpoint='open wrong book'
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('.mobile-capture-button')
    await page.click('.mobile-capture-button')
    await page.waitForSelector('.photo-camera', { visible: true })
    assert.equal(new URL(page.url()).pathname, '/student/photo-study')
    assert.equal(new URL(page.url()).searchParams.get('mode'), 'collect')
    assert.equal(new URL(page.url()).searchParams.get('collectionStyle'), null)
    assert.equal(await page.$('.mode-switch'),null,'采集和核对复用正式拍题页，不引入额外步骤导航')
    checkpoint='open photo study'
    await page.goto(`${base}/student/photo-study`)
    await page.waitForSelector('.photo-camera', { visible: true })
    assert.equal(writes.length,0,'进入拍题不创建批次或触发识别')
    for(const size of [{width:320,height:700},{width:390,height:844},{width:667,height:375}]){
      await page.setViewport(size)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      assert.ok(await page.$eval('.camera-actions',e=>{const rect=e.getBoundingClientRect();return rect.top>=0&&rect.bottom<=innerHeight+1}),'相册和拍照控件在视口内')
    }
    await page.setViewport({width:390,height:844})
    checkpoint='album file chooser'
    const [picker]=await Promise.all([page.waitForFileChooser(),page.click('[aria-label="从相册选图"]')])
    assert.equal(await page.$eval('.photo-camera input[type=file]',e=>e.multiple),true)
    await picker.accept([source,secondSource])
    checkpoint='upload and locate two images'
    await page.waitForSelector('.capture-pages .region-stage img')
    await page.waitForFunction(()=>document.querySelector('.photo-header span')?.textContent.trim()==='2 页' && !!document.querySelector('.capture-pages .region-box:not(:disabled)'))
    assert.equal(await page.$('.photo-camera'),null,'上传成功即收起相机，直接在主图调整题框')
    assert.equal(batch.acquisitionStatus,'collecting')
    assert.deepEqual(writes.filter(item=>!item.path.endsWith('/presentation')).map(item=>item.path),['/batches',`/batches/${batchId}/pages`,`/batches/${batchId}/pages`,`/pages/${pageId}/locate`,`/pages/${pageId}-2/locate`],'多图采集仅自动框选，不提前结束采集、识别题面或进入学习')
    assert.equal(await page.$('.card-fields textarea'),null)
    assert.deepEqual(await page.$$eval('.capture-intent button',buttons=>buttons.map(button=>button.textContent.trim())),['解题','识别题目'])
    const captureRevision=batch.revision
    await page.click('.capture-pages .region-box.active'); await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle')
    await page.waitForSelector('.card-fields textarea')
    assert.equal(await page.$('.source-filter'),null,'普通修改题目只展开文字编辑')
    assert.equal(await page.$('.structure-tools'),null)
    assert.equal(await page.$('.region-fields'),null,'普通文字编辑不展开原图坐标')
    await page.click('.advanced-toggle'); await page.waitForSelector('.source-filter')
    await page.waitForSelector('.region-fields')
    await page.waitForSelector('.region-stage img')
    await page.waitForFunction(()=>document.querySelector('.card-actions button:not(:disabled)'))
    const businessWrites=writes.filter(item=>!item.path.endsWith('/presentation'))
    assert.deepEqual(businessWrites.map(item=>item.path), ['/batches',`/batches/${batchId}/pages`,`/batches/${batchId}/pages`,`/pages/${pageId}/locate`,`/pages/${pageId}-2/locate`,`/batches/${batchId}/acquisition`,`/candidates/${candidateId}-2/recognize`])
    assert.equal(businessWrites[0].body.mode,'teacher')
    assert.equal(businessWrites[0].body.targetNotebookId,null)
    assert.ok(businessWrites[0].body.requestId)
    assert.equal(businessWrites[3].body.expectedBatchRevision,3)
    assert.equal(businessWrites[4].body.expectedBatchRevision,4)
    assert.equal(businessWrites[5].body.action,'end')
    assert.equal(businessWrites[5].body.expectedRevision,captureRevision)
    assert.equal(businessWrites[6].body.expectedRevision,1)
    assert.equal(batch.candidates.find(item=>item.id===candidateId).status,'located','解题不额外识别未选中的第一页题目')
    assert.equal(batch.candidates.find(item=>item.id===candidateId).card,null)
    assert.equal(writes.filter(item=>item.path.endsWith('/recognize')).length,1)
    assert.equal(await page.$eval('.card-fields textarea',e=>e.value),card.title)
    assert.equal(writes.filter(item=>item.path.endsWith('/verify')||item.path.endsWith('/teacher')||item.path.endsWith('/collect')).length,0,'点题和编辑只展示识别结果，人工核对前不确认、建学习会话或收录')
    assert.equal(await page.$('.mobile-bottom-navigation'),null)
    assert.equal(await page.$('.photo-camera'),null)
    assert.equal(new URL(page.url()).searchParams.get('batch'),batchId)
    for(const size of [{width:320,height:700},{width:390,height:844},{width:667,height:375}]){
      await page.setViewport(size)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      assert.ok(await page.$eval('.region-stage img',e=>e.complete&&e.naturalWidth===240),'原图已解码可核对')
      assert.equal(await page.$$eval('.region-box',els=>els.length),1)
      assert.ok(await page.$eval('.batch-review',e=>e.getBoundingClientRect().width>200),'核对区域保留可用宽度')
    }
    checkpoint='first candidate selection presentation response'
    const firstSelectionSaved=page.waitForResponse(response=>response.url().endsWith('/presentation') && response.request().method()==='POST' && JSON.parse(response.request().postData()).viewState?.selectedCandidateId===candidateId)
    await page.click('.candidate-card:first-child .candidate-title'); await firstSelectionSaved
    checkpoint='second candidate selection presentation response'
    const restoredSelectionSaved=page.waitForResponse(response=>response.url().endsWith('/presentation') && response.request().method()==='POST' && JSON.parse(response.request().postData()).viewState?.selectedCandidateId===`${candidateId}-2`)
    await page.click('.candidate-card:last-child .candidate-title'); await restoredSelectionSaved
    assert.equal(batch.viewState.selectedCandidateId,`${candidateId}-2`,'切题后明确保存选中的原图与候选')
    checkpoint='reload selected candidate'
    await confirmedReload()
    await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle')
    await page.waitForSelector('.card-fields textarea')
    await page.waitForSelector('.region-stage img')
    assert.equal(await page.$eval('.card-fields textarea',e=>e.value),card.title,'刷新按批次恢复已识别题目')
    assert.equal(writes.filter(item=>!item.path.endsWith('/presentation')).length,7,'恢复批次不重复上传或识别')
    const shots=process.env.MOBILE_RELEASE_ARTIFACTS
    if(shots){await mkdir(shots,{recursive:true});await page.setViewport({width:390,height:844});await page.screenshot({path:join(shots,'photo-review-mobile.png')})}
    await page.setViewport({width:1440,height:1000})
    await page.waitForSelector('.inline-workspace', { visible: true })
    assert.equal(await page.$('.desktop-upload'),null,'核对题目时不重复显示采集表单')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.ok(await page.$eval('.batch-review',e=>e.getBoundingClientRect().left>=document.querySelector('.original-panel').getBoundingClientRect().right),'桌面保留原图与核对内容并排布局')
    await page.setViewport({width:390,height:844})
    await page.$$eval('.capture-intent button',buttons=>buttons.find(button=>button.textContent.trim()==='识别题目').click())
    await page.waitForSelector('.capture-recognize:not(:disabled)')
    assert.equal(writes.filter(item=>item.path.endsWith('/recognize')).length,1,'切换用途不自动识别')
    await page.click('.capture-recognize')
    await page.waitForFunction(()=>document.querySelectorAll('.photo-workspace .candidate-summary:not(:disabled)').length===2&&document.querySelector('.photo-workspace .manual-question'))
    assert.equal(batch.mode,'collect');assert.equal(batch.acquisitionStatus,'ended')
    assert.equal(writes.filter(item=>item.path.endsWith('/recognize')).length,2,'明确点击后识别剩余题目，已识别题不重复请求')
    assert.equal(await page.$('.capture-next'),null,'识别完成直接在原图旁核对，不再要求额外开始按钮')
    assert.deepEqual(await page.$$eval('.candidate-summary-text',els=>els.map(el=>el.textContent.trim())),[card.title,card.title],'两页识别结果均可在题目列表核对')
    for(const index of [1,2]){
      await page.$eval(`.candidate-card:nth-child(${index}) .candidate-summary`,button=>button.scrollIntoView({block:'center'}))
      await page.click(`.candidate-card:nth-child(${index}) .candidate-summary`)
      await page.waitForSelector(`.candidate-card:nth-child(${index}) .candidate-summary[aria-pressed="true"]:not(:disabled)`)
      assert.equal(await page.$eval('.manual-question .manual-title-preview',el=>el.textContent.trim()),card.title,'点题显示当前题目的完整识别结果')
      assert.equal(await page.$$eval('.manual-question',els=>els.length),1,'逐题核对时保留当前原图和题面')
    }
    assert.equal(writes.filter(item=>item.path.endsWith('/verify')||item.path.endsWith('/collect')).length,0,'完整结果仍等待用户明确确认收录')
    assert.equal(await page.$('.target-row'),null,'先进入总错题本，收录后再归档')
    assert.equal(batch.targetNotebookId,null)
    await page.waitForFunction(()=>document.querySelector('.review-footer button.primary')?.textContent.trim()==='加入错题本（2道）'&&!document.querySelector('.review-footer button.primary').disabled)
    checkpoint='collect response'
    const collectionResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith('/collect'))
    await page.click('.review-footer button.primary')
    assert.equal((await collectionResponse).status(),200)
    await page.waitForFunction(()=>document.querySelector('[aria-label="收录结果"] [role=status]')?.textContent.trim()==='已加入2题')
    assert.equal(await page.$('.photo-workspace,.batch-review'),null,'收录完成后显示明确结果，不能重复确认旧题')
    assert.deepEqual(batch.candidates.map(item=>({status:item.status,wrongQuestionId:item.wrongQuestionId})),[{status:'collected',wrongQuestionId:71},{status:'collected',wrongQuestionId:72}],'两个题目都持有收录记录')
    assert.equal(writes.filter(item=>item.path.endsWith('/verify')).length,2,'最终明确动作核对两个当前题面版本')
    assert.equal(writes.filter(item=>item.path.endsWith('/collect')).length,1);assert.equal(batch.status,'completed');assert.equal(batch.pages.length,2)
    assert.equal(new URL(page.url()).pathname,'/student/photo-study');assert.equal(new URL(page.url()).searchParams.get('batch'),batchId,'收录结束保留原批次结果')
    checkpoint='reload completed batch response'
    const restored=(await (await confirmedReload({waitUntil:'domcontentloaded'})).json()).data
    assert.equal(restored.status,'completed','刷新读取服务端已完成批次')
    assert.deepEqual(restored.candidates.map(item=>item.wrongQuestionId),[71,72],'刷新恢复两个已收录身份')
    await page.waitForFunction(()=>document.querySelector('[aria-label="收录结果"] [role=status]')?.textContent.trim()==='已加入2题')
    assert.equal(await page.$('.photo-workspace,.batch-review'),null,'刷新恢复完成结果，不重新展开已锁定题目')
    assert.equal(writes.filter(item=>item.path.endsWith('/verify')).length,2,'刷新不重复核对')
    assert.equal(writes.filter(item=>item.path.endsWith('/collect')).length,1,'刷新不重复收录')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.deepEqual(unexpected,[])
  }catch(error){console.error(JSON.stringify({case:'mobile-multi-image-review',checkpoint,events,pageErrors,writes:writes.map(item=>item.path),unexpected,page:page&&!page.isClosed()?await page.evaluate(()=>({path:location.pathname,body:document.body.innerText.slice(-2500)})):null}));throw error}finally{process.off('unhandledRejection',unhandled);await browser.close();await rm(temp,{recursive:true,force:true})}
})
