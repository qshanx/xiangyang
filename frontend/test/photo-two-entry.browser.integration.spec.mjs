import assert from 'node:assert/strict'
import test from 'node:test'

// A successful subset remains a draft. Explicitly pause it before reopening;
// an entirely collected batch may still return immediately.
async function reopenCollectedBatch(page, batchId) {
 await page.waitForFunction(() => location.pathname === '/student/wrong-book' || !!document.querySelector('.collection-result [data-testid="photo-pause-collection"]:not(:disabled)'))
 if (new URL(page.url()).pathname === '/student/photo-study') await page.locator('.collection-result [data-testid="photo-pause-collection"]').click()
 await page.waitForFunction(() => location.pathname === '/student/wrong-book')
 assert.equal(await page.$('[aria-label="归档已收录错题"]'), null)
 await page.goto(`${base}/student/photo-study?mode=collect&batch=${batchId}&returnTo=${encodeURIComponent('/student/wrong-book?book=list&status=all')}`, { waitUntil: 'domcontentloaded' })
}
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const fixture = new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)
const image = readFileSync(fixture), png = image.toString('base64')

for (const theme of ['garden', 'smart-blue']) for (const width of [1024, 1440]) test(`multiline rich question keeps reading order ${width} ${theme}`, { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const title = [
    '1. **Look!** A happy elephant walks beside the river.',
    '2. Read *carefully* and choose the matching description.',
    '3. Count the animals: $2+3=5$.',
    '4. 请按顺序阅读每一句，再核对完整题面和选项。',
    '5. The panda sits under a tree; the bird stays above it.',
  ].join('\n')
  const candidates = [1, 2].map(n => ({ id: `rich-c${n}`, revision: 1, selected: true, status: 'ready', wrongQuestionId: null, sessionId: null, error: null, verification: null,
    regions: [{ pageId: 'rich-p1', rect: { x: 80, y: n * 400, width: 860, height: 300 } }],
    recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' },
    card: { title: n === 1 ? title : 'Choose the animal under the tree.', type: 'single_choice', subject: '英语', userAnswer: '', options: [{ label: 'A', content: 'The panda' }, { label: 'B', content: 'The bird' }] },
  }))
  const batch = { id: 'rich-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [{ id: 'rich-p1', order: 0, width: 1024, height: 1536 }], candidates }
  const writes = [], errors = []
  let page
  try {
    page = await browser.newPage(); page.setDefaultTimeout(8000)
    await page.setViewport({ width, height: 900, hasTouch: width < 769 })
    await page.evaluateOnNewDocument(value => { localStorage.setItem('xy-token', 'photo-rich-layout-fixture'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', value) }, theme)
    await page.setRequestInterception(true)
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (request.method() !== 'GET') writes.push(path)
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
      if (path.endsWith('/rich-batch')) return void reply(batch)
      if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return void reply(batch) }
      if (path.includes('/candidates/') && request.method() === 'PATCH') { const item = candidates.find(candidate => path.endsWith(`/${candidate.id}`)), body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, item.revision); Object.assign(item, body.patch); item.revision++; batch.revision++; return void reply(batch) }
      return void reply([])
    })
    const url = `${base}/student/photo-study?mode=collect&batch=rich-batch&candidate=rich-c1&returnTo=${encodeURIComponent('/student/wrong-book?book=list&status=all')}`
    await page.goto(url)
    const preview = '.candidate-card.active .manual-title-preview'
    await page.waitForSelector(`${preview} .katex`); await page.waitForSelector('.region-stage img')
    await page.evaluate(() => document.fonts.ready)
    async function snapshot(state) { if (process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-rich-${width}-${theme}-${state}.png`) }) } }
    async function clickVisible(selector) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const rect = await page.$eval(selector, node => {
          const box = node.getBoundingClientRect(), footer = document.querySelector('.review-footer'), body = document.querySelector('.content-body').getBoundingClientRect()
          const bottom = footer && getComputedStyle(footer).position === 'fixed' && !footer.contains(node) ? footer.getBoundingClientRect().top - 8 : innerHeight
          return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.top, bottom: box.bottom, min: Math.max(0, body.top), max: bottom, hit: node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)), disabled: node.disabled }
        })
        if (rect.top >= rect.min && rect.bottom <= rect.max && rect.hit && !rect.disabled) { await page.mouse.click(rect.x, rect.y); return }
        await page.mouse.move(width - 15, 250)
        await page.mouse.wheel({ deltaY: rect.top < rect.min ? Math.max(-400, rect.top - rect.min - 20) : Math.min(400, rect.bottom - rect.max + 20) })
        await new Promise(resolve => setTimeout(resolve, 60))
      }
      assert.fail(`ordinary scrolling cannot reach ${selector}`)
    }
    async function readingOrder(selector) {
      const layout = await page.$eval(selector, node => {
        const container = node.getBoundingClientRect(), breaks = [...node.querySelectorAll('br')]
        const lines = Array.from({ length: breaks.length + 1 }, (_, index) => {
          const range = document.createRange()
          if (index) range.setStartAfter(breaks[index - 1]); else range.setStart(node, 0)
          if (index < breaks.length) range.setEndBefore(breaks[index]); else range.setEnd(node, node.childNodes.length)
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), rectangles = []
          while (walker.nextNode()) {
            const text = walker.currentNode
            if (!range.intersectsNode(text) || !text.textContent.trim() || text.parentElement.closest('.katex-mathml')) continue
            const glyphs = document.createRange(); glyphs.setStart(text, text.textContent.search(/\S/)); glyphs.setEnd(text, text.textContent.trimEnd().length)
            rectangles.push(...[...glyphs.getClientRects()].filter(rect => rect.width > 1 && rect.height > 1))
          }
          return { left: rectangles[0]?.left, top: Math.min(...rectangles.map(rect => rect.top)), bottom: Math.max(...rectangles.map(rect => rect.bottom)), right: Math.max(...rectangles.map(rect => rect.right)) }
        })
        return { lines, left: container.left, right: container.right, width: container.width, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth }
      })
      assert.equal(layout.lines.length, 5, 'all five explicit lines retain their text segments')
      for (const [index, line] of layout.lines.entries()) {
        assert.ok(Math.abs(line.left - layout.left) < 2, `line ${index + 1} starts at the question left edge: ${JSON.stringify(layout)}`)
        assert.ok(line.right <= layout.right + 1, `visible emphasis and formula stay inside the question: ${JSON.stringify(layout)}`)
        if (index) assert.ok(line.top >= layout.lines[index - 1].bottom - 1, `line ${index + 1} follows the previous line vertically: ${JSON.stringify(layout)}`)
      }
      assert.ok(layout.width > 200); assert.ok(layout.scrollWidth <= layout.clientWidth + 1)
    }
    await page.$eval(preview, node => node.scrollIntoView({ block: 'center' })); await snapshot('preview')
    await readingOrder(preview)
    assert.equal(await page.$eval(`${preview} strong`, node => node.textContent), 'Look!')
    assert.equal(await page.$eval(`${preview} em`, node => node.textContent), 'carefully')
    assert.equal(await page.$eval('.app-main-layout', node => node.dataset.studentStyle), theme)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
    assert.deepEqual(await page.$$eval('.manual-option-preview b', nodes => nodes.map(node => node.textContent)), ['A', 'B'])
    await clickVisible('.candidate-card:last-child .candidate-summary')
    await page.waitForFunction(() => document.querySelector('.candidate-card.active .manual-title-preview')?.textContent === 'Choose the animal under the tree.')
    await clickVisible('.candidate-card:first-child .candidate-summary'); await page.waitForSelector(`${preview} .katex`)
    await clickVisible('.candidate-card.active .correction-toggle'); await page.waitForSelector('.card-fields textarea')
    assert.equal(await page.$eval('.card-fields textarea', node => node.value), title, 'editing retains the complete original source')
    await clickVisible('.candidate-card.active .correction-toggle'); await page.waitForSelector(`${preview} .katex`)
    await readingOrder(preview)
    const checkbox = '.candidate-card.active .candidate-top input'
    for (const selected of [false, true]) {
      const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/rich-c1') && JSON.parse(response.request().postData()).patch.selected === selected)
      await clickVisible(checkbox); await saved
      await page.waitForFunction(value => document.querySelector('.candidate-card.active .candidate-top input')?.checked === value && !document.querySelector('.candidate-card.active .candidate-top input')?.disabled && document.querySelector('.collection-primary')?.textContent.includes(value ? '2道' : '1道'), {}, selected)
    }
    await page.$eval('.collection-primary', node => node.scrollIntoView({ block: 'center' }))
    const actionable = await page.$eval('.collection-primary', node => { const rect = node.getBoundingClientRect(); return !node.disabled && rect.top >= 0 && rect.bottom <= innerHeight && node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) })
    assert.equal(actionable, true, 'the original collection action remains reachable and unobscured'); await snapshot('actions')
    assert.equal(writes.some(path => /\/(verify|collect|recognize)$/.test(path)), false, 'reading and editing do not confirm, collect or re-recognize')
    await clickVisible('.photo-header button'); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(new URL(page.url()).searchParams.get('book'), 'list'); assert.deepEqual(errors, [])
  } catch (error) {
    if (page && process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-rich-${width}-${theme}-failed.png`) }).catch(() => {}) }
    throw error
  } finally { await browser.close() }
})

// Synthetic independent questions exercise the rendered API contract, not model segmentation or database persistence.
for (const theme of ['garden', 'smart-blue']) for (const width of [1024, 1440]) test(`five independent choice questions keep their own option cards ${width} ${theme}`, { skip: !base || !chrome, timeout: 45_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const questions = [
    { title: 'We packed ____ umbrella for the walk.', options: ['a', 'an', 'the'] },
    { title: 'The little boat moves very ____.', options: ['quietly', 'green', 'round'] },
    { title: 'There are three ____ near the gate.', options: ['buses', 'bus', 'a bus'] },
    { title: 'Whose bag is this? It is ____.', options: ['mine', 'I', 'me'] },
    { title: '____ they ride bikes? Yes, they ____.', options: ['Can; can', 'Does; does', 'Is; is'] },
  ]
  const candidates = questions.map((question, index) => ({ id: `choices-c${index + 1}`, revision: 1, selected: true, status: 'ready', wrongQuestionId: null, sessionId: null, error: null, verification: null,
    regions: [{ pageId: 'choices-p1', role: 'stem', rect: { x: 80, y: 100 + index * 260, width: 860, height: 230 } }],
    recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' },
    card: { title: question.title, type: 'single_choice', subject: '英语', userAnswer: '', options: question.options.map((content, index) => ({ label: String.fromCharCode(65 + index), content })) },
  }))
  const batch = { id: 'choices-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [{ id: 'choices-p1', order: 0, width: 1024, height: 1536 }], candidates }
  const manifests = [], receipts = [], checks = [], errors = []
  let page
  try {
    page = await browser.newPage(); page.setDefaultTimeout(8000)
    await page.setViewport({ width, height: 900, hasTouch: width < 769 })
    await page.evaluateOnNewDocument(value => { localStorage.setItem('xy-token', 'photo-choice-cards-fixture'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', value) }, theme)
    page.on('pageerror', error => errors.push(error.message))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      try {
        if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
        if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
        if (path.endsWith('/choices-batch') && request.method() === 'GET') return void reply(batch)
        if (path === '/api/student/photo-study/draft') return void reply(null)
        if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return void reply(batch) }
        const candidate = candidates.find(item => path.includes(`/candidates/${item.id}`))
        if (candidate && request.method() === 'PATCH') {
          const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision)
          Object.assign(candidate, body.patch)
          if (body.patch.card) Object.assign(candidate, { status: 'located', recognitionEvidence: null, verification: null })
          candidate.revision++; batch.revision++; return void reply(batch)
        }
        if (path.endsWith('/recognize')) {
          assert.equal(candidate.id, 'choices-c5'); assert.equal(candidate.status, 'located')
          assert.equal(JSON.parse(request.postData()).expectedRevision, candidate.revision)
          candidate.status = 'ready'; candidate.recognitionEvidence = { complete: true, missing: [], answerStatus: 'blank', source: 'user' }
          candidate.revision++; batch.revision++; return void reply(candidate)
        }
        if (path.endsWith('/verify')) {
          const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision)
          assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: candidate.id === 'choices-c5' ? 'user' : 'image' })
          checks.push(candidate.id); candidate.verification = body.verification; candidate.revision++; batch.revision++; return void reply(batch)
        }
        if (path.endsWith('/collect')) {
          const body = JSON.parse(request.postData()); assert.equal(body.expectedBatchRevision, batch.revision); assert.ok(body.requestId)
          assert.deepEqual(body.candidates, candidates.map(item => ({ id: item.id, expectedRevision: item.revision })))
          assert.ok(candidates.every(item => item.selected && item.verification?.structureConfirmed)); assert.equal(manifests.length, 0)
          manifests.push(body)
          for (const [index, item] of candidates.entries()) { item.status = 'collected'; item.wrongQuestionId = 80 + index; item.revision++; receipts.push({ candidateId: item.id, wrongQuestionId: item.wrongQuestionId, error: null }) }
          batch.status = 'completed'; batch.revision++; return void reply(receipts)
        }
        if (path === '/api/student/photo-study/saved-questions' && request.method() === 'GET') return reply([])
        if (path.startsWith('/api/student/photo-study/')) assert.fail(`unexpected photo request ${request.method()} ${path}`)
        return void reply([])
      } catch (error) { errors.push(error.message); return void request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: error.message }) }) }
    })
    async function clickVisible(selector) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const rect = await page.$eval(selector, node => {
          const box = node.getBoundingClientRect(), footer = document.querySelector('.review-footer'), body = document.querySelector('.content-body').getBoundingClientRect()
          const bottom = footer && getComputedStyle(footer).position === 'fixed' && !footer.contains(node) ? footer.getBoundingClientRect().top - 8 : innerHeight
          return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.top, bottom: box.bottom, min: Math.max(0, body.top), max: bottom, hit: node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)), disabled: node.disabled }
        })
        if (rect.top >= rect.min && rect.bottom <= rect.max && rect.hit && !rect.disabled) { await page.mouse.click(rect.x, rect.y); return }
        await page.mouse.move(width - 15, 250); await page.mouse.wheel({ deltaY: rect.top < rect.min ? Math.max(-400, rect.top - rect.min - 20) : Math.min(400, rect.bottom - rect.max + 20) })
        await new Promise(resolve => setTimeout(resolve, 60))
      }
      assert.fail(`ordinary scrolling cannot reach ${selector}`)
    }
    async function screenshot(state) { if (process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-choices-${width}-${theme}-${state}.png`) }) } }
    const trace = step => { if (process.env.PHOTO_REVIEW_TRACE) process.stdout.write(`choice ${width} ${theme}: ${step}\n`) }
    async function refresh() {
      const dialogs = [], accept = dialog => { dialogs.push(dialog.type()); void dialog.accept() }
      page.on('dialog', accept)
      try { await page.reload({ waitUntil: 'domcontentloaded' }) } finally { page.off('dialog', accept) }
      assert.ok(dialogs.every(type => type === 'beforeunload'), 'refresh may confirm leaving a pending viewport save')
    }
    async function assertQuestion(index, options = questions[index].options) {
      await page.waitForFunction(title => document.querySelector('.candidate-card.active .manual-title-preview')?.textContent === title, {}, questions[index].title)
      assert.equal(await page.$$eval('.candidate-card', nodes => nodes.length), 5)
      assert.equal(await page.$$eval('.candidate-detail', nodes => nodes.length), 1)
      assert.deepEqual(await page.$$eval('.manual-option-preview', nodes => nodes.map(node => ({ label: node.querySelector('b').textContent, content: node.querySelector('.manual-rich').textContent }))), options.map((content, index) => ({ label: String.fromCharCode(65 + index), content })), 'only this question contributes its three unique A/B/C options')
      const cards = await page.$$eval('.manual-option-preview', nodes => nodes.map(node => { const box = node.getBoundingClientRect(), parent = node.parentElement.getBoundingClientRect(), style = getComputedStyle(node); return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, parentWidth: parent.width, border: parseFloat(style.borderTopWidth), borderStyle: style.borderTopStyle, radius: parseFloat(style.borderTopLeftRadius), padding: parseFloat(style.paddingLeft), background: style.backgroundColor, questionBackground: getComputedStyle(node.closest('.candidate-card')).backgroundColor, tag: node.tagName, overflow: node.scrollWidth > node.clientWidth + 1 } }))
      for (const [index, card] of cards.entries()) {
        assert.ok(card.border >= 1 && card.borderStyle === 'solid' && card.radius >= 8 && card.padding >= 8, 'each option has a visible card boundary and reading space')
        assert.equal(card.background, card.questionBackground, 'the option surface follows the current question theme')
        assert.equal(card.tag, 'SPAN', 'recognition cards do not introduce answer submission controls')
        assert.ok(card.width > 200 && card.width <= card.parentWidth + 1); assert.equal(card.overflow, false)
        if (index) assert.ok(card.top >= cards[index - 1].bottom + 4, 'options remain separate vertical cards')
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
    }
    const url = `${base}/student/photo-study?mode=collect&batch=choices-batch&returnTo=${encodeURIComponent('/student/wrong-book?book=list&status=all')}`
    await page.goto(url); await page.waitForSelector('.collection-review .manual-options'); await page.waitForSelector('.region-stage img')
    assert.equal(await page.$eval('.app-main-layout', node => node.dataset.studentStyle), theme)
    await page.waitForFunction(() => document.querySelector('.collection-primary')?.textContent.includes('5道'))
    for (let index = 0; index < questions.length; index++) {
      await clickVisible(`.candidate-card:nth-child(${index + 1}) .candidate-summary`); await assertQuestion(index)
      if (index === 0 || index === 4) { await page.$eval('.manual-options', node => node.scrollIntoView({ block: 'center' })); await screenshot(`question-${index + 1}`) }
    }
    trace('edit-open'); await clickVisible('.candidate-card.active .correction-toggle'); await clickVisible('.candidate-card.active .advanced-toggle')
    const editedOption = '.candidate-card.active .card-fields .card-grid:last-of-type label:last-child input'
    trace('option-input'); await clickVisible(editedOption); await page.keyboard.press('Home'); await page.keyboard.down('Shift'); await page.keyboard.press('End'); await page.keyboard.up('Shift'); await page.keyboard.type('Are; are')
    const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/choices-c5') && !!JSON.parse(response.request().postData()).patch.card)
    trace('option-save'); await page.keyboard.press('Tab'); await saved; trace('option-saved')
    await page.waitForFunction(() => !document.querySelector('.save-status') && !document.querySelector('.candidate-card.active .correction-toggle')?.disabled)
    if (batch.viewState?.selectedCandidateId !== 'choices-c5') await page.waitForResponse(response => response.url().endsWith('/presentation') && JSON.parse(response.request().postData()).viewState?.selectedCandidateId === 'choices-c5')
    trace('reload-edited'); await refresh(); await page.waitForSelector('.collection-review .manual-options')
    await assertQuestion(4, ['Can; can', 'Does; does', 'Are; are'])
    assert.deepEqual(candidates.slice(0, 4).map(item => item.card.options.map(option => option.content)), questions.slice(0, 4).map(item => item.options), 'editing question five preserves the other four option sets')
    const checkbox = '.candidate-card.active .candidate-top input'
    trace('selection'); for (const selected of [false, true]) {
      const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/choices-c5') && JSON.parse(response.request().postData()).patch.selected === selected)
      await clickVisible(checkbox); await saved
      await page.waitForFunction(value => document.querySelector('.candidate-card.active .candidate-top input')?.checked === value && !document.querySelector('.collection-primary')?.disabled && document.querySelector('.collection-primary')?.textContent.includes(value ? '5道' : '4道'), {}, selected)
    }
    assert.equal(manifests.length, 0); assert.deepEqual(checks, [], 'switching, editing and selection do not collect or confirm any question')
    trace('collect'); await clickVisible('.collection-primary')
    await reopenCollectedBatch(page,batch.id)
    await page.waitForFunction(() => document.querySelector('.collection-result')?.textContent.replace(/\s/g, '').includes('已加入5题'))
    assert.deepEqual(checks, candidates.map(item => item.id)); assert.equal(manifests.length, 1)
    assert.equal(new Set(manifests[0].candidates.map(item => item.id)).size, 5); assert.equal(new Set(receipts.map(item => item.wrongQuestionId)).size, 5)
    assert.deepEqual(receipts.map(item => item.candidateId), candidates.map(item => item.id)); assert.equal(await page.$('.candidate-list,.collection-primary'), null)
    await refresh(); await page.waitForFunction(() => document.querySelector('.collection-result')?.textContent.replace(/\s/g, '').includes('已加入5题'))
    assert.equal(manifests.length, 1, 'refreshing the saved receipt does not repeat collection'); await screenshot('receipt')
    await clickVisible('.photo-header button'); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(new URL(page.url()).searchParams.get('book'), 'list'); assert.deepEqual(errors, [])
  } catch (error) {
    if (page && process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-choices-${width}-${theme}-failed.png`) }).catch(() => {}) }
    throw error
  } finally { await browser.close() }
})

