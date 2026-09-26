import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const scope = { grade: '七年级', edition: '人教版', volume: '上册' }, otherScope = { ...scope, grade: '八年级' }
const main = { itemRef: 'plan-item:1', candidateKey: 'lesson:1', sourceType: 'course_next_lesson', title: '继续学习：有理数的加法', description: '七年级数学 · 第一章', scheduledFor: null, priorityTier: 4, priorityReason: '当前课程的下一课', role: 'main', taskRef: 'daily-task:1', action: { kind: 'enter_task', target: { kind: 'course_lesson', lessonRef: 'lesson:1' } } }
const dashboard = { profile: { name: '小满', greeting: '早上好', gradeName: '七年级', learningGoal: '每天进步一点点' }, summary: { totalPracticeQuestions: 155, accuracy: 65, weekStudyMinutes: 90, streakDays: 3 }, quickEntries: { courses: { count: 1 }, practice: { badge: '自主安排' }, teacherChat: { count: 0 }, wrongBook: { count: 2, badge: '2道待处理' }, profile: { completionRate: 100 } }, recentCourses: [] }
test('今日学习独立读取来源、接续指定教材、返回刷新且不假完成', { skip: !base || !chrome, timeout: 120000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try { for (const width of [1440,390]) {
  const page = await browser.newPage(); await page.setViewport({ width, height:1100 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token','synthetic-today-test'))
  let resolved = false, failVocabulary = false; const writes = [], wordRequests = []
  await page.setRequestInterception(true)
  page.on('request', req => {
   const url = new URL(req.url()), path = url.pathname
   if (!path.startsWith('/api/')) return void req.continue()
   if (req.method() !== 'GET') writes.push(path)
   let data = []
   if (path === '/api/auth/me') data = { activeRole:'student', availableRoles:['student'] }
   if (path === '/api/student/dashboard') data = dashboard
   if (path === '/api/student/today-learning') data = { planRef:'learning-plan:1', localDate:'2026-09-20', timezone:'Asia/Shanghai', version:1, changeReason:'initial', mainItem:main, optionalItems:[{...main,itemRef:'plan-item:2',role:'optional',title:'复习：有理数的大小比较'}],coachAction:null }
   if (path === '/api/student/wrong-questions') data = [1,2].map(id => ({ id, questionId:id,title:'计算有理数加法',subject:'数学',knowledgePoints:['有理数加法'],resolved,coachingStarted:id===2,wrongCount:1 }))
   if (path === '/api/student/vocabulary/overview') {
    if (failVocabulary) return void req.respond({status:503,contentType:'application/json',body:'{}'})
    data = {scopes:[{...scope,dueCount:12,unfinishedCount:80,pausedCount:0},{...otherScope,dueCount:3,unfinishedCount:40,pausedCount:0}]}
   }
   if (path === '/api/student/vocabulary/scopes') data = [scope,otherScope].map(item => ({...item,lessons:[{code:'U1',title:'Unit 1',order:1,completed:false,locked:false}]}))
   if (path === '/api/student/vocabulary/plan') { wordRequests.push(Object.fromEntries(url.searchParams)); data = {status:'ready',lesson:{code:'U1',title:'Unit 1'},dueReviewCount:12,newWordCount:5,totalTaskCount:17,activeRound:null} }
   if (path === '/api/student/family-agreements') data = {agreements:[]}
   void req.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${base}/student/dashboard#today-learning`); await page.addStyleTag({content:'* { scroll-behavior: auto !important; }'}); await page.waitForSelector('.current-item'); await page.evaluate(() => document.fonts.ready); await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true})
  await page.waitForFunction(() => document.querySelector('[aria-label="错题学习"]')?.textContent.includes('2 道待处理'))
  assert.match(await page.$eval('[aria-label="错题学习"] a',el=>el.getAttribute('href')), /\/2.*from=today/)
  assert.equal(await page.$('[aria-label="词汇学习"] a'),null,'multiple textbooks require explicit choice')
  await page.select('.scope-picker select',JSON.stringify([scope.grade,scope.edition,scope.volume]))
  await page.waitForFunction(() => document.querySelector('[aria-label="词汇学习"]')?.textContent.includes('12 词到期复习'))
  assert.equal(await page.$('.more-arrangements ul'),null)
  await page.locator('.more-toggle').click(); await page.waitForSelector('.more-arrangements li'); assert.equal(await page.$$eval('.more-arrangements li',els=>els.length),1); await page.locator('.more-toggle').click()
  assert.ok(await page.$eval('.today-learning',el=>el.scrollWidth<=el.clientWidth+1),'fits mobile')
  if (process.env.TODAY_SCREENSHOT_DIR) { await mkdir(process.env.TODAY_SCREENSHOT_DIR,{recursive:true}); await page.$eval('.today-learning',el=>el.scrollIntoView({behavior:'instant',block:'start'})); const box = await (await page.$('.today-learning')).boundingBox(); await page.screenshot({captureBeyondViewport:false,clip:box,path:`${process.env.TODAY_SCREENSHOT_DIR}/today-learning-${width}.png`}) }
  await page.locator('[aria-label="词汇学习"] a').click(); await page.waitForSelector('.preparation')
  assert.deepEqual(wordRequests.at(-1),{...scope,unitCode:'U1',newWordQuota:'5'}); assert.match(await page.$eval('.preparation',el=>el.textContent),/12/)
  resolved=true; await page.locator('.today-return a').click()
  await page.waitForFunction(() => document.querySelector('[aria-label="错题学习"]')?.textContent.includes('暂无待处理错题'))
  assert.equal(await page.$('[aria-label="错题学习"] .secondary'),null)
  await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true}); await page.waitForFunction(() => !document.querySelector('.today-heading .quiet')?.disabled); failVocabulary=true; await page.locator('.today-heading .quiet').click()
  await page.waitForFunction(() => document.querySelector('[aria-label="词汇学习"]')?.textContent.includes('词汇进度暂时未加载'))
  assert.ok(await page.$('.current-item'),'source failures stay isolated'); assert.equal(await page.$('[aria-label="词汇学习"] a'),null,'stale entry cleared')
  assert.deepEqual(writes,[],'navigation does not issue completion writes'); await page.close()
 }} finally { await browser.close() }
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
  await page.setViewport({width:390,height:844});assert.equal(await page.$eval('.composer textarea',e=>e.getBoundingClientRect().width>0),true)
 }finally{await browser.close()}
})
