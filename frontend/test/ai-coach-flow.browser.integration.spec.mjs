import { includeMobile } from './desktop-cases.mjs'
import { withVoiceReceiver, voiceBrowserArgs, verifyHoldSpace, verifyNoSpeechRecovery } from './helpers/voice-input-browser.mjs'
import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

const account = {
  username: 'student1', name: '小明', maskedPhone: '138****8000', createdAt: '2026-08-01T08:00:00.000Z', accountStateVersion: 'A'.repeat(43),
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
}
const knowledgeBase = { id: 11, name: '鲁教版数学八年级上册', subjectName: '数学', gradeName: '八年级', textbookName: '鲁教版八年级上册', studentUsable: true, documentStats: { pass: 1, warn: 0, fail: 0 } }
const topic = { courseRef: 'course:1', courseTitle: '第一章', lessonRef: 'lesson:593', lessonTitle: '因式分解', knowledgePointRef: 'knowledge-point:2', displayName: '提公因式法' }

test('电脑端选书未展开时，无引用的练习卡也按公式显示各组单位，原页入口跟随蓝色主题', { skip: skipReason, timeout: 25_000 }, async () => {
  const sources = [{ citationLabel: 'S1', documentId: 46, chunkId: 4, documentVersionId: 19,
    fileHash: 'a'.repeat(64), documentName: 'synthetic-book.pdf', fileType: 'pdf', pageStart: 24, pageEnd: 24, snippet: '' }]
  const card = { id: 'choose-lengths', type: 'single_choice', stem: '以下哪一组边长能构成三角形？',
    options: [{ label: 'A', text: '$3 \text{ cm}$、$4 \text{ cm}$、$7 \text{ cm}$' },
      { label: 'B', text: '$6 \\text{ cm}$、$8 \\text{ cm}$、$10 \\text{ cm}$' }] }
  await withMockedCoach({ messages: [
    { id: 1, role: 'assistant', content: '先看书里的例子。', sources },
    { id: 2, role: 'user', content: '让我独立练习。' },
    { id: 3, role: 'assistant', content: '[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]' },
  ] }, async page => {
    await page.evaluate(() => localStorage.setItem('xy-student-style-theme', 'smart-blue'))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[data-student-style="smart-blue"] .source-open')
    await page.waitForSelector('.coach-options .katex-html')
    assert.deepEqual(await page.evaluate(() => ({
      active: Boolean(document.querySelector('.pdf-reader')),
      color: getComputedStyle(document.querySelector('.source-open')).color,
      lengths: [...document.querySelectorAll('.coach-options .katex-html')].map(el => el.textContent.replace(/\s/g, '')),
    })), { active: false, color: 'rgb(21, 101, 192)', lengths: ['3cm', '4cm', '7cm', '6cm', '8cm', '10cm'] })
    await page.click('.coach-options label:nth-of-type(2)')
    assert.equal(await page.$eval('.coach-options input:checked', el => el.value), 'B')
  })
})

test('教练同版原页先读单页，失败可重试，刷新仍打开保存的物理页', { skip: skipReason, timeout: 25_000 }, async () => {
  const editions = [{ id: 46, version: 19, page: 24, hash: 'a'.repeat(64) }, { id: 47, version: 20, page: 94, hash: 'b'.repeat(64) }]
  const sources = editions.map((entry, index) => ({
    citationLabel: `S${index + 1}`, documentId: entry.id, chunkId: index + 4, documentVersionId: entry.version,
    fileHash: entry.hash, documentName: `synthetic-book-${index + 1}.pdf`, fileType: 'pdf', pageStart: entry.page, pageEnd: entry.page, snippet: '',
  }))
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
  const pageReads = [], fullReads = []
  await withMockedCoach({ messages: [{ id: 1, role: 'assistant', content: '请查看已保存的教材原页。', sources }], intercept: async request => {
    const url = new URL(request.url())
    if (url.pathname.includes('/access-url') || url.pathname.startsWith('/api/student/source-files/')) {
      fullReads.push(url.pathname)
      await request.respond({ status: 503 }); return true
    }
    const edition = editions.find(entry => url.pathname === `/api/student/sources/${entry.id}/pages/${entry.page}`)
    if (!edition) return false
    pageReads.push([edition.page, url.searchParams.get('documentVersionId'), url.searchParams.get('fileHash')])
    await request.respond(pageReads.length === 1 ? { status: 503 }
      : { status: 200, contentType: 'image/png', body: pageReads.length === 2 ? Buffer.from('damaged') : png })
    return true
  } }, async page => {
    const savedCards = async () => {
      await page.waitForSelector('.source-card')
      const summary = await page.$('.answer-evidence:not([open]) summary')
      if (summary) await summary.click()
      await page.waitForSelector('.source-card', { visible: true })
      return page.$$('.source-card')
    }
    const visiblePage = async physicalPage => {
      await page.waitForFunction(expected => {
        const image = document.querySelector('.coach-source-page-image')
        return image?.naturalWidth > 0 && image.alt.includes(String(expected)) && image.getBoundingClientRect().width > 0
      }, { timeout: 5000 }, physicalPage)
    }
    await (await savedCards())[0].click()
    const retry = page.locator('aria/重试原页').setTimeout(5000)
    await page.waitForFunction(() => document.querySelector('.coach-source-page-body')?.textContent.includes('暂时无法生成原页预览'))
    await retry.click()
    await page.waitForFunction(() => document.querySelector('.coach-source-page-body')?.textContent.includes('原页图片无法显示'))
    await retry.click()
    await visiblePage(24)
    await page.locator('aria/关闭原页预览').click()
    await (await savedCards())[1].click()
    await visiblePage(94)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await (await savedCards())[0].click()
    await visiblePage(24)
    assert.deepEqual(pageReads, [editions[0], editions[0], editions[0], editions[1], editions[0]].map(entry => [entry.page, String(entry.version), entry.hash]))
    assert.deepEqual(fullReads, [])
  })
})

test('AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX', { skip: skipReason, timeout: 20_000 }, async () => {
  const multiQuestion = `先完成这一题。\n[AI_COACH_QUESTION]{"id":"q1","type":"single_choice","stem":"把 $x^2 + 12x + 36$ 分解因式，正确结果是？","options":[{"label":"A","text":"$(x+6)^2$"},{"label":"B","text":"$(x-6)^2$"},{"label":"C","text":"$(x+36)(x+1)$"},{"label":"D","text":"$x(x+12)+36$"}]}[/AI_COACH_QUESTION]\n第 2 题\n[AI_COACH_QUESTION]{"id":"q2","type":"fill_blank","stem":"不应展示","placeholder":"请输入答案"}[/AI_COACH_QUESTION]`
  await withMockedCoach({ messages: [{ id: 1, role: 'assistant', content: multiQuestion }] }, async page => {
    await page.waitForSelector('.ai-coach-question-card')
    const result = await page.$eval('.ai-coach-question-card', card => ({
      cards: document.querySelectorAll('.ai-coach-question-card').length,
      hasKatex: Boolean(card.querySelector('.katex')),
      text: card.innerText,
      pageText: document.body.innerText,
    }))
    assert.equal(result.cards, 1)
    assert.equal(result.hasKatex, true)
    assert.doesNotMatch(result.text, /\$|\^/)
    assert.doesNotMatch(result.pageText, /AI_COACH_QUESTION|第 2 题|不应展示/)
  })
})

for (const width of [1280]) test(`重复选择题只显示卡片并可提交刷新（${width}px）`, { skip: skipReason, timeout: 25_000 }, async () => {
  const stem = '下列方程中，是一元二次方程的是（　　）'
  const question = { id: 'duplicate-choice', type: 'single_choice', stem, options: [
    { label: 'A', text: 'x^2 + 1/x = 1' }, { label: 'B', text: '2x^2 - 3x = 0' },
    { label: 'C', text: 'x^2 + y = 1' }, { label: 'D', text: '(x-1)^2 = x^2 + 2' },
  ] }
  const content = width === 390
    ? '题型：概念辨析。\n\n题目：\n以下方程中，哪一个属于一元二次方程？ A. x^2 + 1/x = 1 B. 2x^2 - 3x = 0 C. x^2 + y = 1 D. (x-1)^2 = x^2 + 2\n\n想一想：最高次数是多少？\n[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]'
    : String.raw`题型：概念辨析。

**题目：**

以下方程中，
哪一个属于一元二次方程？

A. $x^2 +
\dfrac{1}{x} = 1$

B. $2x^2 -
3x = 0$

C. $x^2 + y = 1$

D. $(x-1)^2 = x^2 + 2$

想一想：最高次数是多少？

[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]`
  await withMockedCoach({ messages: [{ id: 1, role: 'assistant', content }], requests: [] }, async page => {
    await page.setViewport({ width, height: 900 })
    await page.waitForSelector('.ai-coach-question-card')
    const text = await page.$eval('.messages-area', e => e.innerText)
    assert.equal(text.split(stem).length - 1, 1)
    assert.doesNotMatch(text, /以下方程中|哪一个属于/)
    assert.match(text, /题型：概念辨析/)
    assert.match(text, /想一想：最高次数是多少/)
    await page.click('.ai-coach-question-card input[value="B"]')
    await page.click('.ai-coach-submit')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('题卡作答已收到'))
    await page.reload(); await page.waitForSelector('.ai-coach-question-card')
    assert.equal(await page.$eval('.ai-coach-question-card input[value="B"]', e => e.checked && e.matches(':disabled')), true)
    assert.equal((await page.$eval('.messages-area', e => e.innerText)).split(stem).length - 1, 1)
  })
})

test('普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复', { skip: skipReason, timeout: 30_000 }, async () => {
  const requests = []
  await withMockedCoach({ route: '', requests, messages: [{ id: 1, role: 'assistant', content: '历史会话验证内容' }] }, async page => {
    await page.waitForFunction(() => document.body.innerText.includes('今天，我们一起弄懂什么？'))
    assert.equal(new URL(page.url()).searchParams.has('session'), false)
    assert.equal(requests.some(r => /chat-sessions\/31\/messages/.test(r.path)), false)
    assert.equal(requests.some(r => r.path === '/api/student/chat-sessions' && r.method === 'POST'), false)
    await page.click('.conv-select[aria-label="因式分解"]')
    await page.waitForFunction(() => document.body.innerText.includes('历史会话验证内容'))
    assert.equal(new URL(page.url()).searchParams.get('session'), '31')
    await page.reload()
    await page.waitForFunction(() => document.body.innerText.includes('历史会话验证内容'))
  })
})

test('知识点深链在学科列表为空时仍只创建一次对应会话', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = []
  await withMockedCoach({ subjects: [], sessions: [], route: '?lessonRef=lesson:593&subject=%E6%95%B0%E5%AD%A6', requests }, async page => {
    await page.waitForFunction(() => document.body.innerText.includes('请问是否要进行昨日内容小测？'), { timeout: 8_000 })
    const creates = requests.filter(item => item.method === 'POST' && item.path === '/api/student/chat-sessions')
    assert.equal(creates.length, 1)
    const payload = JSON.parse(creates[0].body)
    assert.equal(payload.title, '提公因式法')
    assert.equal(payload.subject, '数学')
    assert.deepEqual(payload.kbIds, [11])
    assert.equal(requests.filter(item => item.path.endsWith('/messages/stream')).length, 1)
    assert.equal(requests.filter(item => item.path === '/api/student/knowledge-bases/11/learning-scope').length > 0, true)
    assert.equal(requests.find(item => item.path.endsWith('/messages/stream'))?.body.includes('我想学习知识点「提公因式法」'), true)
    await page.waitForFunction(() => !/lessonRef|subject/.test(new URL(location.href).search))
    assert.doesNotMatch(new URL(page.url()).search, /lessonRef|subject/)
  })
})

test('无匹配教材范围时保留知识点 URL 并给出可重试提示', { skip: skipReason, timeout: 20_000 }, async () => {
  await withMockedCoach({ subjects: [], sessions: [], scope: [], route: '?lessonRef=lesson:593&subject=%E6%95%B0%E5%AD%A6' }, async page => {
    await page.waitForFunction(() => document.body.innerText.includes('没有找到这个知识点对应的教材范围。'))
    assert.equal(new URL(page.url()).searchParams.get('subject'), '数学')
    assert.equal(new URL(page.url()).searchParams.get('lessonRef'), 'lesson:593')
    assert.equal(await page.$eval('.coach-scope-empty button', button => button.textContent?.trim()), '重试')
  })
})

for(const type of ['single_choice','fill_blank'])test(`AI 教练 ${type} 题卡提交并在刷新后保留作答`,{skip:skipReason,timeout:20000},async()=>{
 const q=type==='single_choice'?{id:'shared-choice',type,stem:'$1+1$ 等于多少？',options:[{label:'A',text:'1'},{label:'B',text:'2'},{label:'C',text:'3'},{label:'D',text:'4'}]}:{id:'shared-fill',type,stem:'$6 \\times 7$ 等于多少？',placeholder:'填写数值'}
 const options={messages:[{id:1,role:'assistant',content:'请作答。\n[AI_COACH_QUESTION]'+JSON.stringify(q)+'[/AI_COACH_QUESTION]'}],requests:[]}
 await withMockedCoach(options,async page=>{
  await page.waitForSelector('.ai-coach-question-card')
  if(type==='single_choice'){
   await page.click('.ai-coach-question-card input[value="B"]')
   await page.waitForFunction(() => {
    const submit = document.querySelector('.ai-coach-question-card .ai-coach-submit')
    return submit instanceof HTMLButtonElement && !submit.disabled
   })
  }else await page.type('.ai-coach-fill input','42')
  await page.click('.ai-coach-question-card .ai-coach-submit')
  await page.waitForFunction(()=>document.querySelector('.messages-area')?.textContent.includes('题卡作答已收到'))
  await page.reload();await page.waitForSelector('.ai-coach-question-card')
  assert.match(await page.$eval('.ai-coach-question-card',e=>e.textContent),/已作答/)
  assert.equal(await page.$eval('.ai-coach-submit',e=>e.disabled),true)
  if(type==='single_choice')assert.equal(await page.$eval('.ai-coach-question-card input[value="B"]',e=>e.checked),true);else assert.equal(await page.$eval('.ai-coach-fill input',e=>e.value),'42')
  assert.doesNotMatch(await page.$eval('.messages-area',e=>e.textContent),/AI_COACH_ANSWER|AI_COACH_QUESTION/)
  const body=options.requests.find(r=>r.path.endsWith('/31/messages/stream'))?.body||''
  assert.match(body,/AI_COACH_ANSWER/)
 })
})

