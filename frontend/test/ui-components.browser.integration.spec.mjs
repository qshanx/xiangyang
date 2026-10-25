import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { accessSync, constants, realpathSync } from 'node:fs'

// Real Vue components and the existing serve-only UI fixture. This verifies
// presentation and component events; it is not backend or production evidence.
test('正式组件合同：双主题、答案事件、完成反馈路由与桌面手机布局', { timeout: 90_000 }, async () => {
  const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
    || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '')
  assert.ok(chromeExecutablePath, '组件浏览器专项需要 CHROME_EXECUTABLE_PATH；缺少浏览器不能视为通过')
  assert.doesNotThrow(() => accessSync(chromeExecutablePath, constants.X_OK), '组件浏览器专项需要可执行的 Chrome；缺少浏览器不能视为通过')
  const { createServer } = await import('vite')
  const { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url))
  // Different Vite modes must not replace the other browser tests' dep cache.
  const cacheDir = await mkdtemp(resolve(root, 'node_modules/.vite-ui-components-'))
  const server = await createServer({
    root,
    cacheDir,
    configFile: resolve(root, 'vite.ui-preview.mjs'),
    mode: 'ui-preview',
    server: { host: '127.0.0.1', port: 0, strictPort: false, open: false, fs: { allow: [root, realpathSync(resolve(root, 'node_modules'))] } },
  })
  let browser
  try {
    await server.listen()
    const base = `http://127.0.0.1:${server.httpServer.address().port}`
    browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage()
    page.setDefaultTimeout(12_000)
    const errors = [], apiCalls = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => {
      const url = new URL(request.url())
      if (url.pathname.startsWith('/api/')) apiCalls.push(url.pathname)
    })
    await page.setViewport({ width: 1440, height: 1000 })
    await page.goto(`${base}/prototype/ui-components`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.ui-components-preview .katex-display')
    assert.equal(apiCalls.length, 0, '组件示例状态不应加载学习 API')
    assert.equal(await page.$$eval('.katex-error', elements => elements.length), 0)
    assert.equal(await page.$$eval('[data-example="headers"] .student-page .page-header', elements => elements.length), 1)
    assert.equal(await page.$$eval('[data-insight-state="loading"] .el-skeleton', elements => elements.length), 1)
    assert.match(await page.$eval('[data-insight-state="failed"]', element => element.textContent), /其他学习数据不受影响/)
    assert.equal(await page.$$eval('[data-insight-state="loaded"] .insight-groups article', elements => elements.length), 3)

    await page.click('[data-testid="single-options"] input[value="A"]')
    await page.click('[data-testid="single-options"] input[value="B"]')
    await page.click('[data-testid="second-options"] input[value="A"]')
    assert.equal(await value(page, 'single'), 'B')
    assert.equal(await value(page, 'second'), 'A')
    const groups = await page.$$eval('[data-testid="single-options"] input:checked, [data-testid="second-options"] input:checked', inputs => inputs.map(input => input.name))
    assert.equal(groups.length, 2)
    assert.notEqual(groups[0], groups[1], '两个 radio 实例不得串组')
    for (const label of ['C', 'A']) await page.click(`[data-testid="multiple-options"] input[value="${label}"]`)
    assert.equal(await value(page, 'multiple'), 'A,C', '多选输出遵循选项顺序')
    await page.click('[data-testid="multiple-options"] input[value="A"]')
    await page.click('[data-testid="multiple-options"] input[value="B"]')
    assert.equal(await value(page, 'multiple'), 'B,C')
    await page.click('[data-testid="disabled-options"] label:nth-of-type(2)')
    assert.equal(await value(page, 'disabled'), 'A')
    assert.equal(await page.$$eval('[data-testid="disabled-options"] input', inputs => inputs.every(input => input.matches(':disabled'))), true)

    const readToggle = '.read-aloud-toggle'
    assert.equal(await page.$eval(readToggle, button => button.getAttribute('aria-expanded')), 'false')
    await page.focus(readToggle)
    await page.keyboard.press('Enter')
    assert.equal(await page.$eval(readToggle, button => button.getAttribute('aria-expanded')), 'true')
    assert.ok(await page.$('.read-aloud-options [role="status"]'))
    await page.keyboard.press('Enter')
    assert.equal(await page.$eval(readToggle, button => button.getAttribute('aria-expanded')), 'false')
    assert.equal(await page.$('.read-aloud-options [role="status"]'), null)

    await page.click('[data-voice-status="error"]')
    assert.match(await page.$eval('.voice-availability', element => element.textContent), /文字输入可以继续/)
    await page.click('.voice-availability button')
    assert.equal(await page.$eval('[data-testid="voice-retry-count"]', element => element.textContent), '1')
    assert.equal(await page.$eval('[data-testid="voice-status-value"]', element => element.textContent), 'loading')
    for (const status of ['loading', 'ready', 'disabled']) {
      await page.click(`[data-voice-status="${status}"]`)
      assert.equal(await page.$('.voice-availability'), null, `${status} 状态不应显示错误重试提示`)
    }
    await page.click('[data-voice-status="error"]')
    assert.ok(await page.$('.voice-availability'))

    for (const width of [1440, 1024, 430, 390, 320]) {
      await page.setViewport({ width, height: 1000 })
      const geometryByTheme = []
      for (const theme of ['garden', 'smart-blue']) {
        await page.click(`[data-preview-theme="${theme}"]`)
        await page.waitForFunction(theme => document.querySelector('.ui-components-preview')?.getAttribute('data-student-style') === theme, {}, theme)
        await settle(page)
        await assertSemanticStyle(page, '[data-testid="single-options"] label.selected', { backgroundColor: '--color-secondary-bg', borderTopColor: '--color-secondary' })
        await assertSemanticStyle(page, '[data-testid="single-options"] label:not(.selected)', { borderTopColor: '--color-control-border' })
        await assertSemanticStyle(page, '[data-testid="single-options"] legend', { color: '--color-text-secondary' })
        await assertSemanticStyle(page, '[data-testid="single-options"] input', { accentColor: '--color-secondary' })
        await assertSemanticStyle(page, readToggle, { backgroundColor: '--color-bg-card', color: '--color-secondary-dark', borderTopColor: '--color-control-border' })
        await page.focus('[data-testid="single-options"] input[value="B"]')
        await page.keyboard.press('Space')
        await assertFocus(page, '[data-testid="single-options"] input[value="B"]')
        await page.focus(readToggle)
        await page.keyboard.press('Enter')
        await assertFocus(page, readToggle)
        await assertSemanticStyle(page, readToggle, { backgroundColor: '--color-secondary-bg' })
        await page.keyboard.press('Enter')
        await page.evaluate(() => document.activeElement.blur())
        const layout = await readLayout(page)
        assert.equal(layout.pageFits, true, `${theme} ${width}px 页面不应横向溢出`)
        assert.equal(layout.optionsFit, true, `${theme} ${width}px 答案内容应留在组件中：${JSON.stringify(layout.options)}`)
        assert.equal(layout.formulaOverflow, 'auto')
        if (width === 320) assert.equal(layout.formulaScrollable, true, '长公式应在320px下局部滚动')

        await assertVoiceFeedback(page, 'pointer')
        await assertVoiceFeedback(page, 'keyboard')
        const feedbackGeometry = []
        for (const kind of ['lesson', 'practice', 'unsynced']) {
          await openFeedback(page, kind)
          await assertSemanticStyle(page, '.growth-feedback-card', { backgroundColor: '--color-bg-card' })
          await assertSemanticStyle(page, '.gf-btn-primary', { backgroundColor: '--color-primary', color: '--color-text-on-bright' })
          await page.focus('.gf-btn-primary')
          await page.keyboard.press('Tab')
          await page.keyboard.down('Shift')
          await page.keyboard.press('Tab')
          await page.keyboard.up('Shift')
          await assertFocus(page, '.gf-btn-primary')
          await assertSemanticStyle(page, '.gf-up', { color: '--color-success' })
          await assertSemanticStyle(page, '.gf-next', { backgroundColor: '--color-brand-blue-bg' })
          const feedback = await readFeedbackLayout(page)
          assert.equal(feedback.cardFits, true, `${theme} ${width}px ${kind} 完成反馈内容不应撑出卡片：${JSON.stringify(feedback)}`)
          assert.equal(feedback.buttonsFit, true, `${theme} ${width}px ${kind} 所有按钮必须位于卡片内：${JSON.stringify(feedback)}`)
          feedbackGeometry.push({ kind, geometry: feedback.geometry })
          if (process.env.UI_COMPONENTS_EVIDENCE_DIR) {
            await mkdir(process.env.UI_COMPONENTS_EVIDENCE_DIR, { recursive: true })
            await page.screenshot({ path: resolve(process.env.UI_COMPONENTS_EVIDENCE_DIR, `components-${theme}-${width}-feedback-${kind}.png`) })
          }
          await page.click('.gf-btn-tertiary')
          await page.waitForSelector('.growth-feedback-overlay', { hidden: true })
        }
        geometryByTheme.push({ preview: layout.geometry, feedback: feedbackGeometry })
        if (process.env.UI_COMPONENTS_EVIDENCE_DIR) await page.screenshot({ path: resolve(process.env.UI_COMPONENTS_EVIDENCE_DIR, `components-${theme}-${width}.png`), fullPage: true })
      }
      assert.deepEqual(geometryByTheme[1], geometryByTheme[0], `${width}px 切换主题应保持组件几何`)
    }

    await page.setViewport({ width: 390, height: 844 })
    const closesBefore = Number(await page.$eval('[data-testid="feedback-close-count"]', element => element.textContent))
    await openFeedback(page, 'lesson')
    assert.match(await page.$eval('.gf-changes', element => element.textContent), /课时学习.*已完成/s)
    assert.doesNotMatch(await page.$eval('.gf-changes', element => element.textContent), /正确率|100%/)
    await page.click('.gf-btn-tertiary')
    await page.waitForSelector('.growth-feedback-overlay', { hidden: true })
    assert.equal(Number(await page.$eval('[data-testid="feedback-close-count"]', element => element.textContent)), closesBefore + 1)
    await openFeedback(page, 'unsynced')
    assert.doesNotMatch(await page.$eval('.gf-changes', element => element.textContent), /正确率|NaN|%/)
    assert.match(await page.$eval('.gf-next', element => element.textContent), /暂未同步/)
    const unsynced = await readFeedbackLayout(page)
    assert.equal(unsynced.cardFits && unsynced.buttonsFit, true, `无计数反馈在手机中应完整可用：${JSON.stringify(unsynced)}`)
    await page.click('.growth-feedback-overlay', { offset: { x: 4, y: 4 } })
    await page.waitForSelector('.growth-feedback-overlay', { hidden: true })
    assert.equal(Number(await page.$eval('[data-testid="feedback-close-count"]', element => element.textContent)), closesBefore + 2)

    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    for (const width of [320, 390]) {
      await page.setViewport({ width, height: 568 })
      await openFeedback(page, 'lesson-long')
      const longFeedback = await readFeedbackLayout(page)
      assert.equal(longFeedback.cardFits && longFeedback.buttonsFit, true, `${width}x568 长标题反馈应局部滚动、保持卡片和按钮宽度：${JSON.stringify(longFeedback)}`)
      assert.equal(await page.$eval('.growth-feedback-card', card => card.scrollHeight > card.clientHeight && getComputedStyle(card).overflowY === 'auto'), true, '长反馈内容应在卡片内纵向滚动')
      const motion = await page.$eval('.growth-feedback-card', card => ({ animation: getComputedStyle(card).animationDuration, transition: getComputedStyle(card).transitionDuration }))
      assert.equal(motion.animation, '0s', 'reduced-motion 下完成反馈不应播放缩放动画')
      assert.ok(motion.transition.split(',').every(duration => parseFloat(duration) <= 0.00001), 'reduced-motion 保留现有 Meadow <= .01ms 的过渡兜底')
      await page.$eval('.gf-btn-tertiary', button => button.scrollIntoView({ block: 'nearest', behavior: 'instant' }))
      assert.equal(await page.$eval('.gf-btn-tertiary', button => {
        const box = button.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight
      }), true, '短屏滚动后继续按钮应可见可点击')
      await page.click('.gf-btn-tertiary')
      await page.waitForSelector('.growth-feedback-overlay', { hidden: true })
    }
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
    await page.setViewport({ width: 390, height: 844 })

    for (const [kind, button, route] of [
      ['lesson', '.gf-btn-primary', '/student/practice'],
      ['practice', '.gf-btn-primary', '/student/wrong-book'],
      ['unsynced', '.gf-btn-primary', '/student/practice'],
      ['lesson', '.gf-btn-secondary', '/student/report'],
    ]) {
      await openFeedback(page, kind)
      await page.click(button)
      await page.waitForFunction(route => location.pathname === route, {}, route)
      assert.equal(await page.$('.growth-feedback-overlay'), null, '导航前应关闭完成反馈')
      await page.goto(`${base}/prototype/ui-components`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.ui-components-preview .katex-display')
    }
    assert.deepEqual(errors, [], '组件预览与原有路由事件不得产生未捕获错误')
  } finally {
    await browser?.close()
    await server.close()
    await rm(cacheDir, { recursive: true, force: true })
  }
})

