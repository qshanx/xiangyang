import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('学习地图分步真实组件：刷新位置、身份隔离、双主题与安全退回', { skip: !process.env.CHROME_EXECUTABLE_PATH && process.env.LEARNING_MAP_STEPS_ACCEPTANCE !== '1', timeout: 60000 }, async () => {
  const { createServer } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const cacheDir = await mkdtemp(tmpdir() + '/xiangyang-map-steps-')
  const evidenceDir = process.env.LEARNING_MAP_STEPS_EVIDENCE_DIR
  if (evidenceDir) await mkdir(evidenceDir, { recursive: true })
  const diagram = '\n\n```geometry\nA=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\n```'
  const source = `import {createApp,h,ref} from 'vue';
import Map from '/src/components/student/LearningMapSteps.vue';
import '/src/assets/styles/index.scss';
import 'katex/dist/katex.min.css';
const original=${JSON.stringify('完整地图：已知三角形的条件，先求值，再检查。\\n保留原地图。')};
const ordered=${JSON.stringify([{ title: '读出条件', content: '已知 $x=2$。' + diagram }, { title: '代入计算 $\\sqrt{12}-1$', content: '$$x+3=5$$' }])};
createApp({setup(){const entryTarget=ref(null);const steps=ref(sessionStorage.getItem('fixture-steps')?ordered:undefined),calls=ref(Number(sessionStorage.getItem('fixture-calls')||0)),input=ref('原有草稿'),revision=ref(9),scope=ref('user-8:question-7'),content=ref(sessionStorage.getItem('fixture-content')||original),theme=ref('garden'),loadingScope=ref('original'),loadingContent=ref('异步整理'),loadingSteps=ref();let finishLoading;
const load=async()=>{calls.value++;sessionStorage.setItem('fixture-calls',String(calls.value));sessionStorage.setItem('fixture-steps','1');content.value=${JSON.stringify('完整地图：已知三角形的条件，先求值，再检查。\n保留原地图。')};sessionStorage.setItem('fixture-content',content.value);steps.value=ordered};
return()=>h('main',{class:'app-main-layout','data-student-meadow':'','data-student-garden':'','data-student-style':theme.value},[h('section',{id:'main-map'},[h(Map,{entryTarget:entryTarget.value,content:content.value,steps:steps.value,loadSteps:load,storageKey:'map-reading:'+scope.value},()=>h('p',{class:'original'},content.value))]),
h('section',{id:'legacy-map'},[h(Map,{content:'旧地图保留',loadSteps:async()=>{throw Error('internal protocol error')}},()=>h('p','旧地图保留'))]),
h('section',{id:'disabled-map'},[h(Map,{content:'禁用入口',disabled:true,steps:ordered},()=>h('p','禁用入口'))]),h('section',{id:'loading-map'},[h(Map,{content:loadingContent.value,steps:loadingSteps.value,storageKey:'loading-scope:'+loadingScope.value,loadSteps:()=>new Promise(resolve=>{finishLoading=resolve})},()=>h('p','异步整理'))]),h('button',{id:'finish-loading',onClick:()=>finishLoading?.()},'结束整理'),
h('button',{id:'reset-loading',onClick:()=>{loadingSteps.value=undefined;loadingScope.value='original';loadingContent.value='异步整理'}},'重置整理'),h('button',{id:'change-loading-scope',onClick:()=>loadingScope.value='other-user:other-question'},'切换异步身份'),h('button',{id:'change-loading-map',onClick:()=>loadingContent.value='真正的新地图'},'替换异步地图'),h('button',{id:'finish-loading-with-steps',onClick:()=>{loadingSteps.value=ordered;finishLoading?.()}},'返回旧步骤'),h('span',{id:'loading-result'},String(loadingSteps.value?.length||0)),
h('button',{id:'other-question',onClick:()=>scope.value='user-8:question-8'},'另一题'),h('button',{id:'other-user',onClick:()=>scope.value='user-9:question-7'},'另一用户'),h('button',{id:'original-scope',onClick:()=>scope.value='user-8:question-7'},'原题'),
h('button',{id:'change-map',onClick:()=>{content.value='新地图内容，不能继承旧步骤位置';sessionStorage.setItem('fixture-content',content.value)}},'换地图版本'),h('button',{id:'blue-theme',onClick:()=>theme.value='smart-blue'},'蓝主题'),h('button',{id:'garden-theme',onClick:()=>theme.value='garden'},'绿主题'),
h('div',{id:'composer-step-actions',ref:entryTarget}),h('textarea',{'aria-label':'原有输入',value:input.value,onInput:e=>input.value=e.target.value}),h('output',calls.value+' / '+revision.value)])}}).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'step-reading-harness', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__steps') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:steps"></script>') }) },
    resolveId(id) { if (id === 'virtual:steps') return '\0virtual:steps' }, load(id) { if (id === '\0virtual:steps') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(10000); await page.setViewport({ width: 1440, height: 900 })
    const errors = []; page.on('pageerror', error => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__steps`)
    await page.waitForSelector('#main-map .original')
    for (const width of [1024, 1440]) {
      await page.setViewport({ width, height: 900 })
      for (const theme of ['garden', 'blue']) {
        await page.click('#' + theme + '-theme')
        if (evidenceDir) await page.screenshot({ path: `${evidenceDir}/entry-${theme}-${width}.png` })
        await assertReadingButtons(page, '#composer-step-actions button, #disabled-map button')
        assert.equal(await page.$('#main-map .step-entry'), null, '地图正文不重复保留分步入口')
        assert.equal(await page.evaluate(() => {
          const button = document.querySelector('#composer-step-actions .step-entry').getBoundingClientRect()
          const input = document.querySelector('textarea').getBoundingClientRect()
          return button.bottom <= input.top && button.width >= 44 && button.height >= 44
        }), true, '电脑按钮位于输入框上方并保持可点击尺寸')
        await page.click('#disabled-map .step-entry')
        assert.equal(await page.$('#disabled-map .step-position'), null, 'disabled 入口不能切换阅读方式')
      }
    }
    await page.click('#loading-map .step-entry')
    await page.waitForFunction(() => document.querySelector('#loading-map button')?.textContent.includes('正在整理步骤'))
    for (const width of [1024, 1440]) {
      await page.setViewport({ width, height: 900 })
      for (const theme of ['garden', 'blue']) {
        await page.click('#' + theme + '-theme')
        await assertReadingButtons(page, '#loading-map button')
        assert.equal(await page.$eval('#loading-map button', button => button.disabled), true, 'loading 入口禁用且保留反馈')
      }
    }
    await page.click('#finish-loading')
    await page.waitForSelector('#loading-map .step-hint')
    for (const change of ['change-loading-scope', 'change-loading-map']) {
      await page.click('#reset-loading')
      await page.click('#loading-map .step-entry')
      await page.waitForFunction(() => document.querySelector('#loading-map button')?.textContent.includes('正在整理步骤'))
      await page.click('#' + change)
      await page.click('#finish-loading-with-steps')
      await page.waitForFunction(() => document.querySelector('#loading-result')?.textContent === '2')
      assert.equal(await page.$('#loading-map .step-position'), null, '异步期间换身份或真正更换地图，旧请求不得自动打开步骤')
    }
    await page.setViewport({ width: 1440, height: 900 })
    await page.click('#garden-theme')
    await page.click('#composer-step-actions .step-entry')
    await page.waitForSelector('#main-map .step-position')
    await page.waitForFunction(() => document.activeElement === document.querySelector('#main-map .map-reading'))
    assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /1 \/ 2/, '首次保存时正文换行规范化与步骤同时返回，仍应进入第一步并定位阅读区')
    assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /1 \/ 2/)
    assert.equal(await page.$eval('#main-map nav button', button => button.disabled), true)
    for (const width of [1024, 1440]) {
      await page.setViewport({ width, height: 900 })
      for (const theme of ['garden', 'blue']) {
        await page.click('#' + theme + '-theme')
        await assertReadingButtons(page, '#main-map nav button')
        await page.focus('#main-map nav button:nth-child(2)')
        await page.keyboard.press('Tab')
        const focus = await page.$eval('#main-map nav button:nth-child(3)', button => {
          const probe = document.createElement('i'); probe.style.color = 'var(--color-focus-ring)'; button.parentElement.append(probe)
          const style = getComputedStyle(button), expectedColor = getComputedStyle(probe).color; probe.remove()
          return { focused: button.matches(':focus-visible'), width: parseFloat(style.outlineWidth), style: style.outlineStyle, color: style.outlineColor, expectedColor }
        })
        assert.ok(focus.focused && focus.width >= 2 && focus.style === 'solid', '双主题双端键盘翻阅按钮保留可见焦点')
        assert.equal(focus.color, focus.expectedColor, '焦点跟随当前语义主题')
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '双主题双端页面不横向溢出')
        if (evidenceDir) await page.screenshot({ path: `${evidenceDir}/steps-${theme}-${width}.png` })
      }
    }
    await page.setViewport({ width: 1440, height: 900 })
    assert.ok(await page.$('#main-map .katex')); assert.match(await page.$eval('#main-map .geometry-diagram img', image => image.src), /^data:image\/svg\+xml,/)
    assert.equal(await page.$('#main-map .original'), null)
    await page.$$eval('#main-map nav button', buttons => buttons[1].click())
    await assertRadicalStepHeading(page)
    assert.equal(await page.$$eval('#main-map nav button', buttons => buttons[1].disabled), true)
    await page.reload(); await page.waitForSelector('#main-map .step-position')
    assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /2 \/ 2/, '刷新恢复同一用户、同一题、同一地图的阅读位置')
    await assertRadicalStepHeading(page)
    const colors = []
    for (const [theme, expected] of [['garden', 'rgb(98, 107, 101)'], ['blue', 'rgb(83, 102, 124)']]) {
      await page.click('#' + theme + '-theme')
      const { color, secondary } = await page.$eval('#main-map .step-position', el => {
        const probe = document.createElement('i')
        probe.style.color = 'var(--color-text-secondary)'
        el.parentElement.append(probe)
        const secondary = getComputedStyle(probe).color
        probe.remove()
        return { color: getComputedStyle(el).color, secondary }
      })
      assert.equal(secondary, expected, theme + ' 电脑端辅助文字色')
      assert.equal(color, expected, '分步位置提示使用当前主题的辅助文字色')
      colors.push(color)
    }
    assert.notEqual(colors[0], colors[1], '提示实际跟随两主题，不残留固定配色')
    await page.$$eval('#main-map nav button', buttons => buttons[0].click())
    assert.match(await page.$eval('#main-map h3', el => el.textContent), /读出条件/)
    await page.$$eval('#main-map nav button', buttons => buttons[2].click())
    assert.match(await page.$eval('#main-map .original', el => el.textContent), /完整地图/)
    await page.reload(); await page.waitForSelector('#main-map .original')
    assert.equal(await page.$('#main-map .step-position'), null, '返回全文后刷新仍为全文方式')
    await page.click('#composer-step-actions .step-entry')
    assert.equal(await page.$eval('output', el => el.textContent), '1 / 9')
    assert.equal(await page.$eval('textarea', el => el.value), '原有草稿')
    await page.$$eval('#main-map nav button', buttons => buttons[1].click())
    for (const scope of ['other-question', 'other-user']) {
      await page.click('#' + scope); await page.waitForSelector('#main-map .original')
      assert.equal(await page.$('#main-map .step-position'), null, '跨题或跨用户不继承旧位置')
      await page.click('#original-scope'); await page.waitForSelector('#main-map .step-position')
      assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /2 \/ 2/)
    }
    await page.click('#change-map'); await page.waitForSelector('#main-map .original')
    assert.equal(await page.$('#main-map .step-position'), null)
    await page.reload(); await page.waitForSelector('#main-map .original')
    assert.match(await page.$eval('#main-map .original', el => el.textContent), /新地图内容/)
    await page.evaluate(() => sessionStorage.setItem('map-reading:user-8:question-7', '{malformed'))
    await page.reload(); await page.waitForSelector('#main-map .original')
    await page.evaluate(() => sessionStorage.setItem('map-reading:user-8:question-7', JSON.stringify({ content: '新地图内容，不能继承旧步骤位置', stepMode: true, position: 99 })))
    await page.reload(); await page.waitForSelector('#main-map .original')
    assert.equal(await page.$('#main-map .step-position'), null, '越界记录安全回全文')
    await page.click('#composer-step-actions .step-entry'); await page.waitForSelector('#main-map .step-position')
    await page.evaluate(() => {
      const getItem = Storage.prototype.getItem, setItem = Storage.prototype.setItem
      Storage.prototype.getItem = function(key) { if (key.startsWith('map-reading:')) throw Error('storage unavailable'); return getItem.call(this, key) }
      Storage.prototype.setItem = function(key, value) { if (key.startsWith('map-reading:')) throw Error('storage full'); return setItem.call(this, key, value) }
    })
    await page.$$eval('#main-map nav button', buttons => buttons[1].click())
    assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /2 \/ 2/, '存储失败不阻断翻阅')
    await page.click('#other-question'); await page.waitForSelector('#main-map .original')
    await page.click('#composer-step-actions .step-entry'); await page.waitForSelector('#main-map .step-position')
    assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /1 \/ 2/)
    await page.$$eval('#main-map nav button', buttons => buttons[2].click())
    await page.waitForSelector('#main-map .original')
    await page.click('#legacy-map .step-entry'); await page.waitForSelector('#legacy-map .step-hint')
    assert.match(await page.$eval('#legacy-map', el => el.textContent), /旧地图保留/)
    assert.doesNotMatch(await page.$eval('#legacy-map', el => el.textContent), /internal|协议|重新生成/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
  } finally { await browser?.close(); await server.close() }
})

