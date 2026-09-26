import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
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
      await page.waitForSelector('.mobile-tools-page', { visible: true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.ok(await page.$eval('.mobile-bottom-navigation', e => e.getBoundingClientRect().bottom <= innerHeight + 1))
      await page.click('.mobile-bottom-navigation button:nth-child(2)')
      await page.waitForSelector('.chat-input', { visible: true })
      assert.ok(await page.$eval('.composer-shell', e => e.getBoundingClientRect().bottom <= document.querySelector('.mobile-bottom-navigation').getBoundingClientRect().top + 1))
      await page.goBack()
      await page.waitForSelector('.mobile-tools-page', { visible: true })
    }
    await page.setViewport({ width: 390, height: 844 })
    const shots = process.env.MOBILE_RELEASE_ARTIFACTS
    if (shots) {
      await mkdir(shots, { recursive: true })
      await page.screenshot({ path: join(shots, 'public-mobile-home.png') })
      await page.click('.mobile-bottom-navigation button:nth-child(2)')
      await page.waitForSelector('.chat-input', { visible: true })
      await page.screenshot({ path: join(shots, 'public-mobile-chat.png') })
      await page.goBack()
    }
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['首页', 'AI 教练', '错题本', '我的'])
    assert.equal(await page.$('.home-navigation'), null, '不再套用桌面三栏体验导航')
    await page.click('.mobile-bottom-navigation button:nth-child(4)')
    await page.waitForSelector('.mobile-guest-profile', { visible: true })
    await page.click('.mobile-guest-profile button')
    await page.waitForSelector('#login-account', { visible: true })
    assert.equal(await page.$eval('.register-link', e => e.getAttribute('href')), '/register', '首页注册返回学习首页，不误入体验对话')
    await page.type('#login-account', 'synthetic-student')
    await page.type('#login-password', 'synthetic-password')
    await page.click('.el-dialog button[type=submit]')
    await page.waitForFunction(() => location.pathname === '/student/mobile-tools')
    assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['首页', 'AI 教练', '错题本', '我的'])
    await page.goto(base)
    await page.waitForFunction(() => location.pathname === '/student/mobile-tools')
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
      assert.equal(new URL(page.url()).pathname, '/student/mobile-tools')
      assert.deepEqual(await page.$$eval('.mobile-bottom-navigation button', els => els.map(e => e.textContent.trim())), ['首页', 'AI 教练', '错题本', '我的'])
      assert.equal(await page.$eval('.mobile-tools-page input[type=file]', e => e.hasAttribute('capture')), false)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await page.click('.mobile-bottom-navigation button:nth-child(3)')
      await page.waitForSelector('.mobile-capture-button')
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
      if(path==='/api/student/wrong-question-uploads'){uploads++;data={wrongQuestionId:12}}
      if(path.endsWith('/coaching'))data=state
      if(path.endsWith('/coaching/action')){const body=JSON.parse(r.postData());if(body.targetStage){state.conversation.stage=body.targetStage;state.conversation.revision++}data=state}
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.setViewport({width:390,height:844})
    await page.goto(`${base}/student/mobile-tools`)
    await page.waitForSelector('.camera-dock')
    const [picker]=await Promise.all([page.waitForFileChooser(),page.click('.camera-dock')])
    await picker.accept([source])
    await page.waitForSelector('.image-picker.has-file')
    await page.click('.footer-actions .primary')
    await page.waitForSelector('.wrong-coach .conversation')
    assert.equal(uploads,1)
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
