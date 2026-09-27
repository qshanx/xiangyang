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
    for (const viewport of [{width:320,height:740},{width:390,height:844},{width:667,height:375}]) {
      await page.setViewport(viewport)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.equal(await page.$eval('.mobile-capture-button', e => getComputedStyle(e).position), 'static')
      await page.click('.mobile-subject-book')
      await page.waitForSelector('.list-empty', {visible:true})
      await page.click('.mobile-list-heading button')
      await page.waitForSelector('.mobile-book-overview', {visible:true})
    }
    await page.setViewport({width:1440,height:1000})
    assert.equal(await page.$eval('.mobile-book-overview', e => getComputedStyle(e).display), 'none')
    await page.waitForSelector('.book-toolbar .upload', {visible:true})
    assert.equal(await page.$$eval('.statuses button', els => els.filter(e => e.getBoundingClientRect().width > 0).length), 3)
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
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{id:1,name:'数学',count:108},{id:2,name:'语文',count:0},{id:3,name:'英语',count:0},{id:4,name:'科学',count:1}]
        : path === '/api/student/wrong-questions' ? Array.from({ length: 110 }, (_, i) => ({ id: 12 + i, questionId: 12 + i, notebookId:i === 109 ? null : i === 108 ? 4 : 1, subject: i === 109 ? '' : i === 108 ? '科学' : '数学', title: '计算 2 + 3', resolved: i === 107, wrongCount: 1, knowledgePoints: ['加法'] })) : []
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
    if (process.env.MOBILE_RELEASE_ARTIFACTS) { await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, { recursive: true }); await page.screenshot({ path: join(process.env.MOBILE_RELEASE_ARTIFACTS, 'student-wrongbook-home.png') }) }
    await page.click('.mobile-book-statuses button:nth-child(2)')
    await page.waitForSelector('.question-row', { visible:true })
    assert.equal(await page.$$('.question-row').then(es => es.length), 1)
    await page.goBack()
    await page.waitForSelector('.mobile-book-overview', { visible:true })
    const books = await page.$$('.mobile-subject-book')
    await books[3].click()
    await page.waitForSelector('.question-row', { visible:true })
    assert.equal(await page.$$('.question-row').then(es => es.length), 1)
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('.mobile-book-overview', { visible:true })
    await page.click('.mobile-subject-book:nth-child(2)')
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
    assert.equal(await page.$$eval('.statuses button', els => els.filter(e => e.getBoundingClientRect().width > 0).length), 2)
    assert.equal(await page.$eval('.header-actions .subject-filter', e => getComputedStyle(e).display), 'none')
    await page.click('[aria-label="搜索错题"]')
    await page.waitForSelector('.mobile-search-row select', { visible: true })
    await page.select('.mobile-search-row select', '数学')
    await page.click('.mobile-search-row button')
    await page.click('.question-row')
    await page.waitForSelector('[data-testid="learn-question"]', {visible:true})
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
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['AI 教练', '错题本', '工具', '我的'])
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
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['AI 教练', '错题本', '工具', '我的'])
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
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['AI 教练', '错题本', '工具', '我的'])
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
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-release-fixture'))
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
      assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['AI 教练', '错题本', '工具', '我的'])
      await page.click('.mobile-bottom-navigation button:nth-child(3)')
      await page.waitForSelector('.mobile-tools-page', { visible: true })
      assert.equal(await page.$('.mobile-tools-page input[type=file]'), null, '工具页不再承担拍照上传')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.equal(await page.$eval('.entry-grid button:nth-child(2)', e => e.textContent.trim()), '词汇学习')
      await page.click('.entry-grid button:nth-child(2)')
      await page.waitForSelector('.vocabulary-coach', { visible:true })
      assert.equal(new URL(page.url()).pathname, '/student/ai-teacher/vocabulary', '工具页复用背单词正式路由，不另造模块')
      await page.goBack()
      await page.waitForSelector('.mobile-tools-page', { visible:true })
      await page.click('.mobile-bottom-navigation button:nth-child(2)')
      await page.waitForSelector('.mobile-capture-button')
      await page.click('.mobile-book-statuses button')
      await page.waitForSelector('.mobile-list-heading', { visible:true })
      await page.click('[aria-label="搜索错题"]')
      await page.waitForSelector('.mobile-search-row input')
      await page.type('.mobile-search-row input', '三角形')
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