test('new WrongBook capture enters recognition before and after choosing a notebook', { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(), photoWrites = []
    page.setDefaultTimeout(8000)
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-entry-fixture'); localStorage.setItem('xy-role', 'student') })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (path.startsWith('/api/student/photo-study/') && request.method() !== 'GET') photoWrites.push(path)
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 7, name: '数学', count: 0 }]
        : path === '/api/student/photo-study/draft' ? null
        : path === '/api/student/photo-study/drafts' ? { items: [], nextOffset: null } : []
      return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const chooseNotebook of [false, true]) {
      await page.goto(`${base}/student/wrong-book?book=list&status=all`)
      await page.waitForSelector('.book-workspace')
      if (chooseNotebook) {
        const picker = '.notebook-picker input[role=combobox]'
        await page.waitForSelector(picker, { visible: true }); await page.click(picker); await page.type(picker, '数学')
        await page.waitForFunction(() => [...document.querySelectorAll('.wrongbook-picker-menu [role=option]')].filter(option => option.getBoundingClientRect().height).length === 2)
        assert.deepEqual(await page.$$eval('.wrongbook-picker-menu [role=option]', options => options.filter(option => option.getBoundingClientRect().height).map(option => option.textContent.trim())), ['数学（学科）', '数学（个人本）'])
        await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
        await page.waitForFunction(() => new URL(location.href).searchParams.get('notebook') === '7')
        assert.match(await page.$eval('.notebook-picker', node => node.textContent), /数学/)
      }
      const source = new URL(page.url()), returnTo = source.pathname + source.search
      await page.waitForSelector('.header-actions .capture-action.upload:not(:disabled)', { visible: true })
      assert.equal(await page.$eval('.header-actions .capture-action.upload', button => button.textContent), '录入错题')
      await page.click('.header-actions .capture-action.upload')
      await page.waitForFunction(() => location.pathname === '/student/photo-study')
      await page.waitForSelector('.desktop-upload button:not(:disabled)', { visible: true })
      const target = new URL(page.url())
      assert.equal(target.searchParams.get('notebook'), chooseNotebook ? '7' : null, 'the selected notebook context survives the actual new-capture entry')
      assert.equal(target.searchParams.get('returnTo'), returnTo)
      assert.equal(target.searchParams.get('mode'), 'collect')
      assert.equal(target.searchParams.get('flow'), 'incremental', 'desktop entry uses the confirmed recognition flow')
      assert.equal(target.searchParams.get('collectionStyle'), null)
      assert.equal(target.searchParams.has('batch'), false)
      assert.deepEqual(await page.$$eval('[aria-label="拍题用途"] button', buttons => buttons.map(button => button.textContent.trim())), ['解题', '识别题目'], 'the user can choose either action before uploading')
      assert.equal(await page.$eval('[aria-label="拍题用途"] button:last-child', button => button.getAttribute('aria-pressed')), 'true', 'the WrongBook entry defaults to recognition')
      assert.equal(await page.$eval('input[aria-label="选择题图"]', input => input.multiple), true, 'recognition accepts uploaded pages')
      assert.deepEqual(photoWrites, [], 'opening capture cannot create, recognize, verify or teach a question')
    }
  } finally { await browser.close() }
})

// Teacher photo-study preserves notebook context in its actual creation request.
for (const chooseNotebook of [true, false]) test(`teacher photo-study keeps notebook through upload and collection ${chooseNotebook ? 'selected' : 'unselected'}`, { skip: !base || !chrome, timeout: 30_000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = [], creates = [], uploads = [], manifests = [], handlerErrors = []
 const batch = { id: 'notebook-entry-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'teacher', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 const candidate = { id: 'notebook-entry-c1', revision: 1, regions: [{ pageId: 'notebook-entry-p1', rect: { x: 100, y: 240, width: 800, height: 800 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'notebook-entry-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   try {
    if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: manifests.length }])
    if (path.endsWith('/draft')) return reply(null)
    if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
    if (path.endsWith('/batches') && request.method() === 'POST') { const body = JSON.parse(request.postData()); creates.push(body); calls.push('create'); batch.mode = body.mode; batch.targetNotebookId = body.targetNotebookId; return reply(batch) }
    if (path.endsWith('/pages') && request.method() === 'POST') { assert.equal(path, `/api/student/photo-study/batches/${batch.id}/pages`); uploads.push({ batchId: batch.id, mode: batch.mode, targetNotebookId: batch.targetNotebookId }); calls.push('upload'); batch.pages.push({ id: 'notebook-entry-p1', order: 0, width: 1024, height: 1536 }); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
    if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path.endsWith('/locate')) { assert.equal(JSON.parse(request.postData()).expectedBatchRevision, batch.revision); calls.push('locate'); batch.candidates = [candidate]; batch.revision++; return reply(batch) }
    if (path.endsWith('/acquisition')) { const body = JSON.parse(request.postData()); assert.equal(body.action, 'end'); assert.equal(body.expectedRevision, batch.revision); calls.push('end'); batch.acquisitionStatus = 'ended'; batch.revision++; return reply(batch) }
    if (path.endsWith('/recognize')) { assert.equal(JSON.parse(request.postData()).expectedRevision, candidate.revision); calls.push('recognize'); Object.assign(candidate, { revision: candidate.revision + 1, status: 'ready', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, card: { title: '解方程：$x+3=8$', type: 'short_answer', subject: '数学', options: [], userAnswer: '5' } }); batch.revision++; return reply(candidate) }
    if (path.endsWith('/intention')) { const body = JSON.parse(request.postData()); assert.equal(body.mode, 'collect'); assert.equal(body.expectedRevision, batch.revision); calls.push('intention:collect'); batch.mode = body.mode; batch.revision++; return reply(batch) }
    if (path.endsWith(`/${batch.id}`) && request.method() === 'PATCH') { assert.equal(chooseNotebook, false, 'an inherited notebook needs no corrective PATCH'); const body = JSON.parse(request.postData()); assert.equal(body.targetNotebookId, 7); assert.equal(body.expectedRevision, batch.revision); calls.push('target:7'); batch.targetNotebookId = body.targetNotebookId; batch.revision++; return reply(batch) }
    if (path.endsWith('/verify')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' }); calls.push('verify'); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch) }
    if (path.endsWith('/collect')) { const body = JSON.parse(request.postData()); assert.equal(body.targetNotebookId, chooseNotebook ? 7 : null); assert.equal(body.expectedBatchRevision, batch.revision); assert.deepEqual(body.candidates, [{ id: candidate.id, expectedRevision: candidate.revision }]); assert.ok(body.requestId); assert.ok(candidate.verification?.structureConfirmed); assert.equal(manifests.length, 0, 'one explicit final action writes one collection'); manifests.push(body); calls.push('collect'); candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.status = 'completed'; batch.revision++; return reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }]) }
    if (path.endsWith(`/${batch.id}`) && request.method() === 'GET') return reply(batch)
    if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, batch.revision); batch.viewState = body.viewState; batch.revision++; return reply(batch) }
    if (path === '/api/student/photo-study/saved-questions' && request.method() === 'GET') return reply([])
        if (path.startsWith('/api/student/photo-study/')) assert.fail(`unexpected photo request ${request.method()} ${path}`)
    return reply([])
   } catch (error) { handlerErrors.push(error.message); return request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: error.message }) }) }
  })
  await page.goto(`${base}/student/photo-study?mode=teacher${chooseNotebook ? '&notebook=7' : ''}`)
  await page.waitForSelector('.desktop-upload button:not(:disabled)', { visible: true })
  const entryUrl = page.url(), target = chooseNotebook ? 7 : null
  assert.equal(new URL(entryUrl).searchParams.get('notebook'), chooseNotebook ? '7' : null)
  assert.equal(await page.$eval('.capture-intent button:first-child', button => button.getAttribute('aria-pressed')), 'true')
  assert.deepEqual(calls, [], 'a notebook selection and capture entry do not create a batch')
  await page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'notebook-question.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  await page.waitForSelector('.batch-review .verification button.primary:not(:disabled)')
  const uploadUrl = page.url()
  if (process.env.PHOTO_REVIEW_DIAGNOSTICS) console.log(JSON.stringify({ chooseNotebook, phase: 'upload', entryUrl, uploadUrl, creates, uploads, batch: { id: batch.id, mode: batch.mode, targetNotebookId: batch.targetNotebookId } }))
  assert.equal(creates.length, 1); assert.equal(creates[0].mode, 'teacher'); assert.equal(creates[0].targetNotebookId, target, 'teacher creation preserves the requested notebook context')
  assert.deepEqual(uploads, [{ batchId: batch.id, mode: 'teacher', targetNotebookId: target }])
  assert.equal(new URL(uploadUrl).searchParams.get('batch'), batch.id); assert.equal(new URL(uploadUrl).searchParams.get('mode'), 'teacher'); assert.equal(new URL(uploadUrl).searchParams.get('notebook'), chooseNotebook ? '7' : null)
  assert.deepEqual(calls, ['create', 'upload', 'locate', 'end', 'recognize']); assert.deepEqual(handlerErrors, [])
  const retained = structuredClone({ id: batch.id, pages: batch.pages, candidates: batch.candidates })
  await page.waitForSelector('.capture-intent button:last-child:not(:disabled)', { visible: true }); await page.click('.capture-intent button:last-child')
  await page.waitForFunction(() => document.querySelector('.capture-intent button:last-child')?.getAttribute('aria-pressed') === 'true' && document.querySelector('.capture-intent button:last-child')?.disabled === false)
  assert.equal(batch.mode, 'collect'); assert.equal(batch.targetNotebookId, target); assert.deepEqual({ id: batch.id, pages: batch.pages, candidates: batch.candidates }, retained, 'changing intent retains the same uploaded image and recognized candidate')
  assert.equal(new URL(page.url()).searchParams.get('batch'), batch.id); assert.equal(new URL(page.url()).searchParams.get('notebook'), chooseNotebook ? '7' : null)
  assert.deepEqual(calls, ['create', 'upload', 'locate', 'end', 'recognize', 'intention:collect'], 'switching intent never confirms, teaches, collects or repeats recognition')
  assert.equal(await page.$('.learning-map'), null); assert.equal(await page.$$eval('.region-box', nodes => nodes.length), 1); assert.equal(await page.$$eval('.candidate-summary', nodes => nodes.length), 1)
  assert.equal(await page.$('.target-row'), null, '收录前不要求选择归档容器')
  await page.waitForSelector('.collection-primary:not(:disabled)', { visible: true })
  assert.equal(calls.some(call => ['verify', 'teacher', 'collect'].includes(call)), false)
  const collectionUrl = page.url()
  await page.click('.collection-primary')
  async function assertReceipt() {
   await page.waitForFunction(() => document.querySelector('.collection-result[aria-label="收录结果"]')?.textContent.replace(/\s/g, '').includes('已加入1题') && document.querySelector('.collection-result-actions button:first-child')?.disabled === false)
   assert.equal(await page.$('.candidate-list,.collection-primary,.capture-intent'), null); assert.equal(await page.$eval('.collection-result-actions button:first-child', button => button.textContent.trim()), '查看错题本')
   assert.equal(new URL(page.url()).searchParams.get('batch'), batch.id); assert.equal(batch.candidates[0].wrongQuestionId, 42); assert.equal(batch.targetNotebookId, target); assert.equal(await page.$('[aria-label="归档已收录错题"]'), null); assert.deepEqual(handlerErrors, [])
  }
  await reopenCollectedBatch(page, batch.id)
  await assertReceipt(); assert.equal(manifests.length, 1); assert.deepEqual(calls.slice(-2), ['verify', 'collect'])
  const refreshDialogs = [], acceptRefresh = dialog => { refreshDialogs.push(dialog.type()); void dialog.accept() }
  page.on('dialog', acceptRefresh)
  try { await page.reload({ waitUntil: 'domcontentloaded' }); await assertReceipt() } finally { page.off('dialog', acceptRefresh) }
  assert.ok(refreshDialogs.every(type => type === 'beforeunload')); assert.equal(manifests.length, 1, 'refreshing the authoritative receipt does not recollect'); assert.equal(calls.filter(call => call === 'verify').length, 1); assert.equal(calls.includes('teacher'), false)
  if (process.env.PHOTO_REVIEW_DIAGNOSTICS) console.log(JSON.stringify({ chooseNotebook, phase: 'receipt', collectionUrl, refreshUrl: page.url(), creates, uploads, manifests, calls, refreshDialogs, batch: { id: batch.id, targetNotebookId: batch.targetNotebookId, status: batch.status, wrongQuestionId: candidate.wrongQuestionId } }))
 } finally { await browser.close() }
})

