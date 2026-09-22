import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const scope = { grade: '七年级', edition: '人教版', volume: '上册' }, otherScope = { ...scope, grade: '八年级' }
const main = { itemRef: 'plan-item:1', candidateKey: 'lesson:1', sourceType: 'course_next_lesson', title: '继续学习：有理数的加法', description: '七年级数学 · 第一章', scheduledFor: null, priorityTier: 4, priorityReason: '当前课程的下一课', role: 'main', taskRef: 'daily-task:1', action: { kind: 'enter_task', target: { kind: 'course_lesson', lessonRef: 'lesson:1' } } }
const dashboard = { profile: { name: '小满', greeting: '早上好', gradeName: '七年级', learningGoal: '每天进步一点点' }, summary: { totalPracticeQuestions: 155, accuracy: 65, weekStudyMinutes: 90, streakDays: 3 }, today: { studyMinutes: 30, completedLessons: 0, practiceQuestions: 0, correctQuestions: 0, wrongQuestions: 0, aiChats: 0 }, quickEntries: { courses: { count: 1 }, practice: { badge: '自主安排' }, teacherChat: { count: 0 }, wrongBook: { count: 2, badge: '2道待处理' }, profile: { completionRate: 100 } }, recentCourses: [] }
test('今日学习以课程为默认入口，并在学习中枢处理错题和单词', { skip: !base || !chrome, timeout: 120000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try { for (const width of [1440,390]) {
  const page = await browser.newPage(); await page.setViewport({ width, height:1100 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token','synthetic-today-test'))
  const writes = []
  await page.setRequestInterception(true)
  page.on('request', req => {
   const url = new URL(req.url()), path = url.pathname
   if (!path.startsWith('/api/')) return void req.continue()
   if (req.method() !== 'GET') writes.push(path)
   let data = []
   if (path === '/api/auth/me') data = { activeRole:'student', availableRoles:['student'] }
   if (path === '/api/student/dashboard') data = dashboard
   if (path === '/api/student/today-learning') data = { planRef:'learning-plan:1', localDate:'2026-09-20', timezone:'Asia/Shanghai', version:1, changeReason:'initial', mainItem:main, optionalItems:[{...main,itemRef:'plan-item:2',role:'optional',title:'复习：有理数的大小比较'}],coachAction:null }
   if (path === '/api/student/wrong-questions') data = [1,2].map(id => ({ id, questionId:id,title:'计算有理数加法',subject:'数学',knowledgePoints:['有理数加法'],resolved:false,coachingStarted:id===2,wrongCount:1 }))
   if (path === '/api/student/vocabulary/overview') data = {scopes:[{...scope,dueCount:12,unfinishedCount:80,pausedCount:0},{...otherScope,dueCount:3,unfinishedCount:40,pausedCount:0}]}
   if (path === '/api/student/vocabulary/scopes') data = [scope,otherScope]
   if (path === '/api/student/vocabulary/next') data = {status:'ready',mode:'review',entryId:1,lesson:{title:'Unit 1'},prompt:'apple',direction:'english_to_chinese',reveal:false,word:'apple',meaning:'苹果',ipa:'/ˈæpəl/'}
   if (path === '/api/student/family-agreements') data = {agreements:[]}
   void req.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${base}/student/dashboard`); await page.addStyleTag({content:'* { scroll-behavior: auto !important; }'}); await page.waitForSelector('.course-panel'); await page.evaluate(() => document.fonts.ready); await page.waitForSelector('.student-dashboard .el-loading-mask',{hidden:true})
  await page.waitForFunction(() => document.querySelector('.summary-rail')?.textContent.includes('2题'))
  assert.match(await page.$eval('.today-time',el=>el.textContent), /0\.5小时/)
  assert.equal(await page.$('.summary-rail a'),null,'overview keeps wrong questions and vocabulary as status only')
  assert.ok(await page.$eval('.today-learning',el=>el.scrollWidth<=el.clientWidth+1),'fits mobile')
  if (process.env.TODAY_SCREENSHOT_DIR) { await mkdir(process.env.TODAY_SCREENSHOT_DIR,{recursive:true}); await page.$eval('.today-learning',el=>el.scrollIntoView({behavior:'instant',block:'start'})); const box = await (await page.$('.today-learning')).boundingBox(); await page.screenshot({captureBeyondViewport:false,clip:box,path:`${process.env.TODAY_SCREENSHOT_DIR}/today-learning-${width}.png`}) }
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === '进入学习')?.click()); await page.waitForSelector('.learning-tabs')
  assert.equal(await page.$eval('.learning-tabs button[aria-current="page"]',el=>el.textContent.trim()),'课程学习','entering learning defaults to course study')
  await page.evaluate(() => [...document.querySelectorAll('.learning-tabs button')].find((button) => button.textContent?.includes('错题本'))?.click()); await page.waitForSelector('.hub-panel a')
  assert.match(await page.$eval('.hub-panel a',el=>el.getAttribute('href')), /\/2.*from=today/)
  await page.evaluate(() => [...document.querySelectorAll('.learning-tabs button')].find((button) => button.textContent?.includes('单词复习'))?.click())
  assert.equal(await page.$('.hub-panel a'),null,'multiple textbooks require explicit choice')
  await page.select('.scope-picker select',JSON.stringify([scope.grade,scope.edition,scope.volume]))
  await page.waitForFunction(() => document.querySelector('.hub-panel')?.textContent.includes('12 个待复习'))
  assert.match(await page.$eval('.hub-panel a',el=>el.getAttribute('href')), /\/student\/ai-teacher\/vocabulary.*from=today/)
  assert.deepEqual(writes,[],'navigation does not issue completion writes'); await page.close()
 }} finally { await browser.close() }
})
