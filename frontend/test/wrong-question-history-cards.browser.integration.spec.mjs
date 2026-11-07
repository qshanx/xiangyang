import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('历史题卡显示真实题型及已存答案，所有控件只读', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { createServer } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const questions = [
    { id: 'multiple', type: 'multiple_choice', stem: '选出偶数', options: [{ label: 'A', text: '2' }, { label: 'B', text: '3' }, { label: 'C', text: '4' }] },
    { id: 'judgment', type: 'true_false', stem: '判断并说明', requireReason: true },
    { id: 'blanks', type: 'fill_blank', stem: '填写两个空', blanks: [{ id: 'first' }, { id: 'second' }] },
  ]
  const answers = ['A,C', JSON.stringify({ answers: [{ id: 'answer', value: '错误' }], reason: '1不能被2整除' }), JSON.stringify({ answers: [{ id: 'first', value: 'are' }, { id: 'second', value: 'study' }] })]
  const history = { wrongQuestionId: 1, learningMap: null, messages: [], practices: [], conversationMessages: questions.flatMap((question, index) => [
    { id: 'question-' + index, role: 'assistant', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' },
    { id: 'answer-' + index, role: 'user', status: 'complete', content: '我的作答已保存\n[AI_COACH_ANSWER]' + JSON.stringify({ questionId: question.id, questionMessageId: 'question-' + index, questionType: question.type, answer: answers[index] }) + '[/AI_COACH_ANSWER]' },
  ]) }
  const cacheDir = await mkdtemp(tmpdir() + '/xiangyang-history-vite-')
  const server = await createServer({ root, cacheDir, configFile: false, envFile: false, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'history-card-fixture', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url !== '/__history') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:history"></script>') }) },
    resolveId(id) { if (id === 'virtual:history') return '\0virtual:history' },
    load(id) { if (id === '\0virtual:history') return `import {createApp,h} from 'vue';import History from '/src/views/student/components/WrongQuestionLearningHistory.vue';createApp({render:()=>h(History,{wrongQuestionId:1})}).mount('#app')` },
  }], server: { host: '127.0.0.1', port: 55462, strictPort: true } })
  let browser
  try {
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(10000)
    await page.setViewport({ width: 1440, height: 900 }); await page.setRequestInterception(true)
    page.on('request', request => { const path = new URL(request.url()).pathname; if (!path.startsWith('/api/')) return void request.continue(); void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: history }) }) })
    await page.goto('http://127.0.0.1:55462/__history')
    await page.waitForSelector('[aria-label="历史题卡"] input')
    assert.equal(await page.$$eval('[aria-label="历史题卡"]', cards => cards.length), 3)
    assert.equal(await page.$$eval('[aria-label="历史题卡"] input[type=checkbox]:checked', inputs => inputs.length), 2)
    assert.equal(await page.$eval('[aria-label="历史题卡"] input[value="错误"]', input => input.checked), true)
    assert.equal(await page.$eval('[aria-label="历史题卡"] textarea', input => input.value), '1不能被2整除')
    assert.deepEqual(await page.$$eval('[aria-label="历史题卡"] input', inputs => inputs.filter(input => input.type === 'text').map(input => input.value)), ['are', 'study'])
    assert.equal(await page.$$eval('[aria-label="历史题卡"] input, [aria-label="历史题卡"] textarea', inputs => inputs.every(input => input.matches(':disabled'))), true)
    assert.equal(await page.$$eval('[aria-label="历史题卡"] button', buttons => buttons.length), 0)
    assert.doesNotMatch(await page.$eval('main, #app', element => element.textContent), /填空题 · 作答记录|AI_COACH_QUESTION|AI_COACH_ANSWER/)
  } finally { await browser?.close(); await server.close() }
})
