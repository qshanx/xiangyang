import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

// Real Vue controls and browser storage; all business/AI responses are synthetic.
// This is not a deployed-account or real-provider acceptance test.
const chrome = process.env.CHROME_EXECUTABLE_PATH
let server, browser, origin
before(async () => {
  if (!chrome) return
  const { createServer } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/xiangyang-acceptance-fixes-')
  const source = `import {createApp,h} from 'vue';import {createPinia} from 'pinia';import {createRouter,createWebHistory,RouterView} from 'vue-router';import ElementPlus from 'element-plus';import 'element-plus/dist/index.css';import '/src/assets/styles/index.scss';import {useStudentStyleTheme} from '/src/modules/student-style-theme.ts';import Book from '/src/views/student/WrongBook.vue';import Photo from '/src/views/student/PhotoSessionCoach.vue';import Natural from '/src/views/student/WrongQuestionCoach.vue';const {studentStyleTheme}=useStudentStyleTheme();const router=createRouter({history:createWebHistory(),routes:[{path:'/student/wrong-book',component:Book},{path:'/student/photo-coach',component:Photo,props:{sessionId:'english-fill'}},{path:'/student/ai-teacher/wrong-question/:id',component:Natural}]});router.beforeEach(to=>to.path==='/student/wrong-book'&&window.__blockCompletionReturn?false:undefined);const app=createApp({render:()=>h('main',{'data-student-garden':'','data-student-style':studentStyleTheme.value},[h(RouterView)])});app.use(createPinia());app.use(ElementPlus);app.use(router);router.isReady().then(()=>app.mount('#app'));`
  server = await createServer({ root, configFile: false, envDir: cacheDir, cacheDir, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'acceptance-fixes-fixture',
    configureServer(s) { s.middlewares.use((req, res, next) => { if (!req.url?.startsWith('/student/')) return next(); res.setHeader('Content-Type', 'text/html'); res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script type="module" src="/@id/virtual:acceptance-fixes"></script>') }) },
    resolveId(id) { if (id === 'virtual:acceptance-fixes') return '\0virtual:acceptance-fixes' },
    load(id) { if (id === '\0virtual:acceptance-fixes') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  await server.listen(); origin = `http://127.0.0.1:${server.httpServer.address().port}`
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
})
after(async () => { await browser?.close(); await server?.close() })
async function withPage(width, fixture, run, theme = 'garden') {
  const context = await browser.createBrowserContext(), page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.setViewport({ width, height: 900, isMobile: width < 500, hasTouch: width < 500 })
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 41, activeRole: 'student' })) + '.synthetic-signature'); localStorage.setItem('xy-student-style-theme', theme) }, theme)
  await page.setRequestInterception(true)
  page.on('request', async request => {
    if (!request.url().startsWith(origin)) return void request.abort()
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const reply = (data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { data } : data) })
    if (!await fixture(request, path, reply)) await reply(path.endsWith('/availability') ? { enabled: false } : [])
  })
  try { await run(page); assert.equal(await page.evaluate(() => innerWidth), width); assert.equal(await page.$eval('[data-student-garden]', node => node.getAttribute('data-student-style')), theme); if (theme === 'smart-blue') assert.equal(await page.$eval('[data-student-garden]', node => getComputedStyle(node).getPropertyValue('--color-primary').trim()), '#1565c0') }
  finally { await context.close() }
}
async function screenshot(page, name) {
  if (!process.env.CORE_CI_ARTIFACTS) return
  await mkdir(process.env.CORE_CI_ARTIFACTS, { recursive: true })
  await page.screenshot({ path: `${process.env.CORE_CI_ARTIFACTS}/${name}.png`, fullPage: true })
}

