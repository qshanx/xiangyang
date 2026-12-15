import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 120000 }, async () => {
  const { createServer, optimizeDeps } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/xiangyang-capture-recovery-')
  const source = `import {createApp,h} from 'vue';import {createRouter,createMemoryHistory,RouterView} from 'vue-router';import PhotoStudy from '/src/views/student/PhotoStudy.vue';const router=createRouter({history:createMemoryHistory(),routes:[{path:'/student/photo-study',component:PhotoStudy}]});const path=sessionStorage.getItem('fixture-capture-route')||'/student/photo-study?mode=collect';router.afterEach(to=>sessionStorage.setItem('fixture-capture-route',to.fullPath));await router.push(path);window.fixtureRouter=router;createApp({render:()=>h(RouterView)}).use(router).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, envFile: false, optimizeDeps: { noDiscovery: true, entries: [], include: ['element-plus', 'vue'] }, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'capture-recovery-host', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__capture-recovery') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:capture-recovery"></script>') }) }, resolveId(id) { if (id === 'virtual:capture-recovery') return '\0virtual:capture-recovery' }, load(id) { if (id === '\0virtual:capture-recovery') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await optimizeDeps(server.config)
    await server.listen(); browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    for (const scenario of ['identity-during-create', 'restore-race', 'draft-restore-race', 'upload-503', 'response-lost', 'missing-blob', 'storage-failure', 'changed-identity', 'partial-upload']) {
      const context = await browser.createBrowserContext(), page = await context.newPage(); page.setDefaultTimeout(8000)
      const uploads = [], uploadTraces = [], errors = [], dialogs = []; let failUpload = true, storedImage
      const batch = { id: 'capture-recovery', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: scenario === 'draft-restore-race' ? 'manual_single' : 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
      page.on('pageerror', error => errors.push(error.message))
      page.on('dialog', dialog => { dialogs.push(dialog.type()); void (dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss()) })
      await page.evaluateOnNewDocument(scenario => {
        if (!localStorage.getItem('xy-token')) localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 41, activeRole: 'student' })) + '.synthetic')
        if (scenario === 'response-lost') sessionStorage.setItem('xy-photo-timing', '1')
        if (scenario === 'draft-restore-race' && !sessionStorage.getItem('fixture-capture-route')) sessionStorage.setItem('fixture-capture-route', '/student/photo-study?mode=collect&collectionStyle=manual_single')
        window.__captureUpload = null
        const send = XMLHttpRequest.prototype.send
        XMLHttpRequest.prototype.send = function(body) { if (body instanceof FormData && body.get('file') instanceof File) window.__captureUpload = { file: body.get('file'), requestId: body.get('requestId') }; return send.call(this, body) }
      }, scenario)
      await page.setRequestInterception(true); page.on('request', async request => {
        const path = new URL(request.url()).pathname; if (!path.startsWith('/api/')) return void request.continue()
        const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
        if (path.endsWith('/batches') && request.method() === 'POST') {
          if (scenario === 'identity-during-create') await page.evaluate(() => localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 42, activeRole: 'student' })) + '.synthetic'))
          return void reply(batch)
        }
        if (path.endsWith('/pages') && request.method() === 'POST') {
          uploadTraces.push(request.headers()['x-photo-trace'])
          const actual = await page.evaluate(async () => { const { file, requestId } = window.__captureUpload; return { requestId, name: file.name, type: file.type, size: file.size, lastModified: file.lastModified, hash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].join(',') } })
          uploads.push(actual)
          const failThisUpload = failUpload && !(scenario === 'partial-upload' && uploads.length === 1)
          if (failThisUpload && scenario !== 'response-lost') return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成上传中断' }) })
          if (!batch.pages.some(item => item.id === actual.requestId)) { storedImage = Buffer.from(await page.evaluate(async () => [...new Uint8Array(await window.__captureUpload.file.arrayBuffer())])); batch.pages.push({ id: actual.requestId, order: batch.pages.length, width: 120, height: 80 }); batch.revision++ }
          return void (failThisUpload ? request.abort('failed') : reply({ ...batch, uploadedPageId: actual.requestId }))
        }
        if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: storedImage })
        if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return void reply(batch) }
        if (path.endsWith('/capture-recovery') || path.endsWith('/locate')) return void reply(batch)
        if (path.endsWith('/other-capture')) return void reply({ ...batch, id: 'other-capture', pages: [], candidates: [] })
        if (path.endsWith('/drafts')) return void reply({ items: scenario === 'draft-restore-race' && uploads.length ? [batch] : [], nextOffset: null })
        return void reply([])
      })
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__capture-recovery`); await page.waitForSelector('.desktop-upload button:not(:disabled)')
      if (scenario === 'storage-failure') await page.evaluate(() => { IDBObjectStore.prototype.put = function() { throw new DOMException('synthetic disk full', 'QuotaExceededError') } })
      const choose = (count, name = 'capture-prepared') => page.evaluate(async ({ count, name }) => {
        const canvas = document.createElement('canvas'); canvas.width = 120; canvas.height = 80; const drawing = canvas.getContext('2d'); drawing.fillStyle = '#fff'; drawing.fillRect(0, 0, 120, 80); drawing.fillStyle = '#111'; drawing.fillText('1/2 + 3/4 = ?', 5, 30)
        const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png')), transfer = new DataTransfer(); for (let index = 0; index < count; index++) { const padding = new Uint8Array(8 * 1024 * 1024 - png.size); padding[padding.length - 1] = index; transfer.items.add(new File([png, padding], `${name}-${index}.png`, { type: 'image/png', lastModified: 1234 })) }; const input = document.querySelector('[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
      }, { count, name })
      await choose(scenario === 'partial-upload' ? 2 : 1)
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '重试未完成图片' && !button.disabled))
      if (scenario === 'identity-during-create') {
        assert.equal(uploads.length, 0, '建批次的旧身份回调不能把旧图片暂存或上传到新身份')
        assert.equal(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('photo-capture-upload:')).length), 0)
        await context.close(); continue
      }
      assert.equal(uploads.length, scenario === 'storage-failure' ? 0 : scenario === 'partial-upload' ? 2 : 1, '持久化失败不能先上传，部分失败保留余下队列')
      if (uploads[0]) assert.equal(uploads[0].size, 8 * 1024 * 1024)
      if (scenario === 'draft-restore-race') {
        await page.evaluate(() => sessionStorage.setItem('fixture-capture-route', '/student/photo-study?mode=collect&collectionStyle=manual_single'))
        await page.reload(); await page.waitForSelector('.draft-choice button')
        await page.evaluate(() => {
          window.fixtureRouter.beforeEach(to => {
            if (to.query.batch === 'capture-recovery') return new Promise(resolve => { window.releaseDraftRoute = resolve })
          })
          document.querySelector('.draft-choice button').click()
        })
        await page.waitForFunction(() => typeof window.releaseDraftRoute === 'function')
        await choose(1, 'new-file-during-draft-restore')
        await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '重试未完成图片' && !button.disabled))
        assert.equal(uploads.length, 1, '继续草稿的恢复前窗口不能接受新图片或替换原待上传队列')
        await page.evaluate(() => window.releaseDraftRoute())
        await page.waitForFunction(() => window.fixtureRouter.currentRoute.value.query.batch === 'capture-recovery')
        await page.$$eval('button', buttons => buttons.find(button => button.textContent === '重试未完成图片').click())
        await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '重试未完成图片' && !button.disabled))
        assert.equal(uploads.length, 2); assert.deepEqual(uploads[1], uploads[0], '显式重试仍发送原图片和原request，而不是窗口内的新选择')
        await page.reload(); await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '重试未完成图片' && !button.disabled))
        assert.equal(uploads.length, 2, '刷新保留原待办，不自动再次上传')
        assert.deepEqual(errors, []); await context.close(); continue
      }
      if (scenario === 'missing-blob') await page.evaluate(async () => { const db = await new Promise(resolve => { const request = indexedDB.open('xiangyang-question-intents', 1); request.onsuccess = () => resolve(request.result) }); await new Promise(resolve => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').clear(); tx.oncomplete = resolve }); db.close() })
      if (scenario === 'changed-identity') await page.evaluate(() => localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 42, activeRole: 'student' })) + '.synthetic'))
      if (scenario === 'restore-race') {
        await page.evaluate(() => window.fixtureRouter.push('/student/photo-study?mode=collect&batch=other-capture'))
        await page.evaluate(async () => {
          const db = await new Promise(resolve => { const request = indexedDB.open('xiangyang-question-intents', 1); request.onsuccess = () => resolve(request.result) })
          const transaction = db.transaction('images', 'readwrite'), store = transaction.objectStore('images'); let release = false
          window.releaseCaptureStore = () => { release = true }; transaction.oncomplete = () => db.close()
          await new Promise(resolve => { const pump = () => { const request = store.get('synthetic-restore-lock'); request.onsuccess = () => { resolve(); if (!release) pump() } }; pump() })
        })
        const restoreRead = page.waitForResponse(response => response.url().endsWith('/batches/capture-recovery') && response.request().method() === 'GET')
        await page.evaluate(() => { void window.fixtureRouter.push('/student/photo-study?mode=collect&batch=capture-recovery') })
        await restoreRead; await choose(1)
        await page.evaluate(() => window.releaseCaptureStore())
      } else await page.reload()
      if (['missing-blob', 'storage-failure', 'changed-identity'].includes(scenario)) {
        await page.waitForSelector('[data-testid="capture-upload-recovery-blocked"]')
        assert.equal(uploads.length, scenario === 'storage-failure' ? 0 : 1)
        await page.reload(); await page.waitForSelector('[data-testid="capture-upload-recovery-blocked"]')
        await page.click('[data-testid="discard-capture-uploads"]'); await page.waitForFunction(() => !document.querySelector('[data-testid="capture-upload-recovery-blocked"]'))
      } else {
        await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '重试未完成图片' && !button.disabled))
        failUpload = false
        await page.$$eval('button', buttons => buttons.find(button => button.textContent === '重试未完成图片').click())
        await page.waitForFunction(() => document.querySelector('.capture-pages img')?.naturalWidth === 120)
        await page.waitForFunction(() => !document.querySelector('.capture-toolbar > button')?.disabled)
        if (scenario === 'partial-upload') {
          assert.equal(uploads.length, 3); assert.deepEqual(uploads[2], uploads[1]); assert.notEqual(uploads[2].requestId, uploads[0].requestId); assert.equal(batch.pages.length, 2)
        } else { assert.equal(uploads.length, 2); assert.deepEqual(uploads[1], uploads[0]); assert.equal(batch.pages.length, 1) }
        if (scenario === 'response-lost') { assert.ok(uploadTraces[0] && uploadTraces[1]); assert.notEqual(uploadTraces[0], uploadTraces[1], 'a retry preserves the upload receipt identity but receives a new diagnostic trace') }
        if (scenario === 'partial-upload') {
          for (const index of [0, 1]) {
            const pageId = batch.pages[index].id
            // 上传后自动保存的上一页回执可能晚于本次点击到达。
            const presentation = page.waitForResponse(response =>
              new URL(response.url()).pathname === `/api/student/photo-study/batches/${batch.id}/presentation` &&
              response.request().method() === 'POST' && JSON.parse(response.request().postData()).viewState?.pageId === pageId)
            await page.click(`.capture-thumbnails button:nth-child(${index + 1})`)
            const receipt = await presentation
            assert.equal(receipt.ok(), true)
            const { code, data } = await receipt.json()
            assert.equal(code, 200)
            assert.equal(data.id, batch.id)
            assert.equal(data.viewState.pageId, pageId)
            await page.waitForFunction(() => !document.querySelector('.capture-toolbar > button')?.disabled)
            assert.equal(batch.viewState.pageId, batch.pages[index].id, '切图保存返回完整批次')
          }
        }
        await page.reload(); await page.waitForFunction(() => document.querySelector('.capture-pages img')?.naturalWidth === 120)
        if (scenario === 'partial-upload') assert.equal(await page.$eval('.capture-thumbnails button[aria-pressed=true]', button => button.getAttribute('aria-label')), '查看第 2 张图片', '刷新恢复非默认的第二页')
        assert.equal(await page.$('[data-testid="discard-capture-uploads"]'), null, '确认后清除本地待办')
        assert.equal(uploads.length, scenario === 'partial-upload' ? 3 : 2, '刷新不重复自动上传')
      }
      assert.deepEqual(errors, []); assert.ok(dialogs.every(type => type === 'beforeunload'), '仅明确刷新时接受原有离页保护'); await context.close()
    }
  } finally { await browser?.close(); await server.close() }
})