async function value(page, kind) {
  return page.$eval(`[data-testid="${kind}-value"]`, element => element.textContent)
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function openFeedback(page, kind) {
  await page.click(`[data-feedback="${kind}"]`)
  await page.waitForSelector('.growth-feedback-card')
  await page.waitForFunction(() => document.querySelector('.growth-feedback-card').getAnimations().every(animation => animation.playState !== 'running'))
  // 后续核对普通状态；打开弹窗的指针可能恰好落在主按钮上。
  await page.mouse.move(0, 0)
  await page.waitForFunction(() => {
    const button = document.querySelector('.gf-btn-primary')
    return button && !button.matches(':hover') && button.getAnimations().every(animation => animation.playState !== 'running')
  })
}

async function assertSemanticStyle(page, selector, properties) {
  const result = await page.$eval(selector, (element, properties) => {
    const style = getComputedStyle(element)
    const probe = document.createElement('i')
    element.parentElement.append(probe)
    const result = Object.entries(properties).map(([property, token]) => {
      const tokenValue = style.getPropertyValue(token).trim()
      probe.style.color = tokenValue
      return { property, token, tokenValue, actual: style[property], expected: getComputedStyle(probe).color }
    })
    probe.remove()
    return result
  }, properties)
  for (const item of result) {
    assert.ok(item.tokenValue, `${selector} 缺少 ${item.token}`)
    assert.equal(item.actual, item.expected, `${selector} ${item.property} 应消费 ${item.token}`)
  }
}

async function assertVoiceFeedback(page, mode) {
  const control = '[data-testid="recording-control"]'
  await page.$eval(control, element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await settle(page)
  if (mode === 'pointer') {
    const box = await page.$eval(control, element => {
      const rect = element.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })
    await page.mouse.move(box.x, box.y)
    await page.mouse.down()
  } else {
    await page.focus(control)
    await page.keyboard.down('Space')
  }
  try {
    await page.waitForSelector('.voice-recording-feedback')
    assert.equal(await page.$eval('.voice-recording-feedback p', element => element.textContent), mode === 'keyboard' ? '正在听，松开空格结束' : '正在听，松开结束')
    assert.equal(await page.$eval('.voice-recording-feedback', element => element.getAttribute('role')), 'status')
    assert.equal(await page.$eval('.voice-recording-feedback', element => getComputedStyle(element).pointerEvents), 'none')
    await assertSemanticStyle(page, '.voice-recording-feedback p', { color: '--color-voice-recording-label' })
    await assertSemanticStyle(page, '.voice-recording-feedback__dots i', { backgroundColor: '--color-voice-recording-foreground' })
    assert.equal(await page.$eval('.voice-recording-feedback', element => {
      const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1
    }), true, '录音反馈应位于当前 viewport 内')
  } finally {
    if (mode === 'pointer') await page.mouse.up()
    else await page.keyboard.up('Space')
  }
  await page.waitForSelector('.voice-recording-feedback', { hidden: true })
}

async function assertFocus(page, selector) {
  assert.equal(await page.$eval(selector, element => element.matches(':focus-visible')), true, `${selector} 键盘焦点可见`)
  assert.equal(await page.$eval(selector, element => getComputedStyle(element).outlineStyle), 'solid')
  await assertSemanticStyle(page, selector, { outlineColor: '--color-focus-ring' })
}

async function readLayout(page) {
  return page.$eval('.ui-components-preview', root => {
    const rect = element => { const box = element.getBoundingClientRect(); return { width: box.width, height: box.height } }
    const formula = root.querySelector('.katex-display')
    return {
      pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
      optionsFit: [...root.querySelectorAll('.coach-options')].every(element => element.scrollWidth <= element.clientWidth + 1),
      options: [...root.querySelectorAll('.coach-options')].map(element => ({ width: element.clientWidth, scrollWidth: element.scrollWidth, labels: [...element.querySelectorAll('label')].map(label => ({ width: label.clientWidth, scrollWidth: label.scrollWidth, spanWidth: label.querySelector('span').clientWidth, spanScrollWidth: label.querySelector('span').scrollWidth })) })),
      formulaOverflow: getComputedStyle(formula).overflowX,
      formulaScrollable: formula.scrollWidth > formula.clientWidth,
      geometry: [...root.querySelectorAll('.coach-options, .read-aloud-toggle, .insight-surface')].map(rect),
    }
  })
}

async function readFeedbackLayout(page) {
  return page.$eval('.growth-feedback-card', card => {
    const box = card.getBoundingClientRect()
    const buttons = [...card.querySelectorAll('.gf-btn')].map(button => {
      const rect = button.getBoundingClientRect()
      return { left: rect.left, right: rect.right, width: rect.width, height: rect.height, contentFits: button.scrollWidth <= button.clientWidth + 1 }
    })
    return {
      cardFits: card.scrollWidth <= card.clientWidth + 1 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight + 1,
      buttonsFit: buttons.every(button => button.left >= box.left && button.right <= box.right + 1 && button.contentFits),
      card: { left: box.left, right: box.right, top: box.top, bottom: box.bottom, scrollHeight: card.scrollHeight, clientHeight: card.clientHeight, scrollWidth: card.scrollWidth, clientWidth: card.clientWidth },
      buttons,
      geometry: { width: box.width, height: box.height, buttons: buttons.map(({ width, height }) => ({ width, height })) },
    }
  })
}