test('#1543 电脑端重进能读到最近的追问回复，静默回读不抢走翻阅位置', { skip: !chrome, timeout: 45000 }, async () => {
  const long = Array.from({ length: 32 }, (_, i) => '第 ' + (i + 1) + ' 步，先确定图上距离和实际距离的单位。').join('\n\n')
  const formulas = [
    '分别展开：', '$$(x+3)^2=x^2+6x+9$$', '$$(x-3)^2=x^2-6x+9$$',
    '两式的平方项和常数项相同，一次项分别是 $+6x$ 和 $-6x$，符号不同。',
    '如果取 $x=1$ 代入，$(1+3)^2=16$，而 $(1-3)^2=4$，也能看出两式不恒等。',
  ].join('\n\n')
  for (const [width, theme] of [[1440, 'garden'], [1024, 'smart-blue']]) {
    const messages = []
    const conversation = { sessionId: 'scale', revision: 1, stage: 'guide', drafts: {}, canComplete: false, messages, collection: { status: 'idle', through: 0 } }
    const state = { wrongQuestionId: 1, question: { title: '求实际距离是多少千米。', userAnswer: '300千米', options: [] }, learningMap: { content: long }, messages: [], conversation }
    const writes = []
    await withPage(width, async (request, path, reply) => {
      if (path.includes('/coaching/action')) writes.push(path)
      if (path.endsWith('/coaching')) { await reply(state); return true }
    }, async page => {
      const log = '.conversation'
      const scrollTop = () => page.$eval(log, el => el.scrollTop)
      const settle = () => page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
      await page.goto(origin + '/student/ai-teacher/wrong-question/1')
      await page.waitForSelector('.learning-map .coach-prose')
      await settle()
      assert(await page.$eval(log, el => el.scrollHeight > el.clientHeight))
      assert.equal(await scrollTop(), 0, '仅有学习地图时仍从头阅读')
      const turns = [
        ['我改成3000米，对吗？', '3000 米与 3 千米相等，按题目单位写 3 千米。'],
        ['两个平方展开后都一样吗？', formulas],
        ['能再分步讲一遍吗？', long],
      ]
      for (const [i, [ask, content]] of turns.entries()) {
        messages.push({ id: 'ask-' + i, role: 'user', stage: 'guide', status: 'complete', content: ask },
          { id: 'reply-' + i, replyTo: 'ask-' + i, role: 'assistant', stage: 'guide', status: 'complete', content })
        conversation.revision++
        await page.reload()
        const selector = '[data-message-id="reply-' + i + '"]'
        await page.waitForSelector(selector)
        await settle()
        const box = await page.$eval(selector, el => {
          const view = el.closest('.conversation').getBoundingClientRect(), reply = el.getBoundingClientRect()
          return { top: reply.top - view.top, bottom: reply.bottom - view.top, height: reply.height, room: view.height }
        })
        assert(box.top >= -1 && box.top < box.room, '看得到追问回复的开头')
        if (content === formulas) assert.equal(await page.$$eval(selector + ' .katex-display', nodes => nodes.length), 2)
        if (content !== long) assert(box.bottom <= box.room + 1, '字体就绪后短回复完整可读')
        else assert(box.height > box.room && box.top < 32, '长回复从开头读')
        await page.$eval(log, el => { el.scrollTop -= 60 })
        await settle()
        const reading = await scrollTop()
        const read = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/coaching'))
        await page.evaluate(() => window.dispatchEvent(new Event('online')))
        await (await read).json()
        await settle()
        assert.equal(await scrollTop(), reading, '同一版本回读不滚动')
      }
      assert.deepEqual(writes, [])
    }, theme)
  }
})