async function assertIndependentLearning(page, sessionId, batchId, candidateId) {
 await page.waitForFunction(id => location.pathname === `/student/photo-study/sessions/${id}`, {}, sessionId)
 await page.waitForSelector('.photo-session-coach:not(.is-embedded) .learning-panel .learning-map')
 await page.waitForFunction(() => { const image = document.querySelector('.photo-session-coach .workspace > aside .preview img'); return image?.complete && image.naturalWidth > 0 })
 const url = new URL(page.url())
 assert.equal(url.pathname, `/student/photo-study/sessions/${sessionId}`)
 assert.equal(url.searchParams.get('returnTo'), `/student/photo-study?batch=${batchId}&candidate=${candidateId}`)
 assert.equal(url.searchParams.get('candidate'), candidateId)
 assert.equal(await page.$('.photo-study, .capture-intent, .capture-toolbar, .capture-pages, .inline-correction'), null, 'learning opens separately from capture, recognition and image-upload controls')
 assert.equal(await page.$eval('.coach-back', button => button.getAttribute('aria-label')), '返回本次上传')
 assert.match(await page.$eval('.coach-back', button => button.textContent), /^←\s*本次上传$/)
 assert.deepEqual(await page.$$eval('[aria-label="错题学习目录"] > button', buttons => buttons.map(button => button.textContent.replace(/^\s*\d+\s*/, '').trim())), ['学习地图', '费曼（可选）', '变式练习'])
 assert.equal(await page.$eval('[aria-label="错题学习目录"] > button:first-child', button => button.getAttribute('aria-current')), 'step')
 assert.equal(await page.$('.reflection-save'), null, '本次错题辅导在变式作答后完成，不再提供反思步骤')
 await page.waitForSelector('.learning-panel textarea[aria-label="给教练的消息"]')
 const layout = await page.evaluate(() => {
  const learning = document.querySelector('.learning-panel').getBoundingClientRect(), original = document.querySelector('.photo-session-coach .workspace > aside').getBoundingClientRect(), voice = document.querySelector('.input-row textarea').getBoundingClientRect(), back = document.querySelector('.coach-back').getBoundingClientRect(), steps = document.querySelector('.phase-steps').getBoundingClientRect()
  return { width: innerWidth, originalRight: original.right, learningLeft: learning.left, backRight: back.right, stepsLeft: steps.left, conversationOverflow: getComputedStyle(document.querySelector('.conversation')).overflowY, horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1, voiceWidth: voice.width, voiceHeight: voice.height }
 })
 assert.equal(layout.conversationOverflow, 'auto', 'the separate learning conversation remains scrollable')
 assert.equal(layout.horizontalOverflow, false, 'the separate learning page fits the viewport')
 assert.ok(layout.voiceWidth >= 44 && layout.voiceHeight >= 44, 'the voice entrance retains a full touch target')
 if (layout.width >= 900) { assert.ok(layout.originalRight <= layout.learningLeft, 'desktop keeps the original question on the left and learning on the right'); assert.ok(layout.backRight <= layout.stepsLeft, 'the original upload return stays at the upper left beside the three learning steps') }
}
for (const flow of ['desktop', 'teacher-desktop', 'manual-desktop', 'single-desktop', 'incomplete-desktop']) test(`two-entry acquisition and explicit verification ${flow}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const mobile = flow.endsWith('mobile'), manual = flow.startsWith('manual'), teacherIntent = flow.startsWith('teacher'), incomplete = flow.startsWith('incomplete'), single = incomplete || flow.startsWith('single')
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = [], initialMode = manual ? 'collect' : 'teacher'
 const sampleTitles = { c1: '解方程：$2x + 3 = 11$。', c2: '求函数 $f(x) = x^2 - 4x + 3$ 的最小值。' }
 let uploadPng = png
 let batch = { id: 'new-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: initialMode, collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000)
  await page.setViewport({ width: mobile ? 390 : 1440, height: mobile ? 844 : 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  if (teacherIntent) uploadPng = await page.evaluate(() => {
   const sheet = document.createElement('canvas'); sheet.width = 1024; sheet.height = 1536
   const ctx = sheet.getContext('2d')
   ctx.fillStyle = '#fffdf8'; ctx.fillRect(0, 0, sheet.width, sheet.height)
   ctx.fillStyle = '#28352e'; ctx.font = '42px sans-serif'; ctx.fillText('数学 · 拍题验收样题', 100, 140)
   ctx.font = '34px sans-serif'; ctx.fillText('1. 解方程：2x + 3 = 11。', 135, 345)
   ctx.fillText('2. 求函数 f(x) = x² − 4x + 3 的最小值。', 135, 1205)
   return sheet.toDataURL('image/png').split(',')[1]
  })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({ id: `p${batch.pages.length + 1}`, order: batch.pages.length, width: 1024, height: 1536 }); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(uploadPng, 'base64') })
   if (path.endsWith('/batches') && request.method() === 'POST') { assert.equal(JSON.parse(request.postData()).mode, initialMode); return reply(batch) }
   if (path.endsWith('/intention')) { calls.push('intention'); batch.mode = JSON.parse(request.postData()).mode; batch.revision++; batch.decisionRevision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { const action = JSON.parse(request.postData()).action; calls.push(action); batch.acquisitionStatus = action === 'end' ? 'ended' : 'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/candidates') && request.method() === 'POST') { calls.push('manual-region'); batch.candidates = [{ id: 'manual', revision: 1, regions: JSON.parse(request.postData()).regions, selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/transcribe')) { assert.equal(manual, true); const pageId = path.split('/').at(-2); batch.pages.find(page => page.id === pageId).agent = { status: 'failed', requestId: JSON.parse(request.postData()).requestId, deadlineAt: new Date().toISOString(), message: '请人工框选题目' }; batch.revision++; return reply(batch) }
   if (path.endsWith('/locate')) { calls.push('locate'); if (!calls.includes('end')) assert.equal(batch.acquisitionStatus, 'collecting', 'upload locates while collection stays open'); if (manual) return request.respond({ status: 422, contentType: 'application/json', body: JSON.stringify({ code: 422, message: '未能自动框出题目' }) }); const pageId = path.split('/').at(-2); if (single && !batch.candidates.length) batch.candidates = [{ id: 'c1', revision: 1, regions: batch.pages.map(page => ({ pageId: page.id, rect: { x: 100, y: 240, width: 800, height: 800 } })), selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }]; else if (!single && !batch.candidates.some(candidate => candidate.regions.some(region => region.pageId === pageId))) batch.candidates.push({ id: `c${pageId.slice(1)}`, revision: 1, regions: [{ pageId, rect: { x: 100, y: 240, width: 800, height: 800 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }); if (teacherIntent && batch.candidates.length === 1) batch.candidates.push({ ...batch.candidates[0], id: 'c2', regions: [{ pageId, rect: { x: 100, y: 1100, width: 800, height: 350 } }] }); batch.revision++; return reply(batch) }
   if (request.method() === 'PATCH' && path.includes('/candidates/')) { const candidate = batch.candidates.find(item => path.includes(item.id)); Object.assign(candidate, JSON.parse(request.postData()).patch); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); const candidate = batch.candidates.find(item => path.includes(item.id)); Object.assign(candidate, { revision: candidate.revision + 1, status: incomplete ? 'needs_review' : 'ready', recognitionEvidence: { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'not_provided', source: 'image' }, card: { title: teacherIntent ? sampleTitles[candidate.id] : `测试题 ${candidate.id}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }); batch.revision++; return reply(candidate) }
   if (path.endsWith('/structure')) { calls.push('structure'); const body = JSON.parse(request.postData()); assert.equal(body.groups.length, 1); assert.equal(body.candidates.length, 2); batch.candidates = [{ ...batch.candidates[0], id: 'merged', revision: 1, status: 'located', card: null, regions: body.groups[0].regions }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/verify')) { const verification = JSON.parse(request.postData()).verification; if (teacherIntent || single) assert.deepEqual(verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'not_provided', source: 'image' }); calls.push('verify'); const candidate = batch.candidates.find(item => path.includes(item.id)); candidate.verification = verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { const candidate = batch.candidates.find(item => path.includes(item.id)); if (!teacherIntent && !single) assert.equal(candidate.selected, false); assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed); assert.equal(candidate.wrongQuestionId, null); calls.push('teacher'); candidate.sessionId = teacherIntent && candidate.id === 'c1' ? '22222222-2222-4222-8222-222222222222' : '11111111-1111-4111-8111-111111111111'; return reply({ sessionId: candidate.sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/coaching')) return reply({ sessionId: path.split('/').at(-2), wrongQuestionId: null, version: 1, phase: 'guide', question: { title: batch.candidates.find(item => item.sessionId === path.split('/').at(-2))?.card?.title || '测试题 merged', hasSourceImage: false }, messages: [], learningMap: { content: '未收录题学习地图' } })
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); if (body.viewState) batch.viewState = body.viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/new-batch')) return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=${initialMode}`)
  await page.waitForSelector(mobile ? '.photo-camera' : '.desktop-upload')
  assert.equal(await page.$('.mode-switch, .desktop-modes, .source-name'), null, 'capture has no mode selector or naming form')
  async function upload(count) {
   if (mobile && !await page.$('.photo-camera')) { await page.click('.capture-toolbar > button'); await page.waitForSelector('.photo-camera') }
   await page.evaluate((png, count, mobile) => { const transfer = new DataTransfer(); for (let i = 0; i < count; i++) transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], `q${i}.png`, { type: 'image/png' })); const input = document.querySelector(mobile ? '.photo-camera input[type=file]' : 'input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, uploadPng, count, mobile)
  }
  assert.equal(await page.$('[aria-label="识别范围"]'), null, 'upload does not ask for a single or multiple question mode')
  const screenshots = teacherIntent ? process.env.PHOTO_REVIEW_SCREENSHOTS : undefined
  async function shot(name) { if (screenshots) { mkdirSync(screenshots, { recursive: true }); await page.screenshot({ path: join(screenshots, `photo-solve-${name}.png`) }) } }
  await shot('upload')
  await upload(teacherIntent ? 1 : 2)
  await page.waitForFunction(manual => {
   const image = document.querySelector('.region-picker img')
   const target = document.querySelector(manual ? '.simple-empty button' : '.region-box.active')
   return image?.complete && image.naturalWidth > 0 && document.querySelector('.capture-toolbar > button')?.disabled === false && target?.disabled === false
  }, {}, manual)
  if (!manual) await page.waitForSelector('.inline-study .manual-title-preview')
  if (!manual && !teacherIntent && !single) {
   assert.equal(calls.filter(call => call === 'recognize').length, 1, 'only the visible question is recognized before switching')
   await page.click('.capture-intent button:last-child'); await page.waitForSelector('.capture-recognize:not(:disabled)')
   assert.equal(calls.filter(call => call === 'recognize').length, 1, 'switching intent does not start recognition')
   await page.click('.capture-recognize')
  }
  if (!manual && !teacherIntent) await page.waitForFunction(({count,single})=>document.querySelectorAll(single?'.manual-title-preview':'.candidate-summary').length===count&&document.querySelector('.region-box.active')?.disabled===false,{},{count:single?1:2,single})
  assert.equal(batch.pages.length, teacherIntent ? 1 : 2)
  assert.equal(calls.filter(call => call === 'upload').length, teacherIntent ? 1 : 2)
  assert.equal(calls.filter(call => call === 'locate').length, manual ? 0 : single || teacherIntent ? 1 : 2)
  assert.equal(calls.some(call => ['teacher', 'verify'].includes(call)), false, 'upload never infers the human review or opens learning')
  assert.equal(batch.acquisitionStatus, manual ? 'collecting' : 'ended')
  assert.equal(calls.filter(call => call === 'recognize').length, manual ? 0 : single || teacherIntent ? 1 : 2)
  if (mobile) assert.equal(await page.$('.photo-camera'), null, 'successful upload closes camera and reveals the image directly')
  assert.deepEqual(await page.$$eval('.capture-intent button', nodes => nodes.map(node => node.textContent)), ['解题', '识别题目'])
  assert.equal(await page.$('.learning-map'), null, 'review precedes learning')
  if (manual) {
   await page.click('.simple-empty button'); await page.waitForSelector('.capture-recognize:not(:disabled)')
   assert.equal(calls.includes('manual-region'), true); assert.equal(calls.includes('verify'), false)
   await page.click('.capture-recognize'); await page.waitForSelector('.page-switch button:nth-child(2)'); await page.click('.page-switch button:nth-child(2)'); await page.waitForSelector('.manual-title-preview')
   assert.equal(calls.filter(call => call === 'end').length, 1); assert.equal(calls.filter(call => call === 'recognize').length, 1); assert.equal(calls.includes('teacher'), false); assert.equal(batch.candidates[0].wrongQuestionId, null); assert.equal(calls.includes('verify'), false)
   assert.equal(await page.$('.verification'), null, 'collection presents one final confirmation rather than a per-question confirmation stop'); return
  }
  if (teacherIntent) {
   assert.match(await page.$eval('.manual-title-preview', node => node.textContent), /解方程/)
   assert.equal(batch.candidates[1].card, null)
   await shot('first')
   await page.click('.solve-question-nav button:nth-child(2)')
   await page.waitForFunction(() => document.querySelector('.manual-title-preview')?.textContent.includes('最小值') && !document.querySelector('.verification button.primary')?.disabled)
   assert.match(await page.$eval('.region-box.active', node => node.getAttribute('aria-label')), /第 2 题/)
   await shot('second')
   assert.equal(calls.filter(c => c === 'recognize').length, 2)
   assert.equal(calls.some(call => ['teacher', 'verify'].includes(call)), false)
   await page.click('.verification button.primary')
   await assertIndependentLearning(page, '11111111-1111-4111-8111-111111111111', batch.id, 'c2')
   await shot('coach')
   await page.click('.coach-back')
   await page.waitForSelector('.solve-question-nav button:not(:disabled)')
   await page.waitForSelector('.region-box[aria-label="核对第 1 题"]:not(:disabled)')
   assert.equal(await page.$eval('.solve-question-nav button:nth-child(2)', node => node.getAttribute('aria-pressed')), 'true')
   await shot('return')
   await page.click('.region-box[aria-label="核对第 1 题"]')
   await page.waitForFunction(() => document.querySelector('.manual-title-preview')?.textContent.includes('解方程') && !document.querySelector('.verification button.primary')?.disabled)
   assert.equal(calls.filter(c => c === 'teacher').length, 1, 'switching back to the first question does not open a coach')
   await page.click('.verification button.primary')
   await assertIndependentLearning(page, '22222222-2222-4222-8222-222222222222', batch.id, 'c1')
   assert.equal(calls.filter(c => c === 'recognize').length, 2, 'switching to a recognized question reuses its card')
   assert.equal(batch.candidates.length, 2)
   assert.ok(batch.candidates.every(item => item.wrongQuestionId === null && item.sessionId))
   return
  }
  if (single) {
   assert.match(await page.$eval('.manual-answer-preview', node => node.textContent), /原作答.*未识别到原作答，可修改补录/, 'missing original-answer recognition is explicit and does not guess an answer')
   assert.equal(batch.mode, 'teacher'); assert.equal(batch.candidates.length, 1); assert.equal(calls.includes('verify'), false); assert.equal(calls.includes('teacher'), false)
   assert.equal(await page.$eval('.verification button.primary', button => button.disabled), incomplete)
   if (incomplete) {
    await page.click('.verification button.primary'); assert.equal(calls.includes('verify'), false)
    assert.match(await page.$eval('.verification [role=alert]', node => node.textContent), /必要图表/)
    await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click())
    await page.waitForSelector(mobile ? '.photo-camera' : '.capture-pages'); await upload(1)
    await page.waitForFunction(()=>document.querySelectorAll('.capture-thumbnails button').length===3&&document.querySelector('.capture-thumbnails button:last-child')?.getAttribute('aria-pressed')==='true'&&document.querySelector('.capture-toolbar > button:last-child')?.disabled===false&&document.querySelector('.region-stage img')?.complete)
    assert.equal(await page.$('.inline-study,.learning-map'),null,'an empty supplemental page cannot automatically reopen the old incomplete question');assert.equal(batch.candidates[0].status,'needs_review');assert.equal(batch.candidates[0].verification,undefined)
    assert.equal(batch.pages.length, 3); assert.equal(batch.candidates.length, 1); assert.equal(batch.id, 'new-batch'); assert.equal(calls.includes('teacher'), false)
   } else { await page.click('.verification button.primary'); await assertIndependentLearning(page, '11111111-1111-4111-8111-111111111111', batch.id, 'c1'); assert.deepEqual(calls.slice(-2), ['verify', 'teacher']) }
   return
  }
  assert.equal(batch.mode, 'collect'); assert.equal(await page.$('.source-filter, .region-tools, .verification'), null, 'ordinary collection keeps advanced checks collapsed and one final confirmation')
  assert.equal(await page.$('.target-row select'), null, '错题本归档在收录后进行')
  assert.equal(await page.$$eval('.candidate-summary', nodes => nodes.length), 2, 'both recognized questions remain in the compact list'); assert.equal(await page.$$eval('.candidate-detail',nodes=>nodes.length),1, 'only the current recognition result expands')
  assert.equal(calls.includes('verify'), false); assert.equal(calls.includes('teacher'), false)
  await page.$eval('.correction-toggle', button => button.scrollIntoView({ block: 'center' })); await page.click('.correction-toggle'); await page.waitForSelector('.card-fields'); await page.$eval('.advanced-toggle', button => button.scrollIntoView({ block: 'center' })); await page.click('.advanced-toggle'); await page.waitForSelector('.structure-choices')
  await page.click('.structure-choices label:first-child input'); await page.click('.structure-choices label:last-child input'); await page.click('[data-testid=merge-photo-questions]')
  await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 1)
  await page.click('.candidate-detail > .card-actions:last-child button')
  await page.waitForFunction(() => document.querySelector('.card-fields textarea')?.value === '测试题 merged' && document.querySelector('.correction-toggle')?.disabled === false)
  assert.equal(await page.$eval('.advanced-toggle', button => button.getAttribute('aria-expanded')), 'true', 'merging preserves the explicitly opened advanced editor')
  await page.waitForSelector('[aria-label="核对题目完整性"]')
  assert.equal(calls.includes('structure'), true)
  assert.equal(await page.$eval('.verification button', node => node.disabled), true, 'advanced verification still requires both explicit checks')
  assert.equal(await page.$('.verification button.primary'), null, 'collection keeps learning out of its per-question advanced actions')
  await page.click('.candidate-top > label input'); await page.waitForFunction(() => !document.querySelector('.candidate-top > label input')?.checked && !document.querySelector('.verification input[type=checkbox]')?.disabled)
  await page.click('.verification input[type=checkbox]'); await page.click('.verification label:last-of-type input')
  assert.equal(await page.$eval('.verification button', node => node.disabled), false)
  assert.equal(calls.some(call => ['verify', 'teacher'].includes(call)), false, 'checking the fields does not itself confirm or teach')
  await page.click('.correction-toggle'); await page.click('.capture-intent button:first-child')
  await page.waitForFunction(() => document.querySelector('.capture-intent button:first-child')?.getAttribute('aria-pressed') === 'true' && document.querySelector('.verification button.primary')?.disabled === false)
  assert.equal(batch.mode, 'teacher'); assert.equal(batch.candidates[0].selected, false)
  assert.equal(calls.some(call => ['verify', 'teacher'].includes(call)), false, 'switching the purpose retains the uncollected question without confirming it')
  await page.click('.verification button.primary'); await assertIndependentLearning(page, '11111111-1111-4111-8111-111111111111', batch.id, 'merged'); assert.match(await page.$eval('.learning-map', node => node.textContent), /未收录题学习地图/)
  assert.equal(batch.candidates[0].wrongQuestionId, null); assert.equal(batch.candidates[0].selected, false); assert.match(new URL(page.url()).pathname, /photo-study\/sessions\//)
  assert.deepEqual(calls.slice(-2), ['verify', 'teacher'])
 } finally { await browser.close() }
})

test('single uploaded question recognizes automatically and enters the independent learning route only after review', { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111', calls = []
 const candidate = { id: 'direct-c1', revision: 1, regions: [{ pageId: 'direct-p1', rect: { x: 100, y: 240, width: 800, height: 800 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }
 const batch = { id: 'direct-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'teacher', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/batches') && request.method() === 'POST') return reply(batch)
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({id:`direct-p${batch.pages.length+1}`,order:batch.pages.length,width:1024,height:1536}); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   if (path.endsWith('/locate')) { calls.push('locate'); if(batch.pages.length===1)batch.candidates=[candidate]; batch.revision++; return reply(batch) }
   if(path.endsWith('/acquisition')){const action=JSON.parse(request.postData()).action;assert.ok(['end','resume'].includes(action));if(action==='resume')assert.equal(candidate.sessionId,sid,'supplemental capture resumes the acquisition after a learned question');else assert.equal(candidate.sessionId,undefined,'only the initial unlearned question ends acquisition automatically');calls.push(action);batch.acquisitionStatus=action==='end'?'ended':'collecting';batch.revision++;return reply(batch)}
   if (path.endsWith('/recognize')) { calls.push('recognize'); Object.assign(candidate, { revision: candidate.revision + 1, status: 'ready', recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' }, referenceAnswer:{value:'尚未核对的参考答案',source:'model_reference'},card: { title: '解方程：$2(x+3)=14$', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }); batch.revision++; return reply(candidate) }
   if (path.endsWith('/verify')) { const body = JSON.parse(request.postData()); assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' }); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); calls.push('verify'); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.deepEqual(candidate.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' }); calls.push('teacher'); candidate.sessionId = sid; return reply({ sessionId: sid, wrongQuestionId: null }) }
   if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: '解方程：$2(x+3)=14$', hasSourceImage: false }, messages: [], learningMap: { content: '先两边同除以 2，再减去 3。' } })
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); if (body.viewState) batch.viewState = body.viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/direct-batch') && request.method() === 'GET') return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study`)
  await page.waitForSelector('.desktop-upload')
  await page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'one-question.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  await page.waitForSelector('.batch-review .verification button.primary:not(:disabled)')
  assert.deepEqual(calls, ['upload', 'locate', 'end', 'recognize'], 'one question is recognized without a box click or implicit review')
  assert.match(await page.$eval('.manual-answer-preview', node => node.textContent), /原作答.*未识别到原作答，请核对原图/, 'a model blank observation cannot confirm that the original source answer is empty')
  await page.setViewport({ width: 1440, height: 900 })
  assert.equal(await page.$eval('.correction-toggle', button => button.getAttribute('aria-expanded')), 'false')
  assert.equal(await page.$('.card-fields'), null)
  assert.equal(await page.$('.learning-map,.photo-session-coach'),null);assert.doesNotMatch(await page.$eval('.batch-review',node=>node.textContent),/尚未核对的参考答案/,'the review does not expose an answer before confirmation')
  await page.click('.verification button.primary')
  await assertIndependentLearning(page, sid, batch.id, candidate.id)
  assert.match(await page.$eval('.learning-map', node => node.textContent), /先两边同除以 2/)
  assert.equal(await page.$('.verification'), null, 'completed review gives way to the four-step learning workspace')
  assert.deepEqual(calls,['upload','locate','end','recognize','verify','teacher'])
  await page.click('.coach-back'); await page.waitForSelector('.batch-review .candidate-detail')
  assert.equal(new URL(page.url()).pathname, '/student/photo-study'); assert.equal(new URL(page.url()).searchParams.get('batch'), batch.id); assert.equal(new URL(page.url()).searchParams.get('candidate'), candidate.id)
  assert.equal(await page.$('.photo-session-coach'), null, 'returning to review closes the independent learning page')
  assert.deepEqual(calls,['upload','locate','end','recognize','verify','teacher'], 'returning to review cannot infer another confirmation or learning request')
  const uploads=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith('/pages'))
  const chooser=page.waitForFileChooser();await page.click('.capture-toolbar > button:last-child');await (await chooser).accept([fileURLToPath(fixture)]);await uploads
  await page.waitForFunction(()=>document.querySelectorAll('.capture-thumbnails button').length===2&&!document.querySelector('.capture-toolbar > button:last-child')?.disabled)
  assert.equal(batch.pages.length,2);assert.deepEqual(calls,['upload','locate','end','recognize','verify','teacher','resume','upload','locate'],'adding an empty page cannot resume or reconfirm the previous learned question')
  assert.equal(await page.$('.learning-map'),null,'an empty newly uploaded page does not show the old session')

 } finally { await browser.close() }
})