test('普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  // Real Vue and Chrome IndexedDB; HTTP failures and receipts are synthetic,
  // not a deployed service or a claim about model/recognition quality.
  const { createServer, optimizeDeps } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/xiangyang-wrong-attachment-')
  const source = `import {createApp,h} from 'vue';import {createRouter,createMemoryHistory,RouterView} from 'vue-router';import Coach from '/src/views/student/WrongQuestionCoach.vue';const router=createRouter({history:createMemoryHistory(),routes:[{path:'/student/ai-teacher/wrong-question/:id',component:Coach}]});await router.push('/student/ai-teacher/wrong-question/341');createApp({render:()=>h(RouterView)}).use(router).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, envFile: false, optimizeDeps: { noDiscovery: true, entries: [], include: ['element-plus', 'vue'] }, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'wrong-attachment-host', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__wrong-attachment') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:wrong-attachment"></script>') }) }, resolveId(id) { if (id === 'virtual:wrong-attachment') return '\0virtual:wrong-attachment' }, load(id) { if (id === '\0virtual:wrong-attachment') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await optimizeDeps(server.config)
    await server.listen(); browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    for (const scenario of ['response-lost', 'upload-503', 'missing-blob', 'changed-identity', 'storage-failure', 'confirmed-upload', 'action-storage-failure']) {
    const page = await browser.newPage(); page.setDefaultTimeout(8000)
    const actions = [], pageErrors = []; page.on('pageerror', error => pageErrors.push(error.message))
    let uploads = [], uploadFailure = !['confirmed-upload', 'action-storage-failure'].includes(scenario), streamFailure = scenario === 'confirmed-upload', snapshot = { wrongQuestionId: 341, question: { title: '合成附件恢复题', userAnswer: '原答', options: [], hasSourceImage: false }, messages: [], learningMap: { content: '已保存学习地图' }, conversation: { sessionId: 'attachment-fixture', revision: 1, stage: 'practice', drafts: {}, messages: [], collection: { status: 'none', through: 0 } } }
    await page.evaluateOnNewDocument(() => {
      if (!localStorage.getItem('xy-token')) localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 41, activeRole: 'student' })) + '.synthetic')
      window.__uploads = []
      window.__previewFiles = {}; const create = URL.createObjectURL.bind(URL)
      URL.createObjectURL = file => { const url = create(file); window.__previewFiles[url] = file; return url }
      const send = XMLHttpRequest.prototype.send
      XMLHttpRequest.prototype.send = function(body) { if (body instanceof FormData && body.get('file') instanceof File) window.__uploads.push({ file: body.get('file'), requestId: body.get('requestId') }); return send.call(this, body) }
    })
    await page.setRequestInterception(true); page.on('request', async request => {
      const path = new URL(request.url()).pathname; if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
      if (path.endsWith('/image')) {
        const actual = await page.evaluate(async () => { const item = window.__uploads.at(-1); return { requestId: item.requestId, name: item.file.name, type: item.file.type, size: item.file.size, lastModified: item.file.lastModified, previewMatches: item.file === window.__previewFiles[document.querySelector('.image-draft img')?.src], hash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await item.file.arrayBuffer()))].join(',') } })
        uploads.push(actual)
        if (uploadFailure) return void (scenario === 'upload-503' ? request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成图片上传失败' }) }) : request.abort('failed')) // server receipt may exist, response unconfirmed
        return void reply({ imageId: 712 })
      }
      if (path.endsWith('/action/stream')) {
        const body = JSON.parse(request.postData()); actions.push(body)
        if (streamFailure) return void request.abort('failed')
        snapshot = { ...snapshot, conversation: { ...snapshot.conversation, revision: snapshot.conversation.revision + 1, messages: [{ id: 'user-saved', role: 'user', content: body.message, stage: body.stage, status: 'complete', requestId: body.requestId, imageId: body.imageId }, { id: 'reply-saved', role: 'assistant', content: '附件与说明均已收到', stage: body.stage, status: 'complete', replyTo: 'user-saved' }] } }
        return void request.respond({ status: 200, contentType: 'text/event-stream', body: 'event: done\ndata: ' + JSON.stringify(snapshot) + '\n\n' })
      }
      if (path.endsWith('/ai-analysis') || path.endsWith('/coaching')) return void reply(snapshot)
      return void reply({ enabled: false })
    })
    const url = `http://127.0.0.1:${server.httpServer.address().port}/__wrong-attachment`
    await page.goto(url); try { await page.waitForSelector('.wrong-coach input[type=file]') } catch (cause) { throw new Error(`${cause.message}; errors=${JSON.stringify(pageErrors)}; body=${await page.$eval('body', node => node.textContent.slice(0, 1800))}`) }
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 120; canvas.height = 80; const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, 120, 80); context.fillStyle = '#111'; context.fillText('1/2 + 3/4 = ?', 5, 30)
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png')), transfer = new DataTransfer(); transfer.items.add(new File([png, new Uint8Array(8 * 1024 * 1024 - png.size)], 'prepared-boundary.png', { type: 'image/png', lastModified: 1234 })); const input = document.querySelector('.composer input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    try { await page.waitForFunction(() => document.querySelector('.image-draft img')?.naturalWidth === 120 && !document.querySelector('.input-row button[type=submit]').disabled) } catch (cause) { throw new Error(`${cause.message}; errors=${JSON.stringify(pageErrors)}; body=${await page.$eval('body', node => node.textContent.slice(0, 1800))}`) }
    await page.type('[aria-label="给教练的消息"]', '这是图片中的解题过程，不能只发送说明。')
    if (scenario === 'storage-failure') await page.evaluate(() => { IDBObjectStore.prototype.put = function() { throw new DOMException('synthetic image disk full', 'QuotaExceededError') } })
    if (scenario === 'action-storage-failure') await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) { if (key.endsWith(':intent') && JSON.parse(value).multipart === false) throw new DOMException('synthetic metadata disk full', 'QuotaExceededError'); return set.call(this, key, value) } })
    await page.click('.input-row button[type=submit]'); await page.waitForFunction(() => !!document.querySelector('.error-bar'))
    assert.equal(uploads.length, scenario === 'storage-failure' ? 0 : 1); if (uploads[0]) { assert.equal(uploads[0].size, 8 * 1024 * 1024); assert.equal(uploads[0].previewMatches, true) }; assert.equal(actions.length, scenario === 'confirmed-upload' ? 1 : 0)
    const pending = await page.evaluate(() => JSON.parse(sessionStorage.getItem([...Object.keys(sessionStorage)].find(key => key.startsWith('wrong-question-draft:') && key.endsWith(':pending')))))
    assert.ok(pending.requestId)
    if (scenario === 'missing-blob') await page.evaluate(async () => { const db = await new Promise(resolve => { const request = indexedDB.open('xiangyang-question-intents', 1); request.onsuccess = () => resolve(request.result) }); await new Promise(resolve => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').clear(); tx.oncomplete = resolve }); db.close() })
    if (scenario === 'changed-identity') await page.evaluate(() => localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 42, activeRole: 'student' })) + '.synthetic'))
    await page.reload(); await page.waitForSelector('.wrong-coach input[type=file]')
    assert.equal(await page.$eval('[aria-label="给教练的消息"]', node => node.value), pending.message)
    if (['missing-blob', 'changed-identity', 'storage-failure'].includes(scenario)) {
      await page.waitForSelector('[data-testid="discard-unrestorable-image"]'); assert.equal(await page.$eval('.input-row button[type=submit]', node => node.disabled), true)
      await page.focus('[aria-label="给教练的消息"]'); await page.keyboard.press('Enter'); assert.deepEqual(actions, [])
      await page.reload(); await page.waitForSelector('[data-testid="discard-unrestorable-image"]'); assert.equal(await page.$eval('.input-row button[type=submit]', node => node.disabled), true)
      await page.click('[data-testid="discard-unrestorable-image"]'); await page.click('.input-row button[type=submit]'); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('附件与说明均已收到'))
      assert.equal(actions.length, 1); assert.equal(actions[0].imageId, undefined, '只有明确放弃附件才可发送文字'); assert.equal(actions[0].message, pending.message)
    } else {
      if (scenario !== 'confirmed-upload') assert.equal(await page.$('.image-draft img') !== null, true, '刷新必须恢复图片，不能只恢复caption后静默纯文本发送')
      uploadFailure = false; streamFailure = false; await page.click('.input-row button[type=submit]'); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('附件与说明均已收到'))
      assert.equal(uploads.length, scenario === 'confirmed-upload' ? 1 : 2); if (uploads[1]) assert.deepEqual(uploads[1], uploads[0]); assert.equal(actions.length, scenario === 'confirmed-upload' ? 2 : 1); assert.equal(actions.at(-1).requestId, pending.requestId); assert.equal(actions.at(-1).imageId, 712)
    }
    assert.equal(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('wrong-question-draft:') && (key.endsWith(':pending') || key.endsWith(':intent'))).length), 0)
    assert.deepEqual(pageErrors, [])
    await page.close()
    }
  } finally { await browser?.close(); await server.close() }
})

