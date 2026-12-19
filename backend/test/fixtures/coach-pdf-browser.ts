import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PrismaClient, User } from '@prisma/client'
import sharp = require('sharp')
import { AdapterRegistry } from '../../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting } from '../../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { modelAgentFingerprint } from '../../src/learning-core/coach-agent/coach-agent-capability'
import type { ChatCompletionPort, ChatCompletionRequest } from '../../src/learning-core/ports/chat-completion.port'
import { LlmService } from '../../src/rag/llm.service'
import { PromptAdminService } from '../../src/prompt-admin/prompt-admin.service'
import { syntheticAgentEvidence } from './coach-agent-evidence'
import { startTextbookBrowserFixture } from './coach-textbook-flow-server'

/** Uses the original mounted coach, real HTTP/PG and a deterministic model boundary. No UI or API route is mocked. */
export async function verifyCoachPdf(input: {
  db: PrismaClient; root: string; output: string; vector: (text: string) => number[]
  browser: any; student: User; other: User; kbId: number; book: Buffer
}) {
  const { db, root, output, vector, browser, student, other, kbId, book } = input
  const code = 'coach-pdf-test-agent'
  await db.aiModel.updateMany({ data: { isDefault: 0, allowStudentSelect: 0 } })
  const model = await db.aiModel.create({ data: { name: code, displayName: '测试教练', provider: 'ollama', modelCode: code,
    encryptedApiKey: 'unused-in-fixture', maxTokensLimit: 4096, isDefault: 1, allowStudentSelect: 1, connectionStatus: 1 } })
  await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { protocolVersion: 1, alias: code, routeRevision: 'a'.repeat(64),
    configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false,
    actualModel: code, evidence: syntheticAgentEvidence(code) } } })
  const routing = new ChatGatewayRouting(true, { ['ollama:' + code]: code })
  const flags = {
    STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true',
    COACH_COMPONENTS_V1_AUDIENCE: 'pilot', COACH_COMPONENTS_V1_PILOT_USER_ID: String(student.id),
    COACH_COMPONENTS_V1_PILOT_UNTIL: String(Math.floor(Date.now() / 1000) + 600),
    COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'agent:' + code + ':' + code + ':' + 'a'.repeat(64),
  }
  const previousFlags = Object.keys(flags).map(key => [key, process.env[key]] as const)
  const claims: ChatCompletionRequest[] = []
  const recognized: number[][] = []
  let graded = 0, keptInstruction = 0
  let release = () => {}
  const pause = new Promise<void>(resolve => { release = resolve })
  const rich = `先比较这两个数。$2 + 3 = 5$

[xy1-twigs]: #xy '{"type":"table","style":"full_border","cols":[1],"align":["left","right"]}'

| 木条 | 长度 |
|---|---|
| 第一根 | 2 |
| 第二根 | 3 |

[xy1-twigs-end]: #xy

`
  const question = { id: 'pdf-sum', type: 'single_choice', stem: '两根木条长 2 和 3，长度之和是多少？',
    options: ['4', '5', '6', '7'].map((text, i) => ({ label: 'ABCD'[i], text })) }
  // The first unit is decoded from JSON's tab escape. The second is correctly escaped.
  const withUnits = { ...question, id: 'pdf-units', stem: '两根木条长 $2 \text{ cm}$ 和 $3 \\text{ cm}$，长度之和是多少厘米？',
    options: question.options.map(({ label, text }, index) => ({
      label, text: index % 2 ? '$' + text + ' \\text{ cm}$' : '$' + text + ' \text{ cm}$',
    })) }
  // The live model omitted the outer brace. The student must not see a blank reply
  // or a new submit target, and the broken payload must not become a history example.
  const brokenCard = '[AI_COACH_QUESTION]' + JSON.stringify({ ...question, id: 'broken-pdf-card' }).slice(0, -1) + '[/AI_COACH_QUESTION]'
  const port: ChatCompletionPort = {
    async complete(request) {
      const task = JSON.parse(String(request.messages.at(-1)!.content))
      if (task.current?.name === '原有通用教练' && Array.isArray(task.candidates)) {
        keptInstruction++
        return { content: '{"action":"keep"}' }
      }
      const expected = graded ? withUnits : question
      assert.deepEqual(task, { stem: expected.stem, options: expected.options })
      graded++
      return { content: '{"answer":"B"}' }
    },
    async *stream(request) {
      assert.ok(request.tools?.some(item => item.function.name === 'present_learning_ui'))
      claims.push(request)
      yield { model: code, content: '' }
      const last = String(request.messages.at(-1)?.content)
      if (last.includes('边读边问')) {
        yield { content: '正在一起看这份练习。' }
        await pause
        yield { content: rich }
        yield { content: '', toolCallDeltas: [{ index: 0, id: 'check-pdf', function: { name: 'present_learning_ui',
          arguments: JSON.stringify({ layout: 'stack', blocks: [{ id: 'where', type: 'choice', purpose: 'diagnostic', prompt: '先看哪一步？',
            options: [{ id: 'read', label: '读题' }, { id: 'add', label: '计算' }], allowNotes: true }] }) } }] }
        yield { content: '', finishReason: 'tool_calls' }
        return
      }
      if (last.includes('给我一张练习卡')) yield { content: brokenCard }
      else if (last.includes('独立试一题') || last.includes('再出一次')) yield { content: '请你试一试。\n[AI_COACH_QUESTION]' + JSON.stringify(last.includes('再出一次') ? withUnits : question) + '[/AI_COACH_QUESTION]' }
      else yield { content: rich + '请告诉我你的想法。' }
      yield { content: '', finishReason: 'stop' }
    },
  }
  const llm = new LlmService(db, new AdapterRegistry(), port)
  llm.recognizeChatImages = async images => {
    const { width, height } = await sharp(images[0].data).metadata()
    assert.ok(width && height)
    recognized.push([width, height])
    return Math.max(width, height) === 1800 ? '完整原图标记 TWIG-PAGE' : '选区图形标记 TWIG-CROP'
  }
  const { app, token, wireFailures } = await startTextbookBrowserFixture(db, root, llm, vector, db, { routing, port })
  const base = await app.getUrl()
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const auth = (actor: User) => ({ authorization: 'Bearer ' + token(actor, 'student') })
  const headers = auth(student)
  const faults: string[] = []
  let checkpoint = 'open'
  try {
    Object.assign(process.env, flags)
    const platform = await fetch(base + '/api/student/knowledge-bases/' + kbId + '/coach-pdfs', { headers })
    assert.equal(platform.status, 200)
    const payload = await platform.json()
    const files = payload.data ?? payload
    assert.equal(files.length, 1)
    assert.match(files[0].url, /^\/student\/coach-pdfs\/book-/)
    // The student catalog is shared. Only a private upload must be isolated from the second student.
    const info = base + '/api' + files[0].url + '/info'
    assert.equal((await fetch(info, { headers: auth(other) })).status, 200)
    await db.knowledgeBase.update({ where: { id: kbId }, data: { status: 2 } })
    try { assert.equal((await fetch(info, { headers })).status, 404) }
    finally { await db.knowledgeBase.update({ where: { id: kbId }, data: { status: 1 } }) }
    const broken = new FormData()
    broken.append('file', new Blob(['%PDF-not-a-file'], { type: 'application/pdf' }), 'bad.pdf')
    assert.equal((await fetch(base + '/api/student/coach-pdfs', { method: 'POST', body: broken, headers })).status, 400)
    await page.setViewport({ width: 1440, height: 900 })
    page.setDefaultTimeout(12_000)
    page.on('pageerror', (e: Error) => faults.push(e.message))
    await page.evaluateOnNewDocument((origin: string, access: string) => {
      if (location.origin === origin) {
        localStorage.setItem('xy-token', access)
        localStorage.setItem('xy-role', 'student')
        localStorage.setItem('xy-student-style-theme', 'smart-blue')
      }
    }, base, token(student, 'student'))
    const at = (selector: string) => page.waitForSelector(selector, { visible: true })
    const shot = (name: string) => page.screenshot({ path: join(output, 'pdf-' + name + '.png') })
    const open = async () => { await page.click('.pdf-toggle'); await at('.pdf-paper.ready img') }
    const close = async () => { await page.click('.pdf-reader [aria-label="收起原页"]'); await page.waitForSelector('.pdf-reader', { hidden: true }) }
    const typeQuestion = async (text: string) => {
      await at('.chat-input')
      await page.focus('.chat-input')
      await page.keyboard.sendCharacter(text)
      await at('.send-btn:not(:disabled)')
      await page.click('.send-btn:not(:disabled)')
    }
    const done = async (count: number) => {
      await page.waitForFunction((count: number) => document.querySelectorAll('.message-row.assistant').length === count &&
        !document.querySelector('.message-row[data-status]') && !document.querySelector('.stop-btn'), {}, count)
      assert.deepEqual(wireFailures, [])
      assert.deepEqual(faults, [])
    }
    const latest = () => String(claims.at(-1)?.messages.at(-1)?.content)
    const move = async (selector: string, a: number, b: number, c: number, d: number) => {
      const r = await (await at(selector)).boundingBox()
      await page.mouse.move(r.x + r.width * a, r.y + r.height * b)
      await page.mouse.down()
      await page.mouse.move(r.x + r.width * c, r.y + r.height * d, { steps: 14 })
      await page.mouse.up()
    }
    await page.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
    await at('.composer-toolbar .pdf-upload')
    assert.equal((await page.$$('.pdf-upload')).length, 1)
    assert.equal(await page.$('.pdf-reader'), null)
    await shot('chat')
    checkpoint = 'without file'
    const preference = '请用木条作比喻，每次只讲一个步骤。'
    await page.click('.instruction-settings-button')
    const instruction = await at('#coach-conversation-instruction')
    await instruction.evaluate((el: HTMLTextAreaElement) => el.select())
    await page.keyboard.sendCharacter(preference)
    await page.click('.coach-instruction-dialog .instruction-save')
    await page.waitForSelector('#coach-conversation-instruction', { hidden: true })
    await typeQuestion('先聊一聊加法')
    await done(1)
    await at('.message-row.assistant table.xy-table')
    await at('.message-row.assistant .katex')
    assert.doesNotMatch(latest(), /PDF 学习材料/)
    assert.ok(claims[0].messages.some(m => String(m.content).includes(preference)))
    await page.waitForSelector('.el-message--success', { hidden: true })
    await shot('plain')
    checkpoint = 'personal upload'
    const path = join(root, '我的练习单.pdf')
    await writeFile(path, book)
    const chooser = page.waitForFileChooser()
    const uploaded = page.waitForResponse((r: any) => new URL(r.url()).pathname === '/api/student/coach-pdfs' && r.request().method() === 'POST')
    await page.click('.pdf-upload')
    await (await chooser).accept([path])
    const result = await (await uploaded).json()
    const location = (result.data ?? result).url
    assert.match(location, /^\/student\/coach-pdfs\/[a-f0-9]{32}$/)
    await at('.pdf-context')
    assert.equal(await page.$('.pdf-reader'), null)
    assert.equal((await fetch(base + '/api' + location + '/info', { headers: auth(other) })).status, 404)
    assert.equal((await fetch(base + '/api' + location + '/pages/2')).status, 401)
    assert.equal((await fetch(base + '/api' + location + '/pages/0', { headers })).status, 400)
    const own = await fetch(base + '/api' + location, { headers })
    assert.match(own.headers.get('cache-control') || '', /no-store/)
    assert.deepEqual(Buffer.from(await own.arrayBuffer()), book)
    checkpoint = 'continuous questions without opening reader'
    await typeQuestion('这份文件里讲了什么？')
    await done(2)
    assert.match(latest(), /practice|calligraphy/i)
    assert.ok(claims.at(-1)?.messages.some(item => item.content === '先聊一聊加法'))
    await typeQuestion('请继续讲上一处活动')
    await done(3)
    assert.match(latest(), /calligraphy/i)
    assert.equal(await page.$('.pdf-reader'), null)
    assert.equal((await page.$$('.message-row.assistant table.xy-table')).length, 3)
    assert.ok(claims.every(row => String(row.messages[0].content).includes('xy1-')))
    assert.ok(claims.every(row => row.messages.some(m => String(m.content).includes(preference))))
    await shot('continuous')
    checkpoint = 'toggle and drag while generating'
    await typeQuestion('边读边问，先找找卡在哪里')
    await page.waitForFunction(() => document.body.innerText.includes('正在一起看这份练习'))
    await open()
    await at('.stop-btn')
    const divider = await at('.pdf-divider')
    const bounds = await divider.boundingBox()
    await page.mouse.move(bounds.x + 5, bounds.y + 170)
    await page.mouse.down()
    await page.mouse.move(bounds.x + 130, bounds.y + 170, { steps: 15 })
    await page.mouse.up()
    assert.ok((await divider.boundingBox()).x > bounds.x + 100)
    await page.click('.pdf-reader [aria-label="下一页"]')
    await at('.pdf-paper.ready img')
    const goTo = async (n: number) => {
      await page.click('[aria-label="PDF 页码"]')
      await page.keyboard.type(String(n), { delay: 90 })
      await page.keyboard.press('Enter')
      await at('.pdf-paper.ready img')
      assert.equal(await page.$eval('[aria-label="PDF 页码"]', (el: HTMLInputElement) => el.value), String(n))
    }
    await goTo(4)
    await goTo(2)
    await page.click('.pdf-reader [aria-label="放大原页"]')
    await page.hover('.pdf-viewport')
    await page.mouse.wheel({ deltaY: 150 })
    await page.waitForFunction(() => document.querySelector('.pdf-viewport')!.scrollTop > 100)
    const scrolled = await page.$eval('.pdf-viewport', (el: HTMLElement) => el.scrollTop)
    await shot('stream')
    await close()
    await at('.stop-btn')
    release()
    await done(4)
    await at('.agent-presentation')
    await page.click('.agent-presentation .coach-options label:nth-of-type(2)')
    await page.type('.agent-notes textarea', '不会比较')
    await open()
    assert.equal(await page.$eval('[aria-label="PDF 页码"]', (e: HTMLInputElement) => e.value), '2')
    assert.equal(await page.$eval('[aria-label="适合页宽"]', (e: HTMLElement) => e.innerText), '125%')
    assert.ok((await divider.boundingBox()).x > bounds.x + 100)
    assert.equal(await page.$eval('.agent-notes textarea', (e: HTMLTextAreaElement) => e.value), '不会比较')
    assert.ok(Math.abs(await page.$eval('.pdf-viewport', (el: HTMLElement) => el.scrollTop) - scrolled) < 3)
    await page.hover('.pdf-viewport')
    await page.mouse.wheel({ deltaY: -300 })
    await page.waitForFunction(() => document.querySelector('.pdf-viewport')!.scrollTop === 0)
    assert.ok((await page.$$('.message-row.assistant table.xy-table')).length >= 4)
    await shot('agent-split')
    await close()
    await page.click('.agent-submit:not(:disabled)')
    await done(5)
    await at('.agent-saved')
    assert.ok(claims.at(-1)?.messages.some(row => String(row.content).includes('不会比较')))
    assert.match(latest(), /calligraphy/i)
    checkpoint = 'current page'
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    await typeQuestion('这一页在讲什么？')
    await done(6)
    assert.match(latest(), /第 2 页原页识别内容/)
    assert.match(latest(), /TWIG-PAGE/)
    assert.doesNotMatch(latest(), /TWIG-CROP/)
    checkpoint = 'box and native question'
    await move('.pdf-paper', .025, .095, .61, .22)
    await at('.pdf-bubble')
    await shot('box')
    await page.click('.pdf-bubble button:nth-child(2)')
    await typeQuestion('根据这个区域让我独立试一题')
    await done(7)
    assert.match(latest(), /第 2 页框选区域/)
    assert.match(latest(), /TWIG-CROP/)
    assert.doesNotMatch(latest(), /TWIG-PAGE/)
    assert.equal(recognized.length, 2)
    assert.doesNotMatch(latest(), /刚提交的练习/)
    await at('.ai-coach-submit')
    await page.click('.coach-card-answer .coach-options label:nth-of-type(2)')
    await shot('card-split')
    await page.setViewport({ width: 1024, height: 768 })
    await at('.coach-card-answer input:checked')
    const layout = await page.evaluate(() => {
      const right = (s: string) => document.querySelector(s)!.getBoundingClientRect().right
      return { overflow: document.documentElement.scrollWidth - window.innerWidth,
        send: right('.send-btn') <= window.innerWidth, split: right('.pdf-reader') < window.innerWidth / 1.5 }
    })
    assert.deepEqual(layout, { overflow: 0, send: true, split: true })
    await shot('card-small-desktop')
    await page.setViewport({ width: 1440, height: 900 })
    await close()
    assert.equal(await page.$eval('.coach-card-answer input:checked', (e: HTMLInputElement) => e.value), 'B')
    await shot('card-chat')
    const beforeAnswer = claims.length
    await page.click('.ai-coach-submit:not(:disabled)')
    await done(8)
    assert.equal(graded, 1)
    assert.equal(claims.length, beforeAnswer)
    assert.match(await page.evaluate(() => document.body.innerText), /这次选择正确/)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await at('.pdf-context')
    await done(8)
    assert.match(await page.$eval('.pdf-context', (el: HTMLElement) => el.innerText), /框选/)
    await typeQuestion('解答之后回到这道题继续讲')
    await done(9)
    assert.match(latest(), /TWIG-CROP/)
    const checkPractice = (card: typeof question) => {
      assert.match(latest(), /刚提交的练习/)
      assert.ok(latest().includes(JSON.stringify({ stem: card.stem, options: card.options, studentAnswer: 'B' })))
      assert.doesNotMatch(latest(), /批改本次作答|AI_COACH_ANSWER/)
    }
    checkPractice(question)
    assert.ok(claims.at(-1)?.messages.some(row => String(row.content).includes('这次选择正确')))
    checkpoint = 'history and removal'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await at('.pdf-context')
    await at('.agent-saved')
    await done(9)
    assert.match(await page.evaluate(() => document.body.innerText), /这次选择正确/)
    assert.match(await page.$eval('.pdf-context', (el: HTMLElement) => el.innerText), /框选/)
    const chatAtBottom = () => page.waitForFunction(() => {
      const el = document.querySelector('.messages-area')!
      return el.scrollHeight - el.scrollTop - el.clientHeight < 8
    })
    await chatAtBottom()
    await open()
    await at('.pdf-selection')
    await chatAtBottom()
    assert.ok((await (await at('.pdf-divider')).boundingBox()).x > bounds.x + 100)
    assert.ok((await page.$$('.message-row.assistant table.xy-table')).length >= 4)
    await shot('restored')
    const nativeViewer = browser.waitForTarget((target: any) => target.url().startsWith('blob:' + base + '/')
      && target.url().endsWith('#page=2'), { timeout: 10_000 })
    const original = page.waitForResponse((response: any) => new URL(response.url()).pathname === '/api' + location)
    await page.click('[aria-label="在新窗口打开完整 PDF"]')
    const [full, popup] = await Promise.all([original, nativeViewer])
    assert.equal(full.status(), 200)
    assert.match(full.headers()['content-type'], /^application\/pdf/)
    await (await popup.page())?.close()
    await page.bringToFront()
    await close()
    await page.click('.pdf-context .pdf-remove')
    await typeQuestion('继续普通交流')
    await done(10)
    assert.doesNotMatch(latest(), /PDF 学习材料/)
    // A new tab with no view preferences must not reattach a document from an older message.
    await page.evaluate(() => {
      for (const key of Object.keys(sessionStorage)) if (key.startsWith('coach-pdf-view:')) sessionStorage.removeItem(key)
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(10)
    assert.equal(await page.$('.pdf-context'), null)
    checkpoint = 'existing platform PDF before first question'
    // Delay just the original list request. A late history load must not clear the
    // book picker that the student already opened (or focus a different input).
    const isList = (req: any) => req.method() === 'GET' && new URL(req.url()).pathname === '/api/student/chat-sessions'
    await page.setRequestInterception(true)
    const passThrough = (req: any) => { if (!isList(req)) void req.continue() }
    page.on('request', passThrough)
    const pendingList = page.waitForRequest(isList)
    await page.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
    const list = await pendingList
    await page.click('[aria-controls="coach-material-picker"]')
    await at('#coach-material-picker .coach-material-search')
    await list.continue()
    await at('.conversation-item .conv-select')
    page.off('request', passThrough)
    await page.setRequestInterception(false)
    assert.ok(await page.evaluate(() => document.activeElement?.matches('#coach-material-picker .coach-material-search')))
    await page.type('.coach-material-search', '八年级上册英语')
    await at('.kb-option:not(:disabled)')
    await page.click('.kb-option:not(:disabled)')
    await page.click('.kb-save-btn')
    await at('.pdf-toggle')
    await open()
    assert.equal(await page.$('.message-row'), null)
    await shot('platform')
    await page.click('.pdf-actions button:nth-child(2)')
    await typeQuestion('教我这一页')
    await done(1)
    assert.match(latest(), /第 1 页原页识别内容/)
    assert.ok(claims.at(-1)?.tools?.every(item => item.function.name !== 'search_learning_material'))
    await close()
    await page.click('.pdf-context button:nth-of-type(2)')
    await typeQuestion('第一单元的英文标题是什么？')
    await done(2)
    assert.match(String(claims.at(-1)?.messages[0].content), /A Fresh Start/)
    await shot('platform-followup')
    checkpoint = 'platform scope after a reload'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(2)
    await at('.pdf-context')
    assert.match(await page.$eval('.pdf-context', (el: HTMLElement) => el.innerText), /整份 PDF/)
    assert.equal(await page.$('.pdf-paper'), null)
    checkpoint = 'preserve the configured coach and material on an existing session'
    const admin = await db.knowledgeBase.findUniqueOrThrow({ where: { id: kbId }, select: { createdById: true } })
    const prompt = await app.get(PromptAdminService).create({ name: '原有通用教练', description: '合成历史会话', status: 1,
      coachEnabled: true, requiresKnowledgeBase: false, systemPrompt: '旧版后台文本不替换内置教学规则。' }, admin.createdById!, 'admin_super')
    const version = await db.knowledgePromptVersion.findFirstOrThrow({ where: { currentForPrompt: { id: prompt.id } } })
    const sessionId = Number(new URL(page.url()).searchParams.get('session'))
    await db.chatSession.update({ where: { id: sessionId, userId: student.id }, data: { instructionVersionId: version.id } })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(2)
    await at('.pdf-context')
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    await typeQuestion('还是用这本书，想接着学这一页。')
    await done(3)
    assert.match(latest(), /第 1 页原页识别内容/)
    assert.match(String(claims.at(-1)?.messages[0].content), /知识学习闭环/)
    assert.doesNotMatch(String(claims.at(-1)?.messages[0].content), /旧版后台文本/)
    assert.equal(keptInstruction, 1)
    await close()
    const personal = page.waitForFileChooser()
    await page.click('.pdf-upload')
    await (await personal).accept([path])
    await page.waitForFunction(() => document.querySelector('.pdf-context')?.textContent?.includes('我的练习单'))
    await typeQuestion('这次请改看我上传的这份练习。')
    await done(4)
    assert.equal(keptInstruction, 2)
    assert.match(latest(), /calligraphy/i)
    assert.match(latest(), /PDF 学习材料/)
    assert.match(String(claims.at(-1)?.messages[0].content), /xy1-/)
    assert.ok(claims.at(-1)!.messages.some(row => String(row.content).includes('还是用这本书')))
    const persisted = await db.chatSession.findUniqueOrThrow({ where: { id: sessionId } })
    assert.equal(persisted.instructionVersionId, version.id)
    await shot('configured')
    checkpoint = 'verified vision coach sees the selected pixels, without prior images'
    const record = await db.aiModel.findUniqueOrThrow({ where: { id: model.id }, select: { agentCapability: true } })
    await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { ...(record.agentCapability as object), vision: true } } })
    const oldRecognitions = recognized.length
    const readPixels = async (prompt: RegExp, fullPage: boolean) => {
      const request = claims.at(-1)!
      assert.match(String(request.messages[0].content), /xy1-/)
      assert.ok(request.messages.slice(0, -1).every(m => typeof m.content === 'string'))
      const content = request.messages.at(-1)!.content
      assert.ok(Array.isArray(content) && content.length === 2)
      const [description, image] = content
      assert.ok(description.type === 'text' && image.type === 'image_url')
      assert.match(description.text, prompt)
      if (fullPage) assert.match(description.text, /同页文字层[\s\S]*Title page of this synthetic school book/)
      else {
        assert.match(description.text, /框内文字层[\s\S]*Title page of/)
        assert.doesNotMatch(description.text, /同页文字层|synthetic school book/)
      }
      assert.match(image.image_url.url, /^data:image\/jpeg;base64,/)
      const info = await sharp(Buffer.from(image.image_url.url.split(',')[1], 'base64')).metadata()
      assert.ok(info.width && info.height)
      return [info.width, info.height]
    }
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    await typeQuestion('这张原页上有什么？')
    await done(5)
    const whole = await readPixels(/PDF 第 1 页原页/, true)
    assert.equal(Math.max(...whole), 1800)
    await move('.pdf-paper', .025, .095, .235, .22)
    await at('.pdf-bubble')
    await page.click('.pdf-bubble button:nth-child(2)')
    await close()
    await typeQuestion('再看我圈住的图。')
    await done(6)
    const cropped = await readPixels(/PDF 第 1 页框选区域/, false)
    assert.ok(cropped[0] < whole[0] && cropped[1] < whole[1])
    assert.equal(recognized.length, oldRecognitions)
    const messages = await db.chatMessage.findMany({ where: { sessionId }, select: { attachments: true, content: true, agentState: true } })
    assert.doesNotMatch(JSON.stringify(messages), /data:image\//)
    await page.click('.pdf-context button:nth-of-type(2)')
    checkpoint = 'incomplete practice card, retry, grade, reload and follow up'
    await typeQuestion('请根据这份 PDF 给我一张练习卡。')
    await done(7)
    const retryHint = async () => {
      const text = await page.evaluate(() => (Array.from(document.querySelectorAll('.message-row.assistant')).at(-1) as HTMLElement).innerText)
      assert.match(text, /练习卡[\s\S]*再出一次/)
      assert.doesNotMatch(text, /AI_COACH_QUESTION|broken-pdf-card/)
      assert.equal(await page.$('.ai-coach-submit'), null)
    }
    await retryHint()
    await shot('retry')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(7)
    await retryHint()
    await at('.pdf-context')
    await open()
    await page.click('.pdf-actions button:nth-child(2)')
    await page.waitForSelector('.pdf-card-retry button', { hidden: true })
    await page.click('.pdf-context button:nth-of-type(2)')
    await close()
    await at('.pdf-card-retry button')
    await page.click('.pdf-card-retry button')
    await done(8)
    const retryMessages = claims.at(-1)!.messages
    assert.ok(retryMessages.some(row => String(row.content).includes('给我一张练习卡')))
    assert.doesNotMatch(JSON.stringify(retryMessages), /broken-pdf-card/)
    assert.match(latest(), /PDF 学习材料/)
    assert.equal(await db.chatMessage.count({ where: { sessionId, role: 'assistant', content: brokenCard } }), 1)
    assert.equal((await page.$$('.ai-coach-submit')).length, 1)
    const units = async () => assert.deepEqual(await page.$$eval('.ai-coach-question-card .katex-html',
      (spans: HTMLElement[]) => spans.map(el => el.textContent?.replace(/\s/g, ''))), ['2cm', '3cm', '4cm', '5cm', '6cm', '7cm'])
    await units()
    await open()
    await units()
    await shot('units')
    await close()
    await page.click('.coach-card-answer .coach-options label:nth-of-type(2)')
    await page.click('.ai-coach-submit:not(:disabled)')
    await done(9)
    assert.equal(graded, 2)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await done(9)
    await at('.pdf-context')
    await at('.ai-coach-submit:disabled')
    await units()
    assert.match(await page.evaluate(() => document.body.innerText), /这次选择正确/)
    await typeQuestion('我刚才答对的题和教材有什么关系？')
    await done(10)
    assert.ok(claims.at(-1)!.messages.some(row => String(row.content).includes('这次选择正确')))
    assert.doesNotMatch(JSON.stringify(claims.at(-1)!.messages), /broken-pdf-card/)
    assert.match(latest(), /PDF 学习材料/)
    checkPractice(withUnits)
    await shot('retry-restored')
    checkpoint = 'explain missing coverage'
    const beforeGap = claims.length
    await typeQuestion('PDF 第 99 页讲了什么？')
    await page.waitForFunction(() => document.querySelector('.process-status')?.textContent?.includes('请核对 PDF 页码'))
    assert.equal(claims.length, beforeGap)
    assert.equal(wireFailures.length, 1)
    assert.match(wireFailures[0], /source_preview_unavailable/)
    assert.match(wireFailures[0], /共 6 页/)
    await shot('missing-page')
    assert.deepEqual(faults, [])
    const proof = { browser: await browser.version(), model: 'synthetic-agent', agentTurns: claims.length, graded, keptInstruction, recognized, whole, cropped,
      faults, expectedMissingPage: true, unexpectedFailures: wireFailures.length - 1, scopes: claims.map(r => ({ withPdf: JSON.stringify(r.messages.at(-1)?.content).includes('PDF 学习材料'),
        tools: r.tools?.map(tool => tool.function.name), messages: r.messages.length })) }
    await writeFile(join(output, 'pdf-result.json'), JSON.stringify(proof, null, 2))
  } catch (error: any) {
    await shotOnFailure(page, output)
    throw new Error(checkpoint + ': ' + error.message + ', ' + JSON.stringify({ faults, wireFailures, calls: claims.length,
      visible: await page.evaluate(() => document.body.innerText.slice(-650)) }))
  } finally {
    release()
    for (const [key, value] of previousFlags) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await context.close()
    await app.close()
  }
}