test('#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求', { skip: !chrome, timeout: 45000 }, async () => {
  for (const theme of ['garden', 'smart-blue']) for (const width of [1440]) {
    const question = { id: 'pending-be', type: 'fill_blank', stem: 'She ___ my English teacher.', blanks: [{ id: 'be', label: 'be 动词' }], requireReason: true }
    const oldReason = '因为 be 动词与最近的主语 he 保持一致。', newReason = 'She 是第三人称单数，所以 be 动词用 is。'
    const oldAnswer = JSON.stringify({ answers: [{ id: 'be', value: 'is' }], reason: oldReason })
    const receipt = { questionMessageId: 'pending-message', questionId: question.id, questionType: question.type, answer: oldAnswer, requestId: 'saved-rejected', verdict: 'incorrect', feedback: 'is 填对了，理由需改。' }
    const state = { wrongQuestionId: 1, question: { title: question.stem, userAnswer: 'was', options: [] }, messages: [], conversation: { sessionId: 'pending-repair', revision: 1, stage: 'practice', drafts: {}, canComplete: false, practiceSubmissions: [receipt], collection: { status: 'idle', through: 0 }, messages: [{ id: 'pending-message', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' }] } }
    const requests = []
    await withPage(width, async (request, path, reply) => {
      if (path.endsWith('/coaching')) { await reply(state); return true }
      if (path.endsWith('/action/stream')) {
        const body = JSON.parse(request.postData()); requests.push(body)
        if (requests.length === 1) { await reply({ message: '合成补交故障' }, 503); return true }
        const answer = JSON.parse(body.message.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1])
        assert.equal(JSON.parse(answer.answer).reason, newReason)
        state.conversation.revision++; state.conversation.canComplete = true
        state.conversation.practiceSubmissions.push({ ...answer, requestId: body.requestId, verdict: 'correct', feedback: '补交答案与理由均正确。' })
        state.conversation.messages.push({ id: 'pending-user', role: 'user', stage: 'practice', status: 'complete', content: body.message, requestId: body.requestId }, { id: 'pending-feedback', role: 'assistant', stage: 'practice', status: 'complete', content: '补交答案与理由均正确。' })
        await request.respond({ status: 200, contentType: 'text/event-stream', body: 'event: done\ndata: ' + JSON.stringify(state) + '\n\n' }); return true
      }
      return false
    }, async page => {
      const reason = '.question-card [aria-label="题卡理由"]', submit = '.question-card > button.primary'
      await page.goto(origin + '/student/ai-teacher/wrong-question/1'); await page.waitForSelector(reason)
      assert.equal(await page.$eval(submit, button => button.disabled), true)
      await page.$eval(reason, field => field.select()); await page.type(reason, newReason)
      await page.click(submit); await page.waitForSelector('.incomplete')
      await page.waitForFunction(() => !document.querySelector('.thinking'))
      await page.click('.error-bar button'); await page.waitForFunction(() => !document.querySelector('.error-bar'))
      assert.ok(await page.$('.incomplete'), '同步记录仍应保留尚未被服务端接受的本地重试入口')
      await page.$eval(reason, field => field.select()); await page.type(reason, oldReason)
      assert.equal(await page.$eval(submit, button => button.disabled), true, '待重试补交B不能放开已经保存的原答案A')
      await page.click(submit); await page.evaluate(() => new Promise(requestAnimationFrame)); assert.equal(requests.length, 1)
      await page.$eval(reason, field => field.select()); await page.type(reason, newReason)
      await page.click(submit); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('补交答案与理由均正确'))
      assert.equal(requests.length, 2); assert.equal(requests[0].requestId, requests[1].requestId); assert.equal(requests[0].message, requests[1].message)
      await page.reload(); await page.waitForSelector(reason)
      assert.equal(await page.$eval(reason, field => field.value), newReason)
      assert.equal(state.conversation.practiceSubmissions.length, 2)
    }, theme)
  }
})

test('同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属', { skip: !chrome, timeout: 45000 }, async () => {
  for (const width of [1440]) {
    const writes = []
    const questions = [{ id: 101, notebookId: 1, title: '旧数学题' }, { id: 102, notebookId: null, title: '新收录数学题' }].map(q => ({ ...q, questionId: q.id, subject: '数学', resolved: false, wrongCount: 1, knowledgePoints: [] }))
    await withPage(width, async (r, path, reply) => {
      // Viewing the book legitimately records usage telemetry; only business writes matter here.
      if (r.method() !== 'GET' && path !== '/api/product-analytics/events') writes.push(path)
      if (path === '/api/student/wrong-question-notebooks') { await reply([{ id: 1, name: '数学', count: 1 }]); return true }
      if (path === '/api/student/wrong-questions') { await reply(questions); return true }
      return false
    }, async page => {
      await page.goto(origin + '/student/wrong-book?book=list&status=all')
      await page.waitForSelector('.question-row')
      if (width > 768) await page.click('.filter-toggle')
      await page.click('.notebook-picker input[role=combobox]')
      await page.waitForSelector('.wrongbook-picker-menu [role=option]', { visible: true })
      assert.deepEqual(await page.$$eval('.wrongbook-picker-menu .el-select-group__title', nodes => nodes.map(n => n.textContent)), ['按学科（自动分类）', '个人错题本（手动整理）'])
      await page.$$eval('.wrongbook-picker-menu [role=option]', nodes => nodes.find(n => n.textContent.trim() === '数学（学科）').click())
      await page.waitForFunction(() => location.search.includes('subject='))
      assert.equal(await page.$$eval('.question-row', nodes => nodes.length), 2)
      await page.reload(); await page.waitForSelector('.question-row')
      assert.equal(await page.$$eval('.question-row', nodes => nodes.length), 2)
      if (width > 768) await page.click('.filter-toggle')
      await page.click('.notebook-picker input[role=combobox]')
      await page.waitForSelector('.wrongbook-picker-menu [role=option]', { visible: true })
      await page.$$eval('.wrongbook-picker-menu [role=option]', nodes => nodes.find(n => n.textContent.trim() === '数学（个人本）').click())
      await page.waitForFunction(() => location.search.includes('notebook=1'))
      assert.equal(await page.$$eval('.question-row', nodes => nodes.length), 1)
      assert.match(await page.$eval('.question-row', node => node.textContent), /旧数学题/)
      await screenshot(page, `classification-${width}`)
      assert.deepEqual(writes, [], '筛选不能按本名回填归属')
    })
  }
})

test('#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成', { skip: !chrome, timeout: 90000 }, async () => {
  for (const theme of ['garden', 'smart-blue']) for (const initialVerdict of ['incorrect', 'unclear']) for (const width of [1024, 1440]) {
    const question = { id: 'she-be', type: 'fill_blank', stem: '用 be 动词填空，并说明理由：She ___ my English teacher.', blanks: [{ id: 'be', label: 'be 动词' }], requireReason: true }
    const state = { wrongQuestionId: 1, question: { title: 'My brother and I ___ in the same school.', userAnswer: 'is', options: [] }, messages: [], conversation: { sessionId: 'reason-repair', revision: 1, stage: 'practice', drafts: {}, canComplete: false, practiceSubmissions: [], collection: { status: 'idle', through: 0 }, messages: [{ id: 'she-message', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' }] } }
    const requests = []
    await withPage(width, async (request, path, reply) => {
      if (path.endsWith('/coaching')) { await reply(state); return true }
      if (path.endsWith('/action/stream')) {
        const body = JSON.parse(request.postData()), answer = JSON.parse(body.message.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1])
        requests.push(body)
        assert.equal(answer.questionMessageId, 'she-message'); assert.equal(answer.questionId, question.id)
        const correct = JSON.parse(answer.answer).reason === 'She 是第三人称单数，所以 be 动词用 is。', feedback = correct ? '答案与理由均正确。' : 'is 填对了。理由需改为：She 是第三人称单数，这里没有 he。'
        state.conversation.revision++
        state.conversation.practiceSubmissions.push({ ...answer, requestId: body.requestId, verdict: correct ? 'correct' : initialVerdict, feedback })
        state.conversation.messages.push({ id: 'answer-' + requests.length, role: 'user', stage: 'practice', status: 'complete', content: body.message, requestId: body.requestId }, { id: 'feedback-' + requests.length, role: 'assistant', stage: 'practice', status: 'complete', content: feedback })
        state.conversation.canComplete = correct
        await request.respond({ status: 200, contentType: 'text/event-stream', body: 'event: done\ndata: ' + JSON.stringify(state) + '\n\n' }); return true
      }
      return false
    }, async page => {
      const card = '.question-card', answer = card + ' [aria-label="题卡答案"]', reason = card + ' [aria-label="题卡理由"]', submit = card + ' > button.primary', complete = width < 500 ? '.mobile-stage-continue button' : '.composer > .stage-continue button'
      await page.goto(origin + '/student/ai-teacher/wrong-question/1'); await page.waitForSelector(answer)
      for (const selector of ['.coach-back', reason]) {
        await page.$eval(selector, field => field.scrollIntoView({ block: 'center' }))
        await page.evaluate(() => new Promise(requestAnimationFrame))
        assert.equal(await page.$eval(selector, field => { const r = field.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && field.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }), true, '返回和补正输入应可见且不被遮挡')
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '补正页面不能横向溢出')
      await page.type('[aria-label="给教练的消息"]', '保留独立讨论草稿')
      await page.type(answer, 'is'); await page.type(reason, '因为 she 作主语时，be 动词与最近的主语 he 保持一致。')
      await page.click(submit); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('is 填对了'))
      await screenshot(page, `issue1101-${theme}-${initialVerdict}-feedback-${width}`)
      assert.equal(await page.$eval(complete, button => button.disabled), true, '答案字符正确不能越过理由门槛')
      const status = initialVerdict === 'incorrect' ? /本次作答未通过/ : /本次作答尚未确认通过/
      assert.match(await page.$eval(card, element => element.textContent), status, '不能只显示已作答，让学生误认整题已通过')
      assert.equal(await page.$eval(reason, field => field.disabled), false, '未通过后能在同一题补正理由')
      assert.equal(await page.$eval(submit, button => button.disabled), true, '未修改原答案时不允许重复提交同一份已保存作答')
      await page.click(submit); await page.evaluate(() => new Promise(requestAnimationFrame)); assert.equal(requests.length, 1)
      await page.reload(); await page.waitForSelector(reason)
      assert.match(await page.$eval(card, element => element.textContent), status)
      assert.equal(await page.$eval(reason, field => field.value), '因为 she 作主语时，be 动词与最近的主语 he 保持一致。')
      assert.equal(await page.$eval(reason, field => field.disabled), false)
      assert.equal(await page.$eval(submit, button => button.disabled), true)
      assert.equal(await page.$eval(complete, button => button.disabled), true)
      assert.equal(requests.length, 1, '刷新待核对/未通过状态不能自动再次判分')
      await page.$eval(reason, field => field.select()); await page.type(reason, 'She 是第三人称单数，所以 be 动词用 is。')
      await page.click(submit); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('答案与理由均正确'))
      assert.equal(requests.length, 2); assert.notEqual(requests[0].requestId, requests[1].requestId)
      assert.equal(await page.$eval(complete, button => button.disabled), false)
      await page.reload(); await page.waitForSelector(answer)
      assert.equal(await page.$eval(complete, button => button.disabled), false)
      assert.equal(await page.$eval(answer, field => field.value), 'is')
      assert.equal(await page.$eval(reason, field => field.value), 'She 是第三人称单数，所以 be 动词用 is。')
      assert.equal(requests.length, 2)
      await page.$eval(complete, button => button.scrollIntoView({ block: 'center' }))
      await page.evaluate(() => new Promise(requestAnimationFrame))
      assert.equal(await page.$eval(complete, button => { const r = button.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }), true, '通过后的完成入口应可见且可命中')
      await screenshot(page, `issue1101-${theme}-${initialVerdict}-passed-${width}`)
    }, theme)
  }
})

test('#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过', { skip: !chrome, timeout: 45000 }, async () => {
  for (const theme of ['garden', 'smart-blue']) for (const width of [1024, 1440]) for (const oldVerdict of ['correct', 'incorrect', 'unclear']) {
    const question = { id: 'reused-be-id', type: 'fill_blank', stem: 'She ___ my English teacher.', blanks: [{ id: 'be' }], requireReason: true }
    const oldQuestion = { ...question, stem: 'Tom and his sister ___ in the same class.' }
    const state = { wrongQuestionId: 1, question: { title: 'My brother and I ___ in the same school.', userAnswer: 'is', options: [] }, messages: [], conversation: { sessionId: 'bound-reason', revision: 2, stage: 'practice', drafts: {}, canComplete: false, collection: { status: 'idle', through: 0 }, messages: [
      { id: 'old-question', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(oldQuestion) + '[/AI_COACH_QUESTION]' },
      { id: 'new-question', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' },
    ], practiceSubmissions: [{ requestId: 'old-request', questionId: question.id, questionMessageId: 'old-question', questionType: question.type, answer: JSON.stringify({ answers: [{ id: 'be', value: 'are' }], reason: '两个并列主语表示复数。' }), verdict: oldVerdict }] } }
    await withPage(width, async (_request, path, reply) => {
      if (path.endsWith('/coaching')) { await reply(state); return true }
      return false
    }, async page => {
      await page.evaluateOnNewDocument(() => {
        sessionStorage.setItem('wrong-question-draft-session', 'stale-history')
        sessionStorage.setItem('wrong-question-draft:stale-history:1:cards', JSON.stringify({ 'old-question': JSON.stringify({ answers: [{ id: 'be', value: 'was' }], reason: '这份草稿未提交。' }) }))
      })
      await page.goto(origin + '/student/ai-teacher/wrong-question/1'); await page.waitForSelector('[data-message-id="new-question"] .question-card')
      const old = '[data-message-id="old-question"]', current = '[data-message-id="new-question"]'
      if (await page.$('.practice-history-toggle')) await page.click('.practice-history-toggle')
      assert.equal(await page.$eval(old + ' [aria-label="题卡答案"]', field => field.disabled), true)
      assert.equal(await page.$eval(old + ' [aria-label="题卡答案"]', field => field.value), 'are', '只读旧题必须显示已保存答案，不能被未提交草稿覆盖')
      assert.doesNotMatch(await page.$eval(old + ' .question-card', node => node.textContent), /请根据反馈修改|请根据反馈补充/, '只读旧题不能提示学生修改禁用字段')
      assert.equal(await page.$eval(current + ' [aria-label="题卡答案"]', field => field.disabled), false)
      assert.equal(await page.$eval(current + ' [aria-label="题卡答案"]', field => field.value), '')
      const complete = width < 500 ? '.mobile-stage-continue button' : '.composer > .stage-continue button'
      await page.waitForSelector(complete, { visible: true })
      assert.equal(await page.$eval(complete, button => button.disabled), true)
      assert.match(await page.$eval('.completion-hint', element => element.textContent), oldVerdict === 'correct' ? /完成状态尚未确认/ : /尚未取得整份作答通过/)
      await screenshot(page, `issue1101-${theme}-bound-receipts-${width}-${oldVerdict}`)
      state.conversation.revision++
      state.conversation.messages.push({ id: 'invalid-current', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]{"id":"broken"}[/AI_COACH_QUESTION]' })
      await page.reload(); await page.waitForSelector(current + ' [aria-label="题卡答案"]')
      assert.equal(await page.$eval(current + ' [aria-label="题卡答案"]', field => field.disabled), true, '坏的新题不能重新激活上一道旧题')
    }, theme)
  }
})

for (const width of [1440]) for (const structured of [true, false]) for (const value of ['are', 'is']) test(`英语原题 ${width}/${structured ? '结构化' : '旧开放题'}/${value} 作答与讨论隔离、503刷新原请求重试`, { skip: !chrome, timeout: 30000 }, async () => {
  const prompt = '用 be 动词的正确形式填空，并说明理由：\n\nMy brother and I ___ in the same school.'
  const reason = 'My brother and I 相当于 we，是复数主语，所以用 are。'
  const round = { id: 'english-be', prompt, options: [], multiple: false, closed: false, responses: [], ...(structured ? { questionType: 'fill_blank', blanks: [{ id: 'be' }], requireReason: true } : { responseMode: 'open' }) }
  let state = { sessionId: 'english-fill', wrongQuestionId: null, version: 1, phase: 'practice', canComplete: false, question: { title: prompt, hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', rounds: [round] } }
  const actions = []; let release
  const card = '.question-card', answer = card + ' [aria-label="题卡答案"]', composer = '[aria-label="给教练的消息"]', submit = card + ' > button.primary'
  await withPage(width, async (r, path, reply) => {
    if (path.endsWith('/coaching')) { await reply(state); return true }
    if (path.endsWith('/action')) {
      const body = JSON.parse(r.postData()); actions.push(body)
      if (body.action === 'dialogue_chat') { state.messages.push({ role: 'assistant', content: '合成讨论回复' }); await reply(state); return true }
      await new Promise(resolve => { release = resolve })
      if (actions.length === 2) { await reply({ message: '合成故障，未确认批改' }, 503); return true }
      round.closed = true; round.responses.push({ answer: body.message, requestId: body.requestId })
      state = { ...state, version: state.version + 1, canComplete: value === 'are', messages: [...state.messages, { role: 'assistant', content: value === 'are' ? '合成批改：are 正确' : '合成批改：is 不正确' }] }
      await reply(state); return true
    }
    return false
  }, async page => {
    try {
      await page.goto(origin + '/student/photo-coach'); await page.waitForSelector(card)
      assert.equal(await page.$eval('.input-row button[type=submit]', el => el.textContent), '问教练')
      await page.waitForSelector(answer)
      await page.type(composer, value + '，' + reason)
      assert.equal(await page.$eval(submit, el => el.disabled), true, '讨论草稿不能成为题卡答案')
      await page.click('.input-row button[type=submit]'); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('合成讨论回复'))
      assert.equal(actions[0].action, 'dialogue_chat'); assert.equal(state.canComplete, false)
      await page.type(answer, structured ? value : value + '；' + reason)
      if (structured) {
        assert.equal(await page.$eval(submit, el => el.disabled), true)
        assert.match(await page.$eval(card + ' [role=status]', el => el.textContent), /请补充理由/)
        await page.type('[aria-label="题卡理由"]', reason)
      }
      await page.click(submit); await page.waitForFunction(s => document.querySelector(s)?.textContent.includes('正在提交'), {}, submit)
      assert.equal(await page.$eval(submit, el => el.disabled), true)
      await page.focus(composer); await page.keyboard.press('Enter'); assert.equal(actions.length, 2)
      release(); await page.waitForSelector('.learning-panel > .error')
      const saved = await page.$eval(answer, el => el.value), command = actions[1]
      await page.reload(); await page.waitForSelector('.learning-panel > .error')
      assert.equal(await page.$eval(answer, el => el.value), saved)
      await page.click('.learning-panel > .error button:first-child'); await page.waitForFunction(() => document.querySelector('.question-card > button.primary')?.textContent.includes('正在提交'))
      assert.deepEqual(actions[2], command); assert.equal(command.questionId, 'english-be')
      release(); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('合成批改'))
      await page.waitForSelector('.input-row button[type=submit]')
      assert.equal(round.responses.length, 1); assert.equal(state.canComplete, value === 'are')
      assert.equal(await page.$eval('.learning-controls .stage-next', button => button.disabled), value !== 'are')
      if (structured) assert.deepEqual(JSON.parse(command.message), { answers: [{ id: 'be', value }], reason })
      else assert.equal(command.message, value + '；' + reason)
      await screenshot(page, `english-${width}-${structured ? 'structured' : 'open'}-${value}`)
      await page.reload(); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('合成批改'))
      assert.equal(actions.length, 3)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    } finally { release?.() }
  })
})

for (const legacy of [false, true]) test(`自然对话开放题${legacy ? '升级恢复旧待提交请求' : '新作答'}，失败后保留题卡和独立讨论草稿，刷新同身份重试`, { skip: !chrome, timeout: 45000 }, async () => {
  for (const width of [1440]) {
    const task = { id: 'english-open', type: 'short_answer', stem: 'My brother and I ___ in the same school. 请说明理由。' }
    const state = { wrongQuestionId: 1, question: { title: task.stem, userAnswer: 'is', options: [] }, messages: [], conversation: { sessionId: 'natural-english', revision: 1, stage: 'practice', drafts: {}, canComplete: false, practiceSubmissions: [], collection: { status: 'idle', through: 0 }, messages: [{ id: 'question-message', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(task) + '[/AI_COACH_QUESTION]' }] } }
    if (legacy) for (const [index, answer] of ['is', 'was'].entries()) {
      const content = `我的作答：${answer}\n\n[AI_COACH_ANSWER]${JSON.stringify({ questionId: task.id, questionMessageId: 'question-message', questionType: 'open', answer })}[/AI_COACH_ANSWER]`
      state.conversation.messages.push({ id: `old-answer-${index}`, role: 'user', stage: 'practice', status: 'complete', content, requestId: `old-request-${index}` }, { id: `old-feedback-${index}`, role: 'assistant', stage: 'practice', status: 'complete', content: '此前作答不正确。' })
      state.conversation.practiceSubmissions.push({ questionId: task.id, questionMessageId: 'question-message', questionType: 'open', answer, verdict: 'incorrect' })
    }
    const requests = []; let fail = true
    await withPage(width, async (r, path, reply) => {
      if (path.endsWith('/coaching')) { await reply(state); return true }
      if (path.endsWith('/action/stream')) {
        const body = JSON.parse(r.postData()); requests.push(body)
        if (fail) { fail = false; await reply({ message: '合成故障：暂不能批改' }, 503); return true }
        state.conversation.revision++
        state.conversation.messages.push({ id: 'answer-message', role: 'user', stage: 'practice', status: 'complete', content: body.message, requestId: body.requestId }, { id: 'feedback', role: 'assistant', stage: 'practice', status: 'complete', content: 'are 正确，这是复数主语。', replyTo: 'answer-message' })
        state.conversation.practiceSubmissions.push({ questionId: task.id, questionMessageId: 'question-message', questionType: 'open', answer: 'are，因为主语相当于 we。', verdict: 'correct' }); state.conversation.canComplete = true
        await r.respond({ status: 200, contentType: 'text/event-stream', body: 'event: done\ndata: ' + JSON.stringify(state) + '\n\n' }); return true
      }
      return false
    }, async page => {
      const answer = '.question-card [aria-label="题卡答案"]', composer = '[aria-label="给教练的消息"]'
      if (legacy) await page.evaluateOnNewDocument(() => {
        if (sessionStorage.getItem('legacy-open-seeded')) return
        sessionStorage.setItem('legacy-open-seeded', '1'); sessionStorage.setItem('wrong-question-draft-session', 'legacy-open')
        const answer = 'are，因为主语相当于 we。', message = `我的作答：${answer}\n\n[AI_COACH_ANSWER]${JSON.stringify({ questionId: 'english-open', questionMessageId: 'question-message', questionType: 'open', answer })}[/AI_COACH_ANSWER]`
        sessionStorage.setItem('wrong-question-draft:legacy-open:1:pending', JSON.stringify({ requestId: 'legacy-open-request', stage: 'practice', message }))
      })
      await page.goto(origin + '/student/ai-teacher/wrong-question/1'); await page.waitForSelector(answer)
      assert.equal(await page.$('.composer > .secondary'), null, '不能在同一讨论框旁再叠加作答按钮')
      await page.type(composer, '保留我的普通讨论草稿')
      if (legacy) assert.equal(await page.$eval(answer, el => el.value), 'are，因为主语相当于 we。', '旧待提交答案恢复到题卡，而不是丢失或作为讨论发送')
      else await page.type(answer, 'are，因为主语相当于 we。')
      await page.click('.question-card .primary'); await page.waitForSelector('.error-bar')
      assert.match(await page.$eval('.error-bar', el => el.textContent), /暂不能批改/)
      assert.equal(await page.$eval(answer, el => el.value), 'are，因为主语相当于 we。')
      assert.equal(await page.$eval(composer, el => el.value), '保留我的普通讨论草稿')
      await page.reload(); await page.waitForSelector(answer)
      assert.equal(await page.$eval(answer, el => el.value), 'are，因为主语相当于 we。')
      await page.click('.question-card .primary'); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('are 正确'))
      assert.equal(requests.length, 2)
      // A tracing span is new per HTTP attempt; the business idempotency key,
      // target, answer and stage must remain identical.
      const { traceId: firstTrace, ...first } = requests[0], { traceId: retryTrace, ...retried } = requests[1]
      assert.deepEqual(retried, first)
      if (legacy) assert.equal(first.requestId, 'legacy-open-request')
      const wire = JSON.parse(requests[0].message.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1])
      assert.deepEqual(wire, { questionId: task.id, questionMessageId: 'question-message', questionType: 'open', answer: 'are，因为主语相当于 we。' })
      assert.equal(await page.$eval(composer, el => el.value), '保留我的普通讨论草稿')
      await screenshot(page, `natural-open-${width}`)
      if (legacy) {
        await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.endsWith(':cards')).forEach(key => sessionStorage.removeItem(key)))
        await page.reload(); await page.waitForSelector(answer)
        assert.equal(await page.$eval(answer, el => el.value), 'are，因为主语相当于 we。', '没有pending时回读最新已保存答案，而不是第一条历史错答')
      }
    })
  }
})

