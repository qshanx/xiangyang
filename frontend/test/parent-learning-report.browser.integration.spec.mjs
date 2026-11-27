import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { decodeReportVersion, decodeReportList, reportReadLabel } from '../src/modules/learning-report.ts'
const id = 'b6359d28-65ab-40f7-9b03-f536c5e30c59'
const publishedAt = '2026-09-29T02:00:00.000Z'
const makeVersion = version => ({ reportId: id, version, publishedAt, sourceMessageIds: [1, 2], contentHash: 'a'.repeat(64), content: { schemaVersion: 1, title: `英语数学学习报告（版本 ${version}）`, learnerName: '示例学生', scope: { sessionId: 1, cutoffSequence: 30, subjects: ['英语', '数学'], from: null, to: null }, limitations: ['以下为浏览器专项合成数据'], sections: ['学习目标', '数学讲解', '巩固计划', '参考答案'].map((title, i) => ({ id: `section-${i}`, title, kind: ['goals', 'explanation', 'plan', 'answers'][i], subject: i === 1 ? '数学' : null, items: [{ id: `item-${i}`, title: `${title}内容`, basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '完整正文阅读。'.repeat(35) }, { kind: 'math', latex: '\\frac{1}{2}+\\frac{1}{2}=1' }] }, { kind: 'table', headers: ['学习内容', '题目与说明', '巩固安排', '自测标准'], rows: [[[{ kind: 'text', text: '分式' }], [{ kind: 'text', text: '正确通分后再计算' }], [{ kind: 'text', text: '每天一道' }], [{ kind: 'text', text: '独立说明理由' }]]] }] }] })) } })
test('strict decoding and unread/update semantics', () => {
  assert.deepEqual(decodeReportVersion(makeVersion(2)), makeVersion(2))
  assert.throws(() => decodeReportVersion({ ...makeVersion(1), content: { sections: '<script>1</script>' } }))
  const summary = { reportId: id, title: '报告', latestVersion: 2, readVersion: 0, publishedAt }
  assert.equal(reportReadLabel(summary), '未读'); assert.equal(reportReadLabel({ ...summary, readVersion: 1 }), '已更新'); assert.equal(reportReadLabel({ ...summary, readVersion: 2 }), '已读')
  assert.throws(() => decodeReportList({ items: [{ ...summary, readVersion: 3 }], nextCursor: null }))
})