for (const collected of [false, true]) test(`all upload sources restore the same learning session ${collected ? 'after collection' : 'before collection'}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111', presentations = [], teachers = []
 let delayPresentation = false
 const batch = { id: 'source-batch', name: '本次上传', revision: 4, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'teacher', collectionStyle: 'batch', targetNotebookId: collected ? 7 : null, status: collected ? 'completed' : 'draft', pages: [{ id: 'p1', order: 0, width: 1, height: 1 }], candidates: [1, 2].map(n => ({ id: `c${n}`, revision: 3, sessionId: n === 1 ? sid : null, regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], selected: false, status: collected ? 'collected' : 'ready', card: { title: `保留原题 ${n}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, wrongQuestionId: collected ? 40 + n : null, error: null, verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' } })) }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/photo-study/batches')) return reply({ items: [batch], nextOffset: null })
   if (path.endsWith('/source-batch')) return reply(batch)
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); presentations.push(body); if (body.viewState) batch.viewState = body.viewState; if (body.name) batch.name = body.name; if (body.candidateIds) batch.candidates = body.candidateIds.map(id => batch.candidates.find(item => item.id === id)); batch.revision++; if (delayPresentation && body.viewState) return setTimeout(() => reply(batch), 600); return reply(batch) }
   if (path.endsWith('/structure')) { const body = JSON.parse(request.postData()); assert.equal(body.allowProtectedRevision, true); assert.equal(body.candidates.length, collected ? 2 : 1); batch.status = 'draft'; batch.candidates = [{ ...batch.candidates.find(item => item.id === 'c1'), id: 'successor', revision: 1, status: 'located', card: null, sessionId: null, wrongQuestionId: null, verification: null, regions: body.groups[0].regions }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { teachers.push(JSON.parse(request.postData())); return reply({ sessionId: sid, wrongQuestionId: collected ? 41 : null }) }
   if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: collected ? 41 : null, version: 1, phase: 'guide', question: { title: '保留原题 1', hasSourceImage: false }, messages: [], learningMap: { content: '保留学习地图' } })
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   if (path.endsWith('/draft')) return reply(null)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/wrong-book`); await page.waitForSelector('.header-actions .source-history-toggle'); await page.click('.header-actions .source-history-toggle'); await page.waitForSelector('.source-group'); await page.click('.source-group')
  await page.waitForSelector('.candidate-detail'); assert.match(await page.$eval('.candidate-detail', node => node.textContent), /继续学习/)
  await page.evaluate(() => { document.querySelector('.photo-study').style.minHeight = '2500px'; const container = document.querySelector('.content-body'); container.scrollTop = 300; container.dispatchEvent(new Event('scroll')) })
  await page.waitForFunction(() => !document.querySelector('.notice[role=status]')?.textContent.includes('正在保存'))
  await new Promise(resolve => setTimeout(resolve, 1500))
  const stateWrites = presentations.filter(body => body.viewState).length
  await page.evaluate(() => { const container = document.querySelector('.content-body'); for (let i = 0; i < 8; i++) container.dispatchEvent(new Event('scroll')) })
  await new Promise(resolve => setTimeout(resolve, 1500))
  assert.equal(presentations.filter(body => body.viewState).length, stateWrites, 'unchanged scroll events must not write presentation again')
  delayPresentation = true
  const positionRequest = position => request => request.url().endsWith('/presentation') && JSON.parse(request.postData()).viewState?.scrollTop === position
  const firstPositionWrite = page.waitForRequest(positionRequest(450))
  await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 450 })
  await firstPositionWrite
  const finalPositionWrite = page.waitForResponse(response => positionRequest(650)(response.request()))
  await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 650 })
  assert.equal((await finalPositionWrite).status(), 200)
  await page.waitForFunction(() => { const edit = document.querySelector('.correction-toggle'); return edit && !edit.disabled })
  assert.equal(batch.viewState.scrollTop, 650, 'scroll changed during a write must be saved after that response')
  assert.equal(presentations.filter(body => body.viewState).length - stateWrites, 2, 'each changed position writes once')
  delayPresentation = false


  assert.equal(await page.$('.source-name'), null); assert.equal(batch.name, '本次上传'); await page.click('.correction-toggle'); await page.waitForSelector('.advanced-toggle'); await page.click('.advanced-toggle'); await page.waitForSelector('.source-filter')
  await page.click('.candidate-card:first-child > .card-actions button:last-child'); await page.waitForFunction(() => document.querySelector('.candidate-card:last-child textarea')?.value === '保留原题 1'); await page.click('.candidate-card:first-child .candidate-title'); await page.waitForFunction(() => document.querySelector('.candidate-card:first-child textarea')?.value === '保留原题 2')
  assert.equal(batch.candidates.find(item => item.id === 'c1').sessionId, sid); assert.equal(presentations.filter(body => body.name || body.candidateIds).length, 1)
  await page.click('.candidate-card:last-child .candidate-title'); await page.select('.source-filter select', 'learned')
  await page.$$eval('.candidate-detail button', buttons => buttons.find(button => button.textContent.trim() === '继续学习').click())
  await assertIndependentLearning(page, sid, batch.id, 'c1'); assert.match(await page.$eval('.learning-map', node => node.textContent), /保留学习地图/); assert.match(await page.$eval('.photo-session-coach .workspace > aside', node => node.textContent), /保留原题 1/)
  assert.equal(teachers.length, 1); assert.equal(teachers[0].expectedRevision, 3)
  await page.click('.coach-back'); await page.waitForSelector('.candidate-detail'); assert.equal(new URL(page.url()).pathname, '/student/photo-study'); assert.equal(new URL(page.url()).searchParams.get('batch'), batch.id); assert.equal(new URL(page.url()).searchParams.get('candidate'), 'c1'); if(!await page.$('.source-filter')) { if(!await page.$('.advanced-toggle'))await page.click('.correction-toggle'); await page.click('.advanced-toggle') }; await page.waitForSelector('.source-filter'); assert.match(await page.$eval('.candidate-detail textarea', node => node.value), /保留原题 1/); assert.equal(await page.$eval('.source-filter select', node => node.value), 'learned'); assert.equal(batch.viewState.filter, 'learned')
  assert.equal(await page.$eval('.candidate-detail textarea', node => node.readOnly), true)
  if (collected) { await page.click('.structure-choices label:first-child input'); await page.click('.structure-choices label:last-child input') }
  const requestCorrection = () => collected ? page.click('[data-testid=merge-photo-questions]') : page.$$eval('.candidate-detail button', buttons => buttons.find(button => button.textContent.trim() === '纠正识别').click())
  await requestCorrection(); await page.waitForSelector('[aria-label="确认纠正识别"]'); await page.click('[aria-label="确认纠正识别"] button:first-of-type')
  assert.equal(batch.candidates.find(item => item.id === 'c1').sessionId, sid)
  await requestCorrection(); await page.click('[aria-label="确认纠正识别"] button:last-of-type'); await page.waitForFunction(() => !document.querySelector('.candidate-detail textarea'))
  assert.equal(batch.candidates[0].sessionId, null); assert.equal(batch.candidates[0].verification, null); assert.equal(await page.$('.verification'), null)
 } finally { await browser.close() }
})

for (const mobile of [false]) for (const initialCount of [1, 3]) test(`saved region crop layout ${mobile ? 'mobile' : 'desktop'} ${initialCount} images`, { skip: !base || !chrome, timeout: 40000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = [], savedRegions = []
 const batch = { id: 'layout-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 // Legacy rectangle drafts remain editable after the whole-page entry switches.
 batch.acquisitionStatus = 'ended'
 for (let pageNumber = 1; pageNumber <= initialCount; pageNumber++) {
  const pageId = `p${pageNumber}`; batch.pages.push({ id: pageId, order: pageNumber - 1, width: 1024, height: 1536 })
  for (const [index, rect] of [{ x: 60, y: 140, width: 720, height: 420 }, { x: 60, y: 650, width: 720, height: 400 }].entries()) batch.candidates.push({ id: `${pageId}-q${index + 1}`, revision: 1, regions: [{ pageId, rect }], selected: true, status: 'ready', card: { title: `试卷题 ${pageId}-${index + 1}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' }, wrongQuestionId: null, error: null })
 }
 batch.viewState = { pageId: `p${initialCount}`, selectedCandidateId: `p${initialCount}-q1` }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000)
  await page.setViewport({ width: mobile ? 390 : 1440, height: mobile ? 844 : 900, hasTouch: mobile })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/batches') && request.method() === 'POST') return reply(batch)
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({ id: `p${batch.pages.length + 1}`, order: batch.pages.length, width: 1024, height: 1536 }); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/transcribe')) {
    const pageId = path.split('/').at(-2), assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
    batch.pages.find(page => page.id === pageId).agent = { status: 'ready', requestId: JSON.parse(request.postData()).requestId, deadlineAt: new Date().toISOString(), message: null }
    batch.candidates.push({ id: `${pageId}-whole`, revision: 1, regions: [], source: { kind: 'whole_page', pageId, questionKey: 'q1', questionNo: '1' }, review: { model: assessment, current: assessment, decision: 'pending' }, selected: false, status: 'source_ready', card: { title: '新页题目', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, wrongQuestionId: null, error: null })
    batch.revision++; return reply(batch)
   }
   if (path.endsWith('/locate')) {
    assert.equal(batch.acquisitionStatus, 'collecting'); calls.push('locate')
    const pageId = path.split('/').at(-2)
    for (const [index, rect] of [{ x: 60, y: 140, width: 720, height: 420 }, { x: 60, y: 650, width: 720, height: 400 }].entries()) batch.candidates.push({ id: `${pageId}-q${index + 1}`, revision: 1, regions: [{ pageId, rect }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null })
    batch.revision++; return reply(batch)
   }
   if (request.method() === 'PATCH' && path.includes('/candidates/')) { const candidate = batch.candidates.find(item => path.includes(item.id)), patch = JSON.parse(request.postData()).patch; savedRegions.push({ id: candidate.id, regions: patch.regions }); Object.assign(candidate, patch); Object.assign(candidate, { status: 'located', recognitionEvidence: null, verification: null }); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/layout-batch')) return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   if (path.endsWith('/acquisition')) { const action=JSON.parse(request.postData()).action; calls.push(action); batch.acquisitionStatus=action==='end'?'ended':'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { const candidate=batch.candidates.find(item=>path.includes(item.id)); calls.push(`recognize:${candidate.id}`); Object.assign(candidate,{status:'ready',revision:candidate.revision+1,card:{title:`试卷题 ${candidate.id}`,type:'short_answer',subject:'数学',options:[],userAnswer:''},recognitionEvidence:{complete:true,missing:[],answerStatus:'blank',source:'image'}}); batch.revision++; return reply(candidate) }
   if (path.endsWith('/teacher') || path.endsWith('/collect') || path.endsWith('/verify')) { calls.push('unexpected-next-step'); assert.fail('crop interactions cannot check, teach, or collect') }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=collect&batch=layout-batch`)
  await page.waitForFunction(() => document.querySelectorAll('.photo-workspace .region-box').length === 2 && document.querySelectorAll('.manual-title-preview').length > 0 && !document.querySelector('.region-box.active')?.disabled)
  assert.equal(batch.acquisitionStatus, 'ended'); assert.equal(calls.filter(call => call === 'locate').length, 0)
  assert.equal(await page.$('.desktop-upload, .image-preview, .region-tools, .photo-camera'), null, 'upload reveals the boxed original and all recognition results without a preview detour')
  assert.equal(await page.$$eval('.capture-intent button', buttons => buttons.map(button => button.textContent).join('|')), '解题|识别题目');assert.equal(await page.$('.verification'),null,'batch collection has no per-question confirmation stop')
  assert.equal(await page.$$eval('.photo-workspace .gesture-handle', handles => handles.length), 4, 'selected box has four corner handles')
  assert.equal(await page.$$eval('.page-switch button', buttons => buttons.length), initialCount === 1 ? 0 : 3)
  const layout = await page.evaluate(() => {
   const stage = document.querySelector('.photo-workspace .region-stage').getBoundingClientRect(), next = document.querySelector('.review-footer').getBoundingClientRect(), root = document.querySelector('.content-body')
   return { width: innerWidth, stage: { width: stage.width, height: stage.height, top: stage.top }, next: { bottom: next.bottom, width: next.width }, overflow: document.documentElement.scrollWidth > innerWidth + 1 || !!root && root.scrollWidth > root.clientWidth + 1 }
  })
  assert.equal(layout.overflow, false, 'crop has no horizontal overflow'); assert.ok(layout.stage.width >= (mobile ? 300 : 600), 'image is the primary workspace'); assert.ok(layout.stage.height >= (mobile ? 180 : 300) && layout.stage.height <= (mobile ? 280 : 560))
  assert.equal(await page.$$eval('.candidate-summary', nodes => nodes.length), initialCount * 2, 'every automatically boxed question retains a compact result summary'); assert.equal(await page.$$eval('.candidate-detail',nodes=>nodes.length),1, 'the active recognized question expands beside its box')
  if (process.env.PHOTO_LAYOUT_SCREENSHOTS) { mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `photo-crop-${mobile ? 'mobile' : 'desktop'}-${initialCount}-images.png`), fullPage: true }) }

  const touch = mobile ? await page.createCDPSession() : null
  async function drag(from, to) {
   if (touch) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let step = 1; step <= 4; step++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * step / 4, y: from.y + (to.y - from.y) * step / 4 }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
   } else { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up() }
  }
  if (mobile) await page.evaluate(() => document.querySelector('.region-stage').addEventListener('pointerdown', event => { window.__cropPointerType = event.pointerType }, { once: true }))
  const callsBeforeCrop = [...calls]
  const candidate = batch.candidates.find(item => item.id === `p${initialCount}-q1`), beforeMove = { ...candidate.regions[0].rect }
  const box = await page.$('.photo-workspace .region-box.active'), bounds = await box.boundingBox(), saveMove = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await drag({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, { x: bounds.x + bounds.width / 2 + 16, y: bounds.y + bounds.height / 2 + 12 }); await saveMove
  if (mobile) assert.equal(await page.evaluate(() => window.__cropPointerType), 'touch', 'mobile drag follows a real touch pointer')
  await page.waitForFunction(() => !document.querySelector('.region-box.active')?.disabled)
  assert.ok(candidate.regions[0].rect.x > beforeMove.x && candidate.regions[0].rect.y > beforeMove.y, 'drag saves the adjusted natural-image coordinates')
  const beforeResize = { ...candidate.regions[0].rect }, handle = await page.$('.photo-workspace .gesture-handle.resize'), corner = await handle.boundingBox(), saveResize = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await drag({ x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 }, { x: corner.x + corner.width / 2 + 8, y: corner.y + corner.height / 2 + 10 }); await saveResize
  await page.waitForFunction(() => !document.querySelector('.region-box.active')?.disabled)
  assert.ok(candidate.regions[0].rect.width > beforeResize.width && candidate.regions[0].rect.height > beforeResize.height, 'corner resize saves the new width and height')
  await page.focus('.photo-workspace .region-box.active')
  const beforeKey = candidate.regions[0].rect.x, saveKey = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await page.keyboard.press('ArrowRight'); await saveKey; await page.waitForFunction(() => !document.querySelector('.region-box.active')?.disabled)
  assert.equal(candidate.regions[0].rect.x, beforeKey + 1, 'keyboard can adjust the selected box precisely'); assert.equal(savedRegions.length, 3)
  const savedRect = { ...candidate.regions[0].rect }
  assert.deepEqual(calls,callsBeforeCrop,'moving, resizing and keyboard adjustment cannot execute recognition or confirmation');assert.equal(candidate.status,'located');assert.equal(candidate.recognitionEvidence,null);assert.equal(candidate.verification,null)
  await page.click('.photo-workspace .region-box:not(.active)'); assert.equal(await page.$eval('.photo-workspace .region-index.active', node => node.textContent), String(initialCount * 2), 'tap selects another box without hiding the first box')

  if (initialCount === 3) { await page.click('.page-switch button:first-child'); await page.waitForFunction(() => document.querySelector('.photo-workspace .region-index.active')?.textContent === '1'); assert.equal(await page.$$eval('.photo-workspace .region-box', boxes => boxes.length), 2); assert.equal(await page.$eval('.page-switch button:first-child', button => button.getAttribute('aria-pressed')), 'true') }
  await page.click('.collection-capture')
  await page.waitForSelector(mobile ? '.photo-camera' : '.capture-toolbar > button:not(:disabled)')
  const savedUpload = initialCount === 1 ? page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/pages')) : null
  if (mobile) {
   assert.equal(await page.$('.camera-next'), null, 'camera only captures; business actions stay below the crop')
   const chooser = page.waitForFileChooser(); await page.click('.photo-camera [aria-label="从相册选图"]'); await (await chooser).accept([fileURLToPath(fixture)])
  } else { const chooser = page.waitForFileChooser(); await page.click('.capture-toolbar > button'); await (await chooser).accept([fileURLToPath(fixture)]) }
  if (initialCount === 1) {
   assert.equal((await savedUpload).status(), 200, 'the selected image is saved before requesting recognition')
   assert.equal(batch.pages.length, 2, 'the recognition action includes the newly selected page')
   await page.waitForSelector('.capture-recognize:not(:disabled)'); await page.locator('.capture-recognize').click()
   await page.waitForFunction(() => document.querySelectorAll('.page-switch button').length === 2 && !document.querySelector('.region-box.active')?.disabled)
   assert.equal(batch.pages.length, 2); assert.equal(await page.$('.photo-camera'), null); assert.equal(await page.$$eval('.page-switch button', buttons => buttons.length), 2)
   await page.click('.page-switch button:first-child'); await page.waitForFunction(() => document.querySelector('.photo-workspace .region-index.active')?.textContent === '1')
   assert.deepEqual(batch.candidates.find(item => item.id === candidate.id).regions[0].rect, savedRect, 'adjusted region survives adding an image and returning to its thumbnail')
  } else {
   await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('最多 3 张'))); assert.equal(batch.pages.length, 3)
   if (mobile) { await page.click('.photo-camera [aria-label="关闭拍题"]'); await page.waitForSelector('.photo-camera', { hidden: true }) }
  }
  assert.equal(batch.acquisitionStatus, initialCount === 1 ? 'ended' : 'collecting'); assert.equal(calls.includes('unexpected-next-step'), false)
 } finally { await browser.close() }
})

// Frozen synthetic sources and controlled recognizer replies exercise the real UI;
// they do not measure a visual model's accuracy or the backend's source-image cropping.
const illustratedManifest = JSON.parse(readFileSync(new URL('../../docs/acceptance/photo-two-entry/manifest.json', import.meta.url), 'utf8'))
for (const [kind, width, missingDiagram] of [['geometry',1440,false],['chart',1440,false],['geometry',1440,true]]) test(`synthetic ${kind} source survives recognition, editing and original study ${width}${missingDiagram ? ' missing essential diagram' : ''}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const geometry = kind === 'geometry', sourceIds = geometry ? missingDiagram ? ['B-01'] : ['B-01','B-02'] : ['C-01']
 const sources = sourceIds.map(id => ({ id, meta: illustratedManifest.pages[id], bytes: readFileSync(new URL(`../../docs/acceptance/photo-two-entry/images/${id}.png`, import.meta.url)) }))
 const region = (pageId, imageId, name, role) => { const [x,y,right,bottom] = illustratedManifest.pages[imageId].regions[name]; return { pageId, role, rect: { x,y,width:right-x,height:bottom-y } } }
 const regions = geometry ? [region('p1','B-01','B-Q1-stem','stem'), ...(missingDiagram ? [] : [region('p2','B-02','B-Q1-diagram','material')])] : [region('p1','C-01','C-Q1','stem'),region('p1','C-01','C-M1','material')]
 const title = geometry ? '如下一页图所示，长方形的边长标注在图中。（1）求这个长方形的周长。（2）求它的面积。' : '根据上表，三天一共收到多少册图书？'
 const editedTitle = geometry ? title.replace('求它的面积。','根据第（1）问确定的边长，求它的面积。') : '根据上表，三天一共收到多少册图书（单位：册）？'
 const card = { title, type:'short_answer', subject:'数学', options:[], userAnswer:geometry ? '' : '2+4+6=12册' }, answerStatus = geometry ? 'not_provided' : 'readable'
 const candidate = { id:'illustrated-c1', revision:1, regions, selected:true, status:'located', card:null, recognitionEvidence:null, verification:null, referenceAnswer:null, error:null, wrongQuestionId:null, sessionId:null }
 const batch = { id:'illustrated-batch', revision:1, contractVersion:2, acquisitionStatus:'collecting', decisionRevision:1, mode:'teacher', collectionStyle:'batch', targetNotebookId:null, status:'draft', pages:[], candidates:[] }
 const sessionId = '44444444-4444-4444-8444-444444444444', calls = []
 const sourceImage = sources.at(-1), sourceRequests = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width, height:width===390?844:900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token','illustrated-photo-fixture'); localStorage.setItem('xy-role','student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status:200, contentType:'application/json', body:JSON.stringify({ code:200,data }) })
   if (path === '/api/auth/me') return reply({ activeRole:'student', availableRoles:['student'] })
   if (path.endsWith('/batches') && request.method()==='POST') { assert.equal(JSON.parse(request.postData()).mode,'teacher'); return reply(batch) }
   if (path.endsWith('/pages') && request.method()==='POST') { const source=sources[batch.pages.length]; calls.push('upload'); batch.pages.push({ id:`p${batch.pages.length+1}`,order:batch.pages.length,width:source.meta.size[0],height:source.meta.size[1] }); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
   if (path.endsWith('/image')) { const pageId=path.split('/').at(-2), source=sources[Number(pageId.slice(1))-1]; return request.respond({ status:200,contentType:'image/png',body:source.bytes }) }
   if (path.endsWith('/source-image')) { sourceRequests.push(path); return request.respond({ status:200,contentType:'image/png',body:sourceImage.bytes }) }
   if (path.endsWith('/locate')) { calls.push('locate'); batch.candidates=[candidate]; batch.revision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { const action=JSON.parse(request.postData()).action; assert.equal(action,'end'); calls.push(action); batch.acquisitionStatus='ended'; batch.revision++; return reply(batch) }
   if (path.endsWith(`/candidates/${candidate.id}`) && request.method()==='PATCH') { const body=JSON.parse(request.postData()); assert.equal(body.expectedRevision,candidate.revision); assert.equal(body.patch.regions,undefined,'ordinary text correction cannot rewrite diagram/material regions'); calls.push('patch'); Object.assign(candidate,body.patch,{ status:'located',recognitionEvidence:null,verification:null,referenceAnswer:null }); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { assert.equal(JSON.parse(request.postData()).expectedRevision,candidate.revision); calls.push('recognize'); assert.deepEqual(candidate.regions,regions,'rechecking saved text retains every linked stem and material rectangle'); if(candidate.card) { assert.equal(candidate.card.title,editedTitle); assert.equal(candidate.recognitionEvidence,null); assert.equal(candidate.verification,null) } else candidate.card={...card}; candidate.status=missingDiagram?'needs_review':'ready'; candidate.recognitionEvidence={ complete:!missingDiagram,missing:missingDiagram?['必要长方形图']:[],answerStatus,source:calls.includes('patch')?'user':'image' }; candidate.error=missingDiagram?'题干依赖下一页，缺少必要长方形图':null; candidate.revision++; batch.revision++; return reply(candidate) }
   if (path.endsWith('/verify')) { const body=JSON.parse(request.postData()); assert.equal(body.expectedRevision,candidate.revision); assert.equal(body.expectedBatchRevision,batch.revision); assert.deepEqual(body.verification,{ complete:true,structureConfirmed:true,missing:[],answerStatus,source:'user' }); calls.push('verify'); candidate.verification=body.verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed); assert.deepEqual(candidate.regions,regions); assert.equal(candidate.card.title,editedTitle); calls.push('teacher'); candidate.sessionId=sessionId; return reply({sessionId,wrongQuestionId:null}) }
   if (path.endsWith('/coaching')) return reply({sessionId,wrongQuestionId:null,version:1,phase:'guide',question:{title:candidate.card.title,hasSourceImage:true},messages:[],learningMap:{content:geometry?'图中长为 $6$ 厘米、宽为 $4$ 厘米，周长为 $20$ 厘米，面积为 $24$ 平方厘米。':'上表三天分别收到 $2$、$4$、$6$ 册，合计 $12$ 册。'}})
   if (path.endsWith('/presentation')) { batch.viewState=JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/illustrated-batch') && request.method()==='GET') return reply(batch)
   if (path.endsWith('/drafts')) return reply({items:[],nextOffset:null})
   return reply([])
  })
  await page.goto(`${base}/student/photo-study`)
  await page.waitForSelector(width===390?'.photo-camera':'.desktop-upload')
  assert.equal(await page.$eval('.capture-intent button:first-child',button=>button.getAttribute('aria-pressed')),'true','new capture defaults to solving')
  await page.evaluate((files,mobile)=>{const transfer=new DataTransfer(); for(const file of files)transfer.items.add(new File([Uint8Array.from(atob(file.png),c=>c.charCodeAt(0))],`${file.id}.png`,{type:'image/png'})); const input=document.querySelector(mobile?'.photo-camera input[type=file]':'input[aria-label="选择题图"]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))},sources.map(source=>({id:source.id,png:source.bytes.toString('base64')})),width===390)
  await page.waitForSelector('.simple-review .manual-title-preview'); await page.waitForFunction(()=>document.querySelector('.correction-toggle')?.disabled===false)
  assert.equal(calls.filter(call=>call==='upload').length,sources.length); assert.equal(calls.filter(call=>call==='recognize').length,1)
  assert.deepEqual(batch.pages.map(item=>[item.width,item.height]),sources.map(source=>source.meta.size)); assert.deepEqual(candidate.regions,regions)
  assert.equal(calls.some(call=>call==='verify'||call==='teacher'),false,'automatic recognition does not infer a human confirmation')
  assert.equal(await page.$('.learning-map'),null)
  if (missingDiagram) {
   assert.equal(await page.$eval('.verification button.primary',button=>button.disabled),true)
   assert.match(await page.$eval('.verification [role=alert]',node=>node.textContent),/必要长方形图/)
   await page.click('.verification button.primary')
   assert.equal(calls.some(call=>call==='verify'||call==='teacher'),false); assert.equal(candidate.sessionId,null); assert.equal(candidate.verification,null); return
  }
  await page.click('.correction-toggle'); await page.waitForSelector('.card-fields textarea')
  assert.equal(await page.$('.source-filter,.structure-tools,.region-tools,.verification input[type=checkbox]'),null,'editing the text keeps advanced material controls collapsed')
  await page.click('.card-fields textarea'); await page.$eval('.card-fields textarea',node=>node.select()); await page.keyboard.type(editedTitle)
  assert.equal(await page.$eval('.card-fields textarea',node=>node.value),editedTitle,'a real text replacement must finish before the one-click confirmation')
  await page.waitForSelector('.save-status'); assert.equal(await page.$eval('.card-fields textarea',node=>node===document.activeElement),true)
  assert.equal(calls.includes('patch'),false,'ordinary typing leaves the unsaved correction for the final confirmation')
  if(process.env.PHOTO_REVIEW_SCREENSHOTS){mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_REVIEW_SCREENSHOTS,`photo-${kind}-${width}-review.png`),fullPage:true})}
  await page.click('.verification button.primary'); await assertIndependentLearning(page,sessionId,batch.id,candidate.id)
  assert.deepEqual(calls.filter(call=>['patch','recognize','verify','teacher'].includes(call)),['recognize','patch','recognize','verify','teacher'],'one confirmation saves and rechecks the text before verification and independent learning')
  assert.deepEqual(candidate.regions,regions); assert.equal(candidate.card.userAnswer,card.userAnswer)
  assert.match(await page.$eval('.learning-map',node=>node.textContent),geometry?/6.*4.*20.*24/s:/2.*4.*6.*12/s)
  if(width===390)await page.click('.workspace > aside summary')
  await page.waitForSelector('.workspace > aside .rich-copy',{visible:true})
  assert.equal(await page.$eval('.workspace > aside .rich-copy',node=>node.innerText.trim()),editedTitle,'the actual original-question panel renders the confirmed edited text')
  await page.$eval('.learning-panel textarea[aria-label="给教练的消息"]',button=>button.scrollIntoView({block:'center',inline:'nearest'}))
  await page.waitForFunction(()=>{const button=document.querySelector('.learning-panel textarea[aria-label="给教练的消息"]'),rect=button?.getBoundingClientRect();return rect&&rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth&&button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))})
  const voice=await page.$eval('.learning-panel textarea[aria-label="给教练的消息"]',button=>{const rect=button.getBoundingClientRect(),style=getComputedStyle(button);return{width:rect.width,height:rect.height,visible:button.getClientRects().length>0&&style.display!=='none'&&style.visibility==='visible'&&Number(style.opacity)>0}})
  assert.ok(voice.visible&&voice.width>=44&&voice.height>=44,'the visible voice entrance fits the viewport with a full unobscured touch target')
  const preserved=await page.$eval('.workspace > aside .preview img',async image=>({width:image.naturalWidth,height:image.naturalHeight,png:btoa(Array.from(new Uint8Array(await(await fetch(image.src)).arrayBuffer()),byte=>String.fromCharCode(byte)).join('')),src:image.src}))
  assert.deepEqual([preserved.width,preserved.height],sourceImage.meta.size,'the complete model-supplied geometry or table image retains its natural dimensions')
  assert.equal(preserved.png,sourceImage.bytes.toString('base64'),'the full source bytes including geometry/table labels survive the learning transition')
  assert.ok(sourceRequests.length>0); assert.ok(sourceRequests.every(path=>path.endsWith(`/sessions/${sessionId}/source-image`)),'the independent page reads the same confirmed session source')
  await page.click('.workspace > aside [aria-label="放大查看原图"]'); await page.waitForSelector('.original-image dialog[open] img',{visible:true})
  assert.equal(await page.$eval('.original-image dialog[open] img',node=>node.src),preserved.src,'zoom uses the complete original image rather than a new crop')
  await page.click('.original-image dialog[open] button')
  if(process.env.PHOTO_REVIEW_SCREENSHOTS)await page.screenshot({path:join(process.env.PHOTO_REVIEW_SCREENSHOTS,`photo-${kind}-${width}-study.png`),fullPage:true})
  await page.click('[aria-label="返回本次上传"]'); await page.waitForFunction(()=>location.pathname==='/student/photo-study'&&document.querySelector('.manual-title-preview'))
  assert.equal(new URL(page.url()).searchParams.get('batch'),batch.id); assert.equal(new URL(page.url()).searchParams.get('candidate'),candidate.id); assert.deepEqual(candidate.regions,regions)
  assert.equal(calls.filter(call=>call==='recognize').length,2,'returning to the reviewed source does not repeat recognition')
 } finally { await browser.close() }
})

