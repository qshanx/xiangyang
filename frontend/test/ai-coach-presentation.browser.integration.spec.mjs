import test from 'node:test'
import assert from 'node:assert/strict'

// Fixture content only: all API traffic is intercepted, including mutations.
const explanation = String.raw`## 先找规律，再动笔

这道题可以用**完全平方公式**。先观察两端：$x^2$ 是 $x$ 的平方，$9$ 是 $3$ 的平方。

### 1. 看中间这一项

$$x^2-6x+9=x^2-2\times x\times3+3^2$$

中间的 $-6x$，恰好是这两个数乘积的 **−2 倍**。

> 小提示：先检查中间项的符号，再决定括号里用加号还是减号。

### 2. 对照公式

| 观察位置 | 这道题 | 对应关系 |
| --- | --- | --- |
| 第一项 | $x^2$ | 第一个数的平方 |
| 中间项 | $-6x$ | 两数乘积的 −2 倍 |
| 最后一项 | $9$ | 第二个数的平方 |

因此，$x^2-6x+9=(x-3)^2$。

### 3. 换你试一试

1. 如果中间项变成 $+6x$，括号里应该怎么变？
2. 先说出你的想法，我们再一起检查。

---

你也可以用代码检验一个具体数值：

~~~python
x = 5
print(x * x - 6 * x + 9 == (x - 3) ** 2)
~~~
`