for (const type of ['multiple_choice', 'true_false', 'multi_blank']) test(`AI 教练扩展题卡 ${type} 使用对应控件并恢复真实提交`, { skip: skipReason, timeout: 25000 }, async () => {
  const question = type === 'multiple_choice'
    ? { id: 'shared-multiple', type, stem: '选出偶数', options: [{ label: 'A', text: '2' }, { label: 'B', text: '3' }, { label: 'C', text: '4' }] }
    : type === 'true_false'
      ? { id: 'shared-judgment', type, stem: '1 是偶数，判断并说明理由', requireReason: true }
      : { id: 'shared-blanks', type: 'fill_blank', stem: 'My brother and I __ students. We __ at school.', blanks: [{ id: 'first' }, { id: 'second' }] }
  const options = { messages: [{ id: 1, role: 'assistant', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' }], requests: [] }
  await withMockedCoach(options, async page => {
    await page.waitForSelector('.ai-coach-question-card')
    assert.equal(await page.$$eval('.ai-coach-question-card .ai-coach-submit', buttons => buttons.length), 1)
    assert.equal(await page.$eval('.ai-coach-submit', button => button.disabled), true)
    if (type === 'multiple_choice') {
      assert.equal(await page.$$eval('.ai-coach-question-card input[type=checkbox]', inputs => inputs.length), 3)
      await page.click('.ai-coach-question-card input[value=A]'); await page.click('.ai-coach-question-card input[value=C]')
    } else if (type === 'true_false') {
      await page.click('.ai-coach-question-card input[value="错误"]')
      assert.equal(await page.$eval('.ai-coach-submit', button => button.disabled), true)
      await page.type('.ai-coach-question-card textarea', '1不能被2整除')
    } else {
      await page.type('.ai-coach-question-card input[aria-label="题卡第1空"]', 'are')
      assert.equal(await page.$eval('.ai-coach-submit', button => button.disabled), true)
      await page.type('.ai-coach-question-card input[aria-label="题卡第2空"]', 'study')
    }
    await page.click('.ai-coach-submit')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('题卡作答已收到'))
    await page.reload(); await page.waitForSelector('.ai-coach-question-card')
    assert.match(await page.$eval('.ai-coach-question-card', card => card.textContent), /已作答/)
    assert.equal(await page.$eval('.ai-coach-submit', button => button.disabled), true)
    assert.equal(await page.$$eval('.ai-coach-question-card input', inputs => inputs.every(input => input.matches(':disabled'))), true)
    if (type === 'multiple_choice') assert.deepEqual(await page.$$eval('.ai-coach-question-card input:checked', inputs => inputs.map(input => input.value)), ['A', 'C'])
    else if (type === 'true_false') assert.equal(await page.$eval('.ai-coach-question-card textarea', input => input.value), '1不能被2整除')
    else assert.deepEqual(await page.$$eval('.ai-coach-question-card input', inputs => inputs.map(input => input.value)), ['are', 'study'])
    const submitted = JSON.parse(options.requests.find(request => request.path.endsWith('/31/messages/stream')).body)
    const protocol = JSON.parse((submitted.content || submitted.message).match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1])
    assert.equal(protocol.questionType, question.type)
    assert.equal(protocol.questionMessageId, '1')
    if (type === 'multiple_choice') assert.equal(protocol.answer, 'A,C')
    else assert.equal(JSON.parse(protocol.answer).answers.length, type === 'true_false' ? 1 : 2)
    assert.doesNotMatch(await page.$eval('.messages-area', element => element.textContent), /AI_COACH_ANSWER|AI_COACH_QUESTION/)
  })
})

test('相同题目编号只恢复对应消息的答案，提交与刷新不串题', { skip: skipReason, timeout: 25_000 }, async () => {
  const q = { id: 'reused-q1', type: 'single_choice', stem: '选择正确结果', options: ['A', 'B', 'C', 'D'].map(label => ({ label, text: label })) }
  const card = '[AI_COACH_QUESTION]' + JSON.stringify(q) + '[/AI_COACH_QUESTION]'
  const answer = '我的选择：B\n[AI_COACH_ANSWER]' + JSON.stringify({ questionId: q.id, questionMessageId: '20', questionType: q.type, answer: 'B' }) + '[/AI_COACH_ANSWER]'
  const options = { messages: [{ id: 10, role: 'assistant', content: card }, { id: 20, role: 'assistant', content: card }, { id: 21, role: 'user', content: answer }], requests: [] }
  await withMockedCoach(options, async page => {
    await page.waitForSelector('.ai-coach-question-card')
    const states = () => page.$$eval('.ai-coach-question-card', cards => cards.map(card => ({ answered: card.textContent.includes('已作答'), selected: card.querySelector('input:checked')?.value })))
    assert.deepEqual(await states(), [{ answered: false }, { answered: true, selected: 'B' }])
    await page.locator('.ai-coach-question-card input[value="A"]').click()
    await page.waitForFunction(() => {
      const firstSubmit = document.querySelectorAll('.ai-coach-question-card .ai-coach-submit')[0]
      return firstSubmit instanceof HTMLButtonElement && !firstSubmit.disabled
    })
    await page.locator('.ai-coach-question-card .ai-coach-submit').click()
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('题卡作答已收到'))
    const body = JSON.parse(options.requests.find(r => r.path.endsWith('/31/messages/stream')).body)
    assert.match(body.content || body.message, /"questionMessageId":"10"/)
    await page.reload(); await page.waitForSelector('.ai-coach-question-card')
    assert.deepEqual(await states(), [{ answered: true, selected: 'A' }, { answered: true, selected: 'B' }])
  })
})

test('聊天完成事件保留回答身份，显示反馈入口且不触发备用请求', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = []
  const streamBody = 'data: {"t":"这是完整回答"}\n\nevent: done\ndata: {"answerRef":"answer:test","sources":[]}\n\n'
  await withMockedCoach({ requests, streamBody }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.type('.chat-input', '解释提公因式法')
    await page.click('.send-btn')
    await page.waitForSelector('.answer-feedback')
    assert.equal(await page.$eval('.send-btn', button => button.getAttribute('aria-label')), '发送')
    assert.equal(requests.filter(r => r.method === 'POST' && /\/messages(?:\/stream)?$/.test(r.path)).length, 1)
    assert.match(await page.$eval('.answer-feedback', el => el.textContent), /有帮助/)
  })
})

test('电脑端保留查书开场，只展示明确的轮数上限，不透传其他服务错误', { skip: skipReason, timeout: 30_000 }, async () => {
  const limit = '本次处理已达轮数上限，请继续提问。'
  for (const message of [limit, limit + '内部诊断信息']) {
    const requests = []
    const streamBody = 'data: {"t":"我查一下这册教材的目录。"}\n\nevent: error\ndata: '
      + JSON.stringify({ errorCode: 'dependency_unavailable', message }) + '\n\n'
    await withMockedCoach({ requests, streamBody, evidenceName: message === limit ? 'book-round-limit' : undefined }, async (page, capture) => {
      await page.waitForSelector('.conv-select[aria-pressed="true"]')
      await page.type('.chat-input', '开始学习鲁教版八年级上册数学。')
      await capture('question')
      await page.click('.send-btn')
      await page.waitForSelector('.process-status')
      await capture('result')
      const status = await page.$eval('.process-status', el => el.textContent)
      assert.ok(status.includes(message === limit ? limit : '回答未完成'), status)
      const answer = await page.$eval('.message-row.assistant:last-child', el => el.textContent)
      assert.match(answer, /我查一下这册教材的目录/)
      assert.doesNotMatch(answer, /内部诊断信息/)
      assert.equal(requests.filter(r => r.method === 'POST' && /\/messages(?:\/stream)?$/.test(r.path)).length, 1)
    })
  }
})

test('普通首问采用服务端选书，选择有歧义时保留问题和学生的明确取消', { skip: skipReason, timeout: 30_000 }, async () => {
  const requests = []
  const question = '我想学三角形的三边关系'
  let askForEdition = true
  const options = { route: '', sessions: [], requests, intercept: async request => {
    const { pathname } = new URL(request.url())
    if (request.method() === 'POST' && pathname === '/api/student/chat-sessions') {
      if (askForEdition) {
        askForEdition = false
        await request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({
          code: 409, errorCode: 'textbook_selection_required', message: '请选择册次和版本。', data: null,
        }) })
        return true
      }
      const body = JSON.parse(request.postData())
      const session = { id: 77, title: question, subject: '数学', selectedKbIds: JSON.stringify(body.kbIds ?? [11]), totalMessages: 0 }
      options.sessions = [session]
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: session }) })
      return true
    }
    if (pathname === '/api/student/chat-sessions/77/messages/stream') {
      await request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"这是本次教学正文。"}\n\nevent: done\ndata: {"sources":[]}\n\n' })
      return true
    }
    return false
  } }
  await withMockedCoach(options, async page => {
    await page.type('.chat-input', question)
    await page.click('.send-btn')
    await page.waitForSelector('#coach-material-picker', { visible: true })
    const first = JSON.parse(requests.find(r => r.path === '/api/student/chat-sessions' && r.method === 'POST').body)
    assert.equal(first.initialTextbookQuestion, question)
    assert.equal(Object.hasOwn(first, 'kbIds'), false)
    assert.equal(await page.$eval('.chat-input', node => node.value), question)
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
    await page.click('.kb-save-btn')
    await page.waitForSelector('#coach-material-picker', { hidden: true })
    await page.click('.send-btn')
    await page.waitForFunction(() => document.body.innerText.includes('这是本次教学正文。'))
    const retry = JSON.parse(requests.filter(r => r.path === '/api/student/chat-sessions' && r.method === 'POST')[1].body)
    assert.deepEqual(retry.kbIds, [])
    assert.equal(Object.hasOwn(retry, 'initialTextbookQuestion'), false)
    assert.equal(await page.$('.current-textbook'), null)
  })
  options.sessions = []; requests.length = 0
  await withMockedCoach(options, async page => {
    await page.type('.chat-input', question); await page.click('.send-btn')
    await page.waitForFunction(() => document.body.innerText.includes('这是本次教学正文。'))
    assert.match(await page.$eval('.current-textbook', button => button.innerText), /鲁教版数学八年级上册/)
    await page.reload()
    await page.waitForSelector('.current-textbook', { visible: true })
    assert.match(await page.$eval('.current-textbook', button => button.innerText), /鲁教版数学八年级上册/)
  })
})

test('AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = []
  await withMockedCoach({ requests, streamBody: 'data: {"t":"这是完整回答"}\n\nevent: done\ndata: {}\n\n',
    intercept: async request => {
      if (!new URL(request.url()).pathname.endsWith('/31/latency')) return false
      await request.respond({ status: 503, contentType: 'application/json', body: '{}' })
      return true
    },
  }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.type('.chat-input', '解释提公因式法')
    const metricResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/31/latency'))
    await page.click('.send-btn')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('这是完整回答'))
    await page.waitForFunction(() => !document.querySelector('.stop-btn'))
    await metricResponse
    const stream = requests.find(item => item.path.endsWith('/31/messages/stream'))
    const metric = requests.filter(item => item.path.endsWith('/31/latency'))
    assert.equal(metric.length, 1)
    const body = JSON.parse(metric[0].body)
    assert.equal(body.traceId, stream.headers['x-request-id'])
    assert.equal(body.mode, 'ordinary')
    assert.equal(body.outcome, 'success')
    assert.ok(body.firstContentMs >= body.headersMs)
    assert.equal(typeof body.firstFrameMs, 'number')
    assert.equal(JSON.stringify(body).includes('解释提公因式法'), false)
    assert.equal(JSON.stringify(body).includes('这是完整回答'), false)
    assert.match(await page.$eval('.messages-area', element => element.textContent), /这是完整回答/)
  })
})

test('普通教练单独计时出题与题卡答后回复', { skip: skipReason, timeout: 20000 }, async () => {
  const requests = []
  const question = '[AI_COACH_QUESTION]{"id":"timing-card","type":"single_choice","stem":"2 加 3 等于多少？","options":[{"label":"A","text":"5"},{"label":"B","text":"6"}]}[/AI_COACH_QUESTION]'
  await withMockedCoach({ requests, intercept: async request => {
    if (!request.url().endsWith('/31/messages/stream')) return false
    const content = JSON.parse(request.postData()).content
    const reply = content.includes('[AI_COACH_ANSWER]') ? '你的作答正确。' : question
    await request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: ' + JSON.stringify({ t: reply }) + '\n\nevent: done\ndata: {}\n\n' })
    return true
  } }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    const observe = metric => page.waitForResponse(response => response.url().endsWith('/api/product-analytics/events') && response.request().postData()?.includes(metric))
    const generation = observe('practice_question_ready')
    await page.type('.chat-input', '给我一道题')
    await page.click('.send-btn')
    await page.waitForSelector('.ai-coach-question-card')
    await generation
    const grading = observe('practice_feedback_ready')
    await page.click('.ai-coach-question-card input[value="A"]')
    await page.click('.ai-coach-question-card .ai-coach-submit')
    await grading
    assert.match(await page.$eval('.messages-area', element => element.textContent), /你的作答正确/)
    const events = requests.filter(item => item.path.endsWith('/product-analytics/events')).map(item => JSON.parse(item.body))
      .filter(event => event.details?.metric?.startsWith('practice_'))
    assert.deepEqual(events.map(event => [event.module, event.details.entry, event.details.metric]), [
      ['ai_coach', 'chat_v1', 'practice_question_ready'], ['ai_coach', 'chat_v1', 'practice_feedback_ready'],
    ])
  })
})

test('AI 教练已有报告卡读取进度、重试并在刷新后恢复同一下载', { skip: skipReason, timeout: 25_000 }, async () => {
  const reportId = '19b1e09e-043a-4c51-90b8-0727e8c10101'
  const jobId = '19b1e09e-043a-4c51-90b8-0727e8c10102'
  const jobPath = '/api/student/learning-report-jobs/' + jobId
  let reads = 0, retries = 0
  const job = status => ({ id: jobId, reportId, requestedVersion: 1, status, errorCode: status === 'failed' ? 'report_generation_failed' : null })
  await withMockedCoach({
    messages: [{
      id: 1, role: 'assistant', contentType: 'learning_report', content: '正在整理学习报告，完成后可在这里下载 Word。',
      attachments: [{ type: 'learning_report', reportId, jobId, version: 1 }],
    }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      let status
      if (request.method() === 'GET' && path === jobPath) {
        reads++
        status = retries ? 'completed' : reads === 1 ? 'collecting' : 'failed'
      } else if (request.method() === 'POST' && path === jobPath + '/retry') {
        retries++
        status = 'collecting'
      } else return false
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: job(status) }) })
      return true
    },
  }, async page => {
    const directory = process.env.CORE_CI_ARTIFACTS
    await page.waitForSelector('.report-attachment', { visible: true, timeout: 6000 })
    await page.waitForFunction(() => document.querySelector('.report-attachment button')?.textContent.trim() === '重新生成', { timeout: 7000 })
    assert.ok(reads >= 2, 'report status changes from collecting to failed')
    if (directory) await page.screenshot({ path: join(directory, 'coach-report-failed-can-retry.png') })

    await page.click('.report-attachment button')
    await page.waitForFunction(() => document.querySelector('.report-attachment button')?.textContent.trim() === '下载 Word', { timeout: 7000 })
    const beforeRefresh = reads
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('.report-attachment button')?.textContent.trim() === '下载 Word', { timeout: 7000 })
    assert.equal(new URL(page.url()).searchParams.get('session'), '31')
    assert.equal(await page.$$eval('.report-attachment', cards => cards.length), 1)
    assert.equal(await page.$eval('.report-attachment small', version => version.textContent.trim()), '第 1 版')
    assert.ok(reads > beforeRefresh, 'refresh reads the same persisted report job')
    assert.equal(retries, 1, 'refresh does not trigger a second retry')
    if (directory) await page.screenshot({ path: join(directory, 'coach-report-refresh-same-download.png') })
  })
})

