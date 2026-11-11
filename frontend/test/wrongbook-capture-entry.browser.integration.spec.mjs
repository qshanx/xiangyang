import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

test('错题本录入进入整页拍题路径并保留上下文', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 45_000 }, async () => {
  const { createServer, optimizeDeps } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const cacheDir = await mkdtemp(tmpdir() + '/xiangyang-wrongbook-capture-entry-')
  const source = "import { createApp, h } from 'vue';import { createRouter, createWebHistory, RouterView } from 'vue-router';import WrongBook from '/src/views/student/WrongBook.vue';import PhotoStudy from '/src/views/student/PhotoStudy.vue';const router=createRouter({history:createWebHistory(),routes:[{path:'/student/wrong-book',component:WrongBook},{path:'/student/photo-study',component:PhotoStudy}]});createApp({render:()=>h(RouterView)}).use(router).mount('#app');"
  const server = await createServer({
    root,
    cacheDir,
    configFile: false,
    envFile: false,
    optimizeDeps: { noDiscovery: true, entries: [], include: ['element-plus', 'vue'] },
    resolve: { alias: { '@': root + '/src' } },
    plugins: [vue(), {
      name: 'wrongbook-capture-entry-host',
      configureServer(viteServer) {
        viteServer.middlewares.use((request, response, next) => {
          if (request.url?.split('?')[0] !== '/student/wrong-book') return next()
          response.setHeader('Content-Type', 'text/html')
          response.end('<div id="app"></div><script type="module" src="/@id/virtual:wrongbook-capture-entry"></script>')
        })
      },
      resolveId(id) { return id === 'virtual:wrongbook-capture-entry' ? '\0virtual:wrongbook-capture-entry' : null },
      load(id) { return id === '\0virtual:wrongbook-capture-entry' ? source : null },
    }],
    server: { host: '127.0.0.1', port: 0 },
  })
  let browser
  try {
    await optimizeDeps(server.config)
    await server.listen()
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage()
    const photoWrites = []
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token', 'wrongbook-capture-entry-fixture')
      localStorage.setItem('xy-role', 'student')
    })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (path.startsWith('/api/student/photo-study/') && request.method() !== 'GET') photoWrites.push(path)
      const data = path === '/api/auth/me'
        ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks'
          ? [{ id: 7, name: '数学专项', count: 0 }]
          : path === '/api/student/photo-study/drafts'
            ? { items: [], nextOffset: null }
          : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${origin}/student/wrong-book?notebook=7&status=pending`)
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === '录入错题'))
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent?.trim() === '录入错题')?.click())
    await page.waitForSelector('.desktop-upload')
    const target = new URL(page.url())
    assert.equal(target.pathname, '/student/photo-study')
    assert.equal(target.searchParams.get('mode'), 'collect')
    assert.equal(target.searchParams.get('flow'), 'incremental', '电脑端从错题本进入确认过的识别流程')
    assert.equal(target.searchParams.get('collectionStyle'), null)
    assert.equal(target.searchParams.get('notebook'), '7')
    assert.equal(target.searchParams.get('returnTo'), '/student/wrong-book?notebook=7&status=pending')
    assert.equal(await page.$eval('input[aria-label="选择题图"]', input => input.multiple), true, '新录入允许整页多图上传')
    assert.deepEqual(await page.$$eval('[aria-label="拍题用途"] button', buttons => buttons.map(button => button.textContent.trim())), ['解题', '识别题目'], '上传前可选择解题或识别题目')
    assert.equal(await page.$eval('[aria-label="拍题用途"] button:last-child', button => button.getAttribute('aria-pressed')), 'true', '错题本入口默认识别题目')
    assert.deepEqual(photoWrites, [], '仅进入页面不会提前识别或写入题目')
  } finally {
    await browser?.close()
    await server.close()
  }
})
