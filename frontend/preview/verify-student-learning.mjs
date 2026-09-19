import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5198'
const output = '/private/tmp/xiangyang-student-ui-screenshots'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage()
const errors = []; const failed = []; const overflows = []
page.on('pageerror', e => errors.push(e.message))
page.on('response', res => { if (res.url().includes('/api/') && res.status() >= 400) failed.push(`${res.status()} ${new URL(res.url()).pathname}`) })
await mkdir(output, { recursive: true })
const routes = [
  ['ai-teacher', '.welcome-actions'], ['learning-courses/course:1', '.garden-course-hero'],
  ['learning-lessons/lesson:1', '.garden-lesson-reader .content'], ['learning-lessons/lesson:1/five-step', '#guided-answer'],
  ['ai-teacher/vocabulary', '.preparation'], ['ai-teacher/wrong-question/1', '.learning-panel'],
  ['study-records', '.record-card'], ['study-analysis', '.analysis-page'],
  ['attention-center', '.notifications-page .card'], ['collaboration-reminders', '.reminder-page'],
  ['practice', '.practice-grid'], ['sync-practice', '.course-card'], ['special-practice', '.weak-card'], ['smart-practice', '.smart-card'],
  ['learning-courses', '.garden-course-list .card'], ['courses', '.course-card'], ['courses/1', '.course-header'], ['lesson/1', '.lesson-content-text'],
  ['lesson/1/paper-assessment', '.paper-upload-page'], ['paper-assessments/1', '.candidate-card'],
  ['answer-workspace/micro_assessment/learning-round:1', '.question-card'],
  ['lesson/1/practice', '.workspace-state'],
  ['ai-teacher-v2', '.ai-teacher-v2-page'],
]
try {
  for (const width of [1440, 375]) {
    await page.setViewport({ width, height: width === 1440 ? 1000 : 900 })
    for (const [route, ready] of routes) {
      console.log(`CHECK ${route} ${width}`)
      await page.goto(`${base}/student/${route}`, { waitUntil: 'domcontentloaded' })
      try { await page.waitForSelector(ready, { timeout: 6000 }) } catch (error) { console.log(await page.$eval('body', node => node.innerText)); throw error }
      const size = await page.evaluate(() => { const host = document.querySelector('.content-body'); return { viewport: document.documentElement.scrollWidth, content: host.clientWidth, scroll: host.scrollWidth } })
      console.log(`${size.viewport <= width && size.scroll <= size.content + 1 ? 'PASS' : 'OVERFLOW'} ${route} ${width}: ${JSON.stringify(size)}`)
      if (size.viewport > width || size.scroll > size.content + 1) overflows.push(`${route} ${width}`)
      await page.screenshot({ path: `${output}/${route.replaceAll('/', '-')}-${width}.png` })
    }
  }
  console.log(JSON.stringify({ errors, failed: [...new Set(failed)] }))
  assert.deepEqual(errors, [])
  assert.deepEqual(failed, [])
  assert.deepEqual(overflows, [])
} finally { console.log(JSON.stringify({ errors, failed: [...new Set(failed)] })); await browser.close() }
