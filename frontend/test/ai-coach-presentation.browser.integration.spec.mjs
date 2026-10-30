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

async function presentationPage(browser, width) {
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
  return page
}

async function assertSendContrast(page) {
  const contrast = await page.$eval('.send-btn', el => {
    const luminance = color => {
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => {
        const channel = value / 255
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
      })
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
    }
    const style = getComputedStyle(el)
    const foreground = luminance(style.color)
    const background = luminance(style.backgroundColor)
    return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05)
  })
  assert.ok(contrast >= 4.5, `enabled send control contrast: ${contrast}`)
}

test('当前讲解正文在四种宽度可读、公式与表格完整、可滚动且无横向溢出', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1920, 1440, 390, 320]) {
      const page = await presentationPage(browser, width)
      assert.equal(await page.$$eval('.msg-text h2', nodes => nodes.length), 1)
      for (const selector of ['.msg-text strong', '.msg-text table', '.msg-text blockquote', '.msg-text pre code', '.msg-text .katex-display']) assert.ok(await page.$(selector), selector)
      assert.equal(await page.$eval('.katex-display', node => getComputedStyle(node).borderTopWidth), '0px')
      const readable = await page.$eval('.msg-text', node => { const style = getComputedStyle(node); return { font: parseFloat(style.fontSize), leading: parseFloat(style.lineHeight) / parseFloat(style.fontSize), contained: node.scrollWidth <= node.clientWidth } })
      assert.ok(readable.font >= 15 && readable.leading >= 1.4 && readable.contained, JSON.stringify(readable))
      for (const selector of ['.ai-teacher-page', '.composer-shell']) assert.ok(await page.$eval(selector, node => node.scrollWidth <= node.clientWidth), selector)
      await page.focus('button[aria-label="编辑问题"]')
      assert.equal(await page.$eval('.msg-row-actions', node => getComputedStyle(node).opacity), '1')
      if (width < 769) assert.ok(await page.$eval('button[aria-label="编辑问题"]', node => node.getBoundingClientRect().height >= 44))
      await page.$eval('.messages-area', node => node.scrollTo({ top: node.scrollHeight, behavior: 'instant' }))
      assert.ok(await page.$eval('.messages-area', node => node.scrollTop > 0))
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: process.env.CAPTURE_SCREENSHOTS + '/current-rich-' + width + '.png' })
      await page.close()
    }
  } finally { await browser.close() }
})

