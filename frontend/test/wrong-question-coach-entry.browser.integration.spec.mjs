import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

const question = {
  id: 7, questionId: 7, resolved: false, coachingStarted: false,
  title: '已收录的错题', questionType: 'short_answer', subject: '数学',
  sourceCourseName: '', sourceLessonTitle: '', knowledgePoints: ['全等三角形'], options: [],
  userAnswer: 'BD=CD', correctAnswer: '', analysis: '', errorReason: '',
  createdAt: '2026-09-05T00:00:00.000Z', wrongCount: 1,
}

const coachSnapshot = {
  wrongQuestionId: 12, version: 1, phase: 'guide',
  messages: [{ role: 'assistant', content: '先说说你卡在哪一步。' }],
  question: { title: '识别后的错题', type: 'short_answer', subject: '数学', options: [], knowledgePoints: ['全等三角形'], userAnswer: 'BD=CD', diagram: { type: 'geometry', points: [{ id: 'A', label: 'A', x: 70, y: 14, labelPosition: 'ne' }, { id: 'B', label: 'B', x: 22, y: 82, labelPosition: 'sw' }, { id: 'C', label: 'C', x: 88, y: 82, labelPosition: 'se' }, { id: 'D', label: 'D', x: 58, y: 82, labelPosition: 's' }, { id: 'E', label: 'E', x: 64, y: 48, labelPosition: 'e' }, { id: 'F', label: 'F', x: 18, y: 14, labelPosition: 'nw' }], segments: [{ from: 'A', to: 'B' }, { from: 'A', to: 'C' }, { from: 'B', to: 'C' }, { from: 'A', to: 'D' }, { from: 'C', to: 'E' }, { from: 'E', to: 'F', style: 'dashed' }, { from: 'A', to: 'F' }, { from: 'B', to: 'F' }], parallelGroups: [[{ from: 'A', to: 'F' }, { from: 'B', to: 'C' }]], equalGroups: [[{ from: 'A', to: 'F' }, { from: 'B', to: 'D' }]], midpoints: [{ point: 'E', on: { from: 'A', to: 'D' } }] } },
  training: null,
}

test('错题确认接口返回字符串编号时，Chrome 中仍直达 AI 教练', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const fixtureDir = await mkdtemp(join(tmpdir(), 'wrong-question-coach-entry-'))
  const fixturePath = join(fixtureDir, 'question.png')
  await writeFile(fixturePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=', 'base64'))
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrong-question-coach-entry-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request))

    await page.goto(`${baseUrl}/student/wrong-book`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForFunction(() => document.body.innerText.includes('已收录的错题'))
    await clickButton(page, '＋ 上传错题')
    const input = await page.waitForSelector('input[aria-label="选择错题图片"]')
    await input.uploadFile(fixturePath)
    await clickButton(page, '开始识别')
    await page.waitForFunction(() => document.body.innerText.includes('核对题目'))
    await clickButton(page, '确认并开始辅导')

    await page.waitForFunction(() => window.location.pathname === '/student/ai-teacher/wrong-question/12')
    await page.waitForFunction(() => document.body.innerText.includes('错题辅导'))
    await page.waitForFunction(() => document.body.innerText.includes('标准示意图'))
    assert.equal(await page.$$eval('svg[aria-label="按确认条件绘制的标准几何示意图"] line', elements => elements.length), 8)
    assert.equal(new URL(page.url()).pathname, '/student/ai-teacher/wrong-question/12')
  } finally {
    await browser.close()
    await rm(fixtureDir, { recursive: true, force: true })
  }
})