const reviewSizes = [{ width: 1440, height: 900 }]
const reviewCases = ['teacher', 'collect'].flatMap(mode => [...reviewSizes.map(size => ({ mode, size, incomplete: false })), { mode, size: reviewSizes[0], incomplete: true }, { mode, size: reviewSizes[0], incomplete: true, noEvidence: true }, ...['changed', 'incomplete', 'failed', 'rejected'].map(recheck => ({ mode, size: reviewSizes[0], incomplete: false, recheck }))])
for (const { mode, size, incomplete, noEvidence, recheck = 'unchanged' } of reviewCases) test(`simple photo review ${mode} ${size.width}x${size.height}${incomplete ? noEvidence ? ' missing model evidence remains blocked' : ' missing material remains blocked' : ''}${recheck !== 'unchanged' ? ` edited recheck ${recheck} cannot infer confirmation` : ''}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sessionId = '11111111-1111-4111-8111-111111111111', calls = [], editedTitle = '分解因式：$x^2 - 6x + 9$ =（ ）'
 const candidate = { id: 'review-c1', revision: 1, regions: [{ pageId: 'review-p1', rect: { x: 80, y: 300, width: 860, height: 650 } }], selected: true, status: incomplete ? 'needs_review' : 'ready', wrongQuestionId: null, sessionId: null, error: null, verification: null, referenceAnswer:{value:'不应提前显示的模型参考答案',source:'model_reference'}, recognitionEvidence: { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'readable', source: 'image' }, card: { title: '分解因式：$x^2 - 6x + 9 = ( )$', type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '$(x-3)^2$' }, { label: 'B', content: '$(x+3)^2$' }], userAnswer: 'B' } }
 if (noEvidence) { candidate.status = 'ready'; candidate.recognitionEvidence = null }
 const batch = { id: 'review-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode, collectionStyle: 'batch', targetNotebookId: mode === 'collect' ? 7 : null, status: 'draft', pages: [{ id: 'review-p1', order: 0, width: 1024, height: 1536 }], candidates: [candidate] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport(size)
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-review-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/review-batch') && request.method() === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/candidates/review-c1') && request.method() === 'PATCH') { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); calls.push('patch'); Object.assign(candidate, body.patch); Object.assign(candidate, { status: 'located', recognitionEvidence: null, verification: null, referenceAnswer: null }); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) {
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision)
    calls.push('recognize'); assert.equal(candidate.status, 'located'); assert.equal(candidate.recognitionEvidence, null); assert.equal(candidate.verification, null); assert.equal(candidate.card.title, editedTitle, 'the recheck receives the saved user edit')
    if (recheck === 'rejected') return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '测试：修改后的题目暂时无法核验' }) })
    candidate.status = recheck === 'failed' ? 'failed' : recheck === 'incomplete' ? 'needs_review' : 'ready'
    candidate.recognitionEvidence = recheck === 'failed' ? null : { complete: recheck !== 'incomplete', missing: recheck === 'incomplete' ? ['必要图表'] : [], answerStatus: 'readable', source: 'user' }
    candidate.error = recheck === 'failed' ? '测试：修改后的题目核验失败' : recheck === 'incomplete' ? '测试：核验发现必要图表缺失' : null
    if (recheck === 'changed') candidate.card = { ...candidate.card, title: '核验更新的题目：$x^2 + 6x + 9$ =（ ）' }
    candidate.revision++; batch.revision++; return reply(candidate)
   }
   if (path.endsWith('/verify')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' }); calls.push('verify'); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed, 'learning follows a real user confirmation'); calls.push('teacher'); candidate.sessionId = sessionId; return reply({ sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/collect')) { const body = JSON.parse(request.postData()); assert.equal(body.targetNotebookId, 7); assert.equal(body.candidates.length, 1); assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed, 'collection requires the saved human check'); calls.push('collect'); candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.status = 'completed'; batch.revision++; return reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }]) }
   if (path.endsWith('/coaching')) return reply({ sessionId, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: candidate.card.title, hasSourceImage: true }, messages: [], learningMap: { content: '完全平方公式' } })
   if (path.endsWith('/acquisition')) { const action=JSON.parse(request.postData()).action;calls.push(action);batch.acquisitionStatus=action==='end'?'ended':'collecting';batch.revision++;return reply(batch) }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?batch=review-batch&mode=${mode}`)
  await page.waitForSelector('.simple-review .manual-title-preview'); await page.waitForSelector('.original-panel .region-stage img')
  assert.deepEqual(calls, [], 'opening a recognized source cannot check, collect, or teach automatically')
  assert.equal(await page.$('.simple-review .review-heading, .manual-question-label, .manual-hint, .photo-header span, .page-switch'), null, 'single review has no repeated title, counter, status row, or helper label')
  assert.equal(await page.$eval('.correction-toggle', button => button.textContent), '修改题目')
  assert.equal(await page.$eval('.correction-toggle', button => button.getAttribute('aria-expanded')), 'false', 'recognized content is reviewable before opening corrections')
  assert.equal(await page.$('.card-fields, .advanced-toggle'), null, 'the default review keeps both ordinary and advanced editors closed')
  assert.match(await page.$eval('.manual-title-preview', node => node.textContent), /分解因式/)
  assert.deepEqual(await page.$$eval('.manual-option-preview > b', nodes => nodes.map(node => node.textContent)), ['A', 'B'])
  assert.deepEqual(await page.$eval('.manual-answer-preview', node => ({ label: node.firstElementChild.textContent, answer: node.lastElementChild.textContent, visible: node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 && getComputedStyle(node).visibility === 'visible' })), { label: '原作答', answer: 'B', visible: true }, 'the original answer is visible alongside the stem and options without entering the editor')
  assert.equal(await page.$eval('.correction-toggle', button => Number.parseFloat(getComputedStyle(button).fontSize)), 16)
  assert.equal(await page.$eval('.manual-question', node => getComputedStyle(node).borderTopWidth), '0px', 'question content has no nested card')
  assert.equal(await page.$$eval('.manual-option-preview', buttons => buttons.length), 2)
  if(mode==='teacher') assert.equal(await page.$eval('.verification button.primary', button => button.textContent),'核对无误，进入学习')
  else assert.equal(await page.$('.verification'),null,'collection uses its final confirmation rather than a repeated per-question check')
  const layout = await page.evaluate(() => {
   const original = document.querySelector('.original-panel .region-stage').getBoundingClientRect(), review = document.querySelector('.batch-review').getBoundingClientRect(), body = document.querySelector('.content-body')
   return { height: original.height, sourceRight: original.right, reviewLeft: review.left, overflow: document.documentElement.scrollWidth > innerWidth + 1 || !!body && body.scrollWidth > body.clientWidth + 1, targets: [...document.querySelectorAll('.batch-review button')].map(button => button.getBoundingClientRect().height) }
  })
  assert.equal(layout.overflow, false, 'review does not overflow the page horizontally')
  assert.ok(layout.targets.every(height => height >= 44), 'every review action has a full touch target')
  if (size.width <= 768) assert.ok(layout.height <= (mode === 'teacher' ? 300 : size.height < size.width ? 220 : 280), 'mobile source leaves room for the question and actions')
  if (size.width === 1440 || size.width === 667 && mode === 'collect') assert.ok(layout.reviewLeft >= layout.sourceRight, 'landscape and desktop keep source and question side by side')
  const confirmSelector=mode==='teacher'?'.verification button.primary':'.review-footer button.primary'
  assert.equal(await page.$eval(confirmSelector, button => button.disabled), incomplete,'missing recognition evidence blocks the final review action')
  if(mode==='collect')assert.equal(await page.$eval(confirmSelector,button=>button.textContent),`加入错题本（${incomplete?0:1}道）`)
  if (process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-review-${mode}-${size.width}${incomplete ? '-missing' : ''}${recheck !== 'unchanged' ? `-recheck-${recheck}` : ''}.png`), fullPage: true }) }
  if (incomplete) {
   if (!noEvidence && mode==='teacher') { assert.match(await page.$eval('.verification [role=alert]', node => node.textContent), /必要图表/); assert.equal(await page.$eval('.verification [role=alert]', node => Number.parseFloat(getComputedStyle(node).fontSize)), 16) }
   await page.click(confirmSelector); assert.deepEqual(calls, [], 'missing evidence cannot be bypassed by clicking the disabled action')
   const resumeRequest = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/student/photo-study/batches/review-batch/acquisition' && JSON.parse(request.postData()).action === 'resume')
   if(mode==='collect')await page.click('.collection-capture');else await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click()); await page.waitForSelector('.capture-pages')
   await resumeRequest
   assert.deepEqual(calls, ['resume']); assert.equal(batch.id, 'review-batch'); return
  }
  await page.$eval('.correction-toggle', button => button.scrollIntoView({ block: 'center', inline: 'nearest' }))
  await page.waitForFunction(() => { const button = document.querySelector('.correction-toggle'), rect = button?.getBoundingClientRect(); return rect && rect.top >= 0 && rect.bottom <= innerHeight && button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) })
  await page.click('.correction-toggle'); await page.waitForSelector('.card-fields textarea')
  assert.deepEqual(calls, [], 'opening the editor reaches its visible button without hitting the fixed collection action')
  assert.equal(await page.$('.source-filter, .structure-tools, .region-tools, .verification input[type=checkbox]'), null, 'ordinary text editing does not expand region relationships, ordering, filtering or a second human check')
  assert.equal(await page.$eval('.advanced-toggle', button => button.textContent), '更多调整')
  assert.equal(await page.$$eval('.verification button.primary', buttons => buttons.length), mode === 'teacher' ? 1 : 0, 'ordinary editing retains exactly one final action')
  assert.doesNotMatch(await page.$eval('.batch-review',node=>node.textContent),/不应提前显示的模型参考答案/,'opening the correction editor cannot reveal answers before human confirmation')
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/review-c1')); saved.catch(() => {})
  await page.click('.card-fields textarea'); await page.$eval('.card-fields textarea', textarea => textarea.select()); await page.keyboard.type(editedTitle)
  assert.equal(await page.$eval('.card-fields textarea', textarea => textarea.value), editedTitle, 'real keyboard input replaces the selected title rather than appending to it')
  await page.waitForSelector('.save-status')
  assert.equal(await page.$eval('.card-fields textarea', node => node === document.activeElement), true, 'the final action works without first blurring the editor')
  assert.deepEqual(calls, [], 'ordinary typing does not start a save or model request')
  assert.equal(await page.$eval(confirmSelector, button => button.disabled), false, 'the final action saves the dirty text itself')
  assert.equal(await page.$('.candidate-detail > .card-actions:last-child button'), null, 'ordinary editing has no intermediate recognition button')
  const collectedResponse = mode === 'collect' && recheck === 'unchanged' ? page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/collect')) : null
  await page.click(confirmSelector); await saved
  if (recheck !== 'unchanged') {
   if (recheck === 'rejected') {
    await page.waitForSelector('[aria-label="识别结果同步失败"]', { visible: true })
    await page.waitForFunction(() => document.querySelector('[aria-label="识别结果同步失败"] button')?.disabled === false)
    assert.equal(await page.$eval('.correction-toggle', button => button.disabled), true, 'an unknown recognition outcome locks editing until an explicit authoritative read')
    assert.equal(await page.$eval(confirmSelector, button => button.disabled), true, 'an unknown recognition outcome cannot be submitted again')
    assert.deepEqual(calls, ['patch', 'recognize'], 'a rejected recheck cannot automatically recognize again, verify, collect or teach')
    const reread = page.waitForResponse(response => response.request().method() === 'GET' && response.url().endsWith('/batches/review-batch'))
    await page.click('[aria-label="识别结果同步失败"] button'); assert.equal((await reread).status(), 200)
    await page.waitForSelector('[aria-label="识别结果同步失败"]', { hidden: true })
    await page.waitForFunction(() => document.querySelector('.correction-toggle')?.disabled === false)
    assert.equal(await page.$eval('.card-fields textarea', textarea => textarea.value), editedTitle, 'the explicit GET preserves the saved edit for a new human review')
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
   } else {
    const expectedError = recheck === 'changed' ? '核验后题目内容有变化' : recheck === 'incomplete' ? '必要图表缺失' : '核验失败'
    await page.waitForFunction(text => [...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes(text)) && document.querySelector('.correction-toggle')?.disabled === false, {}, expectedError)
   }
   assert.deepEqual(calls, ['patch', 'recognize'], 'a changed, incomplete or failed recheck and an explicit read retry cannot verify, collect, teach or invoke recognition again')
   assert.equal(candidate.verification, null); assert.equal(candidate.sessionId, null); assert.equal(candidate.wrongQuestionId, null); assert.equal(await page.$('.learning-map'), null)
   if (recheck === 'changed') assert.match(await page.$eval('.card-fields textarea', node => node.value), /核验更新的题目/, 'the changed canonical result is visible for a new human review')
   if (recheck === 'incomplete' || recheck === 'failed') assert.equal(await page.$eval(confirmSelector, button => button.disabled), true, 'an incomplete recheck remains blocked')
   return
  }
  if (mode === 'teacher') { await assertIndependentLearning(page, sessionId, batch.id, candidate.id); assert.deepEqual(calls, ['patch', 'recognize', 'verify', 'teacher'], 'one final click saves and rechecks the edit before verification and learning'); assert.equal(candidate.wrongQuestionId, null) }
  else { assert.equal((await collectedResponse).status(), 200); await page.waitForFunction(() => location.pathname === '/student/wrong-book'); assert.deepEqual(calls, ['patch', 'recognize', 'verify', 'collect'], 'one final click saves and rechecks the edit before verification and the collection manifest'); assert.equal(candidate.wrongQuestionId, 42) }
 } finally { await browser.close() }
})

for (const outcome of ['complete', 'second-incomplete', 'second-unselected']) test(`one final collection action saves every dirty text before rechecking selected questions ${outcome}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = [], handlerErrors = [], editedTitles = ['人工修正第 1 题：解方程 x + 3 = 8', '人工修正第 2 题：解方程 2x = 10']
 const candidates = [1, 2].map(n => ({ id: `dirty-c${n}`, revision: 1, status: 'ready', selected: true, sessionId: null, wrongQuestionId: null, error: null, verification: null, regions: [{ pageId: 'dirty-p1', role: 'stem', rect: { x: 80, y: 200 + n * 350, width: 860, height: 300 } }], card: { title: `第 ${n} 题：解方程 x + 3 = 8`, type: 'short_answer', subject: '数学', options: [], userAnswer: '4' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }))
 const batch = { id: 'dirty-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: [{ id: 'dirty-p1', order: 0, width: 1024, height: 1536 }], candidates }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-dirty-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => { void (async () => {
   const path = new URL(request.url()).pathname, method = request.method()
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/dirty-batch') && method === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   const candidate = candidates.find(item => path.includes(`/candidates/${item.id}`))
   if (candidate && method === 'PATCH') {
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision)
    if (body.patch.card) {
     calls.push(`patch:${candidate.id}`); assert.equal(body.patch.card.title, editedTitles[candidates.indexOf(candidate)])
     Object.assign(candidate, { card: body.patch.card, status: 'located', recognitionEvidence: null, verification: null, referenceAnswer: null })
    } else { assert.deepEqual(body.patch, { selected: false }); calls.push(`select:${candidate.id}`); candidate.selected = false }
    candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/recognize')) {
    assert.ok(candidate?.selected, 'unselected edited cards are saved without invoking recognition')
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(candidate.status, 'located')
    assert.deepEqual(candidates.map(item => item.card.title), editedTitles, 'both edits are saved before any model recheck begins')
    assert.equal(candidate.recognitionEvidence, null); assert.equal(candidate.verification, null); calls.push(`recognize:${candidate.id}`)
    const incomplete = outcome === 'second-incomplete' && candidate.id === 'dirty-c2'
    candidate.status = incomplete ? 'needs_review' : 'ready'; candidate.error = incomplete ? '测试：第二道修改题缺必要图表' : null
    candidate.recognitionEvidence = { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'readable', source: 'user' }
    candidate.revision++; batch.revision++; return reply(candidate)
   }
   if (path.endsWith('/verify')) {
    assert.ok(candidates.filter(item => item.selected).every(item => item.status === 'ready' && item.recognitionEvidence?.complete), 'all selected edits must be rechecked before the first human verification is saved')
    const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision)
    assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' })
    calls.push(`verify:${candidate.id}`); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/collect')) {
    const selected = candidates.filter(item => item.selected), body = JSON.parse(request.postData())
    assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(body.targetNotebookId, 7)
    assert.deepEqual(body.candidates, selected.map(item => ({ id: item.id, expectedRevision: item.revision })))
    assert.ok(selected.every(item => item.verification?.complete && item.verification.structureConfirmed))
    calls.push('collect'); selected.forEach((item, index) => { item.status = 'collected'; item.wrongQuestionId = 42 + index; item.revision++ }); batch.status = candidates.every(item => item.status === 'collected') ? 'completed' : 'draft'; batch.revision++
    return reply(selected.map(item => ({ candidateId: item.id, wrongQuestionId: item.wrongQuestionId, error: null })))
   }
   if (path.endsWith('/teacher') || path.endsWith('/map/stream')) assert.fail('text edits and final collection cannot start learning')
   return reply([])
  })().catch(async error => { handlerErrors.push(error); if (!request.isInterceptResolutionHandled()) await request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 500, message: 'Fixture contract failed' }) }) }) })
  await page.goto(`${base}/student/photo-study?mode=collect&batch=dirty-batch&candidate=dirty-c1`)
  await page.waitForFunction(() => document.querySelectorAll('.candidate-summary').length === 2 && document.querySelectorAll('.candidate-detail').length === 1 && document.querySelector('.collection-primary')?.disabled === false)
  await page.waitForFunction(() => { const image = document.querySelector('.original-panel .region-stage img'); return image?.complete && image.naturalWidth > 0 })
  for (let index = 0; index < 2; index++) {
   const card = `.candidate-card:nth-child(${index + 1})`
   await page.click(`${card} .candidate-summary`); await page.waitForSelector(`${card}.active .correction-toggle`)
   await page.$eval(`${card} .correction-toggle`, button => button.scrollIntoView({ block: 'center', inline: 'nearest' }))
   await page.waitForFunction(selector => { const button = document.querySelector(selector), rect = button?.getBoundingClientRect(), footer = document.querySelector('.review-footer')?.getBoundingClientRect(); return button?.disabled === false && rect && footer && rect.top >= 0 && rect.bottom <= footer.top && rect.bottom <= innerHeight && button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) }, {}, `${card}.active .correction-toggle`)
   await page.click(`${card} .correction-toggle`); await page.waitForSelector(`${card} .card-fields textarea`)
   await page.click(`${card} .card-fields textarea`); await page.$eval(`${card} .card-fields textarea`, textarea => textarea.select()); await page.keyboard.type(editedTitles[index])
   assert.equal(await page.$eval(`${card} .card-fields textarea`, textarea => textarea.value), editedTitles[index], 'each dirty draft contains the exact replacement before final confirmation')
   await page.waitForSelector('.save-status')
  }
  assert.deepEqual(calls, [], 'switching ordinary editors preserves both unsaved drafts without autosaving either')
  if (outcome === 'second-unselected') {
   const deselected = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/dirty-c2'))
   await page.click('.candidate-card:nth-child(2) .candidate-top input'); await deselected
   await page.waitForFunction(() => !document.querySelector('.candidate-card:nth-child(2) .candidate-top input')?.checked && document.querySelector('.review-footer button.primary')?.disabled === false)
  } else assert.equal(await page.$eval('.candidate-card:nth-child(2) .card-fields textarea', node => node === document.activeElement), true, 'one final action works while the second dirty editor still has focus')
  const prefix = outcome === 'second-unselected' ? ['select:dirty-c2'] : []
  assert.deepEqual(candidates.map(item => item.card.title), ['第 1 题：解方程 x + 3 = 8', '第 2 题：解方程 x + 3 = 8'], 'neither server card has been saved before the final action')
  await page.click('.review-footer button.primary')
  if (outcome === 'second-incomplete') {
   await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('第二道修改题缺必要图表')) && document.querySelector('.correction-toggle')?.disabled === false)
   assert.deepEqual(calls, ['patch:dirty-c1', 'patch:dirty-c2', 'recognize:dirty-c1', 'recognize:dirty-c2'], 'a failed second recheck prevents verification and collection of the first ready question')
   assert.ok(candidates.every(item => item.verification === null && item.wrongQuestionId === null))
  } else {
   const selectedIds = outcome === 'second-unselected' ? ['dirty-c1'] : ['dirty-c1', 'dirty-c2']
   if (outcome === 'second-unselected') { await page.waitForSelector('[aria-label="收录结果"]'); assert.equal(batch.status, 'draft') }
   await reopenCollectedBatch(page,batch.id)
   await page.waitForFunction(count => document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes(`已加入${count}题`), {}, selectedIds.length)
   assert.deepEqual(calls, [...prefix, 'patch:dirty-c1', 'patch:dirty-c2', ...selectedIds.map(id => `recognize:${id}`), ...selectedIds.map(id => `verify:${id}`), 'collect'], 'the single final click saves every draft serially, then rechecks and confirms only the original selection')
   if (outcome === 'second-unselected') { assert.equal(candidates[1].card.title, editedTitles[1]); assert.equal(candidates[1].status, 'located'); assert.equal(candidates[1].verification, null); assert.equal(candidates[1].wrongQuestionId, null) }
  }
  assert.deepEqual(handlerErrors, []); assert.equal(await page.$('.learning-map'), null)
 } finally { await browser.close() }
})


