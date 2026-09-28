import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
test('手机两列题图卡片显示知识点，点题看详情，桌面仍是两列浏览', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-tags-fixture'))
    const source = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64')
    let tags = { labels: ['三角形全等的判定', '垂线'], status: 'matched', revision: 1 }, recognitionFailed = false
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (path.endsWith('/source-image')) return void request.respond({ status: 200, contentType: 'image/png', body: source })
      if (path.includes('/knowledge-tags')) {
        if (path.endsWith('/recognize')) {
          if (!recognitionFailed) { recognitionFailed = true; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '知识点识别暂未完成，原标签已保留' }) }) }
          tags = { labels: ['因式分解'], status: 'matched', revision: tags.revision + 1 }
        } else if (request.method() === 'PATCH') tags = { labels: JSON.parse(request.postData()).labels, status: 'pending', revision: tags.revision + 1 }
        return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: tags }) })
      }
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 1, name: '数学', count: 3 }]
        : path === '/api/student/wrong-questions' ? [
          { id: 1, questionId: 1, notebookId: 1, hasSourceImage: true, title: '上传的原题（请查看图片）', knowledgePoints: ['三角形全等的判定', '垂线'], knowledgePointStatus: 'matched', wrongCount: 1 },
          { id: 2, questionId: 2, notebookId: 1, hasSourceImage: false, title: '分解因式：x²-6x+9', knowledgePoints: ['完全平方公式'], knowledgePointStatus: 'pending', wrongCount: 1 },
          { id: 3, questionId: 3, notebookId: 1, hasSourceImage: false, title: '计算 2+3', knowledgePoints: [], wrongCount: 1 },
        ].map(question => ({ ...question, resolved: false })) : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const width of [390, 320, 1440]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(base + '/student/wrong-book?book=list&status=pending')
      await page.waitForSelector('.question-row', { visible: true })
      await page.waitForSelector('.question-thumbnail img', { visible: true })
      const rects = await page.$$eval('.question-row', rows => rows.slice(0, 2).map(row => { const r = row.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right } }))
      assert.equal(rects[0].top, rects[1].top, '两张卡片并排')
      assert.ok(rects[0].right <= rects[1].left, '卡片不重叠')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      if (width < 769) {
        assert.doesNotMatch(await page.$eval('.question-row', el => el.innerText), /上传的原题/)
        assert.match(await page.$eval('.question-row', el => el.innerText), /三角形全等的判定/)
        assert.match(await page.$eval('.question-row:nth-child(2)', el => el.innerText), /待确认/)
      }
    }
    await page.setViewport({ width: 390, height: 844 })
    await page.click('.question-row')
    await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    assert.ok(await page.$('[data-testid=learn-question]'), '详情仍保留原来的学习入口')
    await page.waitForSelector('[data-testid=edit-knowledge-tags]', { visible: true })
    await page.click('[data-testid=edit-knowledge-tags]')
    await page.$eval('[aria-label="编辑知识点标签"]', element => { element.value = ''; element.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.type('[aria-label="编辑知识点标签"]', '完全平方公式')
    await page.click('[data-testid=save-knowledge-tags]')
    await page.waitForFunction(() => document.querySelector('.knowledge-tag-editor')?.innerText.includes('待确认'))
    assert.deepEqual(tags.labels, ['完全平方公式'])
    await page.click('[data-testid=recognize-knowledge-tags]')
    await page.waitForSelector('.knowledge-tag-editor [role=alert]')
    assert.deepEqual(tags.labels, ['完全平方公式'], '失败没有清空原标签')
    await page.click('[data-testid=recognize-knowledge-tags]')
    await page.waitForFunction(() => document.querySelector('.knowledge-tag-editor')?.innerText.includes('因式分解'))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  } finally { await browser.close() }
})