async function shotOnFailure(page: any, output: string) {
  await page.screenshot({ path: join(output, 'pdf-failure.png') }).catch(() => {})
}

export async function uploadPlatformPdf(input: {
  browser: any; base: string; access: string; root: string; output: string; bytes: Buffer; id: number; toc: object[]
}) {
  const { browser, base, access, root, output, bytes, id, toc } = input
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  try {
    await page.setViewport({ width: 1440, height: 900 })
    page.setDefaultTimeout(15_000)
    await page.evaluateOnNewDocument((origin: string, auth: string) => {
      if (location.origin === origin) { localStorage.setItem('xy-token', auth); localStorage.setItem('xy-role', 'admin_super') }
    }, base, access)
    await page.goto(base + '/teacher/knowledge-base', { waitUntil: 'domcontentloaded' })
    const row = await page.waitForFunction(() => Array.from(document.querySelectorAll('.el-table__body tr'))
      .find(item => item.textContent?.includes('八年级上册英语（合成）'))?.querySelector('button'))
    await page.waitForFunction((button: HTMLButtonElement) => {
      const r = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }, {}, row)
    const detail = page.waitForResponse((r: any) => new URL(r.url()).pathname === '/api/knowledge-admin/' + id)
    await row.asElement()!.click()
    assert.equal((await detail).status(), 200)
    const form = '.textbook-pdf-upload'
    const source = await page.waitForSelector(form + ' input[accept*="pdf"]', { visible: true })
    const path = join(root, 'synthetic-' + id + '.pdf')
    const directory = join(root, 'contents.json')
    await writeFile(path, bytes)
    await writeFile(directory, JSON.stringify(toc))
    await source.uploadFile(path)
    await page.click(form + ' summary')
    await (await page.$(form + ' input[accept*="json"]')).uploadFile(directory)
    const upload = page.waitForResponse((response: any) => new URL(response.url()).pathname === '/api/knowledge-admin/' + id + '/documents/textbook-pdf'
      && response.request().method() === 'POST')
    await page.click(form + ' button:not(:disabled)')
    const response = await upload
    assert.equal(response.status(), 202)
    const job = await response.json()
    await page.waitForFunction((s: string) => document.querySelector(s + ' p')?.textContent?.includes('已发布'), {}, form)
    await page.screenshot({ path: join(output, 'admin-published.png') })
    return { status: response.status(), json: async () => job }
  } catch (e) {
    await page.screenshot({ path: join(output, 'admin-failure.png') })
    throw e
  } finally { await context.close() }
}