// Collection API replies are controlled; these checks cover real component actions and receipts, not a live recognizer.
for (const { width, outcome } of [...[1024,1440].map(width=>({width,outcome:'selected'})), ...['partial','all','read-failed','read-view'].map(outcome=>({width:1440,outcome}))]) test(`compact collection keeps notebook and durable receipt ${width} ${outcome}`, { skip:!base||!chrome,timeout:40000 }, async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const calls=[],manifests=[],savedWrites=[],handlerErrors=[],hasUnselected=outcome==='selected'||outcome==='read-failed'||outcome==='read-view',height=width===320?700:width<769?844:width===1024?768:900
 const candidates=[1,2,3,4].map(n=>({id:`compact-c${n}`,revision:1,regions:[{pageId:'compact-p1',rect:{x:80,y:100+n*250,width:860,height:200}}],selected:true,status:'ready',wrongQuestionId:null,sessionId:null,error:null,verification:null,recognitionEvidence:{complete:true,missing:[],answerStatus:'readable',source:'image'},card:{title:`第 ${n} 题：解方程 $x+${n}=8$，写出解题过程。`,type:'short_answer',subject:'数学',options:[],userAnswer:String(8-n)}}))
 const pausedBudget=width===1024&&outcome==='selected'?{startedAt:'2026-10-05T00:00:00.000Z',deadlineAt:'2026-10-05T00:10:00.000Z',paused:true,busy:false}:null
 const batch={id:'compact-batch',revision:1,contractVersion:2,acquisitionStatus:'ended',decisionRevision:1,mode:'collect',collectionStyle:'batch',targetNotebookId:7,status:'draft',pages:[{id:'compact-p1',order:0,width:1024,height:1536}],candidates,...(pausedBudget?{modelBudget:pausedBudget}:{})}
 let readsBlocked=false,page,checkpoint='launch'
 const diagnostics=[],started=Date.now(),record=(kind,value)=>{diagnostics.push({ms:Date.now()-started,kind,...value});if(diagnostics.length>80)diagnostics.shift()}
 try{
  page=await browser.newPage();page.setDefaultTimeout(8000);await page.setViewport({width,height,hasTouch:width<769})
  page.on('pageerror',error=>record('pageerror',{message:error.message}))
  page.on('requestfailed',request=>record('requestfailed',{path:new URL(request.url()).pathname,error:request.failure()?.errorText}))
  page.on('response',response=>{const path=new URL(response.url()).pathname;if(path.startsWith('/api/'))record('response',{method:response.request().method(),path,status:response.status()})})
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())record('navigation',{path:new URL(frame.url()).pathname})})
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('xy-token','compact-collection-fixture');localStorage.setItem('xy-role','student')})
  await page.setRequestInterception(true)
  page.on('request',request=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   record('request',{method:request.method(),path})
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   try{
    if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
    if(path.endsWith('/wrong-question-notebooks'))return reply([{id:7,name:'数学',count:0},{id:8,name:'语文',count:0}])
    if(path.endsWith('/image'))return request.respond({status:200,contentType:'image/png',body:image})
    if(path.endsWith('/compact-batch')&&request.method()==='PATCH'){const body=JSON.parse(request.postData());assert.equal(body.expectedRevision,batch.revision);assert.equal(body.targetNotebookId,7);calls.push('target:7');batch.targetNotebookId=7;batch.revision++;return reply(batch)}
    if(path.includes('/candidates/')&&request.method()==='PATCH'){const candidate=candidates.find(item=>path.endsWith(`/candidates/${item.id}`)),body=JSON.parse(request.postData());assert.equal(body.expectedRevision,candidate.revision);assert.deepEqual(Object.keys(body.patch),['selected']);calls.push(`select:${candidate.id}:${body.patch.selected}`);Object.assign(candidate,body.patch);candidate.revision++;batch.revision++;return reply(batch)}
    if(path.endsWith('/verify')){const candidate=candidates.find(item=>path.includes(`/candidates/${item.id}/`)),body=JSON.parse(request.postData());assert.equal(body.expectedRevision,candidate.revision);assert.equal(body.expectedBatchRevision,batch.revision);assert.deepEqual(body.verification,{complete:true,structureConfirmed:true,missing:[],answerStatus:'readable',source:'image'});assert.equal(candidate.status,'ready');calls.push(`verify:${candidate.id}`);candidate.verification=body.verification;candidate.revision++;batch.revision++;return reply(batch)}
    if(path.endsWith('/collect')){
     const body=JSON.parse(request.postData()),first=manifests.length===0,remainingId=outcome==='partial'?'compact-c2':'compact-c3',ids=first?(hasUnselected?['compact-c1','compact-c2','compact-c4']:candidates.map(item=>item.id)):[remainingId]
     assert.equal(body.targetNotebookId,7);assert.ok(body.requestId)
     const replay=!first&&body.requestId===manifests[0].requestId
     if(replay){assert.equal(outcome,'partial');assert.deepEqual(body,manifests[0],'a partial receipt replay retains its original key and exact manifest');assert.ok(body.candidates.some(item=>item.id===remainingId))}
     else{assert.equal(body.expectedBatchRevision,batch.revision);assert.deepEqual(body.candidates,ids.map(id=>({id,expectedRevision:candidates.find(item=>item.id===id).revision})))}
     assert.ok(body.candidates.every(({id})=>candidates.find(item=>item.id===id).verification?.structureConfirmed))
     manifests.push(body);calls.push(`collect:${body.candidates.map(item=>item.id).join(',')}`)
     const results=body.candidates.map(({id})=>{
      const item=candidates.find(candidate=>candidate.id===id)
      if(first&&outcome==='partial'&&id==='compact-c2'){item.error='测试：第2题收录失败，可重试';return{candidateId:id,wrongQuestionId:null,error:item.error}}
      if(item.status!=='collected'){assert.equal(savedWrites.includes(id),false,'a successful question is never written twice');savedWrites.push(id);item.status='collected';item.wrongQuestionId=70+Number(id.at(-1));item.error=null;item.revision++}
      return{candidateId:id,wrongQuestionId:item.wrongQuestionId,error:null}
     })
     batch.status=candidates.every(item=>item.status==='collected')?'completed':'draft';batch.revision++;if(first&&(outcome==='read-failed'||outcome==='read-view'))readsBlocked=true;return reply(results)
    }
    if(path.endsWith('/compact-batch')&&request.method()==='GET'){if(readsBlocked)return request.respond({status:503,contentType:'application/json',body:JSON.stringify({code:503,message:'测试：收录已完成，列表暂时无法读取'})});return reply(batch)}
    if(path.endsWith('/presentation')){batch.viewState=JSON.parse(request.postData()).viewState;batch.revision++;return reply(batch)}
    if(path.endsWith('/teacher')||path.endsWith('/recognize')||path.endsWith('/map/stream'))assert.fail('collecting recognized questions cannot teach or repeat recognition')
    return reply([])
   }catch(error){handlerErrors.push(error.message);return request.respond({status:500,contentType:'application/json',body:JSON.stringify({message:error.message})})}
  })
  async function screenshot(state){if(process.env.PHOTO_REVIEW_SCREENSHOTS){mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_REVIEW_SCREENSHOTS,`photo-collection-${width}-${outcome}-${state}.png`),fullPage:true})}}
  const bounds=selector=>page.$eval(selector,node=>{const rect=node.getBoundingClientRect(),body=document.querySelector('.content-body').getBoundingClientRect(),footer=document.querySelector('.review-footer'),fixed=footer&&getComputedStyle(footer).position==='fixed',bottom=fixed&&!footer.contains(node)?Math.min(innerHeight,footer.getBoundingClientRect().top-8):innerHeight,top=Math.max(0,body.top);return{x:rect.x,y:rect.y,width:rect.width,height:rect.height,top,bottom,visible:rect.top>=top&&rect.bottom<=bottom,unobscured:node.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))}})
  async function wheelTo(selector){for(let attempt=0;attempt<30;attempt++){const rect=await bounds(selector);if(rect.visible&&rect.unobscured)return rect;const deltaY=rect.y<rect.top?Math.max(-400,rect.y-rect.top-20):Math.min(400,rect.y+rect.height-rect.bottom+20);await page.mouse.move(width-20,Math.min(height-100,300));await page.mouse.wheel({deltaY});await new Promise(resolve=>setTimeout(resolve,60))}assert.fail(`ordinary wheel cannot reach ${selector} without the footer covering it`)}
  async function assertReceipt(count,remaining,pendingRead=false){
   await page.waitForSelector('.collection-result[aria-label="收录结果"]');await page.waitForFunction(count=>document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes(`已加入${count}题`),{},count)
   assert.equal(await page.$('.candidate-list,.collection-primary'),null,'completion replaces the editable selection with a durable receipt');assert.equal(await page.$('.capture-intent,[aria-label="识别已暂停"]'),null,'completion offers receipt actions without capture modes or a stale recognition-budget notice');assert.equal(await page.$$eval('.collection-result button',buttons=>buttons.some(button=>button.textContent.trim()==='查看错题本')),pendingRead||!remaining,'completed and unsynchronized durable receipts retain their direct view action')
   if(remaining){assert.ok(await page.$('[data-testid="photo-pause-collection"]'));assert.ok(await page.$('[data-testid="photo-end-collection"]'))}
   if(pendingRead){await page.waitForSelector('.collection-retry-read:not(:disabled)');assert.equal(await page.$('.collection-continue'),null,'an unsynchronized receipt offers only a read retry')}
   else if(remaining){await page.waitForSelector('.collection-continue:not(:disabled)');assert.match(await page.$eval('.collection-continue',button=>button.textContent.replace(/\s/g,'')),new RegExp(outcome==='partial'?`继续核对并重试${remaining}题`:`继续核对剩余${remaining}题`))}
   else{await page.waitForSelector('.collection-result-actions button:first-child:not(:disabled)');assert.equal(await page.$('.collection-continue'),null,'no review detour remains after all four receipts')}
   assert.equal(new URL(page.url()).pathname,'/student/photo-study');assert.deepEqual(handlerErrors,[])
  }
  checkpoint='goto';await page.goto(`${base}/student/photo-study?mode=collect&batch=compact-batch`,{waitUntil:'domcontentloaded'})
  checkpoint='initial-summaries'
  await page.waitForFunction(()=>document.querySelectorAll('.candidate-summary').length===4)
  checkpoint='source-image-ready'
  await page.waitForFunction(()=>{const image=document.querySelector('.photo-workspace .region-stage img');return image?.complete&&image.naturalWidth>0})
  assert.equal(await page.$$eval('.candidate-card',nodes=>nodes.length),4);assert.equal(await page.$$eval('.candidate-detail',nodes=>nodes.length),1,'only the current question expands while the list keeps four summaries')
  if(pausedBudget){await page.waitForSelector('[aria-label="识别已暂停"]');assert.ok(await page.$('.capture-intent'));assert.equal(batch.modelBudget.paused,true)}
  assert.equal(await page.$('.target-row'), null);assert.equal(batch.targetNotebookId,7,'恢复批次保留既有归档目标')
  if(hasUnselected){checkpoint='deselect-ready';await page.waitForSelector('.candidate-card:nth-child(3) .candidate-top input:not(:disabled)');const deselected=page.waitForResponse(response=>response.request().method()==='PATCH'&&response.url().endsWith('/candidates/compact-c3'));checkpoint='deselect-wheel';const checkbox=await wheelTo('.candidate-card:nth-child(3) .candidate-top input');checkpoint='deselect-click';record('click',{selector:'compact-c3',...checkbox});await page.mouse.click(checkbox.x+checkbox.width/2,checkbox.y+checkbox.height/2);checkpoint='deselect-response';await deselected;checkpoint='deselect-confirmed';await page.waitForFunction(()=>document.querySelector('.candidate-card:nth-child(3) .candidate-top input')?.checked===false&&!document.querySelector('.collection-primary')?.disabled)}
  assert.equal(await page.$eval('.collection-primary',button=>button.textContent.replace(/\s/g,'')),`加入错题本（${hasUnselected?3:4}道）`)
  const lastSummary=await wheelTo('.candidate-card:last-child .candidate-summary');assert.equal(lastSummary.unobscured,true,'the fourth summary remains reachable above the fixed action')
  const primary=await wheelTo('.collection-primary'),layout=await page.$eval('.collection-primary',button=>{const rect=button.getBoundingClientRect(),owner=button.closest('.review-footer');return{visible:rect.top>=0&&rect.bottom<=innerHeight,width:rect.width,height:rect.height,fixed:getComputedStyle(owner).position,unobscured:button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)),overflow:document.documentElement.scrollWidth>innerWidth+1||document.querySelector('.content-body').scrollWidth>document.querySelector('.content-body').clientWidth+1}})
  assert.ok(layout.width>=44&&layout.height>=44);assert.equal(layout.overflow,false);if(width<769){assert.equal(layout.fixed,'fixed');assert.equal(layout.visible,true);assert.equal(layout.unobscured,true)}else assert.notEqual(layout.fixed,'fixed','desktop collection retains natural page scrolling')
  assert.deepEqual(calls,hasUnselected?['select:compact-c3:false']:[],'selection and inherited notebook cannot imply verification or collection')
  checkpoint='collect-click';await screenshot('review');await page.mouse.click(primary.x+primary.width/2,primary.y+primary.height/2)
  checkpoint='collect-receipt'
  if(outcome!=='partial'&&outcome!=='read-failed'&&outcome!=='read-view')await reopenCollectedBatch(page,batch.id)
  await assertReceipt(outcome==='all'?4:3,outcome==='all'?0:1,outcome==='read-failed'||outcome==='read-view')
  const firstIds=hasUnselected?['compact-c1','compact-c2','compact-c4']:candidates.map(item=>item.id)
  assert.deepEqual(calls.slice(-(firstIds.length+1)),[...firstIds.map(id=>`verify:${id}`),`collect:${firstIds.join(',')}`]);assert.equal(manifests.length,1)
  if(hasUnselected){assert.equal(candidates[2].status,'ready');assert.equal(candidates[2].verification,null)}
  if(outcome==='partial'){assert.match(await page.$eval('.collection-result [role=alert]',node=>node.textContent),/1题未加入/);assert.equal(candidates[1].wrongQuestionId,null);assert.equal(candidates[1].status,'ready')}
  await screenshot(outcome==='read-failed'?'read-failed':'receipt')
  if(outcome==='read-view'){const view=await wheelTo('.collection-result-actions button:first-child');assert.equal(await page.$eval('.collection-result-actions button:first-child',button=>button.textContent.trim()),'查看错题本');await page.mouse.click(view.x+view.width/2,view.y+view.height/2);await page.waitForFunction(()=>location.pathname==='/student/wrong-book');assert.equal(manifests.length,1,'viewing durable successes does not retry collection');assert.equal(candidates.filter(item=>item.status==='collected').length,3);assert.equal(candidates[2].selected,false);return}
  if(outcome==='read-failed'){checkpoint='retry-read';readsBlocked=false;const retryRead=await wheelTo('.collection-retry-read');await page.mouse.click(retryRead.x+retryRead.width/2,retryRead.y+retryRead.height/2);await reopenCollectedBatch(page,batch.id);await assertReceipt(3,1);assert.equal(manifests.length,1,'retrying receipt synchronization cannot repeat POST collect')}
  if(hasUnselected){
   const refreshDialogs=[],acceptRefresh=dialog=>{refreshDialogs.push(dialog.type());void dialog.accept()}
   page.on('dialog',acceptRefresh)
   try{checkpoint='reload-receipt';await page.reload({waitUntil:'domcontentloaded'});await assertReceipt(3,1)}finally{page.off('dialog',acceptRefresh)}
   assert.ok(refreshDialogs.every(type=>type==='beforeunload'),'a receipt refresh may confirm leaving the pending viewport save, never bypass an application dialog')
   if(process.env.PHOTO_REVIEW_DIAGNOSTICS)console.log(JSON.stringify({width,outcome,refreshDialogs,collections:manifests.length}))
   assert.equal(manifests.length,1,'reloading a saved receipt cannot submit the selected three again');await screenshot('restored-receipt')
  }
  if(outcome!=='all'){
   const remainingIndex=outcome==='partial'?1:2,remaining=candidates[remainingIndex]
   checkpoint='continue-review';const continueReview=await wheelTo('.collection-continue');await page.mouse.click(continueReview.x+continueReview.width/2,continueReview.y+continueReview.height/2);await page.waitForFunction(()=>document.querySelectorAll('.candidate-card').length===1&&!!document.querySelector('.candidate-summary'))
   assert.match(await page.$eval('.candidate-summary',button=>button.textContent.replace(/\s/g,'')),new RegExp(`第${remainingIndex+1}题`));assert.equal(await page.$$eval('.candidate-detail',nodes=>nodes.length),1)
   assert.equal(await page.$('.target-row'),null);assert.equal(batch.targetNotebookId,7,'继续收录仍使用既有目标，不再要求选本')
   if(pausedBudget){assert.ok(await page.$('.capture-intent'));assert.ok(await page.$('[aria-label="识别已暂停"]'));assert.deepEqual(batch.modelBudget,pausedBudget,'continuing review restores budget guidance without resetting its authority')}
   if(hasUnselected){assert.equal(remaining.selected,false,'continuing preserves the explicitly unselected remaining question');assert.equal(await page.$eval('.collection-primary',button=>button.disabled),true);checkpoint='reselect-wheel';const selected=page.waitForResponse(response=>response.request().method()==='PATCH'&&response.url().endsWith(`/candidates/${remaining.id}`));const checkbox=await wheelTo('.candidate-top input');checkpoint='reselect-click';await page.mouse.click(checkbox.x+checkbox.width/2,checkbox.y+checkbox.height/2);checkpoint='reselect-response';await selected}
   else{assert.equal(remaining.selected,true);assert.equal(remaining.wrongQuestionId,null);assert.match(await page.$eval('.candidate-card [role=alert]',node=>node.textContent),/第2题收录失败/)}
   await page.waitForSelector('.collection-primary:not(:disabled)');await screenshot('remaining');const final=await wheelTo('.collection-primary');await page.mouse.click(final.x+final.width/2,final.y+final.height/2);await reopenCollectedBatch(page,batch.id);await assertReceipt(4,0)
   assert.equal(manifests.length,2);assert.ok(manifests[1].candidates.some(item=>item.id===remaining.id),'the failed or unselected question survives until its successful retry')
   if(hasUnselected)assert.deepEqual(manifests[1].candidates.map(item=>item.id),[remaining.id],'only the explicitly reselected remaining question is newly collected')
  }
  assert.ok(candidates.every(item=>item.status==='collected'&&item.wrongQuestionId));assert.deepEqual([...savedWrites].sort(),candidates.map(item=>item.id),'every candidate produces one saved question despite retries')
  assert.ok(candidates.every(item=>calls.filter(call=>call===`verify:${item.id}`).length===1),'completed checks are not repeated for receipt retries')
  await screenshot('all-added')
  checkpoint='return-wrongbook';const button=await page.$('.collection-result-actions button:first-child');assert.equal(await page.evaluate(node=>node.textContent.trim(),button),'查看错题本');await button.click()
  await page.waitForFunction(()=>location.pathname==='/student/wrong-book');assert.equal(new URL(page.url()).searchParams.get('notebook'),'7');assert.deepEqual(handlerErrors,[])
  if(process.env.PHOTO_REVIEW_DIAGNOSTICS)console.log(JSON.stringify({width,outcome,checkpoint,diagnostics,calls,collections:manifests.length}))
 }catch(error){const dom=await page?.evaluate(()=>({path:location.pathname,text:document.body.textContent.slice(0,1600),inputs:[...document.querySelectorAll('.candidate-top input')].map(input=>({checked:input.checked,disabled:input.disabled,rect:{x:input.getBoundingClientRect().x,y:input.getBoundingClientRect().y}}))})).catch(()=>null);throw new Error(`${error.message}; compactDiagnostic=${JSON.stringify({checkpoint,diagnostics,calls,collections:manifests.length,handlerErrors,dom})}`,{cause:error})}finally{await browser.close()}
})