test('拍题旧开放题拒绝纯空白，保留非空答案原字节', { skip: !chrome, timeout: 30000 }, async () => {
  for (const width of [1440]) {
    const round = { id: 'english-whitespace', prompt: 'My brother and I ___ in the same school. 请说明理由。', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
    const state = { sessionId: 'english-fill', wrongQuestionId: null, version: 1, phase: 'practice', canComplete: false, question: { title: round.prompt, hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', rounds: [round] } }
    const writes = []
    await withPage(width, async (request, path, reply) => {
      if (path.endsWith('/coaching')) { await reply(state); return true }
      if (path.endsWith('/action')) {
        const command = JSON.parse(request.postData()); writes.push(command)
        round.closed = true; round.responses.push({ answer: command.message, requestId: command.requestId })
        state.messages.push({ role: 'assistant', content: '合成保存：答案已收到' }); await reply(state); return true
      }
      return false
    }, async page => {
      const answer = '.question-card [aria-label="题卡答案"]', submit = '.question-card > button.primary'
      await page.goto(origin + '/student/photo-coach'); await page.waitForSelector(answer)
      await page.type(answer, ' \n  ')
      assert.equal(await page.$eval(submit, button => button.disabled), true, '空格和换行仍是缺少答案')
      assert.match(await page.$eval('.question-card [role=status]', element => element.textContent), /请在这里填写答案/)
      await page.click(submit)
      await page.evaluate(() => new Promise(requestAnimationFrame))
      assert.deepEqual(writes, [], '缺答案不能发送请求或触发题目变化错误')
      await screenshot(page, `blank-open-${width}`)
      await page.$eval(answer, field => field.select())
      const value = '  are，因为并列主语相当于 we。  '
      await page.type(answer, value); assert.equal(await page.$eval(submit, button => button.disabled), false)
      await page.click(submit); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('合成保存'))
      assert.equal(writes.length, 1); assert.equal(writes[0].message, value); assert.equal(writes[0].questionId, round.id)
    })
  }
})

for (const adapter of ['photo', 'natural']) for (const theme of ['garden', 'smart-blue']) test(`${adapter} ${theme} 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复`, { skip: !chrome, timeout: 45000 }, async () => {
  for (const width of [1024, 1440]) {
    const state = adapter === 'photo'
      ? { sessionId: 'english-fill', wrongQuestionId: null, version: 1, phase: 'practice', canComplete: true, question: { title: '英语原题', hasSourceImage: false }, messages: [] }
      : { wrongQuestionId: 1, question: { title: '英语原题', userAnswer: 'is', options: [] }, messages: [], conversation: { sessionId: 'natural-english', revision: 1, stage: 'practice', canComplete: true, drafts: {}, messages: [], collection: { status: 'idle', through: 0 } } }
    const commands = []; let fail = true, missingCompletion = true
    await withPage(width, async (r, path, reply) => {
      if (path.endsWith('/coaching')) { await reply(state); return true }
      if (path.endsWith('/action')) {
        const body = JSON.parse(r.postData()); commands.push(body)
        if (fail) { fail = false; await reply({ message: '完成状态未保存' }, 503); return true }
        if (missingCompletion) { missingCompletion = false; await reply(state); return true }
        const progress = adapter === 'photo' ? state : state.conversation
        progress.completion = { completedAt: '2026-10-24T00:00:00.000Z' }
        await reply(state); return true
      }
      return false
    }, async page => {
      const route = adapter === 'photo' ? '/student/photo-coach' : '/student/ai-teacher/wrong-question/1'
      const url = origin + route + '?returnTo=' + encodeURIComponent('/student/wrong-book?book=list&notebook=1&status=all')
      const button = adapter === 'photo' ? '.learning-controls .stage-next' : width < 500 ? '.mobile-stage-continue button' : '.stage-continue button'
      await page.goto(url); await page.waitForSelector(button, { visible: true }); await page.click(button)
      await page.waitForFunction(() => document.body.textContent.includes('完成状态未保存'))
      assert.equal(await page.$('.el-message--success'), null)
      assert.equal(await page.$('.coaching-completion-fireworks'), null, '保存失败不能播放烟花')
      await page.reload(); await page.waitForSelector(button, { visible: true })
      await page.evaluate(() => {
        window.fireworkTiming = []
        new MutationObserver(records => { for (const record of records) for (const key of ['addedNodes', 'removedNodes']) {
          for (const node of record[key]) if (node.nodeType === 1 && node.matches('.coaching-completion-fireworks')) window.fireworkTiming.push(performance.now())
        } }).observe(document.body, { childList: true })
      })
      if (adapter === 'photo') await page.click('.learning-panel > .error button:first-child')
      else await page.click(button)
      await page.waitForFunction(() => document.body.textContent.includes('完成状态尚未确认'))
      assert.equal(await page.$('.coaching-completion-fireworks'), null, 'HTTP成功但没有保存完成回执时不能庆祝')
      assert.equal(await page.$('.el-message--success'), null)
      await page.click(button)
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      await page.waitForSelector('.coaching-completion-fireworks')
      const fireworks = await page.$eval('.coaching-completion-fireworks', el => {
        const style = getComputedStyle(el), rect = el.getBoundingClientRect()
        return { hidden: el.getAttribute('aria-hidden'), pointerEvents: style.pointerEvents,
          fits: rect.width === innerWidth && rect.height === innerHeight }
      })
      assert.equal(fireworks.hidden, 'true'); assert.equal(fireworks.pointerEvents, 'none'); assert.equal(fireworks.fits, true)
      // Wait for actual painted sparks rather than accepting an empty overlay.
      await page.waitForFunction(() => { const el = document.querySelector('.coaching-completion-fireworks'); return el && el.getContext('2d').getImageData(0, 0, el.width, el.height).data.some((v, i) => i % 4 === 3 && v > 0) })
      await screenshot(page, `completion-fireworks-${adapter}-${theme}-${width}`)
      assert.deepEqual(commands[1], commands[0], '完成失败刷新后复用同一提交身份')
      assert.deepEqual(commands[2], commands[0], '未确认完成时重试仍复用原提交')
      await page.waitForSelector('.el-message--success')
      await page.waitForFunction(() => { const node = document.querySelector('.el-message--success'), rect = node?.getBoundingClientRect(); return rect && rect.top >= 0 && rect.bottom <= innerHeight && getComputedStyle(node).opacity === '1' })
      const feedback = await page.$eval('.el-message--success', el => el.textContent)
      assert.match(feedback, /做得好/); assert.match(feedback, /下次/); assert.doesNotMatch(feedback, /已经掌握|长期掌握/)
      const appearance = await page.$eval('.coaching-completion-feedback', node => {
        const theme = node.closest('[data-student-garden]')
        if (!theme) return null
        const style = getComputedStyle(node), tokens = getComputedStyle(theme), ctx = document.createElement('canvas').getContext('2d')
        const color = value => { if (!CSS.supports('color', value)) throw new Error('missing theme color'); ctx.fillStyle = value; return ctx.fillStyle }
        return { actual: [style.backgroundColor, style.borderTopColor, getComputedStyle(node.querySelector('.el-message__content')).color].map(color), expected: ['--color-bg-card', '--color-success', '--color-text-primary'].map(token => color(tokens.getPropertyValue(token).trim())) }
      })
      assert.ok(appearance, '完成反馈必须继承持久学生主题根')
      assert.deepEqual(appearance.actual, appearance.expected, '完成反馈按面板、成功边框和正文语义令牌呈现')
      const contrast = await page.$eval('.coaching-completion-feedback', node => {
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
        const luminance = color => { ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); const rgb = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 }
        const foreground = luminance(getComputedStyle(node.querySelector('.el-message__content')).color), background = luminance(getComputedStyle(node).backgroundColor)
        return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05)
      })
      assert.ok(contrast >= 4.5, `鼓励与提醒必须可读，文字对比度 ${contrast}`)
      assert.equal(new URL(page.url()).searchParams.get('notebook'), '1')
      await screenshot(page, `completion-${adapter}-${width}`)
      await page.waitForFunction(() => !document.querySelector('.coaching-completion-fireworks'), { timeout: 3000 })
      const lifetime = await page.evaluate(() => window.fireworkTiming[1] - window.fireworkTiming[0])
      assert.ok(lifetime >= 1800 && lifetime < 3000, `烟花应播放约两秒，实际${lifetime}ms`)
      assert.ok(await page.$('.el-message--success'), '两秒烟花结束后鼓励话术仍保留')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      await page.reload(); assert.equal(await page.$('.el-message--success'), null); assert.equal(await page.$('.coaching-completion-fireworks'), null)
      await page.goto(url); await page.waitForSelector(button, { visible: true }); await page.click(button)
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(await page.$('.el-message--success'), null); assert.equal(await page.$('.coaching-completion-fireworks'), null); assert.equal(commands.length, 3)
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
      await page.evaluate(async () => { const { showCoachingCompletionFireworks } = await import('/src/views/student/components/coaching-completion-fireworks.ts'); showCoachingCompletionFireworks() })
      assert.equal(await page.$('.coaching-completion-fireworks'), null, '减少动态效果时不播放烟花')
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
      delete (adapter === 'photo' ? state : state.conversation).completion
      await page.goto(url); await page.waitForSelector(button, { visible: true })
      await page.evaluate(() => { window.__blockCompletionReturn = true })
      await Promise.all([page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/action')), page.click(button)])
      await page.waitForFunction(() => { const selector = location.pathname.includes('/photo-coach') ? '.learning-controls .stage-next' : innerWidth < 500 ? '.mobile-stage-continue button' : '.stage-continue button'; return !document.querySelector(selector)?.disabled })
      assert.equal(commands.length, 4)
      assert.notEqual(await page.evaluate(() => location.pathname), '/student/wrong-book')
      assert.equal(await page.$('.coaching-completion-fireworks'), null, '完成保存但返回取消时不能播放烟花')
      assert.equal(await page.$('.el-message--success'), null)
      await page.evaluate(() => { window.__blockCompletionReturn = false })
      await page.click(button); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(commands.length, 4, '已保存完成再次返回不能重发完成请求')
      assert.equal(await page.$('.coaching-completion-fireworks'), null, '补做返回不重播完成烟花')

    }, theme)
  }
})
