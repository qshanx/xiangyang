import { includeMobile } from './desktop-cases.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const scope = { grade: '七年级', edition: '人教版', volume: '上册' }, otherScope = { ...scope, grade: '八年级' }
const main = { itemRef: 'plan-item:1', candidateKey: 'lesson:1', sourceType: 'course_next_lesson', title: '继续学习：有理数的加法', description: '七年级数学 · 第一章', scheduledFor: null, priorityTier: 4, priorityReason: '当前课程的下一课', role: 'main', taskRef: 'daily-task:1', action: { kind: 'enter_task', target: { kind: 'course_lesson', lessonRef: 'lesson:1' } } }
const dashboard = { profile: { name: '小满', greeting: '早上好', gradeName: '七年级', learningGoal: '每天进步一点点' }, summary: { totalPracticeQuestions: 155, accuracy: 65, weekStudyMinutes: 90, streakDays: 3 }, today: { studyMinutes: 30 }, quickEntries: { courses: { count: 1 }, practice: { badge: '自主安排' }, teacherChat: { count: 0 }, wrongBook: { count: 2, badge: '2道待处理' }, profile: { completionRate: 100 } }, recentCourses: [] }
async function openTab(page, text) {
 if (!await page.$('.learning-tabs')) await page.locator('.course-actions .button-secondary').click()
 await page.evaluate(text => [...document.querySelectorAll('.learning-tabs button')].find(button => button.textContent.includes(text)).click(), text)
}
test('今日学习独立读取来源、接续指定教材、返回刷新且不假完成', { skip: !base || !chrome, timeout: 120000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try { for (const width of [1440]) {
  const page = await browser.newPage(); await page.setViewport({ width, height:width === 1440 ? 900 : 1100 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token','synthetic-today-test'))
  let resolved = false, failVocabulary = false, failPlan = false; const writes = [], wordRequests = [], wrongListRequests = []
  await page.setRequestInterception(true)
  page.on('request', req => {
   const url = new URL(req.url()), path = url.pathname
   if (!path.startsWith('/api/')) return void req.continue()
   if (req.method() !== 'GET') writes.push(path)
   let data = []
   if (path === '/api/auth/me') data = { activeRole:'student', availableRoles:['student'] }
   if (path === '/api/student/dashboard') data = dashboard
   if (path === '/api/student/today-learning') {
    if (failPlan) return void req.respond({status:503,contentType:'application/json',body:'{}'})
    data = { planRef:'learning-plan:1', localDate:'2026-09-20', timezone:'Asia/Shanghai', version:1, changeReason:'initial', mainItem:main, optionalItems:[{...main,itemRef:'plan-item:2',role:'optional',title:'复习：有理数的大小比较'}],coachAction:null }
   }
   if (path === '/api/student/wrong-questions') wrongListRequests.push(path)
   if (path === '/api/student/wrong-questions/summary') data = resolved
    ? { pendingCount: 0, resolvedCount: 2, nextWrongRef: null, nextWrongCoachingStarted: false }
    : { pendingCount: 2, resolvedCount: 0, nextWrongRef: 'wrong-question:2', nextWrongCoachingStarted: true }
   if (path === '/api/student/vocabulary/overview') {
    if (failVocabulary) return void req.respond({status:503,contentType:'application/json',body:'{}'})
    data = {scopes:[{...scope,dueCount:12,unfinishedCount:80,pausedCount:0},{...otherScope,dueCount:3,unfinishedCount:40,pausedCount:0}]}
   }
   if (path === '/api/student/vocabulary/scopes') data = [scope,otherScope].map(item => ({...item,lessons:[{code:'U1',title:'Unit 1',order:1,completed:false,locked:false}]}))
   if (path === '/api/student/vocabulary/plan') { wordRequests.push(Object.fromEntries(url.searchParams)); data = {status:'ready',lesson:{code:'U1',title:'Unit 1'},dueReviewCount:12,newWordCount:5,totalTaskCount:17,activeRound:null} }
   if (path === '/api/student/vocabulary/progress') data = { units:[{unitCode:'U1',unitTitle:'Unit 1',score:null,practicedWords:0,wordCount:1}],practicedWords:0,wordCount:1 }
   if (path === '/api/student/vocabulary/progress/units/U1') data = { unit:{unitCode:'U1',unitTitle:'Unit 1',score:null,practicedWords:0,wordCount:1,directions:[]},total:1,items:[] }
   if (path === '/api/student/family-agreements') data = {agreements:[]}
   void req.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${base}/student/dashboard#today-learning`); await page.addStyleTag({content:'* { scroll-behavior: auto !important; }'}); await page.waitForSelector('.current-item'); await page.evaluate(() => document.fonts.ready); await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true})
  await page.waitForFunction(() => document.querySelector('.wrong-card')?.textContent.includes('2题'))
  assert.match(await page.$eval('.today-time',el=>el.textContent),/0\.5小时/)
  assert.equal(await page.$eval('.dashboard-more', el => el.open), false, 'supplementary modules start folded')
  if (width === 1440) {
   const fits = await page.$eval('.content-body', el => el.scrollHeight <= el.clientHeight + 1)
   assert.ok(fits, 'the desktop overview fits in one 1440×900 viewport')
  }
  await page.locator('.dashboard-more summary').click()
  assert.ok(await page.$('.bottom-row .learning-insight'), 'supplementary learning content remains available')
  await page.locator('.dashboard-more summary').click()
  assert.equal(await page.$('.more-arrangements ul'),null)
  await page.locator('.more-toggle').click(); await page.waitForSelector('.more-arrangements li'); assert.equal(await page.$$eval('.more-arrangements li',els=>els.length),1); await page.locator('.more-toggle').click()
  assert.equal(await page.$eval('.wrong-card a.module-cell',el=>el.getAttribute('href')),'/student/wrong-book')
  await page.locator('.wrong-card .module-cell-action').click()
  assert.match(await page.$eval('.learning-tabs button[aria-current="page"]',el=>el.textContent.trim()),/^错题本/,'wrong card opens the wrong-question tab directly')
  await page.locator('.back-link').click(); await page.waitForSelector('.wrong-card')
  await page.locator('.words-card .module-cell-action').click()
  assert.match(await page.$eval('.learning-tabs button[aria-current="page"]',el=>el.textContent.trim()),/^单词复习/,'vocabulary card opens the words tab directly')
  await page.locator('.back-link').click(); await page.waitForSelector('.wrong-card')
  assert.ok(await page.$eval('.today-learning',el=>el.scrollWidth<=el.clientWidth+1),'fits mobile')
  if (process.env.TODAY_SCREENSHOT_DIR) { await mkdir(process.env.TODAY_SCREENSHOT_DIR,{recursive:true}); await page.$eval('.today-learning',el=>el.scrollIntoView({behavior:'instant',block:'start'})); const box = await (await page.$('.today-learning')).boundingBox(); await page.screenshot({captureBeyondViewport:false,clip:box,path:`${process.env.TODAY_SCREENSHOT_DIR}/today-learning-${width}.png`}) }
  await page.locator('.course-actions .button-secondary').click()
  assert.equal(await page.$eval('.learning-tabs button[aria-current="page"]',el=>el.textContent.trim()),'课程学习')
  await openTab(page,'错题本')
  assert.match(await page.$eval('.hub-panel a',el=>el.getAttribute('href')), /\/2.*from=today/)
  await openTab(page,'单词复习')
  assert.equal(await page.$('.hub-panel a'),null,'multiple textbooks require explicit choice')
  await page.select('.scope-picker select',JSON.stringify([scope.grade,scope.edition,scope.volume]))
  await page.waitForFunction(() => document.querySelector('.hub-panel')?.textContent.includes('12 个待复习'))
  await page.locator('.hub-panel a').click(); await page.waitForSelector('.word-map')
  assert.deepEqual(wordRequests.at(-1),{...scope,unitCode:'U1',continuous:'true'}); assert.match(await page.$eval('.word-map',el=>el.textContent),/Unit 1/)
  resolved=true; await page.locator('.today-return a').click()
  await page.waitForFunction(() => document.querySelector('.wrong-card')?.textContent.includes('0题'))
  await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true}); await page.waitForFunction(() => !document.querySelector('.refresh-arrangements')?.disabled)
  await openTab(page,'错题本'); assert.match(await page.$eval('.hub-panel a',el=>el.getAttribute('href')),/\/student\/wrong-book$/)
  await page.locator('.back-link').click()
  failVocabulary=true; await page.locator('.refresh-arrangements').click()
  await page.waitForFunction(() => document.querySelector('.words-card')?.textContent.includes('暂时无法读取'))
  assert.ok(await page.$('.current-item'),'source failures stay isolated')
  assert.doesNotMatch(await page.$eval('.words-card',el=>el.textContent),/当前没有到期单词/)
  await openTab(page,'单词复习')
  await page.waitForFunction(() => document.querySelector('.hub-panel')?.textContent.includes('单词进度暂时未加载'))
  assert.equal(await page.$('.hub-panel a'),null,'stale entry cleared')
  await page.locator('.back-link').click(); failPlan=true
  await page.locator('.refresh-arrangements').click()
  await page.waitForFunction(() => document.querySelector('.current-item')?.textContent.includes('课程与练习安排暂时未加载'))
  assert.ok(await page.$('.wrong-card'),'plan failure does not hide independent summaries')
  await openTab(page,'课程学习')
  await page.waitForFunction(() => document.querySelector('.hub-panel')?.textContent.includes('课程安排暂时未加载'))
  await openTab(page,'错题本'); assert.ok(await page.$('.hub-panel a'),'wrong-book navigation remains available when plan fails')
  assert.deepEqual(writes,[],'navigation does not issue completion writes')
  assert.deepEqual(wrongListRequests,[],'dashboard must show wrong-question counts from the summary, never download the full answer-bearing list'); await page.close()
 }} finally { await browser.close() }
})

test('今日学习先预览整册到期复习，开始后可刷新继续同一张已学词卡', { skip: !base || !chrome, timeout: 60000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-today-review'))
  const lessons = [{ code: 'U1', title: 'Unit 1', order: 1, completed: true }, { code: 'U2', title: 'Unit 2', order: 2, completed: false }]
  const orderedScope = { grade: '七年级', edition: '鲁教版', volume: '上册' }
  const reviewCard = { status: 'ready', learningMode: 'review', mode: 'review', roundId: 'review-round', roundUnitCode: 'U2', taskId: 'u1-due', lesson: { code: 'U1', title: 'Unit 1' }, direction: 'english_to_chinese', prompt: 'lantern', progress: { completedTaskCount: 0, currentTaskNumber: 1, totalTaskCount: 1 } }
  const planReads = [], nextReads = [], writes = []
  let started = false
  await page.setRequestInterception(true)
  page.on('request', req => {
   const url = new URL(req.url()), path = url.pathname
   if (!path.startsWith('/api/')) return void req.continue()
   const query = Object.fromEntries(url.searchParams)
   if (path.startsWith('/api/student/vocabulary/') && req.method() !== 'GET') writes.push({ path, body: JSON.parse(req.postData() || '{}') })
   let data = []
   if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
   if (path === '/api/student/dashboard') data = dashboard
   if (path === '/api/student/today-learning') data = { planRef: 'learning-plan:1', localDate: '2026-09-20', timezone: 'Asia/Shanghai', version: 1, changeReason: 'initial', mainItem: main, optionalItems: [], coachAction: null }
   if (path === '/api/student/wrong-questions/summary') data = { pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }
   if (path === '/api/student/vocabulary/overview') data = { scopes: [{ ...orderedScope, dueCount: 1, unfinishedCount: 1, pausedCount: 0 }] }
   if (path === '/api/student/vocabulary/scopes') data = [{ ...orderedScope, sourceOrder: { version: 1 }, lessons }]
   if (path === '/api/student/vocabulary/progress') data = { units: lessons.map(({ code, title }) => ({ unitCode: code, unitTitle: title, score: null, practicedWords: 0, wordCount: 1 })), practicedWords: 0, wordCount: 2 }
   if (path.startsWith('/api/student/vocabulary/progress/units/')) data = { unit: { unitCode: path.split('/').at(-1), unitTitle: '词汇', score: null, practicedWords: 0, wordCount: 1, directions: [] }, total: 0, items: [] }
   if (path === '/api/student/vocabulary/plan') {
    planReads.push(query)
    const reviewBook = query.learningMode === 'review' && !query.unitCode
    data = { status: 'ready', learningMode: query.learningMode, lesson: lessons[1], dueReviewCount: reviewBook ? 1 : 0, newWordCount: reviewBook ? 0 : 1, activeRound: started ? { id: reviewCard.roundId, unitCode: reviewCard.roundUnitCode, learningMode: 'review' } : null }
   }
   if (path === '/api/student/vocabulary/rounds') { started = true; data = reviewCard }
   if (path === '/api/student/vocabulary/next') { nextReads.push(query); data = reviewCard }
   if (path === '/api/student/family-agreements') data = { agreements: [] }
   void req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })

  await page.goto(`${base}/student/dashboard#today-learning`)
  await page.waitForSelector('.words-card .module-cell-action:not(:disabled)')
  await page.waitForSelector('.student-dashboard .el-loading-mask', { hidden: true })
  await page.locator('.words-card .module-cell-action').click()
  await page.locator('.hub-panel a').click()
  await page.waitForSelector('.word-map')
  const wholeBook = { ...orderedScope, learningMode: 'review' }
  assert.deepEqual(planReads.at(-1), { ...wholeBook, continuous: 'true' })
  assert.equal(await page.$eval('.learning-mode-entry [aria-pressed="true"] strong', el => el.textContent), '复习到期单词')
  assert.deepEqual(writes, [], 'opening the preview does not start a round')

  await page.locator('.start-due-review').click()
  await page.waitForSelector('.study-card .word-area')
  assert.deepEqual(writes, [{ path: '/api/student/vocabulary/rounds', body: { ...wholeBook, continuous: true } }])
  assert.match(await page.$eval('.study-card .word-area', el => el.textContent), /lantern/)
  assert.match(await page.$eval('.study-card .card-meta', el => el.textContent), /复习.*Unit 1/)
  await page.waitForFunction(() => new URLSearchParams(location.search).get('roundId') === 'review-round')
  await page.reload()
  await page.waitForSelector('.study-card .word-area')
  assert.deepEqual(nextReads, [{ ...wholeBook, unitCode: 'U2', continuous: 'true', roundId: 'review-round' }])
  assert.match(await page.$eval('.study-card .word-area', el => el.textContent), /lantern/)
  assert.equal(writes.length, 1, 'refresh reads the same round')
 } finally { await browser.close() }
})

test('教师任务主建议与折叠复测保留各自 taskRef，不被课程入口替换', { skip: !base || !chrome, timeout: 90000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try { for (const width of [1440]) {
  const page = await browser.newPage(); await page.setViewport({ width, height: 1000 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token','synthetic-today-tasks'))
  const writes = []
  const task = { ...main, sourceType:'teacher_assignment', title:'老师布置：分数练习', candidateKey:'teacher:8', taskRef:'daily-task:8', action:{kind:'enter_task',target:{kind:'teacher_task',taskRef:'daily-task:8'}} }
  const retest = { ...main, itemRef:'plan-item:9', sourceType:'spaced_retest', title:'到期复测：分数', candidateKey:'retest:9', role:'optional', taskRef:'daily-task:9', action:{kind:'enter_task',target:{kind:'spaced_retest',taskRef:'daily-task:9',cycleRef:'learning-evidence:9',lessonRef:'lesson:1'}} }
  await page.setRequestInterception(true)
  page.on('request', req => {
   const path = new URL(req.url()).pathname
   if (!path.startsWith('/api/')) return void req.continue()
   if (req.method() !== 'GET') writes.push(path)
   let data = []
   if (path === '/api/auth/me') data = { activeRole:'student', availableRoles:['student'] }
   if (path === '/api/student/dashboard') data = dashboard
   if (path === '/api/student/today-learning') data = {planRef:'learning-plan:1',localDate:'2026-09-20',timezone:'Asia/Shanghai',version:1,changeReason:'initial',mainItem:task,optionalItems:[retest,{...main,itemRef:'plan-item:3',role:'optional'}],coachAction:null}
   if (path === '/api/student/vocabulary/overview') data = { scopes:[] }
   if (path === '/api/student/wrong-questions/summary') data = { pendingCount:0, resolvedCount:0, nextWrongRef:null, nextWrongCoachingStarted:false }
   if (path === '/api/student/family-agreements') data = { agreements:[] }
   void req.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${base}/student/dashboard#today-learning`)
  await page.waitForFunction(() => document.querySelector('.current-item')?.textContent.includes('老师布置：分数练习'))
  await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true})
  assert.equal(await page.$('.stats-line'), null, 'dashboard keeps no inline statistics line')
  assert.equal(await page.$('.more-arrangements ul'),null)
  await page.locator('.current-item .button-primary').click()
  await page.waitForFunction(() => location.pathname === '/student/ai-teacher' && new URLSearchParams(location.search).get('taskRef') === 'daily-task:8')
  await page.goBack(); await page.waitForSelector('.more-toggle')
  await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true})
  await page.locator('.more-toggle').click()
  assert.equal(await page.$$eval('.more-arrangements li',els=>els.length),2)
  await page.locator('.more-arrangements li:first-child button').click()
  await page.waitForFunction(() => location.pathname === '/student/ai-teacher' && new URLSearchParams(location.search).get('taskRef') === 'daily-task:9')
  // Opening AI coach legitimately records usage; it must not commit or complete a learning task.
  assert.deepEqual(writes.filter(path => path !== '/api/product-analytics/events'),[],'entering existing tasks does not complete or recommit them')
  await page.close()
 }} finally { await browser.close() }
})

test('教师任务原地址刷新及新标签只读回已完成轮次，空结果才进入预览', { skip: !base || !chrome, timeout: 60000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const taskAddress = taskRef => `${base}/student/ai-teacher?taskRef=${encodeURIComponent(taskRef)}`
 const target = {
  contract: 'goal-contract.v1', kind: 'knowledge_point', source: 'teacher_task', lessonRef: 'lesson:21',
  courseRef: 'course:3', lessonTitle: '合成教师课时', knowledgePointRef: 'knowledge-point:8', knowledgePointTitle: '分数的意义',
  contentRefs: ['knowledge-base:4'], completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest'],
 }
 const goalVersion = 'a'.repeat(64)
 const recoveryAction = { code: 'return_to_lesson', lessonRef: target.lessonRef }
 const closedRound = {
  roundRef: 'learning-round:1', target, goalVersion, roundVersion: 5, state: 'completed', phase: 'completed',
  primaryAction: { code: 'view_spaced_retest' }, recoveryAction, correlationId: 'synthetic-511',
 }
 const pendingPreview = {
  view: 'learning_round_preview', target, goalVersion, entryAssessment: { kind: 'first_learning' },
  knowledgePointCandidates: [{ knowledgePointRef: target.knowledgePointRef, title: target.knowledgePointTitle }],
  recommendedKnowledgePointRef: target.knowledgePointRef, primaryAction: { code: 'start_learning' }, recoveryAction,
 }
 const requests = [], writes = []
 const taskPath = /^\/api\/student\/learning-tasks\/(daily-task:\d+)\/(learning-round(?:-preview)?)$/
 async function preparePage(context) {
  const page = await context.newPage()
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-today-completed-task'))
  await page.setRequestInterception(true)
  page.on('request', req => {
   const url = new URL(req.url()), path = decodeURIComponent(url.pathname)
   if (!path.startsWith('/api/')) return void req.continue()
   if (req.method() !== 'GET' && path !== '/api/product-analytics/events') writes.push(path)
   const task = taskPath.exec(path)
   let status = 200, data = []
   let error
   if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
   if (task) {
    const [, taskRef, endpoint] = task
    requests.push([req.method(), taskRef, endpoint])
    if (endpoint === 'learning-round-preview') {
     if (taskRef === 'daily-task:41') { status = 409; error = { errorCode: 'invalid_state' } }
     else data = pendingPreview
    } else if (taskRef === 'daily-task:43') {
     status = 404; error = { errorCode: 'not_found', message: '学习轮次不存在' }
    } else if (taskRef === 'daily-task:44') {
     status = 404; error = { message: `Cannot GET ${url.pathname}` }
    } else {
     data = { view: 'learning_round', round: taskRef === 'daily-task:41' ? closedRound : null }
    }
   }
   void req.respond({
    status, contentType: 'application/json',
    body: JSON.stringify(error ? { code: status, data: null, ...error } : { code: 200, data }),
   })
  })
  return page
 }
 try {
  const original = taskAddress('daily-task:41')
  const page = await preparePage(browser.defaultBrowserContext())
  const expectCompleted = async tab => {
   await tab.waitForFunction(() => document.querySelector('.learning-round-panel')?.textContent.includes('合成教师课时 · 分数的意义 · 本轮已结束'), { timeout: 7000 })
   assert.equal(tab.url(), original)
   assert.equal(await tab.$eval('.learning-round-panel', panel => panel.textContent.includes('开始本节学习')), false)
  }
  await page.goto(original)
  await expectCompleted(page)
  await page.reload()
  await expectCompleted(page)
  const fresh = await browser.createBrowserContext()
  const reopened = await preparePage(fresh)
  await reopened.goto(original)
  await expectCompleted(reopened)
  await fresh.close()

  for (const taskRef of ['daily-task:42', 'daily-task:44']) {
   await page.goto(taskAddress(taskRef))
   await page.waitForFunction(() => document.querySelector('.learning-round-panel')?.textContent.includes('开始本节学习'), { timeout: 7000 })
   assert.equal(page.url(), taskAddress(taskRef))
  }
  await page.goto(taskAddress('daily-task:43'))
  await page.waitForFunction(() => document.querySelector('.learning-round-panel')?.textContent.includes('学习目标暂时不可用'), { timeout: 7000 })
  assert.equal(page.url(), taskAddress('daily-task:43'))
  assert.deepEqual(requests, [
   ...Array.from({ length: 3 }, () => ['GET', 'daily-task:41', 'learning-round']),
   ['GET', 'daily-task:42', 'learning-round'], ['GET', 'daily-task:42', 'learning-round-preview'],
   ['GET', 'daily-task:44', 'learning-round'], ['GET', 'daily-task:44', 'learning-round-preview'],
   ['GET', 'daily-task:43', 'learning-round'],
  ])
  assert.deepEqual(writes, [])
 } finally {
  await browser.close()
 }
})

test('课程已绑定教材但无知识点时仍可进入，共享会话切换保留历史与草稿', { skip: !base || !chrome, timeout: 45000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 try {
  const page=await browser.newPage();await page.setViewport({width:1280,height:900})
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','synthetic-course-coach'))
  let session=null,failSwitch=false,failOpeningRead=true;const history=[],writes=[],replies=new Map()
  await page.setRequestInterception(true)
  page.on('request',req=>{
   const path=new URL(req.url()).pathname;if(!path.startsWith('/api/'))return void req.continue()
   let data=[],status=200;const body=req.postData()?JSON.parse(req.postData()):{}
   if(req.method()!=='GET')writes.push({path,method:req.method(),body})
   if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
   if(path==='/api/student/learning-lessons/lesson%3A407')data={lesson:{title:'基因工程',courseName:'生物',courseRef:'course:8'}}
   if(path==='/api/student/learning-materials')data={materials:[{contentRef:'knowledge-base:7',subject:'生物',grade:'高二'}]}
   if(path==='/api/student/knowledge-bases/7/learning-scope')data=[]
   if(path==='/api/student/learning-lessons/lesson%3A407/coach-context')data={lessonRef:'lesson:407',materials:[{contentRef:'knowledge-base:7',subject:'生物',grade:'高二'}]}
   if(path==='/api/student/chat-sessions'){
    if(req.method()==='POST')session={id:42,title:body.title,selectedKbIds:JSON.stringify(body.kbIds),learningRequirements:body.learningRequirements}
    data=req.method()==='GET'?(session?[session]:[]):session
   }
   if(path==='/api/student/chat-sessions/42'&&req.method()==='PATCH'){
    if(failSwitch)status=503;else session.learningRequirements=body.learningRequirements
    data=session
   }
   if(path==='/api/student/chat-sessions/42/messages'){
    if(req.method()==='POST'){
     const userMessage={id:history.length+1,role:'user',content:body.content},assistantMessage={id:history.length+2,role:'assistant',content:'请用一个例子解释载体的作用。'}
     const key=req.headers()['idempotency-key']
     if(replies.has(key))data=replies.get(key)
     else {history.push(userMessage,assistantMessage);data={role:'assistant',content:assistantMessage.content,sources:[]};replies.set(key,data)}
    }else if(history.length&&failOpeningRead){status=503;failOpeningRead=false}else data=history
   }
   void req.respond({status,contentType:'application/json',body:JSON.stringify({code:status,data,message:status===200?'ok':'切换失败'})})
  })
  await page.goto(base+'/student/lesson/407',{waitUntil:'domcontentloaded'})
  await page.waitForSelector('[role="alert"]')
  assert.equal((await page.$$('.coach-modes button')).length,4)
  await page.waitForSelector('.composer textarea');await page.type('.composer textarea','载体像信封')
  await page.click('.error button');await page.waitForSelector('.message.assistant')
  assert.equal(session.title,'基因工程')
  assert.equal((await page.$$('.message.user')).length,0)
  assert.match(writes.find(w=>w.path.endsWith('/messages')).body.content,/生物.*基因工程/)
  assert.equal(history.length,2);assert.equal(writes.filter(w=>w.path.endsWith('/messages')).length,2)
  assert.equal(await page.$eval('textarea',e=>e.value),'载体像信封')
  await page.click('.coach-modes button:nth-child(2)')
  await page.waitForFunction(()=>document.querySelector('.coach-modes button:nth-child(2)')?.getAttribute('aria-current')==='step')
  assert.equal(await page.$eval('textarea',e=>e.value),'载体像信封');assert.equal((await page.$$('.message')).length,1)
  await page.click('.composer button');await page.waitForFunction(()=>document.querySelectorAll('.message.assistant').length===2)
  assert.equal(history.length,4);assert.deepEqual(writes.find(w=>w.path.endsWith('/messages')).body.kbIds,[7])
  failSwitch=true;await page.click('.coach-modes button:nth-child(3)');await page.waitForSelector('[role="alert"]')
  assert.equal(await page.$eval('.coach-modes .active',e=>e.textContent),'2分段讲述');assert.equal(history.length,4)
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('.message.assistant')
  assert.equal(await page.$eval('.coach-modes .active',e=>e.textContent),'2分段讲述')
  assert.equal(history.length,4)
  assert.equal((await page.$$('.message.user')).length,1)
  assert.equal(writes.filter(w=>w.path.endsWith('/messages')).length,3)
  failSwitch=false
  await page.type('.composer textarea','保留草稿')
  for(const n of [3,4,1]) {
   await page.click(`.coach-modes button:nth-child(${n})`)
   await page.waitForFunction(n=>document.querySelectorAll('.coach-modes button')[n-1]?.getAttribute('aria-current')==='step',{},n)
   assert.equal(await page.$eval('textarea',e=>e.value),'保留草稿')
   assert.equal(history.length,4)
  }
  assert.equal(writes.filter(w=>w.path==='/api/student/chat-sessions').length,1)
  assert.ok(writes.filter(w=>w.method==='PATCH').every(w=>Object.keys(w.body).join(',')==='learningRequirements'))
  await page.setViewport({width:1440,height:900});assert.equal(await page.$eval('.composer textarea',e=>e.getBoundingClientRect().width>0),true)
 }finally{await browser.close()}
})

if (includeMobile && process.env.XIANGYANG_VERIFY_MOBILE_TODAY_RETURN === '1') test('手机从今日安排进入错题辅导，返回后重新读取待订正摘要', {
 skip: !base || !chrome,
 timeout: 45000,
}, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 950 })
  await page.evaluateOnNewDocument(() => {
   localStorage.setItem('xy-token', 'synthetic-today-wrong-return')
   localStorage.setItem('xy-role', 'student')
  })
  let reads = 0
  const coachActions = []
  const snapshot = {
   wrongQuestionId: 2,
   question: { title: '计算 2 + 3', subject: '数学', userAnswer: '7', options: [] },
   messages: [], learningMap: { content: '先核对加法。' },
   conversation: { sessionId: 'wrong-question:2', revision: 2, stage: 'guide', drafts: {}, collection: { status: 'idle', through: 0 }, messages: [] },
  }
  await page.setRequestInterception(true)
  page.on('request', req => {
   const path = new URL(req.url()).pathname
   if (!path.startsWith('/api/')) return void req.continue()
   let data = []
   if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
   if (path === '/api/student/dashboard') data = dashboard
   if (path === '/api/student/today-learning') data = { planRef: 'learning-plan:1', localDate: '2026-09-20', timezone: 'Asia/Shanghai', version: 1, changeReason: 'initial', mainItem: main, optionalItems: [], coachAction: null }
   if (path === '/api/student/vocabulary/overview') data = { scopes: [] }
   if (path === '/api/student/family-agreements') data = { agreements: [] }
   if (path === '/api/student/wrong-questions/summary') {
    reads++
    data = { pendingCount: reads === 1 ? 2 : 1, resolvedCount: 0, nextWrongRef: 'wrong-question:2', nextWrongCoachingStarted: true }
   }
   if (path === '/api/student/wrong-questions/2/coaching') data = snapshot
   if (path === '/api/student/wrong-questions/2/coaching/action') {
    coachActions.push(JSON.parse(req.postData()).action)
    data = snapshot
   }
   void req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  await page.goto(`${base}/student/dashboard#today-learning`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('.wrong-card')?.textContent.includes('2题'))
  for (const selector of ['.wrong-card .module-cell-action', '.hub-panel a.button-primary']) {
   const button = await page.waitForSelector(selector, { visible: true })
   await button.scrollIntoView()
   await page.waitForFunction(element => {
    const rect = element.getBoundingClientRect()
    return element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))
   }, {}, button)
   await button.click()
  }
  await page.waitForFunction(() => document.querySelector('.source-title')?.textContent.includes('计算 2 + 3'))
  assert.equal(new URL(page.url()).searchParams.get('from'), 'today')
  assert.equal(await page.$eval('.coach-back', button => button.getAttribute('aria-label')), '返回今日安排')
  assert.equal(await page.$eval('.today-return a', link => link.getClientRects().length), 0)
  await page.locator('.coach-back').click()
  await page.waitForFunction(() => location.pathname === '/student/dashboard' && location.hash === '#today-learning')
  await page.waitForFunction(() => document.querySelector('.wrong-card')?.textContent.includes('1题'))
  assert.equal(reads, 2)
  assert.deepEqual(coachActions, ['conversation_end'])
 } finally {
  await browser.close()
 }
})