for (const size of [{ width: 1440, height: 600 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }, { width: 1440, height: 900, theme: 'smart-blue' }, { width: 1024, height: 768, theme: 'smart-blue' }]) test(`multi-question review scroll reaches editing and collection ${size.width}x${size.height}${size.theme ? ` ${size.theme}` : ''}`, { skip: !base || !chrome, timeout: 40000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls=[]
 const longTitle = '小明在数学实践活动中记录了相关数据，请根据已知条件说明理由并写出完整解题过程。'.repeat(12)
 const candidates = [1, 2, 3, 4].map(n => ({ id: `scroll-c${n}`, revision: 1, regions: [{ pageId: 'scroll-p1', rect: { x: 80, y: 100 + n * 250, width: 860, height: 200 } }], selected: true, status: 'ready', wrongQuestionId: null, sessionId: null, error: null, verification: null, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, card: { title: `第 ${n} 题：${n === 4 ? longTitle : '解方程：$x+3=8$。'}`, type: 'short_answer', subject: '数学', options: n === 4 ? ['A', 'B', 'C', 'D'].map(label => ({ label, content: '请对照材料中的数据说明这个选项是否成立。' })) : [], userAnswer: '4' } }))
 const batch = { id: 'scroll-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: [{ id: 'scroll-p1', order: 0, width: 1024, height: 1536 }], candidates }
 let releaseCollection
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: size.width, height: size.height, hasTouch: size.width < 769 })
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'photo-scroll-fixture'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', theme) }, size.theme || 'garden')
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/scroll-batch') && request.method() === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/verify')) { const candidate=candidates.find(item=>path.includes(item.id)),body=JSON.parse(request.postData());assert.equal(body.expectedRevision,candidate.revision);assert.equal(body.expectedBatchRevision,batch.revision);assert.deepEqual(body.verification,{complete:true,structureConfirmed:true,missing:[],answerStatus:'readable',source:'image'});calls.push(`verify:${candidate.id}`);candidate.verification=body.verification;candidate.revision++;batch.revision++;return reply(batch) }
   if (path.endsWith('/collect')) {
    const body = JSON.parse(request.postData()); assert.equal(body.candidates.length, 4); assert.equal(body.targetNotebookId, 7);assert.ok(candidates.every(candidate=>candidate.verification?.complete&&candidate.verification.structureConfirmed));assert.deepEqual(body.candidates,candidates.map(candidate=>({id:candidate.id,expectedRevision:candidate.revision})));calls.push('collect')
    releaseCollection = () => { for (const [index, candidate] of candidates.entries()) { candidate.status = 'collected'; candidate.wrongQuestionId = 42 + index; candidate.revision++ }; batch.status = 'completed'; batch.revision++; return reply(candidates.map(candidate => ({ candidateId: candidate.id, wrongQuestionId: candidate.wrongQuestionId, error: null }))) }
    return
   }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=collect&batch=scroll-batch&candidate=scroll-c4`)
  await page.waitForSelector('.candidate-card.active .manual-title-preview'); await page.waitForSelector('.region-stage img')
  assert.deepEqual(calls,[],'all recognition results remain unconfirmed until the final human action');assert.equal(await page.$$eval('.candidate-summary',nodes=>nodes.length),4,'all four questions retain their summaries');assert.equal(await page.$$eval('.candidate-detail',nodes=>nodes.length),1,'only the selected long question expands');assert.match(await page.$eval('.candidate-card.active .manual-title-preview',node=>node.textContent),new RegExp(longTitle),'the compact summary does not truncate the selected question content')
  assert.equal(await page.$eval('.app-main-layout', node => node.dataset.studentStyle), size.theme || 'garden', 'production page inherits the selected student theme')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
  async function screenshot(state) { if (process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-review-scroll-${size.width}${size.theme ? `-${size.theme}` : ''}${state ? `-${state}` : ''}.png`) }) } }
  await screenshot('first')
  const footer=await page.$eval('.review-footer',node=>{const rect=node.getBoundingClientRect();return{position:getComputedStyle(node).position,top:rect.top,bottom:rect.bottom}})
  if(size.width<=768){assert.equal(footer.position,'fixed');assert.ok(footer.top>=0&&footer.bottom<=size.height,'mobile final collection stays visible in the first viewport')}else{assert.notEqual(footer.position,'fixed');assert.ok(footer.top>size.height,'desktop retains natural scroll to the actions after the expanded long question')}
  const scrollTop = () => page.$eval('.content-body', node => node.scrollTop)
  const bounds = selector => page.$eval(selector, node => { const rect=node.getBoundingClientRect(),body=document.querySelector('.content-body').getBoundingClientRect(),footer=document.querySelector('.review-footer'),fixed=footer&&getComputedStyle(footer).position==='fixed',bottom=fixed&&!footer.contains(node)?Math.min(innerHeight,footer.getBoundingClientRect().top-8):innerHeight,top=Math.max(0,body.top);return{x:rect.x,y:rect.y,width:rect.width,height:rect.height,top,bottom,visible:rect.top>=top&&rect.bottom<=bottom,unobscured:node.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))} })
  async function wheelTo(selector) {
   for (let attempt = 0; attempt < 30; attempt++) {
    const rect = await bounds(selector)
    if (rect.visible && rect.unobscured) return rect
    const deltaY = rect.y < rect.top ? Math.max(-400, rect.y - rect.top - 20) : Math.min(400, rect.y + rect.height - rect.bottom + 20)
    await page.mouse.move(size.width - 20, Math.min(size.height - 40, 300)); await page.mouse.wheel({ deltaY }); await new Promise(resolve => setTimeout(resolve, 60))
   }
   assert.fail(`ordinary wheel cannot reach ${selector}`)
  }
  const source = await page.$eval('.region-stage', node => { const rect = node.getBoundingClientRect(),body=document.querySelector('.content-body').getBoundingClientRect(),footer=document.querySelector('.review-footer'),limit=footer&&getComputedStyle(footer).position==='fixed'?footer.getBoundingClientRect().top:innerHeight,x=Math.min(body.right-20,Math.max(body.left+20,rect.x+rect.width/2)),y=Math.max(body.top+20,Math.min(limit-20,rect.y+Math.min(50,rect.height/2))),hit=document.elementFromPoint(x,y);return{x,y,inBody:!!hit?.closest('.content-body'),underFooter:!!footer?.contains(hit)} })
  assert.equal(source.inBody,true);assert.equal(source.underFooter,false,'the initial wheel point must reach the real scroll owner above the fixed actions')
  await page.mouse.move(source.x, source.y); await page.mouse.wheel({ deltaY: 600 })
  await page.waitForFunction(() => document.querySelector('.content-body').scrollTop > 0, { timeout: 2000 })
  await wheelTo('.review-footer button.primary')
  const reachedFooter = await scrollTop(); assert.ok(reachedFooter > 0, 'wheel scrolls the saved workspace owner, not a scripted scrollIntoView')
  const lastSummary=await wheelTo('.candidate-card:last-child .candidate-summary');assert.equal(lastSummary.unobscured,true,'the final candidate is reachable without being covered by the mobile action')
  const editButton = await wheelTo('.candidate-card.active .correction-toggle'); await page.mouse.click(editButton.x + editButton.width / 2, editButton.y + editButton.height / 2)
  await page.waitForSelector('.card-fields textarea')
  const editor = await wheelTo('.card-fields textarea'); await page.mouse.click(editor.x + editor.width / 2, editor.y + editor.height / 2)
  assert.equal(await page.$eval('.card-fields textarea', node => node === document.activeElement), true, 'long-question editor is reachable and focusable')
  assert.equal(await page.$('.source-filter, .structure-tools, .region-tools, .verification'), null, 'ordinary multi-question text editing keeps advanced checks collapsed')
  const checkedAction = await wheelTo('.review-footer button.primary'); assert.ok(checkedAction.visible, 'ordinary editing leaves the single final collection action reachable')
  const closeEdit = await wheelTo('.candidate-card.active .correction-toggle'); await page.mouse.click(closeEdit.x + closeEdit.width / 2, closeEdit.y + closeEdit.height / 2); await page.waitForSelector('.card-fields textarea', { hidden: true })
  if (size.width === 390) {
   const client = await page.createCDPSession(), beforeTouch = await scrollTop()
   await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: size.width - 30, y: 170 }] })
   for (const y of [250, 350, 450, 550]) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: size.width - 30, y }] }); await new Promise(resolve => setTimeout(resolve, 35)) }
   await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await new Promise(resolve => setTimeout(resolve, 200))
   assert.ok(await scrollTop() < beforeTouch, 'mobile touch swipe moves the same workspace naturally'); await client.detach()
  }
  const collectButton = await wheelTo('.review-footer button.primary')
  assert.equal(await page.$eval('.review-footer button.primary', node => node.disabled), false)
  await screenshot('actions')
  assert.deepEqual(calls,[],'scrolling and opening the editor do not check or collect any question')
  const collectRequest = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/student/photo-study/batches/scroll-batch/collect')
  await page.mouse.click(collectButton.x + collectButton.width / 2, collectButton.y + collectButton.height / 2)
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => node.textContent.includes('正在逐题收录')))
  await collectRequest
  assert.equal(typeof releaseCollection,'function');assert.deepEqual(calls,['verify:scroll-c1','verify:scroll-c2','verify:scroll-c3','verify:scroll-c4','collect'],'one final action saves each selected human check before the collection manifest')
  const busyTop = await scrollTop(); await page.mouse.move(size.width - 20, Math.min(size.height - 40, 300)); await page.mouse.wheel({ deltaY: -400 }); await new Promise(resolve => setTimeout(resolve, 150))
  assert.ok(await scrollTop() < busyTop, 'collection disables commands while keeping page scrolling available')
  await wheelTo('.review-footer button.primary'); await releaseCollection()
  await reopenCollectedBatch(page,batch.id)
  await page.waitForFunction(() => document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes('已加入4题'))
  assert.equal(await page.$('.candidate-list,.collection-primary,.collection-continue'),null,'all four successful receipts replace review with a completed result')
  const resultButton = await wheelTo('.collection-result-actions button:first-child');assert.equal(await page.$eval('.collection-result-actions button:first-child',node=>node.textContent.trim()),'查看错题本')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
  await screenshot('')
  await page.mouse.click(resultButton.x + resultButton.width / 2, resultButton.y + resultButton.height / 2); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
 } finally { await browser.close() }
})