test('首次提问把创建会话计入同一轮等待', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = []
  await withMockedCoach({ route: '', sessions: [], requests }, async page => {
    await page.type('.chat-input', '首次提问')
    const metricResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/77/latency'))
    await page.click('.send-btn')
    await metricResponse
    const metric = JSON.parse(requests.find(item => item.path.endsWith('/77/latency')).body)
    assert.ok(requests.some(item => item.path === '/api/student/chat-sessions' && item.method === 'POST'))
    assert.equal(metric.mode, 'ordinary')
    assert.ok(metric.sessionReadyMs >= 0 && metric.headersMs >= metric.sessionReadyMs)
    assert.equal(metric.traceId, requests.find(item => item.path.endsWith('/77/messages/stream')).headers['x-request-id'])
  })
})

for (const identity of [{ id: 901, createdAt: '2026-09-21T00:00:00.000Z' }, {}, { id: -1, createdAt: 'invalid' }]) {
  test(`完成回答直接使用消息身份且不再查询历史：${identity.id ?? 'missing'}`, { skip: skipReason, timeout: 20_000 }, async () => {
    let historyReads = 0, blockReads = 0, audioBody
    await withMockedCoach({
      streamBody: 'data: {"t":"She goes to school every day."}\n\nevent: done\ndata: ' + JSON.stringify(identity) + '\n\n',
      intercept: async request => {
        const path = new URL(request.url()).pathname
        if (request.method() === 'GET' && path === '/api/student/chat-sessions/31/messages') historyReads++
        if (path === '/api/student/chat-sessions/31/read-aloud') {
          audioBody = JSON.parse(request.postData())
          const wav = Buffer.alloc(46)
          wav.write('RIFF'); wav.writeUInt32LE(38, 4); wav.write('WAVEfmt ', 8)
          wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
          wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28)
          wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(2, 40)
          await request.respond({ status: 200, contentType: 'audio/wav', body: wav })
          return true
        }
        if (path.includes('/read-aloud-blocks/')) {
          blockReads++
          assert.equal(path, '/api/student/chat-sessions/31/read-aloud-blocks/901')
          await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { contentVersion: identity.createdAt, blocks: [{ id: 'english-block:0', displayText: 'She goes to school every day.', text: 'She goes to school every day.' }] } }) })
          return true
        }
        return false
      },
    }, async page => {
      await page.waitForSelector('.conv-select[aria-pressed="true"]')
      await page.type('.chat-input', '第一轮提问')
      await page.click('button[aria-label="发送"]')
      await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('She goes to school every day.') && !document.querySelector('.stop-btn'))
      if (identity.id === 901) {
        await page.waitForSelector('.inline-read-aloud')
        const audioResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/read-aloud'))
        await page.click('.inline-read-aloud')
        await audioResponse
        assert.deepEqual(audioBody, { sourceType: 'assistant_message', sourceRef: 'chat-message:901', readableBlockRef: 'english-block:0', contentVersion: identity.createdAt })
      }
      await page.waitForNetworkIdle({ idleTime: 150 })
      assert.equal(historyReads, 1)
      assert.equal(blockReads, identity.id === 901 ? 1 : 0)
      assert.equal(await page.$eval('.message-row.assistant .msg-text', el => el.textContent.includes('未完成')), false)
      await page.type('.chat-input', '第二轮提问')
      await page.click('button[aria-label="发送"]')
      await page.waitForFunction(() => document.querySelectorAll('.message-row.assistant').length === 2 && !document.querySelector('.stop-btn'))
      assert.equal(historyReads, 1)
    })
  })
}

test('完成后的消息身份不会影响下一轮生成状态', { skip: skipReason, timeout: 20_000 }, async () => {
  let calls = 0, secondRequest, started
  const secondReady = new Promise(resolve => { started = resolve })
  await withMockedCoach({ intercept: async request => {
    if (!new URL(request.url()).pathname.endsWith('/31/messages/stream')) return false
    if (++calls === 2) { secondRequest = request; started(); return true }
    await request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"完整回答"}\n\nevent: done\ndata: {"id":901,"createdAt":"2026-09-21T00:00:00.000Z"}\n\n' })
    return true
  } }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.type('.chat-input', '第一轮')
    await page.click('button[aria-label="发送"]')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('完整回答') && !document.querySelector('.stop-btn'))
    await page.type('.chat-input', '第二轮')
    await page.click('button[aria-label="发送"]')
    await secondReady
    assert.equal(await page.$eval('.send-btn', el => el.getAttribute('aria-label')), '停止回复')
    await page.click('button[aria-label="停止回复"]')
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'))
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    assert.equal(await page.$eval('.message-row.assistant .msg-text', el => el.textContent.trim()), '完整回答')
    await secondRequest.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"迟到回答"}\n\nevent: done\ndata: {"id":902,"createdAt":"2026-09-21T00:00:01.000Z"}\n\n' }).catch(() => {})
    await page.waitForNetworkIdle({ idleTime: 150 })
    assert.equal(await page.$eval('.send-btn', el => el.getAttribute('aria-label')), '发送')
    assert.doesNotMatch(await page.$eval('.messages-area', el => el.textContent), /迟到回答/)
    assert.equal(calls, 2, 'manually stopping does not reconnect the stream')
  })
})

test('普通聊天在第一段输出前显示准备中，停止后不提供快捷追问', { skip: skipReason, timeout: 20_000 }, async () => {
  await withMockedCoach({}, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.evaluate(() => {
      const fetch = window.fetch.bind(window)
      window.fetch = (input, options) => {
        if (input !== '/api/student/chat-sessions/31/messages/stream') return fetch(input, options)
        const stream = new ReadableStream({
          start(controller) {
            window.writeTestReply = text => controller.enqueue(
              new TextEncoder().encode('data: ' + JSON.stringify({ t: text }) + '\n\n'),
            )
            options.signal.addEventListener('abort', () => controller.error(options.signal.reason), { once: true })
          },
        })
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }))
      }
    })
    await page.type('.chat-input', '请讲一道合成数学题')
    await page.click('button[aria-label="发送"]')
    await page.waitForFunction(() => window.writeTestReply && document.querySelector('.stop-btn'))
    const waiting = () => page.$eval('.conversation-help .waiting', element => element.textContent)
    assert.match(await waiting(), /^正在准备回复/, 'the placeholder is separate from actual assistant output')
    await page.waitForFunction(() => /· [1-9] 秒/.test(document.querySelector('.conversation-help .waiting')?.textContent ?? ''))
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/561-fixed-preparing.png` })

    await page.evaluate(() => window.writeTestReply('先算括号里的内容。'))
    await page.waitForFunction(() => document.querySelector('.message-row.assistant:last-child .msg-text')?.textContent.includes('先算括号'))
    assert.match(await waiting(), /^正在回复/)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/561-fixed-streaming.png` })
    await page.click('.stop-btn')
    await page.waitForFunction(() => document.querySelector('.process-status')?.textContent.includes('已停止'))
    assert.match(await page.$eval('.message-row.assistant:last-child .msg-text', element => element.textContent), /先算括号/)
    assert.equal(await page.$('.conversation-help .prompts button'), null, 'stopped partial output is not eligible for follow-ups')
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/561-fixed-stopped.png` })
  })
})

test('普通聊天切出页面再返回原会话，继续同一次回复并回读完成结果', { skip: skipReason, timeout: 25_000 }, async () => {
  const requests = [], messages = []
  let started
  const received = new Promise(resolve => { started = resolve })
  await withMockedCoach({ requests, messages, evidenceName: 'coach-return', intercept: request => {
    if (!new URL(request.url()).pathname.endsWith('/31/messages/stream')) return false
    started(request)
    messages.push({ id: 81, role: 'user', content: '为什么要约分' },
      { id: 82, role: 'assistant', content: '把分子和分母', contentType: 'process_pending' })
    return true
  } }, async (page, shot) => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.type('.chat-input', '为什么要约分')
    await page.click('.send-btn')
    const stream = await received
    await shot('sending')
    await page.click('.garden-coach-home')
    await page.waitForFunction(() => location.pathname === '/student/dashboard')
    await shot('away')
    await page.evaluate(() => history.back())
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('把分子和分母'))
    await shot('returned')
    assert.ok(await page.$('.stop-btn'), '原回复仍在生成，回来后可以停止')
    await page.type('.chat-input', '下一个问题先不发')
    Object.assign(messages[1], { content: '把分子和分母同时除以公因数。', contentType: null })
    await stream.respond({ status: 200, contentType: 'text/event-stream',
      body: 'data: {"t":"把分子和分母同时除以公因数。"}\n\nevent: done\ndata: {"id":82}\n\n' })
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('同时除以公因数') && !document.querySelector('.stop-btn'))
    assert.equal(await page.$('.process-status'), null)
    assert.equal(await page.$eval('.chat-input', el => el.value), '下一个问题先不发')
    assert.equal((await page.$$('.message-row.assistant')).length, 1)
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 1)
    await shot('completed')
  })
})

test('普通聊天唤醒后只同步原会话未完成的答复，重复事件不重发问题', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = [], messages = [{ id: 81, role: 'user', content: '什么是素数？' },
    { id: 82, role: 'assistant', contentType: 'process_pending', content: '素数是' }]
  await withMockedCoach({ messages, requests, evidenceName: 'coach-wake' }, async (page, shot) => {
    await page.waitForSelector('.process-status')
    await page.type('.chat-input', '先不发送这句')
    await shot('pending')
    Object.assign(messages[1], { contentType: null, content: '素数是只有两个正因数的自然数。' })
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      window.dispatchEvent(new Event('online'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('只有两个正因数'), { timeout: 4000 })
    assert.equal(await page.$('.process-status'), null)
    assert.equal(await page.$eval('.chat-input', el => el.value), '先不发送这句')
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
    assert.equal(requests.filter(r => r.path.endsWith('/31/messages')).length, 2)
    await shot('completed')
  })
})

if (includeMobile) test('普通聊天手机前台首次仍在生成，稍后自动读到完成，不覆盖追问', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = [], messages = [{ id: 81, role: 'user', content: '为什么要通分？' },
    { id: 82, role: 'assistant', contentType: 'process_pending', content: '通分是为了' }]
  await withMockedCoach({ messages, requests, evidenceName: 'coach-mobile-wake',
    viewport: { width: 390, height: 844, isMobile: true, hasTouch: true } }, async (page, shot) => {
    await page.waitForSelector('.process-status')
    await page.type('.chat-input', '能再举个例子吗')
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('offline'))
    })
    await shot('before')
    messages[1].content += '让分数'
    await page.evaluate(() => {
      delete navigator.onLine
      delete document.visibilityState
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('让分数'))
    Object.assign(messages[1], { contentType: null, content: '通分是为了让分数有相同的分母。' })
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('相同的分母'), { timeout: 6000 })
    assert.equal(await page.$('.process-status'), null)
    assert.equal(await page.$eval('.chat-input', el => el.value), '能再举个例子吗')
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
    assert.equal(requests.filter(r => r.path.endsWith('/31/messages')).length, 3)
    await shot('after')
  })
})

test('普通聊天掉线后按原请求恢复完整回答及教材引用', { skip: skipReason, timeout: 20_000 }, async () => {
  const turns = []
  const savedReply = { id: 82, createdAt: '2026-09-02T10:02:00Z', sources: [{
    citationLabel: 'S1', documentId: 46, chunkId: 8, documentVersionId: 19,
    documentVersionRef: 'document-version:46:2', fileHash: 'a'.repeat(64),
    documentName: '合成数学教材', fileType: 'json', pageStart: 7, pageEnd: 7, snippet: '合成来源',
  }] }
  await withMockedCoach({ intercept: async request => {
    if (new URL(request.url()).pathname !== '/api/student/chat-sessions/31/messages/stream') return false
    turns.push({ key: request.headers()['idempotency-key'], body: request.postData() })
    await request.respond({ status: 200, contentType: 'text/event-stream', body: turns.length === 1
      ? 'data: {"t":"三角形有三条边"}\n\n'
      : 'data: {"t":"三角形有三条边，也有三个角。"}\n\nevent: done\ndata: ' + JSON.stringify(savedReply) + '\n\n' })
    return true
  } }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.evaluate(() => {
      window.testNetworkOnline = false
      Object.defineProperty(navigator, 'onLine', { get: () => window.testNetworkOnline })
    })
    await page.type('.chat-input', '请讲一下三角形')
    await page.click('.send-btn')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('三角形有三条边'))
    assert.equal(turns.length, 1, 'the same turn waits while the browser reports offline')
    await page.evaluate(() => {
      window.testNetworkOnline = true
      window.dispatchEvent(new Event('online'))
    })
    await page.waitForFunction(() => {
      const area = document.querySelector('.messages-area')
      return area?.textContent.includes('合成数学教材') || !!area?.querySelector('.process-status')
    }, { timeout: 5_000 })
    const answer = await page.$$eval('.message-row.assistant', rows => rows.at(-1).textContent)
    assert.match(answer, /三角形有三条边，也有三个角。/)
    assert.match(answer, /合成数学教材/)
    assert.equal(await page.$('.process-status'), null)
    assert.equal(turns.length, 2)
    assert.ok(turns[0].key)
    assert.deepEqual(turns[1], turns[0], 'reconnect reuses the original question, textbook scope and identity')
    assert.equal(await page.$$eval('.message-row.user', rows => rows.filter(row => row.textContent.includes('请讲一下三角形')).length), 1)
  })
})

test('普通聊天重连与原轮冲突，只读匹配的消息跟到完成，不覆盖未发追问', { skip: skipReason, timeout: 20_000 }, async () => {
  const requests = [], keys = []
  const messages = [{ sessionId: 31, id: 77, sequence: 8, role: 'assistant', content: '上一轮结束' }]
  const conflict = 'event: error\ndata: {"errorCode":"idempotency_conflict","message":"本次操作已保存，请刷新查看；重新提问会创建新的尝试"}\n\n'
  await withMockedCoach({ requests, messages, evidenceName: 'coach-conflict', intercept: async request => {
    if (!new URL(request.url()).pathname.endsWith('/31/messages/stream')) return false
    keys.push(request.headers()['idempotency-key'])
    if (keys.length === 1) messages.push(
      { sessionId: 31, id: 83, sequence: 9, role: 'user', content: '什么是角平分线？' },
      { sessionId: 31, id: 84, sequence: 10, role: 'assistant', content: '角平分线把一个角', contentType: 'process_pending' })
    await request.respond({ status: 200, contentType: 'text/event-stream', body: keys.length === 1
      ? 'data: {"t":"角平分线"}\n\n' : conflict })
    return true
  } }, async (page, shot) => {
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('上一轮结束'))
    await page.type('.chat-input', '什么是角平分线？')
    await page.click('.send-btn')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('角平分线把一个角'), { timeout: 5000 })
    await page.type('.chat-input', '怎么作图？')
    await shot('pending')
    Object.assign(messages.at(-1), { contentType: null, content: '角平分线把一个角分成两个相等的角。' })
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('两个相等的角'), { timeout: 6000 })
    assert.equal(await page.$('.process-status'), null)
    assert.equal(await page.$eval('.chat-input', el => el.value), '怎么作图？')
    assert.equal((await page.$$('.message-row.assistant')).length, 2)
    assert.equal(requests.filter(r => r.path.endsWith('/31/messages') && r.method === 'GET').length, 3)
    assert.ok(keys[0])
    assert.deepEqual(keys, [keys[0], keys[0]])
    await shot('completed')
  })
})

test('普通聊天同键冲突不能认领另一个同文问题的回复', { skip: skipReason, timeout: 20_000 }, async () => {
  let sends = 0
  const messages = [{ sessionId: 31, id: 3, sequence: 2, role: 'assistant', content: '之前的回答' }]
  await withMockedCoach({ messages, intercept: async request => {
    if (!new URL(request.url()).pathname.endsWith('/31/messages/stream')) return false
    if (++sends === 2) messages.push(
      { sessionId: 31, id: 12, sequence: 5, role: 'user', content: '什么是角平分线？' },
      { sessionId: 31, id: 13, sequence: 6, role: 'assistant', content: '正在讨论另一轮' })
    await request.respond({ status: 200, contentType: 'text/event-stream', body: sends === 1
      ? 'data: {"t":"正在讨论"}\n\n' : 'event: error\ndata: {"errorCode":"idempotency_conflict"}\n\n' })
    return true
  } }, async page => {
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('之前的回答'))
    await page.type('.chat-input', '什么是角平分线？')
    const read = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/31/messages'), { timeout: 5000 })
    await page.click('.send-btn')
    await read
    await page.waitForSelector('.process-status')
    const area = await page.$eval('.messages-area', el => el.textContent)
    assert.match(area, /正在讨论/)
    assert.doesNotMatch(area, /另一轮/)
    assert.equal(sends, 2)
  })
})

test('普通聊天重连返回不同正文时保留已显示内容并提示未完成', { skip: skipReason, timeout: 20_000 }, async () => {
  const evidenceDir = process.env.INVARIANT_EVIDENCE_DIR
  const shown = '三角形有三条边。'
  const different = '这是另一题的讲解。'
  let finishReplay
  const replayReady = new Promise(resolve => { finishReplay = resolve })
  const keys = []
  await withMockedCoach({ intercept: async request => {
    if (new URL(request.url()).pathname !== '/api/student/chat-sessions/31/messages/stream') return false
    keys.push(request.headers()['idempotency-key'])
    const replay = keys.length > 1
    if (replay) await replayReady
    const body = `data: ${JSON.stringify({ t: replay ? different : shown })}\n\n`
    await request.respond({ status: 200, contentType: 'text/event-stream', body: replay ? body + 'event: done\ndata: {"id":82}\n\n' : body })
    return true
  } }, async page => {
    const recording = evidenceDir ? await page.screencast({ path: join(evidenceDir, 'coach.webm'), ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg' }) : null
    try {
      await page.waitForSelector('.conv-select[aria-pressed="true"]')
      await page.type('.chat-input', '请讲一下三角形')
      await page.click('.send-btn')
      await page.waitForFunction(text => document.querySelector('.message-row.assistant')?.textContent.includes(text), {}, shown)
      if (evidenceDir) await new Promise(resolve => setTimeout(resolve, 700))
      finishReplay()
      await page.waitForFunction(text => {
        const area = document.querySelector('.messages-area')
        return !!area?.querySelector('.process-status') || !!area?.textContent.includes(text)
      }, {}, different)
      if (evidenceDir) {
        await page.screenshot({ path: join(evidenceDir, 'coach.png') })
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      const answer = await page.$eval('.message-row.assistant', row => row.textContent)
      assert.ok(answer.includes(shown))
      assert.ok(!answer.includes(different))
      assert.match(await page.$eval('.process-status', status => status.textContent), /回答未完成/)
      assert.equal(keys.length, 2)
      assert.ok(keys[0])
      assert.equal(keys[1], keys[0])
    } finally {
      finishReplay()
      await recording?.stop()
    }
  })
})

test('家长先切教师再去学生错题本时，迟到的失败不能退出学生会话', { skip: skipReason, timeout: 20_000 }, async () => {
  const evidenceDir = process.env.INVARIANT_EVIDENCE_DIR
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  let failTeacher
  const teacherFailure = new Promise(resolve => { failTeacher = resolve })
  const roles = ['parent', 'student', 'teacher']
  let receiveTeacher
  const teacherRequested = new Promise(resolve => { receiveTeacher = resolve })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => {
      if (location.pathname !== '/parent/wrong-book') return
      localStorage.setItem('xy-token', 'synthetic-parent')
      const send = XMLHttpRequest.prototype.send
      XMLHttpRequest.prototype.send = function (body) {
        if (typeof body === 'string' && body === '{"role":"teacher"}') {
          this.addEventListener('loadend', () => setTimeout(() => { window.testTeacherResponseSettled = true }, 0))
        }
        return send.call(this, body)
      }
    })
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, { intercept: async request => {
      const path = new URL(request.url()).pathname
      const respond = (data, status = 200) => request.respond({
        status, contentType: 'application/json', body: JSON.stringify({ code: status, data }),
      })
      if (path === '/api/auth/me') {
        const student = request.headers().authorization === 'Bearer synthetic-student'
        await respond({ activeRole: student ? 'student' : 'parent', availableRoles: roles })
      } else if (path === '/api/auth/active-role') {
        const { role } = JSON.parse(request.postData())
        if (role === 'teacher') {
          receiveTeacher()
          await teacherFailure
          await respond(null, 503)
        } else {
          await respond({ activeRole: role, availableRoles: roles, accessToken: 'synthetic-student' })
        }
      } else if (path === '/api/parent/learning-children') {
        await respond({ learners: [{ learnerRef: 'student:1', displayName: '合成学生', accessMode: 'shared_self' }], auditRef: 'audit:fixture' })
      } else if (path === '/api/parent/children/1/wrong-question-summary') {
        await respond({ freshness: 'current', child: { displayName: '合成学生' }, generatedAt: '2026-12-01T12:00:00.000Z', subjects: [] })
      } else return false
      return true
    } }))
    await page.goto(`${baseUrl}/parent/wrong-book`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.shared button')
    const recording = evidenceDir ? await page.screencast({ path: join(evidenceDir, 'role.webm'), ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg' }) : null
    try {
      await page.select('select[aria-label="切换当前身份"]', 'teacher')
      await teacherRequested
      if (evidenceDir) await new Promise(resolve => setTimeout(resolve, 600))
      await page.click('.shared button')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), 'synthetic-student')
      const responded = page.waitForResponse(response => response.status() === 503 && response.url().endsWith('/api/auth/active-role'))
      failTeacher()
      await responded
      await page.waitForFunction(() => window.testTeacherResponseSettled === true
        && (localStorage.getItem('xy-token') === 'synthetic-student' || location.pathname === '/login'))
      if (evidenceDir) {
        await new Promise(resolve => setTimeout(resolve, 1000))
        await page.screenshot({ path: join(evidenceDir, 'role.png') })
      }
      assert.equal(new URL(page.url()).pathname, '/student/wrong-book')
      assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), 'synthetic-student')
    } finally {
      await recording?.stop()
    }
  } finally {
    failTeacher()
    await browser.close()
  }
})

for (const streamBody of ['', 'data: {"t":"半截回答"}\n\n']) {
  test(`普通聊天同轮恢复一次仍断流时保留原问题和正文：${streamBody ? '部分文字' : '空流'}`, { skip: skipReason, timeout: 20_000 }, async () => {
    const requests = []
    await withMockedCoach({ requests, streamBody }, async page => {
      await page.waitForSelector('.conv-select[aria-pressed="true"]')
      await page.type('.chat-input', '解释提公因式法')
      await page.click('.send-btn')
      await page.waitForFunction(() => document.querySelector('.process-status')?.textContent.includes('回答未完成'))
      assert.equal(await page.$eval('.send-btn', button => button.getAttribute('aria-label')), '发送')
      const sends = requests.filter(r => r.method === 'POST' && /\/messages(?:\/stream)?$/.test(r.path))
      assert.equal(sends.length, 2)
      assert.ok(sends[0].headers['idempotency-key'])
      assert.equal(sends[1].headers['idempotency-key'], sends[0].headers['idempotency-key'])
      assert.equal(await page.$$eval('.message-row.user', rows => rows.length), 1)
      if (streamBody) assert.match(await page.$eval('.messages-area', area => area.textContent), /半截回答/)
    })
  })
}

async function withMockedCoach(options, verify) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox', ...(options.setupVoice ? voiceBrowserArgs : [])] })
  const dir = options.evidenceName && process.env.INVARIANT_EVIDENCE_DIR
  let recording
  try {
    const page = await browser.newPage()
    await page.setViewport(options.viewport ?? { width: 1440, height: 1000 })
    await options.setupVoice?.(page)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'ai-coach-flow-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, options))
    await page.goto(`${baseUrl}/student/ai-teacher${options.route ?? '?session=31'}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('.input-area', { timeout: 15_000 })
    if (dir) recording = await page.screencast({ path: join(dir, options.evidenceName + '.webm'), ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg' })
    await verify(page, async stage => {
      if (!dir) return
      await new Promise(resolve => setTimeout(resolve, 500))
      await page.screenshot({ path: join(dir, options.evidenceName + '-' + stage + '.png') })
    })
  } catch (error) { await captureCoreFailure(browser, 'ai-coach-flow').catch(() => {}); throw error } finally {
    try { await recording?.stop() } finally { await browser.close() }
  }
}

