import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('学习地图分步真实组件：顺序阅读、公式图形、返回原图与旧图安全退回', { skip: !process.env.CHROME_EXECUTABLE_PATH && process.env.LEARNING_MAP_STEPS_ACCEPTANCE !== '1', timeout: 60000 }, async () => {
  const { createServer } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const cacheDir = await mkdtemp(tmpdir() + '/xiangyang-map-steps-')
  const diagram = '\n\n```geometry\nA=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\n```'
  const source = `import {createApp,h,ref} from 'vue';
import Map from '/src/components/student/LearningMapSteps.vue';
const original='完整地图：已知三角形的条件，先求值，再检查。';
const ordered=${JSON.stringify([{ title: '读出条件', content: '已知 $x=2$。' + diagram }, { title: '代入计算', content: '$$x+3=5$$' }])};
createApp({setup(){const steps=ref(undefined),calls=ref(0),input=ref('原有草稿'),revision=ref(9);
const load=async()=>{calls.value++;steps.value=ordered};
return()=>h('main',[h('section',{id:'main-map'},[h(Map,{content:original,steps:steps.value,loadSteps:load},()=>h('p',{class:'original'},original))]),
h('section',{id:'legacy-map'},[h(Map,{content:'旧地图保留',loadSteps:async()=>{throw Error('internal protocol error')}},()=>h('p','旧地图保留'))]),
h('textarea',{'aria-label':'原有输入',value:input.value,onInput:e=>input.value=e.target.value}),h('output',calls.value+' / '+revision.value)])}}).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'step-reading-harness', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__steps') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:steps"></script>') }) },
    resolveId(id) { if (id === 'virtual:steps') return '\0virtual:steps' }, load(id) { if (id === '\0virtual:steps') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(10000); await page.setViewport({ width: 390, height: 844 })
    const errors = []; page.on('pageerror', error => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__steps`)
    await page.waitForSelector('#main-map .original')
    await page.click('#main-map .step-entry')
    await page.waitForSelector('#main-map .step-position')
    assert.match(await page.$eval('#main-map .step-position', el => el.textContent), /1 \/ 2/)
    assert.equal(await page.$eval('#main-map nav button', button => button.disabled), true)
    assert.ok(await page.$('#main-map .katex')); assert.match(await page.$eval('#main-map .geometry-diagram img', image => image.src), /^data:image\/svg\+xml,/)
    assert.equal(await page.$('#main-map .original'), null)
    await page.$$eval('#main-map nav button', buttons => buttons[1].click())
    assert.match(await page.$eval('#main-map h3', el => el.textContent), /代入计算/)
    assert.equal(await page.$$eval('#main-map nav button', buttons => buttons[1].disabled), true)
    await page.$$eval('#main-map nav button', buttons => buttons[0].click())
    assert.match(await page.$eval('#main-map h3', el => el.textContent), /读出条件/)
    await page.$$eval('#main-map nav button', buttons => buttons[2].click())
    assert.match(await page.$eval('#main-map .original', el => el.textContent), /完整地图/)
    await page.click('#main-map .step-entry')
    assert.equal(await page.$eval('output', el => el.textContent), '1 / 9')
    assert.equal(await page.$eval('textarea', el => el.value), '原有草稿')
    await page.click('#legacy-map .step-entry'); await page.waitForSelector('#legacy-map .step-hint')
    assert.match(await page.$eval('#legacy-map', el => el.textContent), /旧地图保留/)
    assert.doesNotMatch(await page.$eval('#legacy-map', el => el.textContent), /internal|协议|重新生成/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
  } finally { await browser?.close(); await server.close() }
})
