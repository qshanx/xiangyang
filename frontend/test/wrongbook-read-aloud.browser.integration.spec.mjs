import test from 'node:test'
import assert from 'node:assert/strict'

const baseUrl = process.env.TEST_BASE_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chrome ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止', { skip, timeout: 25000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const calls = []
  const spoken = []
  let releaseAudio
  const audioReady = new Promise(resolve => { releaseAudio = resolve })
  const content = '完整句子：She **goes** to school every day.\n\n这是中文解释。\n\n时间标志：every day。\n\n主语：he / she / it。\n\nA. go —— I / you / we / they。\n\napple'
  const shortBlocks = [
    { id: 'english-block:1', displayText: '时间标志：every day。', text: 'every day' },
    { id: 'english-block:2', displayText: '主语：he / she / it。', text: 'he she it' },
    { id: 'english-block:3', displayText: 'A. go —— I / you / we / they。', text: 'A. go I you we they' },
    { id: 'english-block:4', displayText: 'apple', text: 'apple' },
  ]
  const snapshot = { wrongQuestionId: 12, question: { title: 'She ___ to school every day.', subject: '英语', userAnswer: 'go', options: [] }, messages: [], learningMap: { content }, conversation: {
    sessionId: 'wrong-question:12', revision: 1, stage: 'guide', drafts: {}, collection: { status: 'idle', through: 0 }, messages: [
      { id: 'zh', role: 'assistant', status: 'complete', stage: 'guide', content: '先试试看。' },
      { id: 'math', role: 'assistant', status: 'complete', stage: 'guide', content: '请解方程 $2x=4$。\n\nA. $x=1$\nB. $x=2$' },
      { id: 'practice', role: 'assistant', status: 'complete', stage: 'guide', content: '请填空。\n\n[AI_COACH_QUESTION]{"id":"blank","type":"fill_blank","stem":"I ___ home."}[/AI_COACH_QUESTION]' },
      { id: 'reply-1', role: 'assistant', status: 'complete', stage: 'guide', content: 'He goes home.\n\n另有 $x=2$。\n\n[AI_COACH_QUESTION]{"id":"next","type":"fill_blank","stem":"She ___ home."}[/AI_COACH_QUESTION]' },
      { id: 'user-1', role: 'user', status: 'complete', stage: 'guide', content: 'Do not read me.' },
      { id: 'failed-1', role: 'assistant', status: 'failed', stage: 'guide', content: 'Incomplete reply.' },
    ],
  } }
  // Optional local cross-layer run: the page's requests execute the built service,
  // with only storage and the paid speech provider replaced by synthetic fixtures.
  const service = process.env.READ_ALOUD_REAL_SERVICE === '1'
    ? new (await import('../../backend/dist/student/student-read-aloud.service.js')).StudentReadAloudService({
      wrongQuestion: { findFirst: async ({ where }) => where.id === 12 && where.userId === 7 ? { coachingState: { learningMap: snapshot.learningMap, conversation: snapshot.conversation } } : null },
    }, { synthesize: async input => { spoken.push(input.text); return { audio: silentWav(), contentType: 'audio/wav' } } }) : undefined
  let version = 'version-1'
  let synchronizeSourceAnswer = false
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token', 'wrongbook-read-aloud-test')
      Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return this.__paused ?? true } })
      HTMLMediaElement.prototype.play = function () { this.__paused = false; this.dispatchEvent(new Event('play')); return Promise.resolve() }
      HTMLMediaElement.prototype.pause = function () { this.__paused = true; window.__pauses = (window.__pauses || 0) + 1; this.dispatchEvent(new Event('pause')) }
    })
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const url = new URL(request.url()), path = url.pathname
      if (!path.startsWith('/api/')) return request.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      else if (path.endsWith('/coaching')) {
        if (synchronizeSourceAnswer) snapshot.question.userAnswer = 'go（已同步）'
        data = snapshot
      }
      else if (path.endsWith('/read-aloud-blocks')) {
        const ref = url.searchParams.get('sourceRef')
        assert.ok(['learning-map', 'message:reply-1'].includes(ref), 'only visible complete sources are requested')
        const mapSentence = snapshot.learningMap.content.split('\n', 1)[0].replaceAll('**', '')
        data = service ? await service.wrongQuestionBlocks(7, 12, ref) : { contentVersion: 'version-1', blocks: [{ id: 'english-block:0', displayText: ref === 'learning-map' ? mapSentence : 'He goes home.', text: ref === 'learning-map' ? mapSentence.replace('完整句子：', '') : 'He goes home.' }, ...(ref === 'learning-map' ? shortBlocks : [])] }
        if (ref === 'learning-map') version = data.contentVersion
      } else if (path.endsWith('/read-aloud')) {
        calls.push(JSON.parse(request.postData()))
        await audioReady
        const result = service ? await service.synthesizeWrongQuestion(7, 12, calls.at(-1)) : { audio: silentWav(), contentType: 'audio/wav' }
        return request.respond({ status: 200, contentType: result.contentType, body: Buffer.from(result.audio) })
      } else if (path.endsWith('/coaching/action')) {
        snapshot.conversation.stage = 'explain'; snapshot.conversation.revision++; data = snapshot
      }
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/12`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.learning-map .inline-read-aloud')
    assert.equal((await page.$$('.inline-read-aloud')).length, 2)
    await page.waitForSelector('.read-aloud-toggle')
    assert.ok(await page.$('.composer .quick-actions .read-aloud-toggle'), '错题本朗读入口与快捷操作共用一行')
    assert.ok(await page.$eval('.read-aloud-toggle', button => button.getBoundingClientRect().height >= 36), '学习地图阶段也显示朗读入口')
    assert.equal(await page.$eval('.read-aloud-toggle', button => button.textContent.trim()), '读一读')
    await page.click('.read-aloud-toggle')
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud').length === 6)
    assert.equal(calls.length, 0, 'expanding short phrases must not synthesize or autoplay')
    await page.click('.read-aloud-toggle')
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud').length === 2)
    if (process.env.READ_ALOUD_SCREENSHOT) await page.screenshot({ path: process.env.READ_ALOUD_SCREENSHOT, fullPage: true })
    await page.click('.read-aloud-toggle')
    await page.waitForFunction(() => document.querySelectorAll('.learning-map .inline-read-aloud').length === 5)
    await page.click('.learning-map .inline-read-aloud')
    await page.waitForSelector('.learning-map .inline-read-aloud.is-loading')
    assert.equal(await page.$eval('.learning-map .inline-read-aloud', button => button.textContent), '正在准备语音…')
    assert.equal(await page.$eval('.learning-map .inline-read-aloud', button => button.getAttribute('aria-busy')), 'true')
    assert.equal(await page.$eval('.learning-map .inline-read-aloud', button => button.disabled), true)
    await page.waitForFunction(() => document.querySelector('.learning-map .inline-read-aloud-label')?.getAttribute('role') === 'status')
    assert.equal(await page.$eval('.learning-map .inline-read-aloud-spinner', spinner => getComputedStyle(spinner).display), 'block')
    await page.$eval('.learning-map .inline-read-aloud', button => button.click())
    assert.equal(calls.length, 1, 'loading must not trigger duplicate synthesis')
    synchronizeSourceAnswer = true
    await page.waitForFunction(() => document.querySelector('.old-answer .rich-copy')?.textContent.trim() === 'go（已同步）', { timeout: 7000 })
    assert.ok(await page.$('.read-aloud-toggle[aria-expanded="true"]'), '同步同一阶段时保留已展开的朗读选项')
    assert.ok(await page.$('.learning-map .inline-read-aloud.is-loading'), '同步同一阶段时继续等待已发起的朗读')
    assert.equal(calls.length, 1, '同步不会重复发起合成')
    releaseAudio()
    await page.waitForSelector('.learning-map .inline-read-aloud.is-playing')
    assert.equal(await page.$eval('.learning-map .inline-read-aloud', button => button.getAttribute('aria-busy')), 'false')
    assert.notEqual(await page.$eval('.learning-map .inline-read-aloud', button => getComputedStyle(button).backgroundColor), 'rgba(0, 0, 0, 0)', 'playing icon retains a contrasting background outside ordinary chat')
    assert.deepEqual(calls[0], { sourceType: 'wrong_question', sourceRef: 'learning-map', readableBlockRef: 'english-block:0', contentVersion: version })
    assert.doesNotMatch(await page.$eval('.inline-read-aloud', button => button.dataset.readAloudKey), /She|goes|完整句子/)
    await page.click('.learning-map .inline-read-aloud')
    await page.waitForSelector('.learning-map .inline-read-aloud.is-paused')
    await page.click('.learning-map .inline-read-aloud')
    assert.equal(calls.length, 1, 'resume must not synthesize again')
    await page.click('[data-message-id="reply-1"] .inline-read-aloud')
    await page.waitForSelector('[data-message-id="reply-1"] .inline-read-aloud.is-playing')
    assert.equal(calls[1].sourceRef, 'message:reply-1')
    if (service) assert.deepEqual(spoken, ['She goes to school every day.', 'He goes home.'])
    await page.waitForFunction(() => document.querySelectorAll('.learning-map .inline-read-aloud').length === 5)
    await page.$$eval('.learning-map .inline-read-aloud', buttons => buttons[1].click())
    await page.waitForSelector('.learning-map .inline-read-aloud.is-playing')
    assert.equal(calls[2].readableBlockRef, 'english-block:1', 'manual phrase uses its original authorized block reference')
    if (service) assert.equal(spoken[2], 'every day')
    await page.click('.read-aloud-toggle')
    assert.equal((await page.$$('.inline-read-aloud.is-playing')).length, 0, 'closing manual controls stops hidden playback')
    await page.click('.read-aloud-toggle')
    for (const width of [1440]) {
      await page.setViewport({ width, height: 1000 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      assert.ok(await page.$eval('.inline-read-aloud', e => e.getBoundingClientRect().width >= 40))
    }
    await page.click('.phase-steps button:nth-child(2)')
    await page.waitForSelector('.phase-steps button:nth-child(2)[aria-current="step"]')
    await page.waitForFunction(() => !document.querySelector('.inline-read-aloud.is-playing'))
    assert.equal(await page.$('.read-aloud-toggle[aria-expanded="true"]'), null, 'stage change resets manual controls')
    assert.ok(await page.evaluate(() => window.__pauses > 0))
    snapshot.learningMap.content = '完整句子：She **goes** to school every day.'
    shortBlocks.length = 0
    snapshot.conversation.stage = 'guide'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.quick-actions .read-aloud-toggle', { visible: true })
    assert.ok(await page.$eval('.read-aloud-toggle', button => { const rect = button.getBoundingClientRect(); return rect.height >= 36 && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight }), '仅完整句子时，电脑端学习地图仍提供可见的读一读入口')
    if (process.env.READ_ALOUD_SHORTCUT_SCREENSHOT) await page.screenshot({ path: process.env.READ_ALOUD_SHORTCUT_SCREENSHOT })

    await page.waitForSelector('.learning-map .inline-read-aloud')
    await page.click('.learning-map .inline-read-aloud')
    await page.waitForSelector('.learning-map .inline-read-aloud.is-playing')
    const pauses = await page.evaluate(() => window.__pauses || 0)
    snapshot.learningMap.content = '完整句子：She **walks** to school every day.'
    await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent.includes('She walks to school every day.'), { timeout: 7000 })
    await page.waitForSelector('.learning-map .inline-read-aloud')
    assert.equal(await page.evaluate(() => window.__pauses || 0), pauses + 1, '实际替换同一阶段当前朗读的正文会暂停旧音频')
    assert.equal(await page.$('.learning-map .inline-read-aloud.is-playing'), null, '新正文不能沿用旧的播放状态')
    await page.click('.learning-map .inline-read-aloud')
    await page.waitForSelector('.learning-map .inline-read-aloud.is-playing')
  } finally { releaseAudio(); await browser.close() }
})

test('电脑端长英文历史先读取学习地图与最新回复，切阶段后不再启动旧段落查询', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const gate = Promise.withResolvers(), batch = Promise.withResolvers()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(6000)
    await page.setViewport({ width: 1280, height: 800 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'read-queue-fixture'))
    const content = 'We are ready to learn.'
    const messages = Array.from({ length: 12 }, (_, i) => ({
      id: 'turn-' + i, role: 'assistant', status: 'complete', stage: 'guide', content,
    }))
    const snapshot = {
      wrongQuestionId: 12, question: { title: '英文练习', subject: '英语', userAnswer: '', options: [] }, messages: [], learningMap: { content },
      conversation: { sessionId: 'read-queue', revision: 1, stage: 'guide', drafts: {}, collection: { status: 'idle', through: 0 }, messages },
    }
    const refs = []
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const url = new URL(request.url()), path = url.pathname
      if (!path.startsWith('/api/')) return request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path.endsWith('/read-aloud-blocks')) {
        const ref = url.searchParams.get('sourceRef')
        if (ref === 'message:current') return reply({ contentVersion: 'new', blocks: [{ id: 'english-block:0', displayText: content, text: content }] })
        refs.push(ref)
        if (refs.length === 4) batch.resolve()
        await gate.promise
        return reply({ contentVersion: 'old', blocks: [] }).catch(() => {}) // Navigation can abort the old request.
      }
      if (path.endsWith('/coaching/action')) {
        snapshot.conversation.stage = 'explain'
        snapshot.conversation.revision++
        snapshot.conversation.messages = [{ ...messages[0], id: 'current', stage: 'explain' }]
        return reply(snapshot)
      }
      return reply(path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.endsWith('/coaching') ? snapshot : [])
    })
    await page.goto(baseUrl + '/student/ai-teacher/wrong-question/12', { waitUntil: 'domcontentloaded' })
    await batch.promise
    await page.type('textarea[aria-label="给教练的消息"]', '保留讨论')
    assert.equal(refs.length, 4)
    assert.ok(refs.includes('learning-map') && refs.includes('message:turn-11'))
    await page.click('.phase-steps button:nth-child(2)')
    await page.waitForSelector('[data-message-id=current] .inline-read-aloud')
    gate.resolve()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(refs.length, 4, '不继续读取旧阶段已移除的消息')
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons.length), 1)
  } finally { gate.resolve(); await browser.close() }
})

function silentWav() {
  const output = Buffer.alloc(46)
  output.write('RIFF', 0); output.writeUInt32LE(38, 4); output.write('WAVEfmt ', 8)
  output.writeUInt32LE(16, 16); output.writeUInt16LE(1, 20); output.writeUInt16LE(1, 22)
  output.writeUInt32LE(8000, 24); output.writeUInt32LE(16000, 28)
  output.writeUInt16LE(2, 32); output.writeUInt16LE(16, 34); output.write('data', 36); output.writeUInt32LE(2, 40)
  return output
}