async function mockApi(request, options) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const entry = { method: request.method(), path: url.pathname, body: request.postData() || '', headers: request.headers() }
  options.requests?.push(entry)
  if (options.intercept && await options.intercept(request)) return
  const method = request.method()
  const path = url.pathname
  let data = []
  if (path === '/api/student/voice-input/availability') data = { enabled: !!options.setupVoice }
  else if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/account') data = account
  else if (path === '/api/student/available-ai-models') data = options.models ?? [{ id: 1, label: 'DeepSeek 直连', usageTag: '通用' }]
  else if (path === '/api/student/learning-projects') data = options.projects ?? []
  else if (path === '/api/student/subjects') data = options.subjects ?? [{ name: '数学', isActive: true }]
  else if (path === '/api/student/knowledge-bases') data = [knowledgeBase]
  else if (path === '/api/student/learning-materials') data = {
    materials: options.materials ?? [{ contentRef: 'knowledge-base:11', title: knowledgeBase.name, subject: knowledgeBase.subjectName, grade: knowledgeBase.gradeName, textbook: knowledgeBase.textbookName, studentUsable: true }],
  }
  else if (path === '/api/student/knowledge-bases/11/learning-scope') data = options.scope ?? [topic]
  else if (path === '/api/student/chat-sessions' && method === 'GET') data = options.sessions ?? [{ id: 31, title: '因式分解', updatedAt: '2026-09-02T10:00:00.000Z', selectedKbIds: '[11]', selectedModel: { id: 1 }, totalMessages: 1 }]
  else if (path === '/api/student/chat-sessions' && method === 'POST') {
    data = { ...JSON.parse(request.postData() || '{}'), id: 77, title: '提公因式法', updatedAt: '2026-09-02T10:00:00.000Z', selectedKbIds: '[11]', selectedModel: { id: 1 }, totalMessages: 0 }
    options.sessions = [data]
  }
  else if(path === '/api/student/chat-sessions/31/messages/stream'){
    if (options.streamBody !== undefined) return request.respond({ status: 200, contentType: 'text/event-stream', body: options.streamBody })
    const body=JSON.parse(entry.body);options.messages.push({id:2,role:'user',content:body.content||body.message});options.messages.push({id:3,role:'assistant',content:'题卡作答已收到'});
    return request.respond({status:200,contentType:'text/event-stream',body:'data: {"t":"题卡作答已收到"}\n\nevent: done\ndata: {}\n\n'})
  }
  else if (path === '/api/student/chat-sessions/31/messages') data = options.messages ?? []
  else if (path === '/api/student/chat-sessions/77/messages/stream') return request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"请问是否要进行昨日内容小测？"}\n\nevent: done\ndata: {}\n\n' })
  else if (path === '/api/health') data = {}
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

test('跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const forbiddenStudentReads = []
  try {
    const studentTab = await browser.newPage()
    await studentTab.setViewport({ width: 1440, height: 1000 })
    await studentTab.evaluateOnNewDocument(() => {
      if (!localStorage.getItem('xy-token')) {
        localStorage.setItem('xy-token', 'student-token')
        localStorage.setItem('xy-refresh-token', 'student-refresh')
        localStorage.setItem('xy-role', 'student')
      }
    })
    await studentTab.setRequestInterception(true)
    studentTab.on('request', request => {
      void (async () => {
        const url = new URL(request.url())
        if (!url.pathname.startsWith('/api/')) return request.continue()
        const authorization = request.headers().authorization
        if (url.pathname === '/api/auth/me') {
          const activeRole = authorization === 'Bearer parent-token' ? 'parent' : 'student'
          return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { activeRole, availableRoles: ['student', 'parent'] } }) })
        }
        if (authorization === 'Bearer parent-token' && url.pathname.startsWith('/api/student/')) {
          forbiddenStudentReads.push(url.pathname)
          return request.respond({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 403, errorCode: 'active_role_forbidden', message: '当前角色无权访问' }) })
        }
        return mockApi(request, { sessions: [] })
      })().catch(() => {})
    })
    await studentTab.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await studentTab.waitForSelector('.input-area', { timeout: 15_000 })

    const roleTab = await browser.newPage()
    await roleTab.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await roleTab.evaluate(() => {
      localStorage.setItem('xy-token', 'parent-token')
      localStorage.setItem('xy-refresh-token', 'parent-refresh')
      localStorage.setItem('xy-role', 'parent')
    })

    const deadline = Date.now() + 10_000
    while (new URL(studentTab.url()).pathname !== '/parent/dashboard' && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    if (new URL(studentTab.url()).pathname !== '/parent/dashboard') {
      const tokenState = await studentTab.evaluate(() => {
        const token = localStorage.getItem('xy-token')
        return token === 'parent-token' ? 'parent' : token ? 'other-present' : 'missing'
      }).catch(() => 'unavailable')
      throw new Error(`跨标签身份恢复超时：url=${studentTab.url()} token=${tokenState} forbidden=${forbiddenStudentReads.join(',')}`)
    }
    assert.equal(await studentTab.evaluate(() => localStorage.getItem('xy-token')), 'parent-token')
    assert.deepEqual(forbiddenStudentReads, [])
    assert.equal(await studentTab.$('.connection-error-banner'), null)
  } catch (error) {
    await captureCoreFailure(browser, 'ai-coach-cross-tab-role').catch(() => {})
    throw error
  } finally {
    await browser.close()
  }
})


test('切换历史会话后旧响应不能覆盖消息、模型与教材', { skip: skipReason, timeout: 25_000 }, async () => {
  let receiveA
  const pendingA = new Promise(resolve => { receiveA = resolve })
  const respond = (request, data) => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  await withMockedCoach({
    sessions: [
      { id: 31, title: '会话甲', selectedKbIds: '[11]', selectedModel: { id: 1 } },
      { id: 32, title: '会话乙', selectedKbIds: '[]', selectedModel: { id: 2 } },
    ],
    models: [{ id: 1, label: '老师甲' }, { id: 2, label: '老师乙' }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      if (path === '/api/student/chat-sessions/31/messages') { receiveA(request); return true }
      if (path === '/api/student/chat-sessions/32/messages') {
        await respond(request, [{ id: 2, role: 'assistant', content: '乙的历史回答' }]); return true
      }
      return false
    },
  }, async page => {
    const requestA = await pendingA
    await page.click('.conv-select[aria-label="会话乙"]')
    await page.waitForFunction(() => document.body.innerText.includes('乙的历史回答'))
    await respond(requestA, [{ id: 1, role: 'assistant', content: '甲的迟到回答' }])
    await page.waitForNetworkIdle({ idleTime: 200 })
    assert.doesNotMatch(await page.$eval('body', el => el.innerText), /甲的迟到回答/)
    assert.equal(new URL(page.url()).searchParams.get('session'), '32')
    assert.equal(await page.$eval('.material-tool', el => el.getAttribute('title')), '未引用教材', 'B does not inherit A textbook')
    assert.match(await page.$eval('.model-name', el => el.textContent), /老师乙/)
    assert.equal(await page.$eval('.conv-select[aria-label="会话乙"]', el => el.getAttribute('aria-pressed')), 'true')
    await page.type('.chat-input', '下一问')
    assert.equal(await page.$eval('.send-btn', el => el.disabled), false)
  })
})


