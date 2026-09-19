import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:5198'
const output = process.env.UI_AUDIT_SCREENSHOT_DIR || '/private/tmp/xiangyang-student-ui-screenshots'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
await mkdir(output, { recursive: true })
const routes = [
  ['dashboard', '.student-dashboard .hero'], ['learn', '.course-card'],
  ['wrong-book', '.question-row'], ['report', '.summary-card'], ['profile', '.account-card'],
]
try {
  for (const width of [1440, 375]) {
    await page.setViewport({ width, height: width === 1440 ? 1000 : 900 })
    for (const [route, ready] of routes) {
      await page.goto(`${baseUrl}/student/${route}`, { waitUntil: 'networkidle0' })
      await page.waitForSelector(ready, { timeout: 10000 })
      const measurement = await page.evaluate(() => {
        const host = document.querySelector('.content-body')
        return { viewport: innerWidth, width: document.documentElement.scrollWidth, content: host.clientWidth, contentScroll: host.scrollWidth }
      })
      assert.ok(measurement.width <= width && measurement.contentScroll <= measurement.content + 1, `${route} at ${width}: ${JSON.stringify(measurement)}`)
      await page.screenshot({ path: `${output}/${route}-${width}.png` })
      console.log(`PASS ${route} ${width}px; no horizontal overflow`)
    }
  }
  await page.setViewport({ width: 1440, height: 1000 })
  await page.goto(`${baseUrl}/student/profile`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('[data-theme-option="smart-blue"]', { visible: true })
  await page.click('[data-theme-option="smart-blue"]')
  await page.waitForFunction(() => {
    const layout = document.querySelector('[data-student-garden]')
    return layout?.getAttribute('data-student-style') === 'smart-blue'
      && getComputedStyle(layout).getPropertyValue('--color-primary').trim() === '#1565c0'
  })
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForFunction(() => document.querySelector('[data-student-garden]')?.getAttribute('data-student-style') === 'smart-blue')
  await page.screenshot({ path: `${output}/profile-smart-blue-1440.png` })
  await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.ai-teacher-page', { timeout: 10000 })
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.ai-teacher-page')).getPropertyValue('--workspace-green').trim() === '#1565c0')
  console.log('PASS smart blue: global token update, AI coach color, and refresh persistence')
  await page.goto(`${baseUrl}/student/profile`, { waitUntil: 'networkidle0' })
  await page.click('[data-theme-option="garden"]')
  await page.waitForFunction(() => document.querySelector('[data-student-garden]')?.getAttribute('data-student-style') === 'garden')
  await page.click('.edit-profile-button')
  await page.waitForSelector('.student-garden-drawer #drawer-name', { visible: true })
  await page.waitForFunction(() => Math.abs(document.querySelector('.student-garden-drawer').getBoundingClientRect().right - innerWidth) < 1)
  await page.screenshot({ path: `${output}/profile-drawer-1440.png` })
  await page.$eval('#drawer-name', input => { input.value = '小满同学'; input.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.click('.student-garden-drawer .avatar-option:not(.selected)')
  await page.click('.student-garden-drawer .drawer-footer .primary')
  await page.waitForFunction(() => document.querySelector('.account-heading h2')?.textContent === '小满同学')
  console.log('PASS edit profile drawer: simultaneous avatar/name save and refresh account heading')
  await page.type('.student-global-search input', '数学')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 1)
  assert.match(await page.$eval('.course-card', node => node.textContent), /数学/)
  console.log('PASS global course search')
  await page.goto(`${baseUrl}/student/learn`, { waitUntil: 'networkidle0' })
  await page.click('.section-heading .text-button')
  await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 6)
  await page.select('.status-select select', 'completed')
  await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 1)
  assert.match(await page.$eval('.course-card', node => node.textContent), /生物/)
  console.log('PASS course filters and reset')
  await page.setViewport({ width: 375, height: 900 })
  await page.goto(`${baseUrl}/student/profile`, { waitUntil: 'networkidle0' })
  await page.click('.edit-profile-button')
  await page.waitForSelector('.student-garden-drawer #drawer-name', { visible: true })
  await page.waitForFunction(() => Math.abs(document.querySelector('.student-garden-drawer').getBoundingClientRect().left) < 1)
  await page.screenshot({ path: `${output}/profile-drawer-375.png` })
  assert.ok(await page.$eval('.student-garden-drawer', node => node.getBoundingClientRect().width <= innerWidth))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.student-garden-drawer')?.getClientRects().length)
  await page.click('.collapse-btn')
  await page.waitForSelector('.sidebar-close', { visible: true })
  assert.equal(await page.$eval('.main-area', node => node.inert), true)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.activeElement?.classList.contains('collapse-btn'))
  console.log('PASS mobile drawer sizing and navigation Escape/focus restoration')
  assert.deepEqual(errors, [])
  console.log(`PASS no browser runtime errors. Screenshots: ${output}`)
} finally { await browser.close() }