test('teaching output has readable rich blocks and responsive workspace', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1920, 1440, 390, 320]) {
      const page = await browser.newPage()
      await page.setViewport({ width, height: 1000 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-presentation-test'))
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        let data = []
        if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (path === '/api/student/account') data = { name: '预览学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级' } }
        if (path.endsWith('/learning-projects')) data = [{ id: 2, name: '七年级数学', kbIds: [], requirements: '', version: 1 }, { id: 3, name: '英语阅读', kbIds: [], requirements: '', version: 1 }]
        if (path.endsWith('/available-ai-models')) data = [{ id: 1, label: 'DeepSeek' }]
        if (path.endsWith('/chat-sessions')) data = ['完全平方公式怎么用', '分式的基本性质', '这篇文章的中心思想', '英语阅读中的长难句'].map((title, index) => ({ id: index + 1, title, learningProjectId: index < 2 ? 2 : null, selectedKbIds: '[]', updatedAt: '2026-09-11T00:00:00Z' }))
        if (path.endsWith('/messages')) data = [{ role: 'user', content: '老师，x² − 6x + 9 怎么分解因式？' }, { role: 'assistant', content: explanation }]
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher?session=1`)
      await page.waitForSelector('.msg-text .katex-display')
      assert.equal(await page.$$eval('.msg-text h2', es => es.length), 1)
      assert.ok(await page.$('.msg-text table'))
      assert.ok(await page.$('.msg-text blockquote'))
      assert.ok(await page.$('.msg-text pre code'))
      assert.equal(await page.$eval('.project-row.active', el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'project context does not compete with selected conversation')
      assert.equal(await page.$eval('.project-children', el => getComputedStyle(el).borderLeftWidth), '0px', 'project grouping uses indentation without tree lines')
      assert.deepEqual(await page.$$eval('.project-session-count', es => es.map(el => el.textContent.trim())), ['2 个对话', '0 个对话'], 'folder headings explain actual conversation counts')
      assert.equal(await page.$eval('.katex-display', el => getComputedStyle(el).borderTopWidth), '0px', 'formulas do not add nested frames')
      assert.ok(await page.$('button[aria-label="编辑问题"] svg'), 'edit action uses an accessible SVG control')
      await page.focus('button[aria-label="编辑问题"]')
      assert.equal(await page.$eval('.msg-row-actions', el => getComputedStyle(el).opacity), '1', 'keyboard focus reveals edit action')
      if (width < 769) assert.ok(await page.$eval('.msg-action-btn', el => el.getBoundingClientRect().height >= 44), 'phone edit target is touch sized')
      await page.$eval('.msg-action-btn', el => el.blur())
      if (width < 769) assert.equal(await page.$eval('.msg-row-actions', el => getComputedStyle(el).opacity), '1', 'phone edit action remains visible without hover or focus')
      if (width >= 769) assert.ok(await page.evaluate(() => Math.abs(document.querySelector('.project-section .project-list-heading').getBoundingClientRect().left + 6 - document.querySelector('.ordinary-scope-button').getBoundingClientRect().left) < 2), 'ordinary and project section labels align as peers')
      assert.equal(await page.$eval('.ordinary-history', el => getComputedStyle(el).borderTopWidth), '1px', 'ordinary history has its own section boundary')
      assert.ok(await page.$('.project-session-row.active .project-conversation[aria-current="page"]'), 'current conversation carries the row selection')
      assert.ok(await page.$$eval('[aria-label="学生导航"] .nav-icon', icons => icons.length > 0 && icons.every(icon => icon.querySelector('svg'))), 'coach navigation uses one SVG icon family')
      assert.ok(await page.$eval('.message-row.assistant .msg-bubble', bubble => {
        const style = getComputedStyle(bubble)
        const available = bubble.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
        return Math.abs(bubble.querySelector('.msg-text').getBoundingClientRect().width - available) < 2 && bubble.getBoundingClientRect().width <= 901
      }), 'reading content fills its bounded answer card without a stale narrow column')
      assert.equal(await page.$eval('.msg-text h2', el => getComputedStyle(el).borderBottomWidth), '0px')
      assert.ok(await page.$eval('.message-row.assistant .msg-bubble', el => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)'))
      assert.ok(await page.$eval('.ai-teacher-page', el => el.scrollWidth <= el.clientWidth), 'no horizontal workspace overflow')
      assert.ok(await page.$eval('.composer-shell', el => el.scrollWidth <= el.clientWidth), 'toolbar fits narrow phones')
      assert.ok(await page.evaluate(() => Math.abs(document.querySelector('.message-row').getBoundingClientRect().width - document.querySelector('.composer-shell').getBoundingClientRect().width) < 2), 'reply and composer share the same wider column')
      if (width === 1440) assert.ok(await page.evaluate(() => document.querySelector('.composer-shell').getBoundingClientRect().width / document.querySelector('.chat-main').getBoundingClientRect().width > .94), 'desktop composer does not leave excessive side gutters')
      assert.ok(await page.evaluate(() => Math.abs(document.querySelector('.conversation-help').getBoundingClientRect().left - document.querySelector('.composer-shell').getBoundingClientRect().left) < 1), 'shortcuts and composer share one left edge')
      assert.equal(await page.$eval('.composer-toolbar', el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'toolbar does not paint over the bottom rounded corners')
      if (width < 769) assert.ok(await page.$eval('.send-btn', el => el.getBoundingClientRect().width >= 44 && el.getBoundingClientRect().height >= 44))
      await page.$eval('.messages-area', el => el.scrollTo({ top: 0, behavior: 'instant' }))
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-rich-${width}.png` })
      await page.$eval('.messages-area', el => el.scrollTo({ top: el.scrollHeight, behavior: 'instant' }))
      assert.ok(await page.$eval('.messages-area', el => el.scrollTop > 0), 'long reply can scroll to its end')
      assert.ok(await page.$eval('.message-row.assistant .msg-bubble', el => el.scrollWidth <= el.clientWidth), 'rich content stays inside the response')
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-rich-bottom-${width}.png` })
      await page.$eval('.messages-area', el => el.scrollTo({ top: 0, behavior: 'instant' }))
      await page.type('.chat-input', '这一步为什么要用完全平方公式？')
      assert.equal(await page.$eval('.send-btn', el => el.disabled), false)
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.send-btn')).backgroundColor === 'rgb(53, 100, 66)')
      assert.ok(await page.$$eval('.conversation-help .prompts button', buttons => buttons.every(button => button.disabled)), 'shortcut cannot overwrite a draft')
      if (process.env.CAPTURE_SCREENSHOTS) await (await page.$('.input-area')).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-composer-${width}.png` })
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }])
      assert.equal(await page.$eval('.student-layout > .sidebar', el => getComputedStyle(el).backgroundColor), 'rgb(27, 38, 31)', 'navigation rail follows dark mode')
      assert.equal(await page.$eval('.create-project-button', el => getComputedStyle(el).color), 'rgb(158, 205, 167)', 'create project remains readable in dark mode')
      assert.ok(await page.$eval('.ai-teacher-page', el => el.scrollWidth <= el.clientWidth))
      if (process.env.CAPTURE_SCREENSHOTS && width === 1440) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-rich-dark.png` })
      await page.close()
    }
  } finally { await browser.close() }
})