test('项目草稿切换历史后仍可恢复并以原项目创建和刷新会话', { skip: skipReason, timeout: 25_000 }, async () => {
  const requests = []
  await withMockedCoach({
    route: '?project=9', requests,
    projects: [{ id: 9, name: '数学计划', kbIds: [11], requirements: '循序渐进', version: 3 }],
  }, async page => {
    await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('数学计划'))
    await page.type('.chat-input', '我的项目草稿')
    await page.click('.conv-select')
    await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('普通对话'))
    await page.click('.learning-project-item .project-title')
    await page.waitForFunction(() => document.querySelector('.chat-input')?.value === '我的项目草稿')
    await page.click('.send-btn')
    await page.waitForFunction(() => document.body.innerText.includes('请问是否要进行昨日内容小测？'))
    const creates = requests.filter(r => r.method === 'POST' && r.path === '/api/student/chat-sessions')
    assert.equal(creates.length, 1)
    const body = JSON.parse(creates[0].body)
    assert.equal(body.learningProjectId, 9); assert.equal(body.learningProjectVersion, 3)
    assert.deepEqual(body.kbIds, [11])
    assert.equal(new URL(page.url()).searchParams.get('session'), '77')
    await page.reload({ waitUntil: 'networkidle0' })
    await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('数学计划'))
    assert.equal(new URL(page.url()).searchParams.get('session'), '77')
    assert.equal(requests.filter(r => r.method === 'POST' && r.path === '/api/student/chat-sessions').length, 1)
  })
})

test('页面切换老师保留失败前模型并按既有协议重试成功', { skip: skipReason, timeout: 20_000 }, async () => {
  let attempts = 0
  await withMockedCoach({
    models: [{ id: 1, label: '老师甲' }, { id: 2, label: '老师乙' }],
    intercept: async request => {
      if (!new URL(request.url()).pathname.endsWith('/31/model')) return false
      assert.equal(request.method(), 'PUT')
      assert.deepEqual(JSON.parse(request.postData()), { modelId: 2 })
      attempts++
      await request.respond({ status: attempts === 1 ? 500 : 200, contentType: 'application/json', body: JSON.stringify({ code: attempts === 1 ? 500 : 200, message: '模拟失败', data: {} }) })
      return true
    },
  }, async page => {
    await page.waitForFunction(() => document.querySelector('.model-name')?.textContent.includes('老师甲'))
    await page.click('.model-selector')
    await page.click('.model-item:nth-child(2)')
    await page.waitForFunction(() => document.body.innerText.includes('模拟失败'))
    assert.match(await page.$eval('.model-name', el => el.textContent), /老师甲/)
    await page.click('.model-item:nth-child(2)')
    await page.waitForFunction(() => document.querySelector('.model-name')?.textContent.includes('老师乙'))
    assert.equal(attempts, 2)
  })
})

for (const operation of ['rename', 'delete-other', 'delete-current', 'clear']) test(`对话列表 ${operation} 保持草稿并允许继续发送`, { skip: skipReason, timeout: 60_000 }, async () => {
  const requests = []
  const options = { route: '?session=31', requests, messages: [{ id: 1, role: 'assistant', content: '原来的回答' }],
    sessions: [{ id: 31, title: '会话甲', selectedKbIds: '[]', selectedModel: { id: 1 } }, { id: 32, title: '会话乙', selectedKbIds: '[]' }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      if (request.method() === 'DELETE') {
        options.sessions = path.endsWith('/32') ? options.sessions.filter(s => s.id !== 32) : path.endsWith('/31') ? options.sessions.filter(s => s.id !== 31) : []
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { message: '已清空所有对话' } }) }); return true
      }
      if (request.method() === 'PATCH' && path.endsWith('/32')) {
        options.sessions[1].title = '新标题'
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: {} }) }); return true
      }
      return false
    },
  }
  await withMockedCoach(options, async page => {
    page.on('dialog', dialog => void dialog.accept())
    await page.waitForFunction(() => document.body.innerText.includes('原来的回答'))
    await page.type('.chat-input', '保留的草稿')
    const menu = operation === 'clear' ? '对话管理' : operation === 'delete-current' ? '会话甲的对话菜单' : '会话乙的对话菜单'
    await page.click(`[aria-label="${menu}"]`)
    const label = operation === 'clear' ? '清空所有对话' : operation === 'rename' ? '重命名' : '删除对话'
    await page.waitForFunction(label => [...document.querySelectorAll('.el-dropdown-menu__item')].some(e => e.textContent.trim() === label && e.getBoundingClientRect().height), {}, label)
    await page.evaluate(label => [...document.querySelectorAll('.el-dropdown-menu__item')].find(e => e.textContent.trim() === label && e.getBoundingClientRect().height).click(), label)
    if (operation === 'rename') {
      await page.waitForSelector('.rename-input', { timeout: 5000 }); await page.$eval('.rename-input', input => { input.focus(); input.select() }); await page.keyboard.type('新标题'); await page.keyboard.press('Enter')
      await page.waitForSelector('button[aria-label="新标题"]', { timeout: 5000 })
    } else {
      await page.waitForFunction(label => !document.querySelector(`button[aria-label="${label}"]`), {}, operation === 'delete-other' ? '会话乙' : '会话甲')
    }
    assert.equal(await page.$eval('.chat-input', e => e.value), '保留的草稿')
    if (operation === 'delete-other' || operation === 'rename') assert.equal(new URL(page.url()).searchParams.get('session'), '31')
    await page.click('button[aria-label="发送"]')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.match(/题卡作答已收到|请问是否要进行昨日内容小测/))
    assert.equal(new URL(page.url()).searchParams.get('session'), operation === 'delete-current' || operation === 'clear' ? '77' : '31')
    assert.ok(requests.some(r => r.path.endsWith('/messages/stream') && r.body.includes('保留的草稿')))
  })
})

test('历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置', { skip: skipReason, timeout: 25_000 }, async () => {
  const reads = []; let attempts = 0
  const message = id => ({ id, role: 'assistant', content: `历史消息 ${id}。这是一段用于验证滚动位置的历史回答。` })
  await withMockedCoach({ intercept: async request => {
    const url = new URL(request.url())
    if (url.pathname !== '/api/student/chat-sessions/31/messages') return false
    reads.push(Object.fromEntries(url.searchParams))
    if (url.searchParams.has('cursor') && ++attempts === 1) {
      await request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'temporarily unavailable' }) }); return true
    }
    const data = url.searchParams.has('cursor') ? { items: Array.from({ length: 31 }, (_, i) => message(i + 1)), nextCursor: null }
      : { items: Array.from({ length: 30 }, (_, i) => message(i + 31)), nextCursor: 'older-page' }
    await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) }); return true
  } }, async page => {
    await page.waitForSelector('.load-earlier')
    assert.deepEqual(reads[0], { limit: '30', direction: 'older', agentUiVersion: '2' })
    assert.equal(await page.$$eval('.message-row', rows => rows.length), 30)
    await page.$eval('.messages-area', el => { el.scrollTo({ top: 0, behavior: 'instant' }) })
    await page.click('.load-earlier')
    await page.waitForFunction(() => document.querySelector('.load-earlier')?.textContent.includes('加载失败'))
    assert.equal(await page.$$eval('.message-row', rows => rows.length), 30)
    const top = await page.$eval('.message-row', el => el.getBoundingClientRect().top)
    await page.click('.load-earlier')
    await page.waitForFunction(() => document.querySelectorAll('.message-row').length === 60)
    const nextTop = await page.$$eval('.message-row', rows => rows.find(el => el.textContent.includes('历史消息 31。')).getBoundingClientRect().top)
    assert.ok(Math.abs(nextTop - top) < 4, `history anchor moved: ${top} -> ${nextTop}`)
    assert.equal(await page.$('.load-earlier'), null)
    assert.equal(reads.length, 3)
  })
})

test('桌面书库立即打开并合并请求，选同版教材后首问先回显，建会话失败能重试并保留下一条草稿', { skip: skipReason, timeout: 30000 }, async () => {
  const requests = []
  let catalogue, firstSend
  const waitCatalogue = new Promise(resolve => { catalogue = resolve })
  const waitFailure = new Promise(resolve => { firstSend = resolve })
  const options = { route: '', requests, sessions: [{ id: 31, title: '上次的问题', totalMessages: 3, selectedKbIds: '[12]' }],
    materials: [{ contentRef: 'knowledge-base:11', title: '合成七年级数学上册', subject: '数学', grade: '七年级', version: 18, studentUsable: true },
      { contentRef: 'knowledge-base:12', title: '未完成版本', subject: '数学', grade: '七年级', studentUsable: false }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      if (path === '/api/student/learning-materials') await waitCatalogue
      if (path === '/api/student/chat-sessions' && request.method() === 'POST' &&
        requests.filter(r => r.path === path && r.method === 'POST').length === 1) {
        await waitFailure
        await request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '临时不可用' }) })
        return true
      }
      return false
    } }
  await withMockedCoach(options, async page => {
    const books = () => requests.filter(r => r.path.endsWith('/learning-materials'))
    const turn = () => requests.filter(r => r.path.endsWith('/messages/stream'))
    const open = async () => {
      await page.click('.add-materials')
      await page.click('.material-tool')
      await page.waitForSelector('.book-picker .coach-material-search', { visible: true })
    }
    await open()
    assert.match(await page.$eval('.kb-list-scroll', node => node.textContent), /正在打开/)
    await page.keyboard.press('Escape')
    await open()
    await page.keyboard.sendCharacter('七上数学')
    catalogue()
    await page.waitForSelector('.kb-option')
    await page.waitForSelector('.resume-study')
    assert.equal(books().length, 1)
    assert.equal(await page.$('.pdf-context'), null)
    assert.match(await page.$eval('.kb-list-scroll', node => node.innerText), /版本 18/)
    assert.equal((await page.$$('.kb-option')).length, 1)
    await page.click('.kb-option')
    await page.waitForSelector('#coach-material-picker', { hidden: true })
    assert.equal(books().length, 2, 'one shared list load, one live check on selection')
    assert.ok(await page.evaluate(() => document.activeElement.matches('.chat-input')))
    await page.keyboard.sendCharacter('请帮我看一下这道题')
    await page.click('.send-btn')
    await page.waitForSelector('.message-row.user[data-status="sending"]')
    assert.equal((await page.$$('.message-row.user')).length, 1)
    assert.equal(turn().length, 0)
    await page.type('.chat-input', '下一条草稿')
    firstSend()
    await page.waitForSelector('.opening-turn .retry-question')
    assert.match(await page.$eval('.pdf-context', el => el.innerText), /合成七年级数学/)
    await page.click('.opening-turn .retry-question')
    await page.waitForFunction(() => document.querySelector('.message-row.assistant')?.innerText.includes('小测'))
    assert.equal((await page.$$('.message-row.user')).length, 1)
    assert.equal(await page.$eval('.chat-input', el => el.value), '下一条草稿')
    assert.equal(turn().length, 1)
    assert.equal(JSON.parse(turn()[0].body).content, '请帮我看一下这道题')
    const sent = requests.filter(r => r.method === 'POST' && r.path.endsWith('/chat-sessions')).map(r => JSON.parse(r.body))
    assert.equal(sent.length, 2)
    for (const body of sent) {
      assert.deepEqual(body.kbIds, [11])
      assert.match(body.learningRequirements, /七年级数学学习教练/)
      assert.doesNotMatch(body.learningRequirements, /当前学科/)
    }
  })
})

test('选书复核版本和撤权，首问待选书时下一条草稿保持独立', { skip: skipReason, timeout: 25000 }, async () => {
  const requests = []
  const book = { contentRef: 'knowledge-base:11', title: '合成七年级数学上册', subject: '数学', grade: '七年级', version: 1, studentUsable: true }
  let finishFirst, ask = true
  const pending = new Promise(resolve => { finishFirst = resolve })
  const options = { route: '', requests, sessions: [], materials: [book], intercept: async request => {
    if (ask && new URL(request.url()).pathname === '/api/student/chat-sessions' && request.method() === 'POST') {
      ask = false
      await pending
      await request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({
        code: 409, errorCode: 'textbook_selection_required', message: '请选择册次和版本。', data: null,
      }) })
      return true
    }
    return false
  } }
  await withMockedCoach(options, async page => {
    await page.type('.chat-input', '我想看这个例题')
    await page.click('.send-btn')
    await page.waitForSelector('.message-row.user[data-status="sending"]')
    await page.type('.chat-input', '下一条')
    finishFirst()
    await page.waitForSelector('.book-picker .kb-option:enabled')
    await page.waitForSelector('.opening-turn .retry-question')
    options.materials = [{ ...book, version: 2 }]
    await page.click('.kb-option')
    await page.waitForFunction(() => document.querySelector('.kb-option:enabled')?.innerText.includes('版本 2'))
    assert.equal(await page.$('.current-textbook'), null)
    options.materials = [{ ...book, studentUsable: false }]
    await page.click('.kb-option')
    await page.waitForFunction(() => document.querySelector('.kb-empty')?.innerText.includes('暂无可用教材'))
    assert.equal(await page.$('.current-textbook'), null)
    assert.equal(await page.$('.kb-option'), null)
    options.materials = [{ ...book, version: 3 }]
    await page.click('.kb-empty button')
    await page.waitForSelector('.kb-option:enabled')
    await page.click('.kb-option')
    await page.waitForSelector('.book-picker', { hidden: true })
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
    assert.equal(await page.$eval('.chat-input', el => el.value), '下一条')
    await page.click('.opening-turn .retry-question')
    await page.waitForFunction(() => document.querySelector('.message-row.assistant')?.innerText.includes('小测'))
    const sent = requests.filter(r => r.path.endsWith('/messages/stream'))
    assert.equal(sent.length, 1)
    assert.equal(JSON.parse(sent[0].body).content, '我想看这个例题')
    assert.equal(await page.$eval('.chat-input', el => el.value), '下一条')
    assert.equal((await page.$$('.message-row.user')).length, 1)
  })
})