test('手机拍题保存接入最新接口，四步全屏菜单、原题和草稿保持可用', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless:true, args:['--no-sandbox'] })
  const temp = await mkdtemp(join(tmpdir(),'mobile-release-'))
  const source = join(temp,'question.png')
  await writeFile(source,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=','base64'))
  const state = { wrongQuestionId:12, question:{title:'计算 2 + 3',subject:'数学',options:[],userAnswer:'4'}, messages:[], learningMap:{content:'先核对题目条件，再逐步检查。'}, conversation:{sessionId:'mobile-test',revision:1,stage:'guide',drafts:{},collection:{status:'idle',through:0},messages:['guide','explain','practice','review'].map(stage=>({id:stage,role:'assistant',content:'说说你的想法，再动手练习。',stage,status:'complete'}))} }
  let uploads=0
  try {
    const page=await browser.newPage();page.setDefaultTimeout(8000)
    await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','mobile-release-fixture'))
    await page.setRequestInterception(true)
    page.on('request',r=>{
      const path=new URL(r.url()).pathname
      if(!path.startsWith('/api/'))return void r.continue()
      let data=[]
      if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
      if(path==='/api/student/wrong-question-uploads'){
        uploads++
        assert.equal(r.method(),'POST')
        assert.match(r.headers()['content-type'],/multipart\/form-data/)
        if(uploads===1){void r.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'测试网络中断，请重试'})});return}
        data={wrongQuestionId:12}
      }
      if(path.endsWith('/coaching'))data=state
      if(path.endsWith('/coaching/action')){const body=JSON.parse(r.postData());if(body.targetStage){state.conversation.stage=body.targetStage;state.conversation.revision++}data=state}
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.setViewport({width:390,height:844})
    await page.goto(`${base}/student/mobile-tools`)
    await page.waitForSelector('.primary-tools button')
    await page.click('.primary-tools button')
    await page.waitForSelector('.mobile-capture-button')
    assert.equal(new URL(page.url()).pathname,'/student/wrong-book')
    assert.equal(await page.$eval('input[aria-label="拍照或选择错题图片"]',e=>e.getAttribute('capture')),'environment')
    const [cameraPicker]=await Promise.all([page.waitForFileChooser(),page.click('.mobile-capture-button')])
    await cameraPicker.accept([source])
    await page.waitForSelector('.image-picker.has-file')
    await page.click('.picker-action.remove')
    await page.click('[aria-label="关闭上传错题"]')
    const [cancelPicker]=await Promise.all([page.waitForFileChooser(),page.click('.mobile-capture-button')])
    await cancelPicker.cancel()
    await page.waitForSelector('.picker-action', {visible:true})
    const [picker]=await Promise.all([page.waitForFileChooser(),page.click('.picker-action')])
    await picker.accept([source])
    await page.waitForSelector('.image-picker.has-file')
    await page.click('.footer-actions .primary')
    await page.waitForSelector('.dialog .error')
    assert.ok(await page.$('.image-picker.has-file'),'上传失败后保留原图且允许重试')
    await page.click('.footer-actions .primary')
    await page.waitForSelector('.wrong-coach .conversation')
    assert.equal(uploads,2)
    assert.equal(await page.$('.mobile-capture-button'),null,'离开错题本后移除悬浮拍照入口')
    assert.equal(await page.$('.mobile-bottom-navigation'),null)
    for(const size of [{width:320,height:700},{width:390,height:844},{width:667,height:375}]){
      await page.setViewport(size)
      for(let step=0;step<4;step++){
        await page.click('.mobile-step-button')
        await page.click(`.phase-steps button:nth-child(${step+1})`)
        await page.waitForFunction(n=>document.querySelector('.mobile-step-button')?.textContent.includes(`${n}/4`),{},step+1)
        assert.equal(await page.$eval('.phase-steps',e=>getComputedStyle(e).display),'none')
        assert.ok(await page.$eval('.conversation',e=>e.clientHeight>120),'对话保留实际可用空间')
        assert.ok(await page.$eval('.input-row',e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1}),'输入框始终可见')
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      }
      await page.type('textarea[aria-label="给教练的消息"]','保留草稿')
      await page.click('.mobile-source-button')
      await page.waitForSelector('.source-panel.mobile-open')
      await page.keyboard.press('Escape')
      assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',e=>e.value),'保留草稿')
      await page.$eval('textarea[aria-label="给教练的消息"]',e=>{e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))})
    }
    const shots=process.env.MOBILE_RELEASE_ARTIFACTS
    if(shots){await mkdir(shots,{recursive:true});await page.setViewport({width:390,height:844});await page.screenshot({path:join(shots,'four-step-mobile.png')})}
    await page.setViewport({width:1440,height:1000})
    assert.equal(await page.$eval('.mobile-step-button',e=>getComputedStyle(e).display),'none')
    assert.ok(await page.$eval('.source-panel',e=>e.getBoundingClientRect().width>100))
    assert.notEqual(await page.$eval('.phase-steps',e=>getComputedStyle(e).display),'none')
  }finally{await browser.close();await rm(temp,{recursive:true,force:true})}
})