test('真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试', { skip: !process.env.CHROME_EXECUTABLE_PATH && process.env.PHOTO_IMAGE_COMPONENT_ACCEPTANCE !== '1', timeout: 90000 }, async () => {
  const { createServer } = await import('vite')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const cacheDir = await mkdtemp(tmpdir() + '/xiangyang-image-vite-')
  const server = await createServer({ root, cacheDir, configFile: false, optimizeDeps: { noDiscovery: true, entries: [] }, server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'image-policy-harness', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__image') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<script type="module">import * as policy from "/src/modules/photo-upload-image.ts";window.policy=policy</script>') }) } }] })
  let browser
  try {
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__image`)
    await page.waitForFunction(() => !!window.policy)
    const result = await page.evaluate(async () => {
      const { preparePhotoUpload, PHOTO_IMAGE_TARGET_BYTES } = window.policy
      const canvasFile = async (width, height, noise = false) => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
        const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, width, height)
        if (noise) {
          const pixels = context.createImageData(width, height); let seed = 17
          for (let index = 0; index < pixels.data.length; index += 4) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; pixels.data[index] = seed & 255; pixels.data[index + 1] = (seed >>> 8) & 255; pixels.data[index + 2] = (seed >>> 16) & 255; pixels.data[index + 3] = 255 }
          context.putImageData(pixels, 0, 0)
        }
        // Synthetic question markings, not a real student's work.
        context.fillStyle = '#fff'; context.fillRect(0, 0, Math.min(width, 800), Math.min(height, 220))
        context.fillStyle = '#000'; context.font = '48px serif'; context.fillText('(-48) ÷ 8 - (-5) × (-6)', 30, 70); context.fillText('3/4 + √9 = 15/4', 30, 145)
        context.fillStyle = '#e00'; context.fillRect(0, 0, 24, 24)
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
        return new File([blob], 'synthetic-question.png', { type: 'image/png', lastModified: 1700000000000 })
      }
      const decoded = async file => { const bitmap = await createImageBitmap(file); const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height; const context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0); const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data; const result = { width: bitmap.width, height: bitmap.height, pixels }; bitmap.close(); return result }
      let creates = 0, revokes = 0, notices = 0
      const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
      URL.createObjectURL = (...args) => { creates++; return create(...args) }
      URL.revokeObjectURL = (...args) => { revokes++; return revoke(...args) }
      try {
        const small = await canvasFile(800, 600)
        const unchanged = await preparePhotoUpload(small, () => notices++)
        const large = await canvasFile(2300, 1700, true)
        const prepared = await preparePhotoUpload(large, () => notices++)
        const replay = await preparePhotoUpload(large)
        const image = await decoded(prepared), original = await decoded(large)
        // The formula region should retain >95% of black/white contrast pixels.
        let preserved = 0, compared = 0
        for (let y = 30; y < 180; y++) for (let x = 30; x < 760; x++) {
          const index = (y * image.width + x) * 4, before = original.pixels[index], after = image.pixels[index]
          if (before < 25 || before > 230) { compared++; if ((before < 25 && after < 65) || (before > 230 && after > 190)) preserved++ }
        }
        const tall = await canvasFile(1000, 6000)
        const resized = await preparePhotoUpload(tall, () => notices++)
        const dimensions = await decoded(resized)
        const badFiles = [new File(['not an image'], 'fake.jpg', { type: 'image/jpeg' }), new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'broken.png', { type: 'image/png' }), new File([small], 'mismatch.jpg', { type: 'image/jpeg' })]
        let rejected = 0
        for (const file of badFiles) { try { await preparePhotoUpload(file) } catch { rejected++ } }
        const unoptimizable = new File([small, new Uint8Array(PHOTO_IMAGE_TARGET_BYTES)], 'retained.png', { type: 'image/png' })
        const encode = HTMLCanvasElement.prototype.toBlob
        let failedSafely = false
        HTMLCanvasElement.prototype.toBlob = function(callback) { callback(new Blob([new Uint8Array(PHOTO_IMAGE_TARGET_BYTES + 1)], { type: 'image/jpeg' })) }
        try { await preparePhotoUpload(unoptimizable) } catch (cause) { failedSafely = /原始选择已保留.*裁剪.*分图/.test(cause.message) }
        finally { HTMLCanvasElement.prototype.toBlob = encode }
        const recovered = await preparePhotoUpload(unoptimizable)
        // JPEG APP1 EXIF, orientation 6 (90° clockwise), forces the >8MiB path
        // with harmless trailing bytes so orientation can be tested independently.
        const source = document.createElement('canvas'); source.width = 120; source.height = 80
        const context = source.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, 120, 80); context.fillStyle = '#e00'; context.fillRect(0, 0, 30, 30)
        const jpeg = new Uint8Array(await (await new Promise(resolve => source.toBlob(resolve, 'image/jpeg', .95))).arrayBuffer())
        const exif = new Uint8Array([255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0])
        const rotated = new File([jpeg.slice(0,2), exif, jpeg.slice(2), new Uint8Array(PHOTO_IMAGE_TARGET_BYTES)], 'rotated.jpg', { type: 'image/jpeg' })
        const upright = await decoded(await preparePhotoUpload(rotated))
        const smallRotated = new File([jpeg.slice(0,2), exif, jpeg.slice(2)], 'small-rotated.jpg', { type: 'image/jpeg' })
        const smallUprightFile = await preparePhotoUpload(smallRotated), smallUpright = await decoded(smallUprightFile)
        const corner = (x, y) => [...upright.pixels.slice((y * upright.width + x) * 4, (y * upright.width + x) * 4 + 3)]
        return { smallSame: unchanged === small, largeBytes: large.size, preparedBytes: prepared.size, preparedType: prepared.type, replaySame: replay === prepared, dimensions: [image.width, image.height], contrast: preserved / compared, tallBytes: tall.size, resizedDimensions: [dimensions.width, dimensions.height], rejected, notices, urlsBalanced: creates === revokes, failedSafely, recovered: recovered.size <= PHOTO_IMAGE_TARGET_BYTES, retainedOriginal: unoptimizable.size > PHOTO_IMAGE_TARGET_BYTES, upright: [upright.width, upright.height], smallUpright: [smallUpright.width, smallUpright.height], smallOrientationEncoded: smallUprightFile !== smallRotated, topRight: corner(70,10), topLeft: corner(10,10) }
      } finally { URL.createObjectURL = create; URL.revokeObjectURL = revoke }
    })
    assert.equal(result.smallSame, true)
    assert.ok(result.largeBytes > 11 * 1024 * 1024)
    assert.ok(result.preparedBytes <= 8 * 1024 * 1024)
    assert.equal(result.preparedType, 'image/jpeg'); assert.equal(result.replaySame, true)
    assert.deepEqual(result.dimensions, [2300, 1700]); assert.ok(result.contrast > .95)
    assert.ok(result.tallBytes < 8 * 1024 * 1024); assert.deepEqual(result.resizedDimensions, [683, 4096])
    assert.equal(result.rejected, 3); assert.equal(result.notices, 2); assert.equal(result.urlsBalanced, true)
    assert.equal(result.failedSafely, true); assert.equal(result.recovered, true); assert.equal(result.retainedOriginal, true)
    assert.deepEqual(result.upright, [80, 120]); assert.ok(result.topRight[0] > 180 && result.topRight[1] < 70); assert.ok(result.topLeft.every(value => value > 200))
    assert.deepEqual(result.smallUpright, [80, 120]); assert.equal(result.smallOrientationEncoded, true)
  } finally { await browser?.close(); await server.close() }
})

test('真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试', { skip: !process.env.CHROME_EXECUTABLE_PATH && process.env.PHOTO_IMAGE_COMPONENT_ACCEPTANCE !== '1', timeout: 90000 }, async () => {
  const { createServer, optimizeDeps } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/xiangyang-image-page-')
  const source = `import { createApp, h } from 'vue';import { createRouter, createMemoryHistory, RouterView } from 'vue-router';import PhotoStudy from '/src/views/student/PhotoStudy.vue';const router=createRouter({history:createMemoryHistory(),routes:[{path:'/student/photo-study',component:PhotoStudy},{path:'/student/wrong-book',component:{render:()=>h('p','错题本')}}]});await router.push('/student/photo-study?mode=collect');createApp({render:()=>h(RouterView)}).use(router).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, optimizeDeps: { noDiscovery: true, entries: [], include: ['element-plus', 'vue'] }, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), { name: 'image-page-harness', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__image-page') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:image-page"></script>') }) }, resolveId(id) { if (id === 'virtual:image-page') return '\0virtual:image-page' }, load(id) { if (id === '\0virtual:image-page') return source } }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await optimizeDeps(server.config)
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(15000); await page.setViewport({ width: 1440, height: 900 })
    const pageErrors = []; page.on('pageerror', error => pageErrors.push(error.message))
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token', 'synthetic-image-page'); localStorage.setItem('xy-role', 'student'); window.__uploads = []
      const send = XMLHttpRequest.prototype.send
      XMLHttpRequest.prototype.send = function(body) { if (body instanceof FormData && body.get('file') instanceof File) window.__uploads.push({ file: body.get('file'), requestId: body.get('requestId') }); return send.call(this, body) }
    })
    let attempts = 0, storedImage
    const batch = { id: 'synthetic-image-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/student/wrong-question-notebooks') return void reply([])
      if (path.endsWith('/drafts')) return void reply({ items: [], nextOffset: null })
      if (path.endsWith('/draft')) return void reply(null)
      if (path.endsWith('/batches') && request.method() === 'POST') return void reply(batch)
      if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return void reply(batch) }
      if (path.endsWith('/batches/synthetic-image-batch/pages')) {
        attempts++
        if (attempts === 1) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成网络中断' }) })
        storedImage = Buffer.from(await page.evaluate(async () => [...new Uint8Array(await window.__uploads.at(-1).file.arrayBuffer())]))
        batch.pages = [{ id: 'synthetic-image-page', order: 1, width: 2300, height: 1700 }]; batch.revision++
        return void reply({ ...batch, uploadedPageId: 'synthetic-image-page' })
      }
      if (path.endsWith('/pages/synthetic-image-page/image')) return void request.respond({ status: 200, contentType: 'image/jpeg', body: storedImage })
      if (path.endsWith('/pages/synthetic-image-page/locate') || path.endsWith('/batches/synthetic-image-batch')) return void reply(batch)
      return void reply([])
    })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__image-page`)
    try { await page.waitForSelector('.desktop-upload button:not(:disabled)') }
    catch (cause) { throw new Error(`${cause.message}; ${JSON.stringify(pageErrors)}; ${await page.$eval('body', body => body.textContent.slice(0, 1200))}`) }
    const originalBytes = await page.evaluate(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 2300; canvas.height = 1700
      const context = canvas.getContext('2d'), pixels = context.createImageData(2300, 1700); let seed = 17
      for (let index = 0; index < pixels.data.length; index += 4) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; pixels.data[index] = seed & 255; pixels.data[index + 1] = (seed >>> 8) & 255; pixels.data[index + 2] = (seed >>> 16) & 255; pixels.data[index + 3] = 255 }
      context.putImageData(pixels, 0, 0)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png')), transfer = new DataTransfer()
      transfer.items.add(new File([blob], 'large-synthetic.png', { type: 'image/png' }))
      const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })); return blob.size
    })
    assert.ok(originalBytes > 11 * 1024 * 1024)
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '重试未完成图片' && !button.disabled))
    const first = await page.evaluate(() => ({ size: window.__uploads[0].file.size, type: window.__uploads[0].file.type, requestId: window.__uploads[0].requestId }))
    assert.ok(first.size <= 8 * 1024 * 1024); assert.equal(first.type, 'image/jpeg')
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '重试未完成图片').click())
    await page.waitForFunction(() => document.querySelector('.capture-pages img')?.naturalWidth === 2300)
    const uploaded = await page.evaluate(async () => Promise.all(window.__uploads.map(async item => ({ requestId: item.requestId, digest: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await item.file.arrayBuffer()))].join(',') }))))
    assert.equal(attempts, 2); assert.equal(uploaded.length, 2); assert.deepEqual(uploaded[0], uploaded[1])
    assert.equal(await page.$eval('.capture-pages img', image => image.naturalHeight), 1700)
    assert.deepEqual(pageErrors, [])
  } finally { await browser?.close(); await server.close() }
})

test('拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { createServer, optimizeDeps } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/xiangyang-photo-attachment-')
  const source = `import {createApp} from 'vue';import {createRouter,createMemoryHistory} from 'vue-router';import Coach from '/src/views/student/PhotoSessionCoach.vue';const router=createRouter({history:createMemoryHistory(),routes:[{path:'/coach',component:Coach}]});await router.push('/coach');createApp(Coach,{sessionId:'attachment-session'}).use(router).mount('#app');`
  const server = await createServer({ root, cacheDir, configFile: false, envFile: false, optimizeDeps: { noDiscovery: true, entries: [], include: ['element-plus', 'vue'] }, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'photo-attachment-host', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__photo-attachment') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:photo-attachment"></script>') }) }, resolveId(id) { if (id === 'virtual:photo-attachment') return '\0virtual:photo-attachment' }, load(id) { if (id === '\0virtual:photo-attachment') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await optimizeDeps(server.config)
    await server.listen(); browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    for (const scenario of ['storage-failure', 'changed-identity', 'missing-blob', 'upload-503', 'replacement-storage-failure']) {
      const page = await browser.newPage(); page.setDefaultTimeout(8000)
      const uploads = [], actions = [], pageErrors = []; let failUpload = true
      let caption = '这是图片中的解题过程，不能只发送说明。'
      let snapshot = { sessionId: 'attachment-session', wrongQuestionId: null, version: 1, phase: 'practice', messages: [], question: { title: '合成附件恢复题', hasSourceImage: false }, learningMap: { content: '已保存学习地图' }, dialoguePractice: { status: 'active', rounds: [] } }
      page.on('pageerror', error => pageErrors.push(error.message))
      await page.evaluateOnNewDocument(() => {
        if (!localStorage.getItem('xy-token')) localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 41, activeRole: 'student' })) + '.synthetic')
        window.__uploads = []
        if (sessionStorage.getItem('fixture-block-image-read')) IDBObjectStore.prototype.get = function() { throw new DOMException('synthetic blocked read', 'InvalidStateError') }
        const send = XMLHttpRequest.prototype.send
        XMLHttpRequest.prototype.send = function(body) { if (body instanceof FormData && body.get('file') instanceof File) window.__uploads.push({ file: body.get('file'), requestId: body.get('requestId'), message: body.get('message') }); return send.call(this, body) }
      })
      await page.setRequestInterception(true); page.on('request', async request => {
        const path = new URL(request.url()).pathname; if (!path.startsWith('/api/')) return void request.continue()
        const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
        if (path.endsWith('/image')) {
          uploads.push(await page.evaluate(async () => { const item = window.__uploads.at(-1); return { requestId: item.requestId, message: item.message, name: item.file.name, type: item.file.type, size: item.file.size, lastModified: item.file.lastModified, hash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await item.file.arrayBuffer()))].join(',') } }))
          if (failUpload) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成图片上传失败' }) })
          snapshot = { ...snapshot, version: snapshot.version + 1, messages: [{ role: 'user', content: caption, requestId: uploads.at(-1).requestId, imageId: 712 }] }
          return void reply(snapshot)
        }
        if (path.endsWith('/action')) { const body = JSON.parse(request.postData()); actions.push(body); snapshot = { ...snapshot, version: snapshot.version + 1, messages: [{ role: 'user', content: body.message, requestId: body.requestId }] } }
        return void reply(path.endsWith('/coaching') || path.endsWith('/action') ? snapshot : { enabled: false })
      })
      const choose = (replacement = false) => page.evaluate(async replacement => {
        const canvas = document.createElement('canvas'); canvas.width = 120; canvas.height = 80; const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, 120, 80); context.fillStyle = '#111'; context.fillText('1/2 + 3/4 = ?', 5, 30)
        const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png')), padding = new Uint8Array(8 * 1024 * 1024 - png.size); if (replacement) padding[padding.length - 1] = 9
        const transfer = new DataTransfer(); transfer.items.add(new File([png, padding], replacement ? 'replacement-boundary.png' : 'prepared-boundary.png', { type: 'image/png', lastModified: 1234 })); const input = document.querySelector('.photo-session-coach input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
      }, replacement)
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__photo-attachment`); await page.waitForSelector('.photo-session-coach input[type=file]')
      await choose(); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalWidth === 120 && !document.querySelector('.input-row button[type=submit]').disabled)
      await page.type('[aria-label="给教练的消息"]', caption)
      if (scenario === 'storage-failure') await page.evaluate(() => { IDBObjectStore.prototype.put = function() { throw new DOMException('synthetic image disk full', 'QuotaExceededError') } })
      await page.click('.input-row button[type=submit]'); await page.waitForSelector('.learning-panel > .error')
      assert.equal(uploads.length, scenario === 'storage-failure' ? 0 : 1); assert.deepEqual(actions, [])
      if (scenario === 'changed-identity') await page.evaluate(() => localStorage.setItem('xy-token', 'header.' + btoa(JSON.stringify({ sub: 42, activeRole: 'student' })) + '.synthetic'))
      if (scenario === 'missing-blob') await page.evaluate(async () => { const db = await new Promise(resolve => { const request = indexedDB.open('xiangyang-question-intents', 1); request.onsuccess = () => resolve(request.result) }); await new Promise(resolve => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').clear(); tx.oncomplete = resolve }); db.close() })
      if (scenario === 'replacement-storage-failure') {
        await page.evaluate(() => sessionStorage.setItem('fixture-block-image-read', '1')); await page.reload(); await page.waitForSelector('[data-testid="discard-unrestorable-image"]')
        await choose(true); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalWidth === 120)
        caption = '新的图片与新的说明不能恢复成旧图。'; await page.$eval('[aria-label="给教练的消息"]', node => { node.value = ''; node.dispatchEvent(new Event('input', { bubbles: true })) }); await page.type('[aria-label="给教练的消息"]', caption)
        await page.evaluate(() => { sessionStorage.removeItem('fixture-block-image-read'); IDBObjectStore.prototype.put = function() { throw new DOMException('synthetic replacement disk full', 'QuotaExceededError') } })
        await page.click('.input-row button[type=submit]'); await page.waitForSelector('[data-testid="discard-unrestorable-image"]'); assert.equal(uploads.length, 1)
      }
      for (let reload = 0; reload < 2; reload++) {
        await page.reload(); await page.waitForSelector('.photo-session-coach input[type=file]')
        assert.equal(await page.$eval('[aria-label="给教练的消息"]', node => node.value), caption)
        if (scenario === 'upload-503') { await page.waitForSelector('.coaching-image-draft img'); continue }
        assert.equal(await page.$eval('.input-row button[type=submit]', node => node.disabled), true, `${scenario}: 第${reload + 1}次刷新不能把图片说明当纯文字发送`)
        await page.waitForSelector('[data-testid="discard-unrestorable-image"]'); await page.focus('[aria-label="给教练的消息"]'); await page.keyboard.press('Enter'); assert.deepEqual(actions, [])
      }
      failUpload = false
      if (scenario === 'storage-failure') { await page.click('[data-testid="discard-unrestorable-image"]'); await page.click('.input-row button[type=submit]'); await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('不能只发送说明')); assert.equal(actions.length, 1); assert.equal(actions[0].message, caption); assert.equal(uploads.length, 0) }
      else if (scenario === 'upload-503') { await page.$$eval('.learning-panel > .error button', buttons => buttons.find(button => button.textContent === '重试原请求').click()); await page.waitForFunction(() => !document.querySelector('.coaching-image-draft')); assert.equal(uploads.length, 2); assert.deepEqual(uploads[1], uploads[0]); assert.deepEqual(actions, []) }
      else { await choose(scenario === 'replacement-storage-failure'); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalWidth === 120 && !document.querySelector('.input-row button[type=submit]').disabled); await page.click('.input-row button[type=submit]'); await page.waitForFunction(() => !document.querySelector('.coaching-image-draft')); assert.equal(uploads.length, 2); assert.notEqual(uploads[1].requestId, uploads[0].requestId); assert.equal(uploads[1].message, caption); if (scenario === 'replacement-storage-failure') { assert.notEqual(uploads[1].hash, uploads[0].hash); assert.equal(uploads[1].name, 'replacement-boundary.png') }; assert.deepEqual(actions, []) }
      assert.equal(await page.evaluate(() => sessionStorage.getItem('photo-coach-draft:attachment-session:pending')), null)
      assert.deepEqual(pageErrors, []); await page.close()
    }
  } finally { await browser?.close(); await server.close() }
})