async function assertRadicalStepHeading(page) {
  const heading = await page.$eval('#main-map h3', element => ({
    text: element.innerText,
    radical: element.querySelector('.katex .katex-html .sqrt')?.getBoundingClientRect().width || 0,
  }))
  assert.match(heading.text, /代入计算/)
  assert.doesNotMatch(heading.text, /\\sqrt|\$/)
  assert.ok(heading.radical > 0, '分步标题在浏览器中显示根号')
}

async function assertReadingButtons(page, selector) {
  await page.waitForFunction(selector => [...document.querySelectorAll(selector)].every(button => button.getAnimations().every(animation => animation.playState !== 'running')), {}, selector)
  const elements = await page.$$(selector)
  assert.ok(elements.length)
  for (const element of elements) {
    assert.equal(await element.evaluate(button => button.classList.contains('el-button')), true, '学习地图操作沿用正式 Element Plus 基础按钮')
    await element.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const button = await element.evaluate(button => {
      const rect = button.getBoundingClientRect(), style = getComputedStyle(button)
      const resolve = token => {
        const probe = document.createElement('i')
        probe.style.color = `var(${token})`; button.parentElement.append(probe)
        const color = getComputedStyle(probe).color; probe.remove(); return color
      }
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return { label: button.textContent, height: rect.height, width: rect.width, hit: !!hit && (hit === button || button.contains(hit)), disabled: button.disabled, color: style.color, background: style.backgroundColor, borderColor: style.borderTopColor, borderWidth: style.borderTopWidth, cursor: style.cursor, opacity: style.opacity, expected: { color: resolve('--color-secondary-dark'), background: resolve(!button.disabled && button.matches(':hover') ? '--color-secondary-bg' : '--color-bg-card'), borderColor: resolve('--color-control-border') } }
    })
    assert.ok(button.height >= 44 && button.width >= 44, `学习地图按钮必须实际至少44px：${JSON.stringify(button)}`)
    assert.equal(button.hit, true, '学习地图按钮滚入视口后必须实际可命中')
    assert.equal(button.color, button.expected.color)
    assert.equal(button.background, button.expected.background)
    assert.equal(button.borderColor, button.expected.borderColor)
    assert.equal(button.borderWidth, '1px')
    if (button.disabled) { assert.equal(button.cursor, 'not-allowed'); assert.equal(button.opacity, '0.5') }
  }
}