function photoSlowGate() {
 let enter, release
 return { entered: new Promise(resolve => { enter = resolve }), released: new Promise(resolve => { release = resolve }), enter: () => enter(), release: () => release() }
}
async function withPhotoSlowFixture({ restored = false, delayUpload = false, delayLocate = false, delayRecognition = false, rejectFirstUpload = false, failReadAfterRecognition = false } = {}, run) {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const candidate = { id: 'slow-c1', revision: 1, regions: [{ pageId: 'slow-p1', rect: { x: 0, y: 0, width: 1024, height: 1536 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }
 const batch = { id: 'slow-batch', revision: restored ? 3 : 1, contractVersion: 2, acquisitionStatus: restored ? 'ended' : 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: restored ? [{ id: 'slow-p1', order: 0, width: 1024, height: 1536 }] : [], candidates: restored ? [candidate] : [] }
 const state = { batch, candidate, upload: photoSlowGate(), locate: photoSlowGate(), recognition: photoSlowGate(), calls: [], uploadRequestIds: [], verifyBodies: [], readFailed: photoSlowGate(), readUnavailable: false, handlerErrors: [], fixtureFailure: photoSlowGate() }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => { void (async () => {
   const path = new URL(request.url()).pathname, method = request.method()
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   const unavailable = message => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/batches') && method === 'POST') return reply(batch)
   if (path.endsWith('/pages') && method === 'POST') {
    state.calls.push('upload'); state.upload.enter()
    const rawBody = await request.fetchPostData() ?? request.postData()
    const boundary = request.headers()['content-type']?.match(/boundary=([^;]+)/)?.[1]?.replace(/^"|"$/g, '')
    assert.ok(boundary && rawBody, 'the upload has a multipart boundary and body')
    // Chrome/CDP reports this intercepted binary multipart body as base64.
    // Accept either representation only when it matches the real HTTP boundary.
    const body = rawBody.startsWith(`--${boundary}`) ? rawBody : Buffer.from(rawBody, 'base64').toString('utf8')
    assert.ok(body.startsWith(`--${boundary}\r\n`), 'the decoded body matches the HTTP multipart boundary')
    const requestId = body.match(/name="requestId"\r?\n\r?\n([^\r\n]+)/)?.[1]
    assert.ok(requestId, 'the multipart upload includes a stable requestId')
    state.uploadRequestIds.push(requestId)
    if (delayUpload && state.uploadRequestIds.length === 1) { state.upload.enter(); await state.upload.released }
    if (rejectFirstUpload && state.uploadRequestIds.length === 1) return unavailable('测试：保存图片暂时失败')
    batch.pages = [{ id: 'slow-p1', order: 0, width: 1024, height: 1536 }]; batch.revision++
    return reply({ ...batch, uploadedPageId: 'slow-p1' })
   }
   if (path.endsWith('/image')) { state.calls.push('image'); return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') }) }
   if (path.endsWith('/transcribe')) {
    state.calls.push('transcribe'); assert.equal(JSON.parse(request.postData()).expectedBatchRevision, batch.revision)
    state.locate.enter(); if (delayLocate) await state.locate.released
    const assessment = { verdict: 'wrong', correctAnswer: '4', analysis: '先去括号，再移项。' }
    Object.assign(candidate, { source: { kind: 'whole_page', pageId: 'slow-p1', questionKey: 'q1', questionNo: '1' }, regions: [], review: { model: assessment, current: assessment, decision: 'pending' }, status: 'source_ready', card: { title: '解方程：$2(x+3)=14$', type: 'short_answer', subject: '数学', options: [], userAnswer: '5' } })
    batch.pages[0].agent = { status: 'ready', requestId: JSON.parse(request.postData()).requestId, deadlineAt: new Date().toISOString(), message: null }
    batch.candidates = [candidate]; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/locate')) {
    state.calls.push('locate'); assert.equal(JSON.parse(request.postData()).expectedBatchRevision, batch.revision)
    state.locate.enter(); if (delayLocate) await state.locate.released
    batch.candidates = [candidate]; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/intention')) { batch.mode = JSON.parse(request.postData()).mode; batch.revision++; batch.decisionRevision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, batch.revision); batch.acquisitionStatus = body.action === 'end' ? 'ended' : 'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) {
    state.calls.push('recognize'); assert.equal(JSON.parse(request.postData()).expectedRevision, candidate.revision)
    state.recognition.enter(); if (delayRecognition) await state.recognition.released
    Object.assign(candidate, { revision: candidate.revision + 1, status: 'ready', recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' }, card: { title: '解方程：$2(x+3)=14$', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } })
    batch.revision++; state.readUnavailable = failReadAfterRecognition; return reply(candidate)
   }
   if (path.endsWith('/slow-batch') && method === 'GET') {
    state.calls.push('read-batch')
    if (state.readUnavailable) { state.readFailed.enter(); return unavailable('测试：识别已完成，批次暂时无法读取') }
    return reply(batch)
   }
   if (path.endsWith('/verify')) {
    const body = JSON.parse(request.postData()); state.verifyBodies.push(body)
    assert.equal(state.readUnavailable, false, 'cannot verify until the canonical batch has been reread')
    assert.equal(body.expectedBatchRevision, batch.revision, 'only the returned canonical revision can authorize a write')
    assert.equal(body.expectedRevision, candidate.revision)
    candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   if (path.endsWith('/draft')) return reply(null)
   if(path.endsWith('/collect')){state.calls.push('collect');assert.ok(candidate.verification?.complete&&candidate.verification.structureConfirmed);candidate.status='collected';candidate.wrongQuestionId=42;candidate.revision++;batch.revision++;batch.status='completed';return reply([{candidateId:candidate.id,wrongQuestionId:42,error:null}])}
   if(path.endsWith('/wrong-question-notebooks'))return reply([{id:7,name:'数学',count:0}])
   if (path.endsWith('/teacher')) assert.fail('these collection regression scenarios must not start learning')
   return reply([])
  })().catch(async cause => { state.handlerErrors.push(cause); state.fixtureFailure.enter(); if (!request.isInterceptResolutionHandled()) await request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 500, message: 'Test fixture assertion failed' }) }) }) })
  const upload = () => page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'slow-question.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  const clickText = text => page.$$eval('button', (buttons, text) => { const button = buttons.find(item => item.textContent.trim() === text); if (!button) throw new Error(`Missing button: ${text}`); if (button.disabled) throw new Error(`Disabled button: ${text}`); button.click() }, text)
  await page.goto(`${base}/student/photo-study?mode=collect${restored ? '&batch=slow-batch' : ''}`)
  await page.waitForSelector(restored ? '.candidate-detail' : '.desktop-upload')
  await Promise.race([run({ page, state, upload, clickText }), state.fixtureFailure.entered.then(() => { throw state.handlerErrors[0] })])
  assert.deepEqual(state.handlerErrors, [], 'the API fixture accepted every outbound contract')
 } finally {
  state.upload.release(); state.locate.release(); state.recognition.release()
  await browser.close()
 }
}

test('photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ delayUpload: true, rejectFirstUpload: true }, async ({ page, state, upload, clickText }) => {
  await upload(); await state.upload.entered
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => /正在保存图片/.test(node.textContent)))
  assert.equal(await page.$$eval('[role=alert]', nodes => nodes.some(node => /尚未确认上传|重试未完成图片|移除未完成图片/.test(node.textContent))), false, 'an unresolved POST /pages cannot render the red failedUploads alert')
  assert.equal(state.uploadRequestIds.length, 1)
  state.upload.release()
  await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => /尚未确认上传/.test(node.textContent)))
  assert.deepEqual(await page.$$eval('[role=alert] button', nodes => nodes.filter(node => /重试未完成图片|移除未完成图片/.test(node.textContent)).map(node => ({ text: node.textContent.trim(), disabled: node.disabled }))), [{ text: '重试未完成图片', disabled: false }, { text: '移除未完成图片', disabled: false }])
  await clickText('重试未完成图片')
  await page.waitForSelector('.capture-recognize:not(:disabled)'); await clickText('识别全部题目')
  await page.waitForSelector('.whole-page-review')
  assert.equal(state.uploadRequestIds.length, 2); assert.equal(state.uploadRequestIds[1], state.uploadRequestIds[0], 'retry keeps the first upload requestId')
  assert.equal(state.batch.pages.length, 1); assert.equal(state.calls.filter(call => call === 'transcribe').length, 1)
  assert.equal(await page.$$eval('[role=alert]', nodes => nodes.some(node => /尚未确认上传/.test(node.textContent))), false)
 })
})

test('photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ delayLocate: true }, async ({ page, state, upload, clickText }) => {
  await upload(); await page.waitForSelector('.capture-recognize:not(:disabled)'); await clickText('识别全部题目'); await state.locate.entered
  await page.waitForFunction(() => document.querySelector('.original-panel .region-picker img')?.complete && document.querySelector('.original-panel .region-picker img')?.naturalWidth > 0)
  assert.equal(state.batch.pages.length, 1)
  assert.match(await page.$eval('[aria-label=整页识别进度]', node => node.textContent), /正在识别整页题目.*停止整页识别/)
  assert.equal(await page.$$eval('[role=alert]', nodes => nodes.some(node => /尚未确认上传/.test(node.textContent))), false)
  assert.equal(state.calls.includes('recognize'), false)
  state.locate.release()
  await page.waitForSelector('.whole-page-review')
  assert.equal(state.calls.filter(call => call === 'transcribe').length, 1)
 })
})

test('photo wait state: delayed recognition describes the active question as recognizing', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, delayRecognition: true }, async ({ page, state, clickText }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.recognition.entered
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => /正在识别/.test(node.textContent)))
  assert.match(await page.$eval('.candidate-detail', node => node.textContent), /识别中|正在识别/, 'the active card presents the pending operation instead of an idle prompt')
  assert.doesNotMatch(await page.$eval('.candidate-detail', node => node.textContent), /请先识别题目|尚未识别，请重试/)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
  state.recognition.release()
  await page.waitForSelector('.manual-question')
  assert.match(await page.$eval('.manual-question', node => node.textContent), /解方程/)
  assert.equal(await page.$eval('.review-footer button.primary', node => node.disabled), false)
 })
})

test('photo wait state: recognition success followed by batch-read failure retries only the canonical read', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, failReadAfterRecognition: true }, async ({ page, state, clickText }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.readFailed.entered
  await page.waitForSelector('[role=alert][aria-label="识别结果同步失败"]')
  assert.match(await page.$eval('[aria-label="识别结果同步失败"]', node => node.textContent), /题目已识别.*暂未同步/)
  assert.equal(await page.$$eval('button', nodes => nodes.some(node => node.textContent.trim() === '重试读取识别结果' && !node.disabled)), true, 'successful recognition with a failed batch read exposes a read-only retry')
  await page.waitForSelector('.manual-question')
  assert.match(await page.$eval('.manual-question', node => node.textContent), /解方程/)
  assert.equal(await page.$eval('.review-footer button.primary', node => node.disabled), true, 'the returned card is a preview until the batch read supplies its revision')
  assert.equal(state.verifyBodies.length, 0); assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
  state.readUnavailable = false
  await clickText('重试读取识别结果')
  await page.waitForFunction(() => document.querySelector('.review-footer button.primary') && !document.querySelector('.review-footer button.primary').disabled)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1, 'retry cannot pay for or execute another recognition')
  const canonicalRevision = state.batch.revision
  await page.click('.review-footer button.primary')
  await reopenCollectedBatch(page,state.batch.id)
  await page.waitForFunction(() => document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes('已加入1题'))
  assert.equal(state.calls.filter(call=>call==='collect').length,1,'after canonical read the final action verifies then collects')
  assert.equal(state.verifyBodies.length, 1)
  assert.equal(state.verifyBodies[0].expectedBatchRevision, canonicalRevision)
  assert.equal(state.verifyBodies[0].expectedRevision, 2)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
 })
})

test('photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, delayRecognition: true, failReadAfterRecognition: true }, async ({ page, state, clickText }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.recognition.entered
  await page.click('.photo-header > button')
  await page.waitForSelector('[role=alertdialog][aria-label="离开拍题"]')
  assert.equal(await page.$eval('[aria-label="离开拍题"] button:last-of-type', node => node.disabled), true, 'leaving waits for the active recognition request')
  assert.match(await page.$eval('[aria-label="离开拍题"] p', node => node.textContent), /正在保存/)
  state.recognition.release(); await state.readFailed.entered
  await page.waitForSelector('[role=alert][aria-label="识别结果同步失败"]')
  await page.waitForFunction(() => document.querySelector('[aria-label="离开拍题"] button:last-of-type')?.disabled === false)
  assert.doesNotMatch(await page.$eval('[aria-label="离开拍题"] p', node => node.textContent), /正在保存|等待完成/)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1); assert.equal(state.verifyBodies.length, 0)
  await page.click('[aria-label="离开拍题"] button:last-of-type')
  await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1, 'leaving cannot repeat the completed model request')
 })
})

test('photo wait state: return remains available after a completed recognition loses its canonical read', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, delayRecognition: true, failReadAfterRecognition: true }, async ({ page, state }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.recognition.entered
  state.recognition.release(); await state.readFailed.entered
  await page.waitForFunction(() => document.querySelector('[aria-label="识别结果同步失败"] button')?.disabled === false)
  await page.click('.photo-header > button')
  await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
  assert.equal(state.verifyBodies.length, 0)
  assert.equal(state.calls.filter(call => call === 'collect').length, 0)
 })
})


test('pointing at a user-edited question preserves recognition provenance', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sessionId = '11111111-1111-4111-8111-111111111111', calls = []
 const candidate = { id: 'user-c1', revision: 2, status: 'ready', selected: true, sessionId: null, wrongQuestionId: null, regions: [{ pageId: 'user-p1', role: 'stem', rect: { x: 80, y: 300, width: 860, height: 650 } }], card: { title: '人工修正：解方程 $x+3=8$', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'user' }, verification: null }
 const batch = { id: 'user-batch', revision: 3, contractVersion: 2, acquisitionStatus: 'ended', mode: 'teacher', collectionStyle: 'batch', status: 'draft', pages: [{ id: 'user-p1', order: 0, width: 1024, height: 1536 }], candidates: [candidate] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'user-source-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/user-batch')) return reply(batch)
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { batch.acquisitionStatus = 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); return reply(candidate) }
   if (path.endsWith('/verify')) { candidate.verification = JSON.parse(request.postData()).verification; calls.push('verify'); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { calls.push('teacher'); candidate.sessionId = sessionId; return reply({ sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/coaching')) return reply({ sessionId, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: candidate.card.title, hasSourceImage: false }, messages: [], learningMap: { content: '两边减去 3，得到 $x=5$。' } })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=teacher&batch=user-batch`)
  await page.waitForSelector('.capture-pages .region-box:not(:disabled)'); assert.deepEqual(calls, [], 'opening edited history does not silently start learning')
  await page.click('.capture-pages .region-box');await page.waitForSelector('.batch-review .verification button.primary:not(:disabled)')
  assert.deepEqual(calls,[],'pointing at edited history does not infer a human review')
  await page.click('.verification button.primary');await assertIndependentLearning(page, sessionId, batch.id, candidate.id)
  assert.deepEqual(calls, ['verify', 'teacher'], 'a ready edited question is verified before teaching without repeated recognition')
  assert.deepEqual(candidate.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'user' })
  assert.equal(new URL(page.url()).pathname, `/student/photo-study/sessions/${sessionId}`)
 } finally { await browser.close() }
})

for(const outcome of ['unknown','conflict']) test(`final collection verification ${outcome==='unknown'?'retries the original unknown receipt':'reloads a changed version before creating a new receipt'}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const checks=[], collections=[], handlerErrors=[]
 const candidates=[1,2].map(n=>({id:`receipt-c${n}`,revision:1,status:'ready',selected:true,sessionId:null,wrongQuestionId:null,verification:null,error:null,regions:[{pageId:'receipt-p1',role:'stem',rect:{x:80,y:n*400,width:860,height:300}}],card:{title:`第 ${n} 题：解方程 $x+3=8$`,type:'short_answer',subject:'数学',options:[],userAnswer:''},recognitionEvidence:{complete:true,missing:[],answerStatus:'blank',source:'image'}}))
 const batch={id:'receipt-batch',revision:1,contractVersion:2,acquisitionStatus:'ended',decisionRevision:1,mode:'collect',collectionStyle:'batch',targetNotebookId:7,status:'draft',pages:[{id:'receipt-p1',order:0,width:1024,height:1536}],candidates}
 try {
  const page=await browser.newPage();page.setDefaultTimeout(8000);await page.setViewport({width:1440,height:900})
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('xy-token','verification-receipt-fixture');localStorage.setItem('xy-role','student')})
  await page.setRequestInterception(true)
  page.on('request',request=>{void(async()=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
   if(path.endsWith('/wrong-question-notebooks'))return reply([{id:7,name:'数学',count:0}])
   if(path.endsWith('/image'))return request.respond({status:200,contentType:'image/png',body:image})
   if(path.endsWith('/receipt-batch')&&request.method()==='GET')return reply(batch)
   if(path.endsWith('/presentation')){batch.viewState=JSON.parse(request.postData()).viewState;batch.revision++;return reply(batch)}
   if(path.endsWith('/verify')){
    const candidate=candidates.find(item=>path.includes(item.id)),body=JSON.parse(request.postData())
    assert.ok(body.requestId);assert.deepEqual(body.verification,{complete:true,structureConfirmed:true,missing:[],answerStatus:'blank',source:'image'})
    checks.push({id:candidate.id,body})
    if(outcome==='unknown'&&candidate.id==='receipt-c1'&&checks.length===2){assert.deepEqual(body,checks[0].body,'a lost response replays the original receipt rather than creating another human check');return reply(batch)}
    assert.equal(body.expectedRevision,candidate.revision);assert.equal(body.expectedBatchRevision,batch.revision)
    if(outcome==='conflict'&&checks.length===1){batch.revision++;return request.respond({status:409,contentType:'application/json',body:JSON.stringify({code:409,message:'批次已更新，请重新加载'})})}
    candidate.verification=body.verification;candidate.revision++;batch.revision++
    if(checks.length===1)return request.abort('failed')
    return reply(batch)
   }
   if(path.endsWith('/collect')){
    const body=JSON.parse(request.postData());collections.push(body)
    assert.equal(body.targetNotebookId,7);assert.equal(body.expectedBatchRevision,batch.revision);assert.deepEqual(body.candidates,candidates.map(candidate=>({id:candidate.id,expectedRevision:candidate.revision})))
    assert.ok(candidates.every(candidate=>candidate.verification?.complete&&candidate.verification.structureConfirmed),'the manifest follows every saved human check')
    candidates.forEach((candidate,index)=>{candidate.status='collected';candidate.wrongQuestionId=42+index;candidate.revision++});batch.status='completed';batch.revision++
    return reply(candidates.map(candidate=>({candidateId:candidate.id,wrongQuestionId:candidate.wrongQuestionId,error:null})))
   }
   if(path.endsWith('/teacher')||path.endsWith('/recognize')||path.endsWith('/map/stream'))assert.fail('reviewing recognized collection content cannot invoke teaching or another model request')
   return reply([])
  })().catch(async error=>{handlerErrors.push(error);if(!request.isInterceptResolutionHandled())await request.respond({status:500,contentType:'application/json',body:JSON.stringify({message:'Fixture contract failed'})})})})
  await page.goto(`${base}/student/photo-study?mode=collect&batch=receipt-batch`)
  await page.waitForFunction(()=>document.querySelectorAll('.candidate-summary').length===2&&document.querySelectorAll('.candidate-detail').length===1&&document.querySelector('.collection-primary')?.disabled===false)
  assert.deepEqual(checks,[]);assert.deepEqual(collections,[]);assert.equal(await page.$('.verification'),null,'the list uses a single final human confirmation')
  await page.$eval('.review-footer button.primary',button=>{button.click();button.click()})
  await page.waitForFunction(()=>document.querySelector('.review-footer button.primary')?.disabled===false&&[...document.querySelectorAll('[role=alert]')].some(node=>node.textContent.trim()))
  assert.equal(checks.length,1,'a duplicate click cannot overlap the unresolved verification');assert.equal(collections.length,0,'an unknown verification result cannot proceed to collection');assert.equal(candidates[1].verification,null,'remaining questions wait for the first receipt')
  if(outcome==='conflict'){
   await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(button=>button.textContent==='载入最新版本并重新核对'&&!button.disabled))
   await page.click('.review-footer button.primary');assert.equal(checks.length,1,'a known version conflict cannot silently reuse its stale receipt')
   await page.$$eval('button',buttons=>buttons.find(button=>button.textContent==='载入最新版本并重新核对').click())
   await page.waitForFunction(()=>![...document.querySelectorAll('button')].some(button=>button.textContent==='载入最新版本并重新核对')&&!document.querySelector('.review-footer button.primary')?.disabled)
  }
  await page.click('.review-footer button.primary')
  await reopenCollectedBatch(page,batch.id)
  await page.waitForFunction(()=>document.querySelector('.collection-result')?.textContent.replace(/\s/g,'').includes('已加入2题'))

  assert.deepEqual(handlerErrors,[]);assert.deepEqual(checks.map(check=>check.id),['receipt-c1','receipt-c1','receipt-c2']);assert.equal(collections.length,1)
  if(outcome==='unknown')assert.deepEqual(checks[1].body,checks[0].body)
  else{assert.notEqual(checks[1].body.requestId,checks[0].body.requestId);assert.ok(checks[1].body.expectedBatchRevision>checks[0].body.expectedBatchRevision,'explicit reload authorizes the newer revision');assert.equal(checks[1].body.expectedRevision,checks[0].body.expectedRevision)}
  assert.notEqual(checks[2].body.requestId,checks[0].body.requestId,'independent questions have independent verification receipts')
 } finally { await browser.close() }
})