test('拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL', { skip: !process.env.CHROME_EXECUTABLE_PATH && process.env.PHOTO_IMAGE_COMPONENT_ACCEPTANCE !== '1', timeout: 60000 }, async () => {
  const { createServer, optimizeDeps } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/xiangyang-coach-image-')
  const source = `import {createApp,h} from 'vue';import {createRouter,createMemoryHistory,RouterView} from 'vue-router';import Coach from '/src/views/student/PhotoSessionCoach.vue';const router=createRouter({history:createMemoryHistory(),routes:[{path:'/coach',component:Coach,props:{sessionId:'preview-session'}},{path:'/student/wrong-book',component:{render:()=>h('p','错题本')}}]});await router.push('/coach');window.fixtureRouter=router;createApp({render:()=>h(RouterView)}).use(router).mount('#app');`
  // Bundle Vue with Element Plus so their rendered slots share one runtime;
  // discovery is disabled in this isolated component host.
  const server = await createServer({ root, cacheDir, configFile: false, envFile: false, optimizeDeps: { noDiscovery: true, entries: [], include: ['element-plus', 'vue'] }, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), {
    name: 'coaching-image-preview', configureServer(server) { server.middlewares.use((req, res, next) => { if (req.url?.split('?')[0] !== '/__coach-image') return next(); res.setHeader('Content-Type', 'text/html'); res.end('<div id="app"></div><script type="module" src="/@id/virtual:coach-image"></script>') }) }, resolveId(id) { if (id === 'virtual:coach-image') return '\0virtual:coach-image' }, load(id) { if (id === '\0virtual:coach-image') return source },
  }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    // A cold optimizer can otherwise reload the page after the first selected
    // image. Prepare this host before the browser begins its user interaction.
    await optimizeDeps(server.config)
    await server.listen(); browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(12000)
    const diagnostics = { pageErrors: [], consoleErrors: [], failedRequests: [], apiRequests: [] }
    page.on('pageerror', error => diagnostics.pageErrors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') diagnostics.consoleErrors.push(message.text()) })
    page.on('requestfailed', request => diagnostics.failedRequests.push({ path: new URL(request.url()).pathname, error: request.failure()?.errorText }))
    await page.evaluateOnNewDocument(() => {
      window.__uploads = []; window.__previewFiles = {}; window.__revoked = []
      const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL), send = XMLHttpRequest.prototype.send
      URL.createObjectURL = file => { const url = create(file); window.__previewFiles[url] = file; return url }
      URL.revokeObjectURL = url => { window.__revoked.push(url); return revoke(url) }
      XMLHttpRequest.prototype.send = function(body) { if (body instanceof FormData && body.get('file') instanceof File) window.__uploads.push({ file: body.get('file'), requestId: body.get('requestId') }); return send.call(this, body) }
    })
    let attempts = 0
    const snapshot = { sessionId: 'preview-session', wrongQuestionId: null, version: 1, phase: 'guide', messages: [], question: { title: '示例题', hasSourceImage: false }, learningMap: { content: '示例讲解' } }
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname; if (!path.startsWith('/api/')) return void request.continue()
      diagnostics.apiRequests.push({ method: request.method(), path })
      if (path.endsWith('/image') && ++attempts === 1) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成图片上传失败' }) })
      return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: path.endsWith('/coaching') || path.endsWith('/image') ? snapshot : { enabled: false } }) })
    })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__coach-image`)
    try { await page.waitForSelector('.photo-session-coach input[type=file]') }
    catch (cause) { throw new Error(`${cause.message}; diagnostics=${JSON.stringify(diagnostics)}; body=${await page.$eval('body', body => body.textContent.slice(0, 1200))}`) }
    const choose = rotated => page.evaluate(async rotated => {
      const canvas = document.createElement('canvas'); canvas.width = rotated ? 120 : 320; canvas.height = rotated ? 80 : 180
      const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.fillStyle = '#e00'; context.fillRect(0, 0, 30, 30)
      const jpeg = new Uint8Array(await (await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .95))).arrayBuffer())
      const exif = new Uint8Array([255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0])
      const file = new File(rotated ? [jpeg.slice(0,2), exif, jpeg.slice(2), new Uint8Array(9 * 1024 * 1024)] : [jpeg], rotated ? 'rotated.jpg' : 'replacement.jpg', { type: 'image/jpeg' })
      const transfer = new DataTransfer(); transfer.items.add(file); const input = document.querySelector('input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
    }, rotated)
    await choose(true); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalHeight === 120)
    const firstUrl = await page.$eval('.coaching-image-draft img', image => image.src)
    assert.equal(await page.$eval('.coaching-image-draft img', image => image.naturalWidth), 80)
    await choose(false); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalWidth === 320)
    assert.equal(await page.evaluate(url => window.__revoked.includes(url), firstUrl), true)
    await choose(true); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalWidth === 80)
    const preview = await page.$eval('.coaching-image-draft img', image => image.src)
    await page.click('.input-row button[type=submit]'); await page.waitForSelector('.learning-panel > .error')
    assert.equal(await page.$eval('.coaching-image-draft img', image => image.src), preview)
    assert.equal(await page.evaluate(url => window.__uploads[0].file === window.__previewFiles[url], preview), true, '预览就是本次实际上传的最终File')
    await page.$$eval('.learning-panel > .error button', buttons => buttons.find(button => button.textContent === '重试原请求').click())
    await page.waitForFunction(() => !document.querySelector('.coaching-image-draft'))
    const uploaded = await page.evaluate(async () => Promise.all(window.__uploads.map(async item => ({ requestId: item.requestId, digest: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await item.file.arrayBuffer()))].join(',') }))))
    assert.equal(uploaded.length, 2); assert.deepEqual(uploaded[0], uploaded[1]); assert.equal(await page.evaluate(url => window.__revoked.includes(url), preview), true)
    await choose(false); await page.waitForFunction(() => document.querySelector('.coaching-image-draft img')?.naturalWidth === 320)
    const unmounted = await page.$eval('.coaching-image-draft img', image => image.src)
    await page.evaluate(() => window.fixtureRouter.push('/student/wrong-book')); await page.waitForFunction(() => !document.querySelector('.photo-session-coach'))
    assert.equal(await page.evaluate(url => window.__revoked.includes(url), unmounted), true)
  } finally { await browser?.close(); await server.close() }
})