test('错题辅导输入框按 Enter 发送，Shift+Enter 只换行', { skip: skipReason, timeout: 10_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const requests = []
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrong-question-coach-enter-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests))

    await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/12`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    const textarea = await page.waitForSelector('#coach-message')
    const submitRequest = page.waitForRequest(request => new URL(request.url()).pathname === '/api/student/wrong-questions/12/coaching/messages', { timeout: 1_000 })
      .then(() => true, () => false)
    await textarea.type('2 AB')
    await page.keyboard.press('Enter')
    assert.equal(await submitRequest, true, 'Enter 应直接发送给教练')
    await page.waitForFunction(() => document.body.innerText.includes('已收到你的思路'))

    await textarea.type('第一行')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Enter')
    await page.keyboard.up('Shift')
    await textarea.type('第二行')
    assert.equal(await page.$eval('#coach-message', element => element.value), '第一行\n第二行')
    assert.equal(requests.filter(request => request.path.endsWith('/coaching/messages')).length, 1, 'Shift+Enter 不应额外发送')
  } finally {
    await browser.close()
  }
})

test('上传错题后完成引导、复述和五题练习，即使有错题也进入反思回顾', { skip: skipReason, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const fixtureDir = await mkdtemp(join(tmpdir(), 'wrong-question-four-step-'))
  const fixturePath = join(fixtureDir, 'question.png')
  await writeFile(fixturePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=', 'base64'))
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrong-question-four-step-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockFourStepCoachApi(request))

    await page.goto(`${baseUrl}/student/wrong-book`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await clickButton(page, '＋ 上传错题')
    await (await page.waitForSelector('input[aria-label="选择错题图片"]')).uploadFile(fixturePath)
    await clickButton(page, '开始识别')
    await page.waitForFunction(() => document.body.innerText.includes('核对题目'))
    await clickButton(page, '确认并开始辅导')
    await page.waitForSelector('#coach-message')

    await (await page.$('#coach-message')).type('我先看中间项的符号。')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('费曼复述'))
    await (await page.$('#coach-message')).type('首尾是平方项，中间项要核对符号；我原来漏看了负号，下次会展开检查。')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('开始 5 题练习'))
    await clickButton(page, '开始 5 题练习')
    await page.waitForFunction(() => document.body.innerText.includes('变式 1 / 5'))
    for (const [index, questionId] of [101, 102, 103, 104, 105].entries()) {
      await page.click(`input[name="practice-${questionId}"][value="${questionId === 102 ? 'B' : 'A'}"]`)
      if (index < 4) await clickButton(page, '下一题 →')
    }
    await clickButton(page, '提交本轮练习')
    await page.waitForFunction(() => document.body.innerText.includes('本轮练习已完成'))
    assert.equal(new URL(page.url()).pathname, '/student/ai-teacher/wrong-question/12')
    assert.equal(await page.$eval('.phase-steps .active', element => element.textContent?.includes('反思回顾')), true)
    assert.equal(await page.$('#coach-message'), null, '进入反思回顾后不应返回引导输入框')
    assert.match(await page.$eval('.reflection-panel', element => element.textContent || ''), /变式 2 · 再巩固/)

    await (await page.$('.reflection-panel textarea')).type('我漏看了中间项的负号，下次先展开检查。')
    await clickButton(page, '保存反思')
    await page.waitForFunction(() => document.body.innerText.includes('反思已保存，可以返回错题本。'))
  } finally {
    await browser.close()
    await rm(fixtureDir, { recursive: true, force: true })
  }
})

async function clickButton(page, label) {
  await page.waitForFunction(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value && getComputedStyle(button).display !== 'none'), {}, label)
  await page.evaluate(value => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === value && getComputedStyle(item).display !== 'none')
    if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${value}`)
    button.click()
  }, label)
}