test('real parent pages with isolated synthetic API: navigation, versions, auth Blob, failures and responsive layout', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 120000 }, async () => {
  const { createServer } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const root = resolve(fileURLToPath(new URL('..', import.meta.url))), evidence = process.env.REPORT_BROWSER_EVIDENCE_DIR || '/tmp/parent-learning-report-browser'
  await mkdir(evidence, { recursive: true })
  // Single frontend debug server; there is no API proxy and no staging/database connection.
  const server = await createServer({ configFile: false, root, plugins: [vue()], resolve: { alias: { '@': resolve(root, 'src') } }, server: { host: '127.0.0.1', port: 0, fs: { allow: [root, realpathSync(resolve(root, 'node_modules'))] } }, cacheDir: '/tmp/parent-report-vite-cache' })
  let browser
  try {
    await server.listen(); const base = `http://127.0.0.1:${server.httpServer.address().port}`
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(), errors = [], calls = []; let latest = 2, readVersion = 0, failList = false, revoked = false
    const cdp = await page.createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: evidence })
    page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(20000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-parent-report'))
    await page.setRequestInterception(true)
    page.on('request', req => {
      const url = new URL(req.url()), path = url.pathname
      if (!path.startsWith('/api/')) return void req.continue()
      calls.push({ path, method: req.method(), token: req.headers().authorization, body: req.postData() })
      const send = (data, status = 200) => req.respond({ status, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-store' }, body: JSON.stringify({ code: status, data }) })
      if (path === '/api/auth/me') return void send({ id: 8, name: '示例家长', activeRole: 'parent', availableRoles: ['parent'] })
      if (path.endsWith('/task-summary-children')) return void send([{ id: 7, name: '示例学生', accessMode: 'shared_self' }])
      if (path.endsWith('/vocabulary-summary')) return void send({ today: { newWordCount: 0, reviewWordCount: 0, completedWordCount: 0, dueReviewCount: 0, effectiveAnswerCount: 0 }, recentDays: [] })
      if (path.endsWith('/progress-report')) return void send({ period: { from: url.searchParams.get('from'), to: url.searchParams.get('to'), asOf: publishedAt, timezone: 'Asia/Shanghai' }, generatedAt: publishedAt, coverage: 'complete', summary: { uploaded: 3, processed: 2, completed: 1, unfinished: 1 }, items: [], backlog: [], unclassified: [], legacyItems: [] })
      if (path.includes('/learning-reports')) {
        if (revoked) return void send({}, 403)
        if (path.endsWith('/learning-reports')) return void send({ items: [{ reportId: id, title: '英语数学学习报告', latestVersion: latest, readVersion, publishedAt }], nextCursor: null }, failList ? 503 : 200)
        if (path.endsWith('/versions')) return void send(Array.from({ length: latest }, (_, i) => ({ version: latest - i, publishedAt })))
        if (path.endsWith('/read')) { readVersion = Math.max(readVersion, JSON.parse(req.postData()).version); return void send({ ok: true }) }
        if (path.endsWith('/file')) return void req.respond({ status: 200, contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', body: Buffer.from('PK-synthetic-download') })
        if (path.includes('/images/')) return void req.respond({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7f8AAAAASUVORK5CYII=', 'base64') })
        const version = makeVersion(Number(path.match(/versions\/(\d+)/)?.[1] || latest))
        version.content.sections[0].items[0].blocks.push({ kind: 'image', assetId: id, alt: '授权题图' })
        return void send(version)
      }
      return void send(null)
    })
    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(`${base}/parent/dashboard?from=2026-09-01&to=2026-09-29`)
    await page.waitForSelector('.report-links button')
    try { await page.waitForSelector('.overview') } catch (e) { console.log('overview failure', await page.evaluate(() => document.body.innerText), calls); throw e }
    await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 120 })
    await page.click('.report-links button')
    await page.waitForSelector('.learning-report-content')
    await page.waitForFunction(() => document.querySelector('.learning-report-content img')?.naturalWidth > 0)
    assert.match(await page.$eval('.learning-report-content img', el => el.src), /^blob:/)
    await page.waitForFunction(() => document.querySelector('.version-picker option'))
    assert.equal(readVersion, 2)
    const geometry = []
    for (const width of [1024, 1440]) {
      await page.setViewport({ width, height: 850 })
      const measurement = await page.evaluate(() => ({ width: innerWidth, pageWidth: document.documentElement.scrollWidth, readerWidth: document.querySelector('.report-reader').scrollWidth, available: document.querySelector('.report-reader').clientWidth, tableOverflow: document.querySelector('.table-scroll').scrollWidth > document.querySelector('.table-scroll').clientWidth }))
      assert.ok(measurement.pageWidth <= width); assert.ok(measurement.readerWidth <= measurement.available + 1, JSON.stringify(measurement))
      geometry.push(measurement); await page.screenshot({ path: resolve(evidence, `reader-${width}.png`) })
    }
    await page.waitForSelector('.chapter-picker > summary', { visible: true, timeout: 3000 })
    assert.equal(await page.$eval('.chapter-picker', picker => picker.open), false)
    await page.focus('.chapter-picker > summary')
    await page.keyboard.press('Enter')
    await page.focus('nav[aria-label="报告章节"] a:last-child')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => {
      const section = document.querySelector('#report-section-3')
      const heading = section?.querySelector('h2')?.getBoundingClientRect()
      const reader = document.querySelector('.content-body')?.getBoundingClientRect()
      return !document.querySelector('.chapter-picker').open && document.activeElement === section
        && heading && reader && heading.top >= reader.top && heading.bottom <= reader.bottom
    })
    await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 0 })
    await page.click('.version-picker summary'); await page.select('.version-picker select', '1')
    await page.waitForFunction(() => document.querySelector('.version-caption')?.textContent.includes('版本 1'))
    assert.equal(readVersion, 2)
    await page.click('.download'); await page.waitForFunction(() => !document.querySelector('.download').disabled)
    assert.ok(calls.some(c => c.path.endsWith('/versions/1/file') && c.token === 'Bearer synthetic-parent-report'))
    latest = 3; await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.waitForFunction(() => document.querySelector('.update-notice')?.textContent.includes('版本 3'))
    assert.match(await page.$eval('h1', el => el.textContent), /版本 1/)
    await page.click('.update-notice button'); await page.waitForFunction(() => document.querySelector('h1')?.textContent.includes('版本 3'))
    await page.click('.reader-actions button:first-child'); await page.waitForSelector('.report-links button')
    assert.ok(page.url().includes('from=2026-09-01')); assert.ok(page.url().includes('to=2026-09-29'))
    const expectedScroll = Number(new URL(page.url()).searchParams.get('scroll'))
    if (expectedScroll > 0) await page.waitForFunction(top => Math.abs(document.querySelector('.content-body').scrollTop - top) < 2, {}, expectedScroll)
    failList = true; await page.click('.refresh'); await page.waitForSelector('.ai-reports [role="alert"]'); assert.ok(await page.$('.overview'))
    failList = false; await page.click('.ai-reports [role="alert"] button'); await page.waitForSelector('.report-links button')
    await page.click('.report-links button'); await page.waitForSelector('.learning-report-content')
    await page.goBack(); await page.waitForSelector('.report-links button')
    assert.ok(page.url().includes('from=2026-09-01')); assert.ok(page.url().includes('to=2026-09-29'))
    await page.click('.report-links button'); await page.waitForSelector('.learning-report-content')
    revoked = true; await page.click('.download'); await page.waitForFunction(() => !document.querySelector('.learning-report-content'))
    assert.ok(!calls.some(c => /chat-sessions|messages/.test(c.path))); assert.deepEqual(errors, [])
    await writeFile(resolve(evidence, 'browser.json'), JSON.stringify({ geometry, errors, calls, boundary: 'Real parent Vue pages and router, isolated synthetic API. Download body is a fixture, not DOCX validation or production acceptance.' }, null, 2))
  } finally {
    // Close the intercepted pages first so no paused browser request holds Vite shutdown open.
    if (browser) { for (const page of await browser.pages()) await page.close(); await browser.close() }
    server.httpServer?.closeAllConnections(); await server.close()
  }
})