test('电脑端冷开时输错页码能直接改正，断网重试不丢问题也不改问整书', { skip: skipReason, timeout: 25000 }, async () => {
  const requests = [], base = '/student/coach-pdfs/book-47-20-' + 'b'.repeat(64)
  const book = { type: 'pdf', fileName: '合成练习册.pdf', size: 1234, mimeType: 'application/pdf', url: base }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
  let cover, attempts = 0
  await withMockedCoach({ route: '', sessions: [], requests, evidenceName: 'page-correction',
    materials: [{ contentRef: 'knowledge-base:11', title: '合成练习册', isPublished: true, isTextbook: true, studentUsable: true, version: 20 }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      if (path.endsWith('/knowledge-bases/11/coach-pdfs')) {
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [book] }) })
      } else if (path === '/api' + base + '/info') {
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { pages: 120 } }) })
      } else if (path.startsWith('/api' + base + '/pages/')) {
        const n = Number(path.split('/').pop())
        if (n === 1 && !cover) cover = request
        else if (n > 120) await request.respond({ status: 400, contentType: 'application/json', body: '{"message":"页码超出 PDF 范围。"}' })
        else if (n === 16 && ++attempts === 1) await request.abort('internetdisconnected')
        else await request.respond({ status: 200, contentType: 'image/png', headers: { 'x-coach-pdf-pages': '120' }, body: png })
      } else return false
      return true
    } }, async (page, shot) => {
    const field = '[aria-label="PDF 页码"]'
    const question = '请只提示第一步。'
    await page.click('.add-materials')
    await page.click('.material-tool')
    await page.waitForSelector('.kb-option:enabled')
    await page.click('.kb-option')
    await page.waitForSelector('.pdf-toggle:enabled')
    const opening = page.waitForRequest(r => r.url().endsWith(base + '/pages/1'))
    await page.click('.pdf-toggle')
    await opening
    await page.type('.chat-input', question)
    await page.click(field)
    await page.keyboard.type('999')
    await page.keyboard.press('Enter')
    await cover.abort().catch(() => {})
    const notice = '.pdf-paper [role="alert"]'
    await page.waitForSelector(notice, { timeout: 4000 })
    await shot('range')
    assert.match(await page.$eval(notice, el => el.innerText), /共 120 页/)
    assert.equal(await page.$eval('.send-btn', el => el.disabled), true)
    await page.click(notice + ' button')
    assert.ok(await page.$eval(field, el => document.activeElement === el))
    await page.keyboard.type('16')
    await page.keyboard.press('Enter')
    await page.waitForSelector('[data-page="16"] [role="alert"] button', { timeout: 4000 })
    await shot('offline')
    assert.equal(await page.$eval('.chat-input', el => el.value), question)
    assert.equal(await page.$eval('.send-btn', el => el.disabled), true)
    await page.click('[data-page="16"] [role="alert"] button')
    await page.waitForSelector('.pdf-paper.ready[data-page="16"]', { timeout: 4000 })
    assert.equal(attempts, 2)
    assert.equal(requests.filter(r => r.path.endsWith(base + '/pages/999')).length, 1)
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
    assert.equal(await page.$eval('.chat-input', el => el.value), question)
    await shot('ready')
    await page.click('.send-btn')
    await page.waitForSelector('.message-row.assistant')
    const turns = requests.filter(r => r.path.endsWith('/messages/stream')).map(r => JSON.parse(r.body))
    assert.equal(turns.length, 1)
    assert.equal(turns[0].content, question)
    assert.equal(turns[0].attachments[0].url, base + '#view=16')
  })
})

test('电脑端同一学生重新开标签页后只续读同版平台书，不带指定页限制、草稿或其他学生的位置', { skip: skipReason, timeout: 27000 }, async () => {
  const requests = [], base = '/student/coach-pdfs/book-48-21-' + 'c'.repeat(64)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
  let edition = base
  const options = { route: '', sessions: [], requests,
    materials: [{ contentRef: 'knowledge-base:11', title: '同版课本', isPublished: true, isTextbook: true, studentUsable: true, version: 21 }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      if (path.endsWith('/knowledge-bases/11/coach-pdfs')) {
        const book = { type: 'pdf', fileName: '同版课本.pdf', size: 420, mimeType: 'application/pdf', url: edition }
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [book] }) })
      } else if (path.startsWith('/api' + edition + '/pages/')) {
        await request.respond({ status: 200, contentType: 'image/png', headers: { 'x-coach-pdf-pages': '45' }, body: png })
      } else return false
      return true
    } }
  const open = async page => {
    await page.waitForSelector('.add-materials')
    await page.click('.add-materials')
    await page.click('.material-tool')
    await page.waitForSelector('.kb-option:enabled')
    await page.click('.kb-option')
    await page.waitForSelector('.pdf-toggle:enabled')
    await page.click('.pdf-toggle')
    await page.waitForSelector('.pdf-paper.ready', { timeout: 5000 })
  }
  await withMockedCoach(options, async first => {
    const browser = first.browser()
    // The helper page installs a different login on every navigation. Keep its
    // storage listener out of this test of one student reopening a closed tab.
    await first.goto('about:blank')
    const fresh = async user => {
      const tab = await browser.newPage()
      await tab.setViewport({ width: 1440, height: 1000 })
      await tab.evaluateOnNewDocument(sub => localStorage.setItem('xy-token', 'mock.' + btoa(JSON.stringify({ sub, activeRole: 'student' })) + '.mock'), user)
      await tab.setRequestInterception(true)
      tab.on('request', request => void mockApi(request, options))
      await tab.goto(baseUrl + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
      await open(tab)
      return tab
    }
    const a = await fresh(671)
    await a.click('[aria-label="PDF 页码"]')
    await a.keyboard.type('18')
    await a.keyboard.press('Enter')
    await a.waitForSelector('.pdf-paper.ready[data-page="18"]')
    await a.click('[aria-label="放大原页"]')
    await a.waitForSelector('.pdf-paper.ready[data-page="18"]')
    await a.focus('.pdf-divider')
    await a.keyboard.press('ArrowRight')
    await a.waitForSelector('.pdf-divider[aria-valuenow="49"]')
    const geometry = () => {
      const pane = document.querySelector('.pdf-viewport')
      const sheet = document.querySelector('.pdf-paper')
      return [pane.clientWidth, pane.scrollLeft, pane.scrollTop - sheet.offsetTop]
    }
    await a.waitForSelector('.pdf-sheet[data-page="17"] img')
    await a.$eval('.pdf-viewport', pane => pane.scrollTo(53, pane.querySelector('.pdf-paper').offsetTop + 87))
    await a.waitForFunction(() => {
      const pane = document.querySelector('.pdf-viewport')
      return pane.scrollLeft === 53 && pane.scrollTop - pane.querySelector('.pdf-paper').offsetTop === 87
    })
    await a.click('aria/只问本页')
    await a.waitForFunction(() => document.querySelector('.pdf-context small')?.innerText === '第 18 页')
    await a.type('.chat-input', '没有发送的内容')
    const stored = await a.evaluate(() => Object.keys(localStorage)
      .filter(key => key.startsWith('coach-pdf-view:671:student:book:'))
      .map(key => JSON.parse(localStorage.getItem(key))))
    assert.equal(stored.length, 1)
    assert.equal(stored[0].page, 18)
    assert.deepEqual(Object.keys(stored[0]).sort(), ['left', 'page', 'top', 'width', 'zoom'])
    const measured = await a.evaluate(geometry)
    assert.deepEqual(measured.slice(1), [53, 87])
    await a.close()
    const again = await fresh(671)
    assert.equal(await again.$eval('.pdf-paper.ready', el => el.dataset.page), '18')
    assert.equal(await again.$eval('[aria-label="适合页宽"]', el => el.innerText), '125%')
    assert.equal(await again.$eval('.pdf-divider', el => el.getAttribute('aria-valuenow')), '49')
    await again.waitForSelector('.pdf-sheet[data-page="17"] img')
    assert.deepEqual(await again.evaluate(geometry), measured)
    assert.match(await again.$eval('.pdf-context small', el => el.innerText), /优先第 18 页/)
    assert.equal(await again.$eval('.chat-input', el => el.value), '')
    await again.close()
    edition = base.replace('-21-', '-22-')
    const changed = await fresh(671)
    assert.equal(await changed.$eval('.pdf-paper.ready', el => el.dataset.page), '1')
    await changed.close()
    edition = base
    const other = await fresh(672)
    assert.equal(await other.$eval('.pdf-paper.ready', el => el.dataset.page), '1')
    await other.close()
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
  })
})

test('电脑端历史先于慢书库恢复，点击旧引文只高亮来源，回看时只授权一次且不影响提问', { skip: skipReason, timeout: 28000 }, async () => {
  const requests = [], base = '/student/coach-pdfs/book-50-27-' + 'f'.repeat(64)
  const book = { type: 'pdf', fileName: '合成几何.pdf', mimeType: 'application/pdf', url: base }
  const quote = '有三条边长为6、8和15的线段，它们能围成三角形吗？'
  const sessions = [{ id: 31, title: '保存的讨论', selectedKbIds: '[11]' }, { id: 32, title: '另一段讨论', selectedKbIds: '[]' }]
  const messages = [{ id: 1, role: 'user', content: '这一题在问什么？', attachments: [{ ...book, url: base + '#view=8' }] },
    { id: 2, role: 'assistant', content: '先看边长。\n\n“' + quote + '”\n\n哪一条最长？', pdfReadPage: 8 }]
  let release
  const catalogue = new Promise(resolve => { release = resolve })
  let blockBooks = true, blockInventory = false, resumeInventory
  const inventory = new Promise(resolve => { resumeInventory = resolve })
  await withMockedCoach({ sessions, messages, requests, intercept: async request => {
    const path = new URL(request.url()).pathname
    if (path.endsWith('/learning-materials') && blockBooks) await catalogue
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if (path.endsWith('/knowledge-bases/11/coach-pdfs')) {
      if (blockInventory) await inventory
      await reply([book])
    }
    else if (path === '/api' + base + '/pages/8/locate') await reply({ box: [1150, 8100, 8100, 9050] })
    else if (path.startsWith('/api' + base + '/pages/')) {
      await request.respond({ status: 200, contentType: 'image/png', headers: { 'x-coach-pdf-pages': '12' },
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAkCAAAAACY4YRgAAAAEUlEQVR4nGP4jwQYRjnDgQMAbfuuYDfGTcYAAAAASUVORK5CYII=', 'base64') })
    } else return false
    return true
  } }, async page => {
    try {
      await page.waitForSelector('.message-row.assistant .pdf-source-link', { timeout: 4000 })
      assert.match(await page.$eval('.message-row.assistant', el => el.innerText), /哪一条最长/)
      assert.equal(await page.$('.welcome-message'), null)
    } finally { blockBooks = false; release() }
    await page.click('.pdf-source-link')
    await page.waitForSelector('.pdf-paper.ready[data-page="8"] .pdf-citation-highlight', { visible: true, timeout: 3000 })
    await page.waitForFunction(() => document.querySelector('.pdf-viewport')?.scrollTop > 100)
    assert.equal(await page.$eval('.pdf-citation-highlight', el => {
      const sheet = el.closest('.pdf-viewport'), r = el.getBoundingClientRect(), view = sheet.getBoundingClientRect()
      return r.top >= view.top && r.bottom <= view.bottom && sheet.scrollWidth <= sheet.clientWidth + 1
    }), true)
    assert.equal(await page.$('.pdf-selection'), null)
    assert.equal(await page.$eval('.pdf-context small', el => el.innerText), '优先第 8 页')
    assert.deepEqual(requests.filter(r => r.path.endsWith('/locate')).map(r => JSON.parse(r.body)), [{ quote }])
    await page.waitForSelector('.pdf-citation-highlight', { hidden: true, timeout: 5000 })
    await page.focus('.pdf-divider')
    await page.keyboard.press('ArrowRight')
    await page.waitForSelector('.pdf-divider[aria-valuenow="49"]')
    await page.waitForFunction(() => {
      const el = document.querySelector('.pdf-viewport')
      return el.scrollWidth === el.clientWidth && document.querySelector('.pdf-paper.ready')?.clientWidth === el.clientWidth - 28
    })
    await page.click('[aria-label="放大原页"]')
    await page.click('[aria-label="适合页宽"]')
    await page.waitForFunction(() => document.querySelector('.pdf-viewport').scrollLeft === 0)
    await page.click('.pdf-reader [aria-label="收起原页"]')
    // A second refresh while still closed must keep the last readable bookmark.
    const before = requests.length
    for (let n = 0; n < 2; n++) {
      const warm = page.waitForResponse(r => new URL(r.url()).pathname === '/api' + base + '/pages/8', { timeout: 6000 })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await warm
    }
    await page.click('.pdf-toggle:enabled')
    await page.waitForSelector('.pdf-paper.ready[data-page="8"]', { visible: true })
    assert.equal(requests.slice(before).filter(r => r.path.endsWith('/pages/8')).length, 2)
    await page.click('[aria-label="放大原页"]')
    await page.click('[aria-label="放大原页"]')
    await page.click('[aria-label="下一页"]')
    await page.waitForSelector('.pdf-paper.ready[data-page="9"]')
    blockInventory = true
    try {
      const loading = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/knowledge-bases/11/coach-pdfs'))
      await page.reload({ waitUntil: 'domcontentloaded' })
      await loading
      await page.waitForSelector('.pdf-source-link', { visible: true })
      await page.click('.pdf-source-link')
      await page.waitForSelector('.pdf-paper.ready[data-page="8"] .pdf-citation-highlight', { visible: true })
      assert.equal(await page.$eval('[aria-label="适合页宽"]', el => el.textContent), '150%')
      assert.equal(await page.$eval('.pdf-divider', el => el.ariaValueNow), '49')
    } finally { resumeInventory() }
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
  })
})

for (const via of ['手动翻页', '点击历史引用']) test(`电脑端${via}断网后换对话再回来，恢复最后读到的页且原问题不串到别的对话`, { skip: skipReason, timeout: 25000 }, async () => {
  const requests = [], base = '/student/coach-pdfs/book-49-22-' + 'd'.repeat(64)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
  const sessions = [{ id: 31, title: '会话甲', selectedKbIds: '[11]' }, { id: 32, title: '会话乙', selectedKbIds: '[]' }]
  const book = { type: 'pdf', fileName: '合成课本.pdf', size: 400, mimeType: 'application/pdf', url: base }
  const messages = via === '点击历史引用' ? [
    { id: 1, role: 'user', content: '上次那道例题在哪一页？', attachments: [book] },
    { id: 2, role: 'assistant', content: '可以查看原页。', pdfReadPage: 38 },
  ] : []
  await withMockedCoach({ sessions, requests, messages, intercept: async request => {
    const path = new URL(request.url()).pathname
    if (path.endsWith('/knowledge-bases/11/coach-pdfs')) {
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [book] }) })
    } else if (path.startsWith('/api' + base + '/pages/')) {
      if (path.endsWith('/38')) await request.abort('internetdisconnected')
      else await request.respond({ status: 200, contentType: 'image/png', headers: { 'x-coach-pdf-pages': '90' }, body: png })
    } else return false
    return true
  } }, async page => {
    const jump = async n => {
      await page.click('[aria-label="PDF 页码"]')
      await page.keyboard.type(String(n))
      await page.keyboard.press('Enter')
    }
    await page.waitForSelector('.pdf-toggle:enabled')
    await page.click('.pdf-toggle')
    await page.waitForSelector('.pdf-paper.ready')
    await jump(16)
    await page.waitForSelector('.pdf-paper.ready[data-page="16"]')
    await page.click('aria/只问本页')
    await page.waitForFunction(() => document.querySelector('.pdf-context small')?.innerText === '第 16 页')
    await page.type('.chat-input', '第一步为什么这样算？')
    if (via === '点击历史引用') {
      assert.match(await page.$eval('.pdf-source-link', el => el.innerText), /第 38 页/)
      await page.click('.pdf-source-link')
    } else await jump(38)
    await page.waitForSelector('[data-page="38"] [role="alert"]')
    assert.equal(requests.filter(r => r.path === '/api' + base + '/pages/38').length, 1)
    await page.click('.pdf-reader [aria-label="收起原页"]')
    await page.click('.conv-select[aria-label="会话乙"]')
    await page.waitForFunction(() => new URL(location.href).searchParams.get('session') === '32')
    assert.equal(await page.$eval('.chat-input', el => el.value), '')
    assert.equal(await page.$('.pdf-context'), null)
    await page.click('.conv-select[aria-label="会话甲"]')
    await page.waitForSelector('.pdf-file[title="合成课本.pdf"]', { visible: true })
    await page.click('.pdf-toggle:enabled')
    await page.waitForSelector('.pdf-paper.ready, .pdf-paper [role="alert"]')
    assert.equal(await page.$eval('[aria-label="PDF 页码"]', el => el.value), '16')
    assert.equal(await page.$eval('.pdf-context small', el => el.innerText), '优先第 16 页')
    assert.equal(await page.$eval('.chat-input', el => el.value), '第一步为什么这样算？')
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
  })
})