for (const initiallyStored of [true, false]) test(`原图${initiallyStored ? '读取' : '旧题补传'}、放大及刷新恢复，不丢辅导输入`, { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const fixtureDir = await mkdtemp(join(tmpdir(), 'wrong-question-original-'))
  const suppliedPhoto = process.env.SOURCE_IMAGE_BROWSER_PHOTO
  const fixturePath = join(fixtureDir, suppliedPhoto ? 'question.jpg' : 'question.png')
  const mimeType = suppliedPhoto ? 'image/jpeg' : 'image/png'
  const bytes = suppliedPhoto ? await readFile(suppliedPhoto) : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=', 'base64')
  await writeFile(fixturePath, bytes)
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  let stored = initiallyStored, reads = 0, writes = 0
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'private-original-test'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path === '/api/student/wrong-questions/12/coaching') return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { ...coachSnapshot, question: { ...coachSnapshot.question, hasSourceImage: stored } } }) })
      if (path === '/api/student/wrong-questions/12/source-image') {
        assert.match(request.headers().authorization || '', /^Bearer /, '原图读取和补传必须携带身份')
        if (request.method() === 'POST') {
          writes++
          if (!(request.headers()['content-type'] || '').startsWith('multipart/form-data; boundary=')) return void request.respond({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: '补图必须通过 multipart 文件上传' }) })
          stored = true; return void request.respond({ status: 201, contentType: 'application/json', body: '{}' })
        }
        reads++
        return void request.respond({ status: 200, contentType: mimeType, headers: { 'Cache-Control': 'private, no-store' }, body: bytes })
      }
      void mockApi(request)
    })
    await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/12`, { waitUntil: 'domcontentloaded' })
    await (await page.waitForSelector('#coach-message')).type('这段思路还没有发送')
    await page.waitForFunction(() => document.body.innerText.includes('标准示意图'))
    assert.equal(await page.$$eval('svg[aria-label="按确认条件绘制的标准几何示意图"] line', elements => elements.length), 8)
    if (!initiallyStored) {
      await (await page.waitForSelector('input[aria-label="补传错题原图"]')).uploadFile(fixturePath)
      assert.equal(writes, 0, '选图不会未经确认直接存储')
      await clickButton(page, '确认补传原图')
      await page.waitForFunction(() => !!document.querySelector('button[aria-label="放大查看原图"]'))
      assert.equal(writes, 1)
    }
    await page.waitForFunction(() => { const img = document.querySelector('img[alt="上传的错题原图，含题目图形"]'); return img?.complete && img.naturalWidth > 0 })
    await page.click('button[aria-label="放大查看原图"]')
    await page.waitForSelector('dialog[open]')
    await page.keyboard.press('Escape')
    assert.equal(await page.$eval('#coach-message', e => e.value), '这段思路还没有发送')
    assert.equal(await page.$$eval('dialog[open]', els => els.length), 0)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('button[aria-label="放大查看原图"]')
    assert.equal(reads, 2, '刷新重新鉴权读取原图')
    if (process.env.SOURCE_IMAGE_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.SOURCE_IMAGE_SCREENSHOT_DIR, `original-${initiallyStored ? 'stored' : 'supplemented'}-desktop.png`) })
    await page.setViewport({ width: 390, height: 844 })
    await page.click('aside summary')
    await page.click('button[aria-label="放大查看原图"]')
    await page.waitForSelector('dialog[open]')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, '手机不横向溢出')
    assert.equal(await page.$eval('dialog[open]', e => e.getBoundingClientRect().width <= window.innerWidth), true)
    if (process.env.SOURCE_IMAGE_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.SOURCE_IMAGE_SCREENSHOT_DIR, `original-${initiallyStored ? 'stored' : 'supplemented'}-mobile.png`) })
    assert.match(await page.$eval('.messages', e => e.textContent), /先说说你卡在哪一步/)
  } finally { await browser.close(); await rm(fixtureDir, { recursive: true, force: true }) }
})

async function mockApi(request, requests = []) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  const method = request.method()
  requests.push({ method, path })
  if (path === '/api/student/wrong-question-uploads/stream' && method === 'POST') {
    return request.respond({
      status: 200,
      contentType: 'text/event-stream',
      body: 'event: first_content\ndata: {}\n\nevent: done\ndata: {"draftId":"draft-12","recognized":{"title":"识别后的错题","userAnswer":"BD=CD","type":"short_answer","subject":"数学","knowledgePoints":["全等三角形"],"difficulty":2,"options":[]}}\n\n',
    })
  }
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/wrong-questions') data = [question]
  else if (path === '/api/student/wrong-question-uploads/confirm' && method === 'POST') data = { wrongQuestionId: '12' }
  else if (path === '/api/student/wrong-questions/12/coaching') data = coachSnapshot
  else if (path === '/api/student/wrong-questions/12/coaching/messages' && method === 'POST') data = {
    ...coachSnapshot,
    messages: [...coachSnapshot.messages, { role: 'user', content: '2 AB' }, { role: 'assistant', content: '已收到你的思路' }],
  }
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

function mockFourStepCoachApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const messages = [{ role: 'assistant', content: '先说说你卡在哪一步。' }]
  const questions = [101, 102, 103, 104, 105].map(id => ({ id, title: `变式题 ${id}`, options: [{ label: 'A', content: '正确选项' }, { label: 'B', content: '另一选项' }] }))
  const results = questions.map(question => ({ questionId: question.id, correct: question.id !== 102, correctAnswer: 'A', analysis: `变式题 ${question.id} 的解析` }))
  const snapshot = () => ({
    wrongQuestionId: 12,
    version: fourStepState.version,
    phase: fourStepState.phase,
    messages,
    question: { title: '分解因式 x²-6x+9', type: 'single_choice', subject: '数学', options: [], knowledgePoints: ['完全平方公式'], userAnswer: 'B' },
    training: fourStepState.training ? { attempt: 1, questions } : null,
    ...(fourStepState.phase === 'review' ? { results, reflection: fourStepState.reflection } : {}),
  })
  const reply = () => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: snapshot() }) })
  const path = url.pathname
  if (path === '/api/auth/me') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { activeRole: 'student', availableRoles: ['student'] } }) })
  if (path === '/api/student/wrong-questions') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [question] }) })
  if (path === '/api/student/wrong-question-uploads/stream') return request.respond({ status: 200, contentType: 'text/event-stream', body: 'event: first_content\ndata: {}\n\nevent: done\ndata: {"draftId":"draft-12","recognized":{"title":"分解因式 x²-6x+9","userAnswer":"B","type":"single_choice","subject":"数学","knowledgePoints":["完全平方公式"],"difficulty":2,"options":[]}}\n\n' })
  if (path === '/api/student/wrong-question-uploads/confirm') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { wrongQuestionId: '12' } }) })
  if (path === '/api/student/wrong-questions/12/coaching/messages') {
    fourStepState.phase = fourStepState.phase === 'guide' ? 'explain' : 'practice'
    fourStepState.version++
    return reply()
  }
  if (path === '/api/student/wrong-questions/12/coaching/practice') {
    fourStepState.training = true
    fourStepState.version++
    return reply()
  }
  if (path === '/api/student/wrong-questions/12/coaching/practice/submit') {
    fourStepState.phase = 'review'
    fourStepState.training = false
    fourStepState.version++
    return reply()
  }
  if (path === '/api/student/wrong-questions/12/coaching/reflection') {
    fourStepState.reflection = '我漏看了中间项的负号，下次先展开检查。'
    fourStepState.version++
    return reply()
  }
  if (path === '/api/student/wrong-questions/12/coaching') return reply()
  return request.respond({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: `unhandled ${path}` }) })
}

const fourStepState = { phase: 'guide', training: false, reflection: '', version: 1 }

for (const cancel of [false, true]) test(`识图${cancel ? '关闭取消' : '超时'}后保留原图并只在手动重试时重新请求`, { skip: skipReason, timeout: 20000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const dir=await mkdtemp(join(tmpdir(),'recognition-retry-'));const imagePath=join(dir,'retry-question.png')
 await writeFile(imagePath,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=','base64'))
 const browser=await puppeteer.launch({executablePath:chromeExecutablePath,headless:true,args:['--no-sandbox']})
 try {
  const page=await browser.newPage();await page.setViewport({width:390,height:844})
  await page.evaluateOnNewDocument(cancel=>{
   localStorage.setItem('xy-token','recognition-retry-test');window.recognitionCalls=0;window.recognitionAborts=0
   const nativeFetch=window.fetch.bind(window),nativeTimer=window.setTimeout.bind(window)
   if(!cancel)window.setTimeout=(fn,ms,...args)=>nativeTimer(fn,ms===50000?100:ms,...args)
   window.fetch=(url,init)=>{
    if(String(url).includes('/wrong-question-uploads/stream') && ++window.recognitionCalls===1) return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>{window.recognitionAborts++;reject(new DOMException('Aborted','AbortError'))},{once:true}))
    return nativeFetch(url,init)
   }
  },cancel)
  await page.setRequestInterception(true);page.on('request',request=>void mockApi(request))
  await page.goto(`${baseUrl}/student/wrong-book`,{waitUntil:'domcontentloaded'})
  await clickButton(page,'＋ 上传错题');await (await page.waitForSelector('input[aria-label="选择错题图片"]')).uploadFile(imagePath)
  await clickButton(page,'开始识别')
  if(cancel){await page.waitForFunction(()=>window.recognitionCalls===1);await page.click('button[aria-label="关闭上传错题"]');await clickButton(page,'＋ 上传错题')}
  else await page.waitForFunction(()=>document.body.innerText.includes('原图已保留'))
  assert.equal(await page.evaluate(()=>window.recognitionAborts),1)
  assert.equal(await page.evaluate(()=>window.recognitionCalls),1)
  assert.ok(await page.$('img[alt="待识别的错题原图"]'))
  await clickButton(page,cancel?'开始识别':'重试识别')
  await page.waitForFunction(()=>document.body.innerText.includes('核对题目'))
  assert.equal(await page.evaluate(()=>window.recognitionCalls),2)
  assert.ok(await page.$('img[alt="用于核对的错题原图"]'))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 } finally {await browser.close();await rm(dir,{recursive:true,force:true})}
})

test('管理员调用统计在手机宽度展示样本、筛选空态和错误重试', { skip: skipReason, timeout: 20000 }, async () => {
 const { default: puppeteer }=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chromeExecutablePath,headless:true,args:['--no-sandbox']})
 try {
  const page=await browser.newPage();await page.setViewport({width:390,height:844})
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','statistics-browser-test'))
  let fail=false
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());if(!url.pathname.startsWith('/api/'))return void request.continue()
   let data={}
   if(url.pathname==='/api/auth/me')data={activeRole:'admin_super',availableRoles:['admin_super'],permissions:['*']}
   else if(url.pathname==='/api/ai-models/call-statistics'){
    if(fail)return void request.respond({status:503,contentType:'application/json',body:'{}'})
    data={asOf:new Date().toISOString(),options:[{operation:'recognition',modelCode:'glm-5.3-flash'}],recent:[],groups:url.searchParams.get('days')==='1'?[]:[{operation:'recognition',modelCode:'glm-5.3-flash',route:'configured_endpoint',streaming:true,count:3,succeeded:2,failed:1,cancelled:0,averageMs:4000,p95Ms:8000,firstContentMs:300,firstContentSamples:2}]}
   }
   void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${baseUrl}/teacher/tokens`,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.body.innerText.includes('66.7%'))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await page.select('.filters select','1');await page.waitForFunction(()=>document.body.innerText.includes('暂无调用记录'))
  fail=true;await clickButton(page,'刷新');await page.waitForFunction(()=>document.body.innerText.includes('暂时无法读取'))
  fail=false;await clickButton(page,'重试');await page.waitForFunction(()=>document.body.innerText.includes('暂无调用记录'))
 } finally {await browser.close()}
})
