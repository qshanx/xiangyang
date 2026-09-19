import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
try {
  for (const [width, height] of [[1440, 900], [1440, 740], [1024, 768], [375, 667], [375, 900]]) {
    await page.setViewport({ width, height })
    for (const query of ['', '?project=1']) {
      await page.goto(`http://127.0.0.1:5198/student/ai-teacher${query}`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.welcome-actions', { visible: true })
      await page.waitForFunction(() => document.querySelector('.model-name')?.textContent.includes('界面演示'))
      if (query) await page.waitForSelector('.welcome-project', { visible: true })
      const layout = await page.evaluate(() => {
        const rect = selector => {
          const r = document.querySelector(selector).getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }
        }
        return {
          area: rect('.messages-area'), welcome: rect('.welcome-message'), grid: rect('.welcome-actions'), composer: rect('.composer-shell'),
          header: rect('.chat-header'), returnButton: rect('.coach-desktop-return'), headerIcon: rect('.chat-header-icon'),
          subtitleDisplay: getComputedStyle(document.querySelector('.chat-header-sub')).display,
          count: document.querySelector('.welcome-actions').children.length, art: Boolean(document.querySelector('.coach-welcome-art')), overflow: document.documentElement.scrollWidth > innerWidth,
        }
      })
      assert.equal(layout.count, 4)
      assert.equal(layout.art, false)
      assert.equal(layout.overflow, false)
      assert.ok(Math.abs(layout.grid.cx - layout.area.cx) < 2, JSON.stringify(layout))
      assert.ok(Math.abs(layout.welcome.cy - layout.area.cy) < 2, JSON.stringify(layout))
      assert.ok(layout.grid.top >= layout.area.top && layout.grid.bottom <= layout.area.bottom, JSON.stringify(layout))
      assert.ok(layout.grid.bottom < layout.composer.top && layout.composer.bottom <= height, JSON.stringify(layout))
      assert.ok(layout.header.bottom - layout.header.top <= 64, JSON.stringify(layout))
      assert.equal(layout.subtitleDisplay, 'none')
      assert.ok(layout.headerIcon.right - layout.headerIcon.left <= 36, JSON.stringify(layout))
      assert.ok(layout.returnButton.right - layout.returnButton.left <= 140, JSON.stringify(layout))
      assert.ok(width > 768 || layout.returnButton.bottom - layout.returnButton.top >= 44, JSON.stringify(layout))
      console.log(`PASS ${width}×${height} ${query || 'ordinary'}: compact header and four centered entries fully visible`)
      if (!query) await page.screenshot({ path: `/private/tmp/xiangyang-student-ui-screenshots/coach-centered-${width}-${height}.png` })
    }
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