test('电脑端冷开原页可立刻跳页，异步图片和滚动不改输入，连续跳页保留最后目标', { skip: skipReason, timeout: 25000 }, async () => {
  const requests = [], pages = [], lookups = [], base = '/student/coach-pdfs/book-46-19-' + 'a'.repeat(64)
  const book = { type: 'pdf', fileName: '合成七上数学.pdf', size: 1234, mimeType: 'application/pdf', url: base }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
  const delayed = new Map()
  let fail = true
  const respond = request => request.respond({ status: 200, contentType: 'image/png', headers: { 'x-coach-pdf-pages': '120' }, body: png })
  await withMockedCoach({ route: '', sessions: [], requests, evidenceName: 'reader-cold',
    materials: [{ contentRef: 'knowledge-base:11', title: '合成七上数学', isPublished: true, isTextbook: true, studentUsable: true, version: 19 }],
    intercept: async request => {
      const path = new URL(request.url()).pathname
      if (path.endsWith('/learning-materials')) lookups.push(new URL(request.url()).searchParams.get('contentRef'))
      if (path.endsWith('/knowledge-bases/11/coach-pdfs')) {
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [book] }) })
      } else if (path.startsWith('/api' + base + '/pages/')) {
        const n = Number(path.split('/').pop())
        pages.push(n)
        if ((n === 1 || n === 112) && !delayed.has(n)) delayed.set(n, request)
        else if (n === 113 && fail) { fail = false; await request.respond({ status: 503 }) }
        else await respond(request)
      } else return false
      return true
    } }, async (page, shot) => {
    const field = '[aria-label="PDF 页码"]'
    const goto = async n => {
      await page.click(field)
      await page.keyboard.type(String(n))
      await page.keyboard.press('Enter')
    }
    await page.click('.add-materials')
    await page.click('.material-tool')
    await page.waitForSelector('.kb-option:enabled')
    await page.click('.kb-option')
    await page.waitForSelector('.pdf-toggle:enabled')
    await page.click('.pdf-toggle')
    await page.waitForSelector(field, { visible: true })
    const canType = await page.$eval(field, el => !el.disabled)
    if (!canType) await shot('blocked')
    assert.ok(canType, '即便首页尚未返回，页码输入也应可用')
    await goto(16)
    if (delayed.has(1)) await respond(delayed.get(1)).catch(() => {})
    await page.waitForSelector('.pdf-paper.ready[data-page="16"]', { timeout: 4000 })
    await shot('jump')
    await page.click(field)
    await page.keyboard.type('11')
    await page.$eval('.pdf-viewport', el => { el.scrollTop += el.querySelector('.pdf-paper').offsetHeight + 16 })
    await page.waitForSelector('.pdf-paper[data-page="17"]', { timeout: 3000 })
    assert.equal(await page.$eval(field, el => el.value), '11', '可见页变动不能覆盖输入中的页码')
    const loading = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/pages/112'))
    await page.keyboard.type('2')
    await page.keyboard.press('Enter')
    await loading
    await goto(113)
    await page.waitForSelector('[data-page="113"] [role="alert"] button', { timeout: 4000 })
    await respond(delayed.get(112)).catch(() => {})
    await page.click('[data-page="113"] [role="alert"] button')
    await page.waitForSelector('.pdf-paper.ready[data-page="113"]', { timeout: 4000 })
    await page.click('[aria-label="放大原页"]')
    await page.focus('.pdf-divider')
    await page.keyboard.press('ArrowRight')
    await page.click('.pdf-reader [aria-label="收起原页"]')
    await page.click('.pdf-toggle')
    await page.waitForFunction(() => document.querySelector('.pdf-context small')?.innerText.includes('优先第 113 页'))
    assert.equal(await page.$eval(field, el => el.value), '113')
    assert.equal(pages.filter(n => n === 113).length, 2, '只在失败后重试，收起再开不重取当前页')
    assert.deepEqual(lookups, [null, 'knowledge-base:11'], '选书核对只查选中的版本')
    assert.equal(requests.filter(r => r.path.endsWith('/knowledge-bases/11/coach-pdfs')).length, 1)
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
    await shot('reopen')
    await page.type('.chat-input', '这里讲什么？')
    await page.click('.send-btn')
    await page.waitForSelector('.message-row.assistant')
    const turn = requests.filter(r => r.path.endsWith('/messages/stream'))
    assert.equal(turn.length, 1)
    assert.equal(JSON.parse(turn[0].body).attachments[0].url, base + '#view=113')
  })
})

test('继续上次按实际查阅页定位，浏览点击不会隐式锁页，未查阅不标错页', { skip: skipReason, timeout: 25000 }, async () => {
  const requests = []
  const base = '/student/coach-pdfs/' + 'f'.repeat(32)
  const pdf = { type: 'pdf', fileName: '合成练习.pdf', size: 1234, mimeType: 'application/pdf', url: base + '#view=3' }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
  await withMockedCoach({ route: '', requests, sessions: [{ id: 31, title: '上次的合成例题', selectedKbIds: '[]', totalMessages: 4 }],
    messages: [{ id: 1, role: 'user', content: '4页例3', attachments: [pdf] },
      { id: 2, role: 'assistant', content: '来看这道题。', pdfReadPage: 4 },
      { id: 3, role: 'user', content: '再聊会儿', attachments: [pdf] },
      { id: 4, role: 'assistant', content: '好的。' }],
    intercept: async request => {
      const url = new URL(request.url())
      if (url.pathname.startsWith('/api' + base + '/pages/')) {
        await request.respond({ status: 200, contentType: 'image/png', headers: { 'x-coach-pdf-pages': '120' }, body: png })
        return true
      }
      if (url.pathname === '/api' + base + '/info') {
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { pages: 120, textReady: true } }) })
        return true
      }
      return false
    } }, async page => {
    await page.waitForSelector('.resume-study')
    assert.equal(await page.$('.pdf-context'), null)
    await page.click('.resume-study')
    await page.waitForSelector('.pdf-source-link')
    assert.equal((await page.$$('.pdf-source-link')).length, 1)
    assert.match(await page.$eval('.pdf-source-link', el => el.innerText), /第 4 页/)
    await page.click('.pdf-source-link')
    await page.waitForSelector('.pdf-paper.ready[data-page="4"]')
    await page.waitForFunction(() => document.querySelector('.pdf-context small')?.innerText.trim() === '优先第 4 页')
    await page.click('.pdf-reader [aria-label="收起原页"]')
    await page.waitForFunction(() => document.querySelector('.pdf-context small')?.innerText.trim() === '整份 PDF')
    await page.reload()
    await page.waitForSelector('.pdf-context')
    await page.click('.pdf-file')
    await page.waitForSelector('.pdf-paper.ready[data-page="4"]')
    assert.equal(requests.filter(r => r.path.endsWith('/messages/stream')).length, 0)
  })
})

test('学生可以从原对话移除准备中的教材，但不能重新勾选，未标就绪的教材也不能新增', { skip: skipReason, timeout: 25000 }, async () => {
  const materials = [
    { contentRef: 'knowledge-base:11', title: '已选的合成教材', studentUsable: false },
    { contentRef: 'knowledge-base:12', title: '就绪合成教材', studentUsable: true },
    { contentRef: 'knowledge-base:13', title: '状态缺失教材' },
  ]
  await withMockedCoach({ materials }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.click('.add-materials')
    await page.click('.material-tool')
    await page.waitForSelector('#coach-material-picker .coach-material-search')
    await page.type('#coach-material-picker .coach-material-search', '教材')
    await page.waitForFunction(() => document.querySelectorAll('.kb-option').length === 1)
    assert.match(await page.$eval('.kb-header-title', el => el.textContent), /1 本/)
    assert.doesNotMatch(await page.$eval('.kb-list-scroll', el => el.textContent), /准备中|未设置|状态缺失|已选的合成/)
    assert.match(await page.$eval('.kb-selected-tags', el => el.textContent), /已选的合成教材/)
    await page.click('.kb-remove')
    assert.equal((await page.$$('.kb-option')).length, 1, 'a removed, unavailable book cannot be selected again')
    const selected = await page.$('.kb-option')
    assert.equal(await selected.evaluate(el => el.getAttribute('aria-checked')), 'false')
    await selected.click()
    assert.equal(await selected.evaluate(el => el.getAttribute('aria-checked')), 'true')
    assert.match(await selected.evaluate(el => el.textContent), /就绪合成教材/)
  })
})

for (const count of [0, 2]) test(`教材模块在${count ? '有历史时新建对话' : '空会话更新教材'}`, { skip: skipReason, timeout: 25_000 }, async () => {
  const requests = []
  await withMockedCoach({ requests, sessions: [{ id: 31, title: '原对话', selectedKbIds: '[11]', selectedModel: { id: 1 }, totalMessages: count }],
    messages: count ? [{ id: 1, role: 'assistant', content: '原来的回答' }] : [],
    intercept: async request => {
      if (request.method() === 'PATCH' && new URL(request.url()).pathname === '/api/student/chat-sessions/31') {
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { id: 31, selectedKbIds: '[]', subject: '' } }) }); return true
      }
      return false
    },
  }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.click('.add-materials')
    await page.click('.material-tool'); await page.waitForSelector('.kb-remove'); await page.click('.kb-remove'); await page.click('.kb-save-btn')
    if (count) {
      await page.waitForSelector('.el-message-box')
      await page.click('.el-message-box__btns .el-button--primary')
      await page.waitForFunction(() => new URL(location.href).searchParams.get('session') === '77')
    } else await page.waitForFunction(() => document.querySelector('.material-tool')?.title === '未引用教材')
    const mutations = requests.filter(r => r.method === 'POST' && r.path === '/api/student/chat-sessions' || r.method === 'PATCH' && r.path === '/api/student/chat-sessions/31')
    assert.equal(mutations.length, 1)
    assert.equal(mutations[0].method, count ? 'POST' : 'PATCH')
    assert.deepEqual(JSON.parse(mutations[0].body).kbIds, [])
  })
})

test('旧项目草稿以新对话回执的教材发首问，刷新仍显示同一本', { skip: skipReason, timeout: 25_000 }, async () => {
  const requests = []
  const project = { id: 9, name: '七年级英语', kbIds: [94], requirements: '', version: 3 }
  const materials = [{ contentRef: 'knowledge-base:11', title: '七年级上册英语鲁教版', subject: '英语',
    grade: '七年级', studentUsable: true }]
  await withMockedCoach({ route: '?project=9', requests, projects: [project], materials, sessions: [] }, async page => {
    await page.waitForFunction(() => document.querySelector('.material-tool')?.title === '教材暂不可用')
    await page.type('.chat-input', '开始学习 Unit 6 的课文')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('请问是否要进行昨日内容小测？'))
    const creation = requests.find(r => r.method === 'POST' && r.path === '/api/student/chat-sessions')
    const firstMessage = requests.find(r => r.path.endsWith('/77/messages/stream'))
    assert.deepEqual(JSON.parse(creation.body).kbIds, [94])
    assert.deepEqual(JSON.parse(firstMessage.body).kbIds, [11])
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('.material-tool')?.title === '七年级上册英语鲁教版')
  })
})

test('草稿模块将上传附件与文字保留在所属会话', { skip: skipReason, timeout: 25_000 }, async () => {
  await withMockedCoach({ sessions: [{ id: 31, title: '会话甲', selectedKbIds: '[]' }, { id: 32, title: '会话乙', selectedKbIds: '[]' }],
    intercept: async request => {
      if (new URL(request.url()).pathname !== '/api/student/upload') return false
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { type: 'image', url: '/a.png', fileName: 'draft.png', mimeType: 'image/png', size: 1 } }) }); return true
    },
  }, async page => {
    await page.waitForSelector('.conv-select[aria-pressed="true"]')
    await page.type('.chat-input', '甲的草稿')
    await page.evaluate(() => {
      const image = document.createElement('canvas').toDataURL().split(',')[1]
      const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(image), c => c.charCodeAt(0))], 'draft.png', { type: 'image/png' }))
      const input = document.querySelector('input[type="file"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await page.waitForSelector('.pending-att-item')
    await page.click('.conv-select[aria-label="会话乙"]')
    await page.waitForFunction(() => new URL(location.href).searchParams.get('session') === '32')
    assert.equal(await page.$eval('.chat-input', el => el.value), '')
    assert.equal(await page.$('.pending-att-item'), null)
    await page.click('.conv-select[aria-label="会话甲"]')
    await page.waitForFunction(() => document.querySelector('.chat-input')?.value === '甲的草稿')
    assert.equal(await page.$eval('.pending-att-remove', el => el.getAttribute('aria-label')), '移除附件 draft.png')
  })
})

test('加载更早消息后，题卡草稿仍属于原题并可提交', { skip: skipReason, timeout: 25_000 }, async () => {
  const requests = []
  const question = { id: 'paged-fill', type: 'fill_blank', stem: '6 乘 7 等于多少？', placeholder: '填写数值' }
  await withMockedCoach({ requests, messages: [], intercept: async request => {
    const url = new URL(request.url())
    if (url.pathname !== '/api/student/chat-sessions/31/messages') return false
    const data = url.searchParams.has('cursor')
      ? { items: [{ id: 1, role: 'user', content: '较早的问题' }], nextCursor: null }
      : { items: [{ id: 31, role: 'assistant', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' }], nextCursor: 'older' }
    await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) }); return true
  } }, async page => {
    await page.waitForSelector('.ai-coach-fill input')
    await page.type('.ai-coach-fill input', '42')
    await page.click('.load-earlier')
    await page.waitForFunction(() => document.querySelectorAll('.message-row').length === 2)
    assert.equal(await page.$eval('.ai-coach-fill input', input => input.value), '42')
    await page.click('.ai-coach-submit')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('题卡作答已收到'))
    assert.match(requests.find(r => r.path.endsWith('/31/messages/stream'))?.body || '', /42/)
  })
})

