import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
test('电脑端收藏题铺满列表，抽屉只显示一组选项并能继续学习', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'saved-verdict-fixture'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const saved = ['correct', 'wrong', 'pending'].map((verdict, index) => ({
        id: `00000000-0000-4000-8000-00000000000${index + 1}`, notebookId: 1, createdAt: '2026-11-08T00:00:00.000Z',
        batchId: '00000000-0000-4000-8000-000000000010', batchRevision: 1, revision: 1, sessionId: '00000000-0000-4000-8000-000000000011',
        card: index === 0
          ? { title: '方程 2(x + 3) = 14 的解是什么？\nA. x = 2\nB. x = 3\nC. x = 4\nD. x = 5', type: 'single_choice', subject: '数学', options: ['x = 2', 'x = 3', 'x = 4', 'x = 5'].map((content, i) => ({ label: 'ABCD'[i], content })), userAnswer: '' }
          : { title: index === 1 ? '分解因式：x² − 6x + 9。' : '求函数 y = x² − 4x + 1 的最小值。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '' },
        assessment: { verdict, correctAnswer: '', analysis: '' },
      }))
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 1, name: '数学本', count: 0 }]
        : path === '/api/student/photo-study/saved-questions' ? saved : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/wrong-book?book=list&status=saved&notebook=1`)
    await page.waitForSelector('[aria-label="收藏题"] .card-status', { visible: true })
    assert.deepEqual(await page.$$eval('[aria-label="收藏题"] .card-status', nodes => nodes.map(node => node.textContent.trim())), ['收藏题 · 答对', '收藏题 · 答错', '收藏题 · 待判断'])
    const positions = await page.$$eval('[aria-label="收藏题"] .question-row', nodes =>
      nodes.map(node => { const { left, right, top } = node.getBoundingClientRect(); return { left, right, top } }),
    )
    const bounds = await page.$eval('.question-list', node => { const { left, right } = node.getBoundingClientRect(); return { left, right } })
    assert.ok(positions.every(({ top }) => Math.abs(top - positions[0].top) < 2), '收藏题沿原有三列排列')
    assert.ok(Math.abs(positions[0].left - bounds.left) < 2 && Math.abs(positions.at(-1).right - bounds.right) < 2, '收藏题使用整个列表宽度')
    assert.equal(await page.$eval('[aria-label="收藏题"] .card-stem', node => node.textContent.trim()), '方程 2(x + 3) = 14 的解是什么？')
    const artifacts = process.env.CORE_CI_ARTIFACTS
    if (artifacts) {
      await mkdir(artifacts, { recursive: true })
      await page.screenshot({ path: join(artifacts, 'wrongbook-saved-desktop.png') })
    }
    await page.click('[aria-label="收藏题"] .question-row')
    await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    assert.equal(await page.$eval('[aria-label="查看错题"] > .rich-copy', node => node.textContent.trim()), '方程 2(x + 3) = 14 的解是什么？')
    assert.deepEqual(await page.$$eval('.desktop-drawer-option', nodes => nodes.map(node => node.textContent.replace(/\s/g, ''))), ['A.x=2', 'B.x=3', 'C.x=4', 'D.x=5'])
    assert.equal(await page.$eval('[data-testid=learn-question]', node => node.textContent.trim()), '跟着学习')
    if (artifacts) {
      await page.waitForFunction(() => {
        const drawer = document.querySelector('.notebook-detail-drawer')
        return drawer && !drawer.classList.contains('el-drawer-fade-enter-active')
          && Math.abs(drawer.getBoundingClientRect().right - innerWidth) < 2
      })
      await page.screenshot({ path: join(artifacts, 'wrongbook-drawer-desktop.png') })
    }
    await page.click('[data-testid=learn-question]')
    await page.waitForFunction(() => location.pathname.endsWith('/photo-study/sessions/00000000-0000-4000-8000-000000000011'))
  } finally { await browser.close() }
})