test('teaching output has readable rich blocks and responsive workspace', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1920, 1440, 390, 320]) {
      const page = await presentationPage(browser, width)
      await page.waitForSelector('.msg-text .katex-display')
      assert.equal(await page.$$eval('.msg-text h2', es => es.length), 1)
      assert.ok(await page.$('.msg-text table'))
      assert.ok(await page.$('.msg-text blockquote'))
      assert.ok(await page.$('.msg-text pre code'))
      // #1066: keep the current single-level sidebar and independent project panel,
      // not the retired inline conversation tree or a second student navigation rail.
      assert.equal(await page.$eval('.project-row.active .project-title', el => el.getAttribute('aria-current')), 'true')
      assert.equal(await page.$eval('.project-row.active .project-title', el => el.textContent.trim()), '七年级数学')
      assert.equal(await page.$('.conversation-sidebar .project-conversation'), null, 'project conversations do not form a sidebar tree')
      assert.equal(await page.$('.project-conversation-panel'), null, 'the project picker closes while a conversation is open')
      assert.equal(await page.$eval('.chat-header-title', el => el.textContent.trim()), '七年级数学 · Seven老师', 'header preserves the project context')
      assert.deepEqual(await page.$$eval('.project-session-count', es => es.map(el => el.textContent.trim())), ['2 个对话', '0 个对话'], 'folder headings explain actual conversation counts')
      assert.equal(await page.$eval('.katex-display', el => getComputedStyle(el).borderTopWidth), '0px', 'formulas do not add nested frames')
      assert.ok(await page.$('button[aria-label="编辑问题"] svg'), 'edit action uses an accessible SVG control')
      await page.focus('button[aria-label="编辑问题"]')
      assert.equal(await page.$eval('.msg-row-actions', el => getComputedStyle(el).opacity), '1', 'keyboard focus reveals edit action')
      if (width < 769) assert.ok(await page.$eval('.msg-action-btn', el => el.getBoundingClientRect().height >= 44), 'phone edit target is touch sized')
      await page.$eval('.msg-action-btn', el => el.blur())
      if (width < 769) assert.equal(await page.$eval('.msg-row-actions', el => getComputedStyle(el).opacity), '1', 'phone edit action remains visible without hover or focus')
      assert.ok(await page.$('section[aria-label="学习项目"] .project-list-heading'))
      assert.ok(await page.$('section[aria-label="普通对话"] .ordinary-scope-button'), 'ordinary history remains a separately labelled section without requiring a divider')
      assert.equal(await page.$('[aria-label="学生导航"]'), null, 'focus mode uses the coach sidebar instead of a second main navigation')
      assert.ok(await page.$('.garden-coach-home[href="/student/dashboard"] svg'), 'coach navigation retains an accessible SVG home link')
      assert.ok(await page.$eval('.message-row.assistant .msg-bubble', bubble => {
        const style = getComputedStyle(bubble)
        const available = bubble.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
        const readingLimit = parseFloat(getComputedStyle(bubble.closest('.ai-teacher-page')).getPropertyValue('--workspace-content-width'))
        const text = bubble.querySelector('.msg-text')
        const expected = window.innerWidth >= 769 ? Math.min(available, 44 * parseFloat(getComputedStyle(text).fontSize)) : available
        return Math.abs(text.getBoundingClientRect().width - expected) < 2 && bubble.getBoundingClientRect().width <= readingLimit + 1
      }), 'desktop reading width stays bounded while mobile uses the available response area')
      assert.equal(await page.$eval('.msg-text h2', el => getComputedStyle(el).borderBottomWidth), '0px')
      assert.equal(await page.$eval('.message-row.assistant .msg-bubble', el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'current explanation flows on the reading canvas without an extra answer-card background')
      assert.ok(await page.$eval('.ai-teacher-page', el => el.scrollWidth <= el.clientWidth), 'no horizontal workspace overflow')
      assert.ok(await page.$eval('.composer-shell', el => el.scrollWidth <= el.clientWidth), 'toolbar fits narrow phones')
      const columns = await page.evaluate(() => Object.fromEntries(['.message-row.assistant', '.composer-shell', '.conversation-help', '.chat-main'].map(selector => {
        const { left, width } = document.querySelector(selector).getBoundingClientRect()
        return [selector, { left, width }]
      })))
      const reply = columns['.message-row.assistant']
      const composer = columns['.composer-shell']
      const main = columns['.chat-main']
      if (width >= 769) assert.ok(Math.abs(reply.width - composer.width) < 2, `desktop reply and composer share the reading column: ${JSON.stringify(columns)}`)
      else {
        // Current phone layout: 14px message gutters, 12px composer gutters.
        assert.ok(Math.abs(reply.width - (main.width - 28)) < 2 && Math.abs(composer.width - (main.width - 24)) < 2, `phone gutters: ${JSON.stringify(columns)}`)
      }
      for (const column of [reply, composer]) assert.ok(Math.abs(column.left + column.width / 2 - main.left - main.width / 2) < 1, 'reply and composer remain centered on the same axis')
      if (width >= 769) assert.ok(await page.$eval('.composer-shell', el => {
        const main = el.closest('.chat-main').getBoundingClientRect()
        const composer = el.getBoundingClientRect()
        const limit = parseFloat(getComputedStyle(el.closest('.ai-teacher-page')).getPropertyValue('--workspace-content-width'))
        return Math.abs(composer.width - Math.min(limit, main.width - 48)) < 2 && Math.abs(composer.left - main.left - (main.width - composer.width) / 2) < 2
      }), 'desktop preserves the current centered, bounded reading column rather than forcing full width')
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
      await assertSendContrast(page)
      assert.ok(await page.$$eval('.conversation-help .prompts button', buttons => buttons.length > 0 && buttons.every(button => button.disabled)), 'shortcut cannot overwrite a draft')
      if (process.env.CAPTURE_SCREENSHOTS) await (await page.$('.input-area')).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-composer-${width}.png` })
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }])
      // The current garden theme owns its palette; OS dark preference must not
      // restore the retired navigation or lose the student's draft/actions.
      assert.equal(await page.$('[aria-label="学生导航"]'), null)
      assert.equal(await page.$eval('.chat-input', el => el.value), '这一步为什么要用完全平方公式？')
      assert.equal(await page.$eval('.send-btn', el => el.disabled), false)
      await assertSendContrast(page)
      assert.ok(await page.$eval('.ai-teacher-page', el => el.scrollWidth <= el.clientWidth))
      if (process.env.CAPTURE_SCREENSHOTS && width === 1440) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-rich-dark.png` })
      await page.$eval('.chat-input', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
      if (width < 769) {
        await page.click('.mobile-history-toggle')
        await page.waitForSelector('.conversation-sidebar.mobile-open[role="dialog"]', { visible: true })
      }
      await page.click('.project-row.active .project-title')
      await page.waitForSelector('.project-conversation-panel[aria-label="项目内对话"]', { visible: true })
      assert.equal(await page.$$eval('.project-conversation-panel .project-conversation', nodes => nodes.length), 2, 'project selection opens its own conversation panel')
      assert.equal(await page.$('.conversation-sidebar .project-conversation'), null)
      await page.click('.project-conversation-panel .project-conversation')
      await page.waitForSelector('.msg-text .katex-display')
      assert.equal(new URL(page.url()).searchParams.get('session'), '1', 'choosing the first project conversation restores the original session identity')
      assert.equal(await page.$('.project-conversation-panel'), null, 'opening a conversation closes the project picker again')
      await page.close()
    }
  } finally { await browser.close() }
})
