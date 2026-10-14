import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('真实题卡组件：多选、判断理由、多空、草稿刷新与提交锁定', { skip: !process.env.CHROME_EXECUTABLE_PATH && process.env.COACH_CARD_COMPONENT_ACCEPTANCE !== '1', timeout: 60000 }, async () => {
  const { createServer } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const cacheDir = await mkdtemp(tmpdir() + '/xiangyang-card-vite-')
  const source = `import { createApp, ref, h } from 'vue';
import Card from '/src/components/student/CoachQuestionAnswer.vue';
import '/src/assets/styles/index.scss';
import { isAiCoachAnswerComplete } from '/src/utils/aiCoachQuestion.ts';
const questions = [
 {id:'multi',type:'multiple_choice',stem:'选择',options:[{label:'A',text:'第一项'},{label:'B',text:'第二项'},{label:'C',text:'第三项'}]},
 {id:'judge',type:'true_false',stem:'判断并说明',requireReason:true},
 {id:'fill',type:'fill_blank',stem:'多空',blanks:[{id:'verb'},{id:'count'}]}
];
createApp({setup(){const answers=ref(JSON.parse(localStorage.getItem('drafts')||'{}')),sent=ref({}),count=ref(0);
const submit=q=>{if(!isAiCoachAnswerComplete(q,answers.value[q.id]||'')||sent.value[q.id])return;sent.value[q.id]=true;count.value++};
return ()=>h('main',{'data-student-meadow':'','data-student-garden':'','data-student-style':'garden'},[...questions.map(q=>h('section',{id:q.id},[
 h(Card,{question:q,modelValue:answers.value[q.id],disabled:sent.value[q.id],'onUpdate:modelValue':value=>{answers.value[q.id]=value;localStorage.setItem('drafts',JSON.stringify(answers.value))},onSubmit:()=>submit(q)}),
 h('button',{disabled:sent.value[q.id]||!isAiCoachAnswerComplete(q,answers.value[q.id]||''),onClick:()=>submit(q)},'提交答案'),sent.value[q.id]?h('p','已保存'):null])),h('output',String(count.value))])}}).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), { name: 'card-acceptance-harness', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__cards') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:cards"></script>') }) }, resolveId(id) { if (id === 'virtual:cards') return '\0virtual:cards' }, load(id) { if (id === '\0virtual:cards') return source } }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(10000); await page.setViewport({ width: 390, height: 844 })
    const errors = []; page.on('pageerror', error => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__cards`)
    await page.waitForSelector('#multi input')
    assert.equal(await page.$$eval('.blank-fields input,.reason-field textarea', inputs => inputs.length === 3 && inputs.every(input => input.closest('.el-input,.el-textarea'))), true, '题卡填空及理由沿用正式 Element Plus 基础输入控件')
    for (const theme of ['garden', 'smart-blue']) {
      await page.$eval('main', (el, theme) => el.setAttribute('data-student-style', theme), theme)
      for (const width of [320, 390, 430, 1024, 1440]) {
        await page.setViewport({ width, height: 900 })
        const colors = await page.$eval('#fill input', input => {
          const probe = document.createElement('span')
          probe.style.cssText = 'color:var(--color-text-primary);background:var(--color-bg-card)'
          input.parentElement.append(probe)
          const actual = getComputedStyle(input), expected = getComputedStyle(probe)
          const result = { actualText: actual.color, expectedText: expected.color, actualBackground: actual.backgroundColor, expectedBackground: expected.backgroundColor }
          probe.remove(); return result
        })
        assert.equal(colors.actualText, colors.expectedText, `${theme} ${width}px input text`)
        assert.equal(colors.actualBackground, colors.expectedBackground, `${theme} ${width}px input panel`)
        await page.focus('#fill input')
        const focus = await page.$eval('#fill input', input => { const rect=input.getBoundingClientRect(),style=getComputedStyle(input);return { visible:input.matches(':focus-visible'), outline:parseFloat(style.outlineWidth), width:rect.width, height:rect.height } })
        assert.ok(focus.visible && focus.outline >= 2 && focus.width >= 44 && focus.height >= 44, `${theme} ${width}px retains keyboard focus and touch dimensions`)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      }
    }
    await page.setViewport({ width: 390, height: 844 })
    assert.equal(await page.$$eval('section button', buttons => buttons.length), 3)
    await page.click('#multi input[value=A]'); await page.click('#multi input[value=C]')
    assert.equal(await page.$$eval('#multi input:checked', inputs => inputs.length), 2)
    await page.click('#judge input[value="错误"]')
    assert.equal(await page.$eval('#judge button', button => button.disabled), true)
    await page.type('#judge textarea', '条件不成立')
    await page.type('#fill input[aria-label="题卡第1空"]', 'are')
    assert.equal(await page.$eval('#fill button', button => button.disabled), true)
    await page.type('#fill input[aria-label="题卡第2空"]', '2')
    await page.reload(); await page.waitForSelector('#multi input')
    assert.equal(await page.$$eval('#multi input:checked', inputs => inputs.length), 2)
    assert.equal(await page.$eval('#judge textarea', input => input.value), '条件不成立')
    assert.equal(await page.$eval('#fill input', input => input.value), 'are')
    await page.focus('#fill input'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter')
    assert.equal(await page.$eval('output', output => output.textContent), '1', '填空 Enter 仍只提交一次，禁用后不重复提交')
    for (const id of ['multi', 'judge', 'fill']) {
      await page.click('#' + id + ' button'); await page.click('#' + id + ' button')
      assert.equal(await page.$eval('#' + id + ' button', button => button.disabled), true)
      assert.equal(await page.$eval('#' + id + ' input', input => input.matches(':disabled')), true)
    }
    assert.equal(await page.$eval('output', output => output.textContent), '3')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
  } finally { await browser?.close(); await server.close() }
})