for (const instruction of [undefined, null, '只给提示，不直接给答案']) test(`项目草稿指令在切换与默认更新后保持语义：${String(instruction)}`, { skip: skipReason, timeout: 25_000 }, async () => {
  const requests = []
  const project = { id: 9, name: '数学计划', kbIds: [11], requirements: '原项目默认', version: 3 }
  await withMockedCoach({ route: '?project=9', requests, projects: [project, { id: 10, name: '另一项目', kbIds: [], requirements: '其他默认', version: 1 }], intercept: async request => {
    if (request.method() !== 'PATCH' || new URL(request.url()).pathname !== '/api/student/learning-projects/9') return false
    const body = JSON.parse(request.postData())
    await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { ...project, ...body, version: 4 } }) }); return true
  } }, async page => {
    page.setDefaultTimeout(5_000)
    await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('数学计划'))
    await page.type('.chat-input', '保留我的问题')
    if (instruction !== undefined) {
      await page.click('.instruction-settings-button'); await page.waitForSelector('#coach-conversation-instruction', { visible: true })
      await page.$eval('#coach-conversation-instruction', (el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })) }, instruction || '')
      await page.click('.instruction-save'); await page.waitForSelector('#coach-conversation-instruction', { hidden: true })
    }
    await page.click('.project-title[title="另一项目"]')
    await page.waitForFunction(() => document.querySelector('.chat-input')?.value === '')
    await page.click('.conv-select'); await page.waitForFunction(() => new URL(location.href).searchParams.get('session') === '31')
    await page.click('.project-title[title="数学计划"]')
    await page.waitForFunction(() => document.querySelector('.chat-input')?.value === '保留我的问题')
    await page.click('.instruction-settings-button'); await page.waitForSelector('#coach-conversation-instruction', { visible: true })
    assert.equal(await page.$eval('#coach-conversation-instruction', el => el.value), instruction === undefined ? '原项目默认' : instruction || '')
    await page.click('.instruction-project-note button'); await page.waitForSelector('#project-instruction', { visible: true })
    await page.$eval('#project-instruction', el => { el.value = '新的项目默认'; el.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.click('.student-garden-drawer button[type="submit"]'); await page.waitForSelector('#project-instruction', { hidden: true })
    await page.waitForFunction(() => document.querySelector('.chat-input')?.value === '保留我的问题')
    await page.waitForFunction(() => { const button = document.querySelector('.send-btn'); if (!button || button.disabled) return false; const rect = button.getBoundingClientRect(); return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) })
    await page.click('.send-btn'); await page.waitForFunction(() => document.body.textContent.includes('请问是否要进行昨日内容小测？'))
    const creates = requests.filter(r => r.method === 'POST' && r.path === '/api/student/chat-sessions')
    assert.equal(creates.length, 1)
    const body = JSON.parse(creates[0].body)
    assert.equal(body.learningRequirements, instruction === undefined ? '新的项目默认' : instruction)
    assert.equal(body.learningProjectVersion, 4)
  })
})

test('连接恢复只在页面数据刷新成功后提示，手动重试可恢复', { skip: skipReason, timeout: 25_000 }, async () => {
  let failModels = true, modelReads = 0
  const sessionQueries = []
  await withMockedCoach({ intercept: async request => {
    const url = new URL(request.url())
    if (url.pathname === '/api/student/chat-sessions' && request.method() === 'GET') sessionQueries.push([...url.searchParams.keys()])
    if (url.pathname !== '/api/student/available-ai-models') return false
    modelReads++
    if (!failModels) return false
    await request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'unavailable' }) }); return true
  } }, async page => {
    await page.waitForFunction(() => document.querySelector('.retry-btn') && !document.querySelector('.retry-btn').disabled)
    await page.waitForFunction(() => document.querySelector('.connection-error-banner')?.textContent.includes('页面数据尚未恢复'))
    assert.ok(modelReads >= 1)
    assert.doesNotMatch(await page.$eval('body', el => el.textContent), /连接与页面数据已恢复/)
    failModels = false
    const before = modelReads
    await page.$eval('.retry-btn', button => { button.click(); button.click() })
    await page.waitForFunction(() => !document.querySelector('.connection-error-banner'))
    await page.waitForFunction(() => document.body.textContent.includes('连接与页面数据已恢复'))
    assert.equal(modelReads, before + 1)
    assert.ok(sessionQueries.length >= 2)
    assert.ok(sessionQueries.every(keys => keys.length === 0), 'history includes every subject')
  })
})

test('首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询', { skip: skipReason, timeout: 25_000 }, async () => {
  let first, healthReads = 0
  await withMockedCoach({ intercept: async request => {
    if (new URL(request.url()).pathname !== '/api/health') return false
    healthReads++
    if (!first) { first = request; return true }
    await request.respond({ status: 200, contentType: 'application/json', body: '{}' }); return true
  } }, async page => {
    await page.waitForNetworkIdle({ idleTime: 100, concurrency: 1 })
    assert.ok(first)
    await page.evaluate(() => {
      for (const name of ['setTimeout','setInterval']) {
        const original = window[name].bind(window)
        window[name] = (callback, delay, ...args) => original(callback, delay === 15000 ? 50 : delay, ...args)
      }
    })
    await page.click('.garden-coach-home')
    await page.waitForFunction(() => !location.pathname.includes('ai-teacher'))
    await first.respond({ status: 200, contentType: 'application/json', body: '{}' }).catch(() => {})
    await new Promise(resolve => setTimeout(resolve, 250))
    assert.equal(healthReads, 1)
    assert.doesNotMatch(await page.$eval('body', el => el.textContent), /连接与页面数据已恢复/)
  })
})

for (const [failure, route] of [['list', '?session=31'], ['messages', '?session=31'], ['list', '?chatSession=31']]) test(`连接恢复继续失败的会话深链：${failure} ${route}`, { skip: skipReason, timeout: 25_000 }, async () => {
  let failing = true, messageReads = 0
  await withMockedCoach({ route, messages: [{ id: 31, role: 'assistant', content: '恢复的历史正文' }], intercept: async request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/student/chat-sessions/31/messages') messageReads++
    const target = failure === 'list' ? '/api/student/chat-sessions' : '/api/student/chat-sessions/31/messages'
    if (!failing || request.method() !== 'GET' || path !== target) return false
    await request.respond({ status: 503, contentType: 'application/json', body: '{"message":"unavailable"}' }); return true
  } }, async page => {
    page.setDefaultTimeout(8_000)
    await page.waitForFunction(() => document.querySelector('.connection-error-banner')?.textContent.includes('页面数据尚未恢复'))
    assert.doesNotMatch(await page.$eval('body', el => el.textContent), /连接与页面数据已恢复/)
    if (failure === 'list') assert.equal(messageReads, 0)
    else await page.waitForFunction(() => document.querySelector('.task-learning-banner')?.textContent.includes('对话未加载成功'))
    failing = false
    await page.click('.retry-btn')
    await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('恢复的历史正文'))
    await page.waitForFunction(() => document.body.textContent.includes('连接与页面数据已恢复'))
    assert.ok(messageReads > 0)
    assert.equal(await page.evaluate(() => new URL(location.href).searchParams.get('session')), '31')
  })
})

test('迟到的连接恢复不抢占新建草稿', { skip: skipReason, timeout: 25_000 }, async () => {
  let listReads = 0, pending
  const requests = []
  await withMockedCoach({ requests, intercept: async request => {
    if (request.method() !== 'GET' || new URL(request.url()).pathname !== '/api/student/chat-sessions') return false
    if (++listReads === 1) await request.respond({ status: 503, contentType: 'application/json', body: '{}' })
    else if (listReads === 2) pending = request
    else return false
    return true
  } }, async page => {
    page.setDefaultTimeout(8_000)
    await page.waitForFunction(() => document.querySelector('.retry-btn')?.disabled)
    while (!pending) await new Promise(resolve => setTimeout(resolve, 20))
    await page.click('.new-chat-btn')
    await page.type('.chat-input', '新的草稿')
    await page.waitForFunction(() => !new URL(location.href).searchParams.has('session'))
    await pending.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [{ id: 31, title: '旧会话', selectedKbIds: '[]' }] }) })
    await page.waitForNetworkIdle({ idleTime: 150 })
    assert.equal(await page.$eval('.chat-input', el => el.value), '新的草稿')
    assert.equal(requests.filter(r => r.path === '/api/student/chat-sessions/31/messages').length, 0)
    assert.equal(requests.filter(r => r.method === 'POST' && r.path === '/api/student/chat-sessions').length, 0)
  })
})

test('预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本', { skip: skipReason, timeout: 25_000 }, async () => {
  let oldRequest, readVersion
  const citation = { citationLabel: 'S1', documentRef: 'document:2', chunkRef: 'chunk:3', revisionRef: `sha256:${'a'.repeat(64)}`, documentVersionId: 19, documentName: '历史教材 B', fileType: 'docx', snippet: '摘录' }
  await withMockedCoach({ messages: [{ id: 1, role: 'user', content: '问题', attachments: [{ type: 'txt', url: '/a.txt', fileName: 'A.txt', size: 1 }] }, { id: 2, role: 'assistant', content: '回答', sources: [citation] }], intercept: async request => {
    const url = new URL(request.url())
    if (url.pathname === '/api/student/document-preview') { oldRequest = request; return true }
    if (url.pathname === '/api/student/learning-sources/preview') {
      readVersion = url.searchParams.get('documentVersionId')
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { documentRef: 'document:2', chunkRef: 'chunk:3', revisionRef: citation.revisionRef, documentName: '历史教材 B', fileType: 'docx', content: 'B 版本原文', truncated: false } }) }); return true
    }
    return false
  } }, async page => {
    await page.waitForSelector('.msg-att-file'); await page.click('.msg-att-file')
    await page.waitForSelector('.preview-loading')
    await page.waitForNetworkIdle({ idleTime: 100, concurrency: 1 })
    assert.ok(oldRequest)
    await page.click('.preview-dialog-close')
    await page.click('.answer-evidence > summary')
    await page.click('.answer-evidence .source-card')
    await page.waitForFunction(() => document.querySelector('.preview-text')?.textContent === 'B 版本原文')
    await oldRequest.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { content: 'A 迟到原文' } }) }).catch(() => {})
    await page.waitForNetworkIdle({ idleTime: 100 })
    assert.equal(await page.$eval('.preview-dialog-title', el => el.textContent), '历史教材 B')
    assert.equal(await page.$eval('.preview-text', el => el.textContent), 'B 版本原文')
    assert.equal(readVersion, '19')
  })
})


for (const width of [1024, 1440]) test(`AI 教练无语音提示保留草稿并可重录 ${width}`, { skip: skipReason, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    const requests = []
    const historyText = '这条历史消息属于语音测试会话。'
    await withMockedCoach({ setupVoice, requests, messages: [{ id: 1, role: 'assistant', content: historyText }] }, async page => {
      await page.setViewport({ width, height: 900 })
      await page.waitForFunction(text => document.querySelector('.messages-area')?.textContent.includes(text), {}, historyText)
      await verifyNoSpeechRecovery(page, '.chat-input', received, () => requests.filter(r => r.path.endsWith('/messages/stream')).length, '.send-btn')
    })
  }, { noSpeechOnce: true })
})

test('AI 教练按住空格录音，松开经真实 multipart 上传回填草稿', { skip: skipReason, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    const requests = []
    await withMockedCoach({ setupVoice, requests, messages: [] }, async page => {
      await page.waitForFunction(() => document.querySelector('.chat-input')?.placeholder.includes('按住空格'))
      const hold = await verifyHoldSpace(page, '.chat-input', received, 'ai_coach', '31')
      assert.equal(requests.some(r => r.path.endsWith('/messages/stream')), false, 'voice draft is never sent automatically')
      await page.click('.send-btn')
      await page.waitForFunction(() => !document.querySelector('.chat-input')?.value && !document.querySelector('.stop-btn'))
      await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('题卡作答已收到'))
      await page.focus('.chat-input')
      await hold('音频已接收')
    })
  })
})

for (const [width, height] of [[1440, 844]]) test(`录音光晕 ${width}x${height}px 保留松手转写与减少动态效果`, { skip: skipReason, timeout: 25_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    const requests = []
    await withMockedCoach({ setupVoice, requests, messages: [{ id: 1, role: 'assistant', content: '把你卡住的这一步说出来，我们一起看看。' }] }, async page => {
      await page.setViewport({ width, height, isMobile: width <= 768, hasTouch: width <= 768 })
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
      await page.waitForFunction(() => document.querySelector('.chat-input')?.placeholder.includes('按住'))
      assert.equal(await page.$('.voice-recording-feedback'), null)
      const video = process.env.VOICE_GLOW_VIDEO && width === 390 ? await page.screencast({ path: process.env.VOICE_GLOW_VIDEO, ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg' }) : null
      if (video) await new Promise(resolve => setTimeout(resolve, 700))
      const box = await (await page.$('.chat-input')).boundingBox()
      if (width <= 768) await page.touchscreen.touchStart(box.x + 30, box.y + 20)
      else { await page.mouse.move(box.x + 30, box.y + 20); await page.mouse.down() }
      await page.waitForSelector('.voice-recording-feedback')
      const view = await page.$eval('.voice-recording-feedback', el => {
        const rect = el.getBoundingClientRect()
        return { text: el.textContent, left: rect.left, right: rect.right, bottom: rect.bottom, height: rect.height,
          gap: getComputedStyle(el.querySelector('.voice-recording-feedback__content')).gap,
          viewport: window.innerWidth, viewportHeight: window.innerHeight,
          animation: getComputedStyle(el, '::before').animationName,
          dots: [...el.querySelectorAll('i')].map(dot => getComputedStyle(dot).animationName),
          pointer: getComputedStyle(el).pointerEvents,
          toolbarPaddingTop: getComputedStyle(document.querySelector('.composer-toolbar')).paddingTop,
          inputAreaPaddingBottom: getComputedStyle(document.querySelector('.input-area')).paddingBottom }
      })
      assert.match(view.text, /正在听，松开结束/)
      assert.equal(await page.$eval('.input-area', el => getComputedStyle(el).opacity), '0', '录音时原输入框、按钮和建议不能透过光晕显示')
      assert.ok(view.left >= 0 && view.right <= view.viewport + 1)
      assert.ok(view.bottom <= view.viewportHeight + 1)
      if (width <= 768) {
        const navTop = await page.$eval('.mobile-bottom-navigation', el => el.getBoundingClientRect().top)
        assert.ok(view.bottom <= navTop + 1, '录音反馈不能盖住手机底部导航')
        assert.ok(parseFloat(view.inputAreaPaddingBottom) >= 10, '手机输入区保留安全区底部留白')
      }
      assert.equal(view.pointer, 'none')
      assert.equal(view.toolbarPaddingTop, '4px', '录音输入区工具栏应保持紧凑内边距')
      assert.ok(view.height <= 220 && view.height <= Math.max(140, view.viewportHeight * 0.26), '录音反馈保持紧凑')
      assert.equal(view.gap, '24px')
      assert.equal(view.animation, 'none')
      assert.deepEqual(view.dots, ['none', 'none', 'none'])
      if (process.env.VOICE_GLOW_SCREENSHOTS) await page.screenshot({ path: `${process.env.VOICE_GLOW_SCREENSHOTS}/recording-${width}x${height}.png` })
      if (video) await new Promise(resolve => setTimeout(resolve, 1800))
      if (width <= 768) await page.touchscreen.touchEnd()
      else await page.mouse.up()
      await page.waitForFunction(() => document.querySelector('.chat-input')?.value === '音频已接收')
      if (video) { await new Promise(resolve => setTimeout(resolve, 1200)); await video.stop() }
      assert.equal(await page.$('.voice-recording-feedback'), null)
      assert.equal(await page.$eval('.input-area', el => getComputedStyle(el).opacity), '1', '松开后恢复原输入区')
      assert.equal(received.length, 1)
      assert.equal(requests.some(r => r.path.endsWith('/messages/stream')), false)
    })
  })
})
