import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const imagePath = fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
const image = readFileSync(imagePath)
const verification = { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' }
const assessment = verdict => ({ verdict, correctAnswer: verdict === 'pending' ? '' : '2', analysis: verdict === 'pending' ? '' : '把两个单位相加得到 2。' })
function candidate(n, verdict) {
  return { id: `agent-c${n}`, revision: 1, selected: verdict === 'wrong', status: 'source_ready', wrongQuestionId: null, sessionId: null, error: null, verification: null,
    source: { kind: 'whole_page', pageId: 'agent-page', questionKey: `q${n}`, questionNo: String(n) }, regions: [],
    review: { model: assessment(verdict), current: assessment(verdict), decision: 'pending' },
    card: { title: `第 ${n} 题：计算 $1+1$。`, type: 'fill_blank', subject: '数学', userAnswer: verdict === 'pending' ? '' : verdict === 'wrong' ? '3' : '2', options: [] } }
}
function initialBatch() {
  return { id: 'agent-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [{ id: 'agent-page', order: 0, width: 1024, height: 1536 }], candidates: [] }
}

function exitFixture(fixture) {
  fixture.batch.acquisitionStatus = 'ended'
  fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
  fixture.batch.candidates = [candidate(1, 'wrong'), candidate(2, 'correct'), candidate(3, 'wrong')]
  fixture.batch.candidates[1].selected = true
  fixture.duplicateId = 'agent-c3'
}

for (const theme of ['garden', 'smart-blue']) for (const width of [320, 390, 430, 1024, 1440]) test(`partial collection can pause, restore and explicitly finish ${theme} ${width}px`, { skip: !base || !chrome, timeout: 45000 }, async () => {
  const f = await openFixture(width, exitFixture, theme)
  try {
    await f.page.setViewport({ width, height: 650, hasTouch: width < 769 })
    await f.click('收录已选题目（3道）')
    await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入2题/)
    assert.match(await f.page.$eval('.collection-progress', node => node.textContent), /已收录 2 道.*待处理 1 道.*当前勾选 1 道/)
    assert.match(await f.page.$eval('.collection-problems', node => node.textContent), /第 3 题.*已有相同题目/s)
    const saved = structuredClone(f.batch.candidates.slice(0, 2))
    await f.click('继续核对并重试1题')
    await f.page.waitForSelector('.whole-page-review')
    const footer = await f.page.$eval('.review-footer', node => { const rect = node.getBoundingClientRect(); return { position: getComputedStyle(node).position, bottom: rect.bottom, height: rect.height } })
    if (width < 769) { assert.equal(footer.position, 'fixed'); assert.ok(footer.bottom <= 651 && footer.height < 180) }
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    const evidenceDir = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-harness-diagnosis', 'photo-review-navigation')
    mkdirSync(evidenceDir, { recursive: true }); await f.page.screenshot({ path: resolve(evidenceDir, `collection-exit-${theme}-${width}.png`), fullPage: true })
    await f.click('暂存退出')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.status, 'draft')
    assert.equal(f.batch.viewState.selectedCandidateId, 'agent-c3')
    assert.equal(f.writes.some(write => write.path.endsWith('/complete-selection')), false)
    await f.open(); await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入2题/)
    await f.click('结束本次')
    await f.page.waitForSelector('[aria-label="结束本次收录"]')
    assert.match(await f.page.$eval('[aria-label="结束本次收录"]', node => node.textContent), /已收录的 2 道题会保留.*剩余 1 道题本次不再收录/s)
    await f.click('继续处理', '[aria-label="结束本次收录"]')
    assert.equal(f.batch.status, 'draft')
    await f.click('结束本次')
    f.loseCompleteResponse = theme === 'smart-blue' && width === 390
    await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.status, 'completed')
    assert.deepEqual(f.batch.candidates.slice(0, 2), saved)
    assert.equal(f.batch.candidates[2].selected, false)
    assert.equal(f.batch.candidates[2].review.decision, 'excluded')
    const ends = f.writes.filter(write => write.path.endsWith('/complete-selection'))
    assert.equal(ends.length, 1); assert.equal(ends[0].body.discardRemaining, true)
    await f.open(); await f.page.waitForSelector('[aria-label="整理已完成"]')
    assert.match(await f.page.$eval('[aria-label="整理已完成"]', node => node.textContent), /已收录的2题已保留.*其余1题本次未收录/)
    assert.equal(await f.page.$('[data-testid="photo-end-collection"]'), null)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

test('pause and back preserve unsaved editing until the user saves or cancels', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => { fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong')] })
  try {
    await f.click('修改'); await f.page.type('.review-fields > label:nth-of-type(2) input', '-暂存草稿')
    await f.click('暂存退出')
    assert.match(await f.page.$eval('.collection-exit-error', node => node.textContent), /先保存或取消/)
    assert.equal(await f.page.$eval('.review-fields > label:nth-of-type(2) input', node => node.value), '数学-暂存草稿')
    assert.match(f.page.url(), /photo-study/)
    await f.click('← 返回')
    assert.match(f.page.url(), /photo-study/)
    await f.click('取消')
    await f.click('暂存退出')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.status, 'draft')
    assert.equal(f.batch.candidates[0].card.subject, '数学')
    assert.equal(f.writes.some(write => write.path.endsWith('/complete-selection')), false)
  } finally { await f.browser.close() }
})

for (const width of [390, 1440]) test(`a successful selected subset leaves unselected questions in a resumable draft ${width}px`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(width, fixture => { exitFixture(fixture); fixture.batch.candidates[2].selected = false; fixture.duplicateId = null })
  try {
    await f.click('收录已选题目（2道）')
    await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.equal(f.batch.status, 'draft')
    assert.equal(f.batch.candidates[2].review.decision, 'pending')
    assert.match(await f.page.$eval('.collection-progress', node => node.textContent), /已收录 2 道.*待处理 1 道.*当前勾选 0 道/)
    assert.equal(f.writes.some(write => write.path.endsWith('/complete-selection')), false)
    const remaining = structuredClone(f.batch.candidates[2])
    await f.click('暂存退出')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    await f.open(); await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.deepEqual(f.batch.candidates[2], remaining)
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.candidates[2].review.decision, 'excluded')
    assert.equal(f.batch.candidates.filter(item => item.status === 'collected').length, 2)
    assert.equal(f.writes.filter(write => write.path.endsWith('/complete-selection')).length, 1)
  } finally { await f.browser.close() }
})

test('an incomplete question can be located for editing or skipped without collecting it', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => { fixture.batch.acquisitionStatus = 'ended'; const item = candidate(5, 'pending'); item.selected = true; fixture.batch.candidates = [item] })
  try {
    await f.click('收录已选题目（1道）')
    await f.page.waitForSelector('[aria-label="待处理题目"]')
    await f.click('修改此题')
    await f.page.waitForSelector('.review-fields')
    assert.match(await f.page.$eval('.review-fields textarea', node => node.value), /第 5 题/)
    await f.page.type('.review-fields > label:nth-of-type(2) input', '-未保存')
    await f.click('取消')
    await f.click('跳过此题')
    await f.page.waitForNetworkIdle({ idleTime: 100 })
    assert.equal(f.batch.candidates[0].selected, false)
    assert.equal(f.batch.candidates[0].card.subject, '数学')
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.candidates[0].review.decision, 'excluded')
    assert.equal(f.writes.some(write => /\/(collect|save-to-book)$/.test(write.path)), false)
  } finally { await f.browser.close() }
})

test('pause does not leave on failed position save and reconciles a committed lost acknowledgement', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => { fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong')]; fixture.failPresentation = true })
  try {
    await f.click('暂存退出')
    await f.page.waitForSelector('.collection-exit-error')
    assert.match(f.page.url(), /photo-study/)
    assert.equal(f.batch.viewState, undefined)
    f.failPresentation = false; f.losePresentationOnce = true
    await f.click('暂存退出')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.status, 'draft')
    assert.equal(f.batch.viewState.selectedCandidateId, 'agent-c1')
    assert.ok(f.writes.filter(write => write.path.endsWith('/presentation')).length >= 2)
    assert.equal(f.writes.some(write => /\/(collect|complete-selection)$/.test(write.path)), false)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const verdict of ['wrong', 'correct']) for (const action of ['view', 'retry']) test(`whole-page ${verdict} receipt survives failed reads and allows ${action}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(1440, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.candidates = [candidate(1, verdict), candidate(2, 'wrong')]
    fixture.batch.candidates[0].selected = true; fixture.batch.candidates[1].selected = false
    if (action === 'view') fixture.batch.candidates[0].card.title = Array.from({ length: 30 }, (_, index) => `第${index + 1}行题面条件。`).join('\n')
    fixture.blockReadAfterCollection = true
  })
  try {
    if (action === 'view') await f.page.setViewport({ width: 1440, height: 400 })
    await f.click('收录已选题目（1道）')
    await f.page.waitForSelector('.collection-retry-read:not(:disabled)')
    assert.equal(f.failedBatchReads, 2)
    assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入1题/)
    assert.match(await f.page.$eval('.collection-progress', node => node.textContent), /已收录 1 道.*待处理 1 道/)
    assert.equal(await f.page.$('.collection-problems'), null)
    const formalWrites = () => f.writes.filter(write => /\/(collect|review|save-to-book|complete-selection)$/.test(write.path))
    assert.equal(formalWrites().filter(write => /\/(collect|save-to-book)$/.test(write.path)).length, 1)
    const confirmedWrites = structuredClone(formalWrites())
    if (action === 'view') {
      f.failPresentation = true
      assert.ok(f.batch.viewState.scrollTop > 0, 'collecting a long question saved its actual review position before the result shortened the page')
      const failedPosition = f.page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/presentation') && response.status() === 503)
      await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = 0; node.dispatchEvent(new Event('scroll')) })
      await failedPosition
      await f.click('查看错题本', '.collection-result-actions')
      await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
      const query = new URL(f.page.url()).searchParams
      assert.equal(query.get('status'), verdict === 'correct' ? 'saved' : 'pending')
      assert.equal(query.get('collected'), verdict === 'correct' ? null : '987')
      assert.equal(f.batch.status, 'draft')
    } else {
      await f.click('重试读取收录结果')
      await f.page.waitForFunction(() => document.querySelector('.collection-retry-read:not(:disabled)'))
      assert.equal(f.failedBatchReads, 3)
      assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入1题/)
      f.blockBatchRead = false
      const reads = f.batchReads
      await f.click('重试读取收录结果')
      await f.page.waitForSelector('.collection-continue:not(:disabled)')
      assert.equal(f.batchReads, reads + 1)
      assert.equal(await f.page.$('.collection-retry-read'), null)
      assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入1题/)
      assert.equal(f.batch.candidates[0].status, 'collected')
      assert.equal(f.batch.candidates[1].status, 'source_ready')
      assert.match(f.page.url(), /photo-study/)
    }
    assert.deepEqual(formalWrites(), confirmedWrites)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

test('read retry resolves an unknown result alongside an earlier confirmed receipt without resubmitting either', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(1440, fixture => {
    fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong'), candidate(2, 'correct'), candidate(3, 'wrong')]
    fixture.batch.candidates[1].selected = true; fixture.batch.candidates[2].selected = false
    fixture.loseFavoriteResponse = true
  })
  try {
    await f.click('收录已选题目（2道）')
    await f.page.waitForSelector('.collection-retry-read:not(:disabled)')
    assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入1题/)
    assert.match(await f.page.$eval('.collection-problems', node => node.textContent), /第 2 题.*暂未确认/)
    assert.equal(await f.page.$$eval('.collection-result-actions button', nodes => nodes.some(node => node.textContent.trim() === '查看错题本' && !node.disabled)), true)
    const writes = structuredClone(f.writes.filter(write => /\/(collect|review|save-to-book|complete-selection)$/.test(write.path)))
    f.blockBatchRead = false
    await f.click('重试读取收录结果')
    await f.page.waitForSelector('.collection-continue:not(:disabled)')
    assert.equal(await f.page.$('.collection-problems'), null)
    assert.equal(await f.page.$('.collection-retry-read'), null)
    assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入2题/)
    assert.deepEqual(f.writes.filter(write => /\/(collect|review|save-to-book|complete-selection)$/.test(write.path)), writes)
  } finally { await f.browser.close() }
})

test('explicit finish keeps its command identity after a failed request and blocks duplicate clicks', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(1440, fixture => { fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong')]; fixture.failCompleteOnce = true })
  try {
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => document.querySelector('[aria-label="结束本次收录"]')?.textContent.includes('结束未确认'))
    assert.equal(f.batch.status, 'draft')
    await f.page.waitForSelector('[data-testid="photo-confirm-end-collection"]:not(:disabled)')
    await f.page.evaluate(() => { const button = document.querySelector('[data-testid="photo-confirm-end-collection"]'); button.click(); button.click() })
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    const ends = f.writes.filter(write => write.path.endsWith('/complete-selection'))
    assert.equal(ends.length, 2)
    assert.deepEqual(ends[0].body, ends[1].body)
    assert.equal(f.batch.candidates[0].review.decision, 'excluded')
    assert.equal(f.writes.some(write => /\/(collect|save-to-book)$/.test(write.path)), false)
  } finally { await f.browser.close() }
})

test('identity changes stop an explicit finish waiting on a position save', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => { fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong')] })
  try {
    await f.page.waitForSelector('.whole-page-review')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = 100; node.dispatchEvent(new Event('scroll')) })
    await blocked; await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.keyboard.press('Escape')
    assert.equal(await f.page.$eval('[aria-label="结束本次收录"]', node => node.getClientRects().length > 0), true)
    await f.page.mouse.click(4, 4)
    assert.equal(await f.page.$eval('[aria-label="结束本次收录"]', node => node.getClientRects().length > 0), true)
    await f.page.evaluate(() => localStorage.setItem('xy-token', 'synthetic.' + btoa(JSON.stringify({ sub: 999, activeRole: 'student' })) + '.synthetic'))
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForNetworkIdle({ idleTime: 100 })
    assert.equal(f.writes.some(write => write.path.endsWith('/complete-selection')), false)
    assert.equal(f.batch.status, 'draft')
    assert.match(f.page.url(), /photo-study/)
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

for (const change of ['identity', 'batch']) test(`${change} changes stop a pause waiting on its position save`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong')]
    fixture.otherBatch = structuredClone(fixture.batch); fixture.otherBatch.id = 'next-agent-batch'
    fixture.otherBatch.candidates[0].id = 'next-candidate'; fixture.otherBatch.candidates[0].card.title = '另一批次的题目'
  })
  try {
    await f.page.waitForSelector('.whole-page-review')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = 100; node.dispatchEvent(new Event('scroll')) })
    await blocked; await f.click('暂存退出')
    assert.equal(await f.page.$eval('[data-testid="photo-pause-collection"]', node => node.disabled), true)
    if (change === 'identity') await f.page.evaluate(() => localStorage.setItem('xy-token', 'synthetic.' + btoa(JSON.stringify({ sub: 999, activeRole: 'student' })) + '.synthetic'))
    else {
      await f.page.evaluate(() => { history.pushState(history.state, '', location.href.replace('batch=agent-batch', 'batch=next-agent-batch')); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
      await f.page.waitForFunction(() => document.querySelector('.question-preview .rich-question')?.textContent.includes('另一批次的题目'))
    }
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForNetworkIdle({ idleTime: 100 })
    assert.match(f.page.url(), /photo-study/)
    if (change === 'batch') {
      assert.equal(new URL(f.page.url()).searchParams.get('batch'), 'next-agent-batch')
      assert.match(await f.page.$eval('.question-preview .rich-question', node => node.textContent), /另一批次的题目/)
      assert.equal(await f.page.$eval('[data-testid="photo-pause-collection"]', node => node.disabled), false)
    }
    assert.equal(f.batch.status, 'draft'); assert.equal(f.otherBatch.status, 'draft')
    assert.equal(f.batch.candidates[0].wrongQuestionId, null); assert.equal(f.otherBatch.candidates[0].wrongQuestionId, null)
    assert.equal(f.writes.some(write => /\/(collect|review|save-to-book|complete-selection)$/.test(write.path)), false)
    assert.deepEqual(f.errors, [])
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

test('pause cancels a collection waiting for its position revision without a late formal write', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => { fixture.batch.acquisitionStatus = 'ended'; fixture.batch.candidates = [candidate(1, 'wrong')] })
  try {
    await f.page.waitForSelector('.whole-page-review')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = 100; node.dispatchEvent(new Event('scroll')) })
    await blocked
    await f.click('收录已选题目（1道）')
    await f.click('暂存退出')
    assert.equal(await f.page.$eval('.collection-primary', node => node.disabled), true)
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.status, 'draft')
    assert.equal(f.batch.candidates[0].wrongQuestionId, null)
    assert.equal(f.writes.some(write => /\/(collect|review|save-to-book|complete-selection)$/.test(write.path)), false)
    assert.deepEqual(f.errors, [])
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

test('ten separate whole-page candidates remain individually reviewable after reload', { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const realPath = process.env.PHOTO_TEN_CANDIDATE_EVIDENCE
  const actual = realPath ? JSON.parse(readFileSync(realPath, 'utf8')).result.candidates : null
  const f = await openFixture(1440, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = Array.from({ length: 10 }, (_, i) => {
      const standard = candidate(i + 1, 'pending'), original = actual?.[i]
      return original ? { ...standard, card: original.card, review: original.review, source: { ...original.source, pageId: 'agent-page' }, selected: false } : standard
    })
  })
  try {
    await f.page.waitForSelector('.whole-page-review')
    assert.equal(await f.page.$$('.candidate-card').then(cards => cards.length), 10)
    const first = await f.page.$eval('.whole-page-review .rich-question', node => node.textContent)
    await f.click('下一题')
    assert.notEqual(await f.page.$eval('.whole-page-review .rich-question', node => node.textContent), first)
    await f.reload(); await f.page.waitForSelector('.whole-page-review')
    assert.equal(await f.page.$$('.candidate-card').then(cards => cards.length), 10)
    assert.equal(f.writes.some(write => write.path.endsWith('/collect')), false)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})
async function openFixture(width, configure = () => {}, theme = 'garden') {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), batch = initialBatch(), writes = [], errors = []
  const fixture = { browser, page, batch, writes, errors, fail: false, loseCollectionResponse: false }
  configure(fixture)
  page.setDefaultTimeout(9000)
  await page.setViewport({ width, height: 900, hasTouch: width < 769 })
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'whole-page-ui-fixture'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', theme) }, theme)
  await page.setRequestInterception(true)
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    const body = request.headers()['content-type']?.includes('application/json') && request.postData() ? JSON.parse(request.postData()) : {}
    if (request.method() !== 'GET') writes.push({ path, body })
    if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/wrong-question-notebooks')) return void reply([{ id: 7, name: '数学', count: 0 }])
    if (path.endsWith('/drafts')) return void reply({ items: [], nextOffset: null })
    if (path.endsWith('/draft')) return void reply(null)
    if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path.endsWith('/batches') && request.method() === 'POST') { batch.mode = body.mode; batch.collectionStyle = body.collectionStyle || 'batch'; batch.targetNotebookId = body.targetNotebookId; return void reply(batch) }
    if (path.endsWith('/agent-batch/pages') && request.method() === 'POST') { batch.pages = initialBatch().pages; batch.revision++; return void reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
    if (fixture.otherBatch && path.endsWith('/' + fixture.otherBatch.id)) return void reply(fixture.otherBatch)
    if (path.endsWith('/agent-batch')) {
      fixture.batchReads = (fixture.batchReads || 0) + 1
      if (fixture.holdNextRecognitionRead) { fixture.holdNextRecognitionRead = false; const snapshot = structuredClone(batch); fixture.releaseRecognitionRead = () => reply(snapshot); fixture.rejectRecognitionRead = () => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成同步失败' }) }); return }
      if (fixture.blockBatchRead) { fixture.failedBatchReads = (fixture.failedBatchReads || 0) + 1; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成批次读取失败' }) }) }
      return void reply(batch)
    }
    if (path.endsWith('/presentation')) {
      if (fixture.failPresentation) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成查看位置未保存' }) })
      if (body.expectedRevision !== undefined && body.expectedRevision !== batch.revision) return void request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '内容已更新，请重新加载' }) })
      batch.viewState = body.viewState; batch.revision++; const snapshot = structuredClone(batch)
      if (fixture.losePresentationOnce) { fixture.losePresentationOnce = false; return void request.abort('failed') }
      if (fixture.holdPresentation) { fixture.releasePresentation = () => reply(snapshot); fixture.onPresentation?.(); return }
      return void reply(snapshot)
    }
    if (path.endsWith('/acquisition')) { batch.acquisitionStatus = body.action === 'end' ? 'ended' : 'collecting'; batch.revision++; return void reply(batch) }
    if (path.endsWith('/transcribe')) {
      if (fixture.secondPageRunningReceipt && path.includes('/agent-page-2/')) { batch.pages[1].agent = { status: 'running', requestId: body.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }; batch.revision++; return void reply({ ...batch, transcribeOutcome: 'running' }) }
      if (fixture.holdSecondPage && path.includes('/agent-page-2/')) { batch.pages[1].agent = { status: 'running', requestId: body.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }; batch.revision++; fixture.releaseTranscribe = () => reply(batch); return }
      if (fixture.succeedSecondPage && path.includes('/agent-page-2/')) { const item = candidate(2, 'wrong'); item.source.pageId = 'agent-page-2'; batch.candidates.push(item); batch.pages[1].agent = { status: 'ready', requestId: body.requestId, deadlineAt: new Date().toISOString(), message: null }; batch.revision++; return void reply(batch) }
      if (fixture.failSecondPage && path.includes('/agent-page-2/')) { batch.pages[1].agent = { status: 'failed', requestId: body.requestId, deadlineAt: new Date().toISOString(), message: '第二页识别失败' }; batch.revision++; return void reply(batch) }
      batch.pages[0].agent = { status: fixture.fail ? 'failed' : 'ready', requestId: body.requestId, deadlineAt: new Date().toISOString(), message: fixture.fail ? '整页识别未完成，请人工框选题目。' : null }
      if (!fixture.fail) batch.candidates = [candidate(1, 'wrong'), candidate(2, 'correct'), candidate(3, 'pending')]
      batch.revision++; return void reply(batch)
    }
    if (path.endsWith('/transcribe/cancel')) { const target = batch.pages.find(item => path.includes(`/${item.id}/`)); assert.equal(body.requestId, target.agent.requestId); target.agent.status = 'cancelled'; batch.revision++; if (fixture.holdCancel) { const snapshot = structuredClone(batch); fixture.releaseCancel = () => reply(snapshot); return }; return void reply(batch) }
    if (path.endsWith('/recognize') && fixture.holdRecognitionRead) { fixture.holdNextRecognitionRead = true; return void reply({ ...batch.candidates[0], revision: 2, status: 'source_ready', card: { ...candidate(1, 'wrong').card, title: '旧临时题面' } }) }
    if (path.endsWith('/recognize') && fixture.holdFirstRecognize) { fixture.releaseRecognize = () => { batch.candidates[0] = { ...candidate(1, 'wrong'), revision: 2, card: { ...candidate(1, 'wrong').card, title: '迟到保存的题面' } }; batch.revision++; return reply(batch.candidates[0]) }; fixture.loseRecognize = () => { batch.candidates[0] = { ...candidate(1, 'wrong'), revision: 2, card: { ...candidate(1, 'wrong').card, title: '回执丢失后保存的题面' } }; batch.revision++; return request.abort('failed') }; return }
    if (path.endsWith('/saved-questions')) return void reply([])
    if (request.method() === 'PATCH' && path.includes('/candidates/')) { const item = batch.candidates.find(candidate => path.includes(`/${candidate.id}`)); Object.assign(item, body.patch); item.revision++; batch.revision++; return void reply(batch) }
    if (path.endsWith('/save-to-book')) { if (fixture.failFavoriteOnce) { fixture.failFavoriteOnce = false; return void request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '合成收藏失败，请重试' }) }) } const item = batch.candidates.find(candidate => path.includes(`/${candidate.id}/`)); item.status = 'collected'; item.savedQuestionId = item.id; item.revision++; batch.revision++; if (fixture.blockReadAfterCollection || fixture.loseFavoriteResponse) fixture.blockBatchRead = true; if (fixture.loseFavoriteResponse) return void request.abort('failed'); return void reply({ candidateId: item.id, savedQuestionId: item.id }) }
    if (path.endsWith('/review')) {
      const item = batch.candidates.find(candidate => path.includes(`/${candidate.id}/`))
      assert.equal(body.expectedBatchRevision, batch.revision)
      assert.equal(body.expectedRevision, item.revision)
      item.card = body.card; item.review.current = body.assessment; item.review.decision = body.decision; if (body.decision !== 'pending') item.selected = body.decision === 'collect'; item.verification = verification; item.revision++; batch.revision++
      return void reply(batch)
    }
    if (path.endsWith('/candidates') && request.method() === 'POST') { batch.candidates.push({ ...candidate(4, 'pending'), source: null, review: null, regions: body.regions, card: null, selected: true, status: 'located' }); batch.revision++; return void reply(batch) }
    if (path.endsWith('/collect')) {
      const results = body.candidates.map(({ id }) => { const item = batch.candidates.find(candidate => candidate.id === id); assert.equal(item.review.decision, 'collect'); if (id === fixture.duplicateId) return { candidateId: id, wrongQuestionId: null, error: '已有相同题目，请保留原记录并排除此候选' }; item.status = 'collected'; item.wrongQuestionId = 987; item.revision++; return { candidateId: id, wrongQuestionId: 987, error: null } })
      batch.revision++
      if (fixture.blockReadAfterCollection) fixture.blockBatchRead = true
      if (fixture.loseCollectionResponse) return void request.abort('failed')
      return void reply(results)
    }
    if (path.endsWith('/complete') || path.endsWith('/complete-selection')) {
      if (fixture.failCompleteOnce) { fixture.failCompleteOnce = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成结束暂时失败' }) }) }
      assert.equal(body.expectedRevision, batch.revision)
      batch.candidates.filter(item => (body.discardRemaining || !item.selected) && item.status !== 'collected').forEach(item => { if (body.discardRemaining) item.selected = false; if (item.review) item.review.decision = 'excluded'; else item.status = 'excluded' })
      batch.status = 'completed'; batch.revision++
      if (fixture.loseCompleteResponse) { fixture.loseCompleteResponse = false; return void request.abort('failed') }
      return void reply(batch)
    }
    return void reply([])
  })
  fixture.url = `${base}/student/photo-study?mode=collect&batch=agent-batch&returnTo=${encodeURIComponent('/student/wrong-book?book=list&status=all')}`
  fixture.open = async () => {
    await page.goto(fixture.url, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('.photo-study') && !document.body.textContent.includes('正在检查未完成的整理'))
  }
  fixture.reload = async () => {
    const dialogs = [], acceptRefresh = dialog => { dialogs.push(dialog.type()); void (dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss()) }
    page.on('dialog', acceptRefresh)
    try { await page.reload({ waitUntil: 'domcontentloaded' }) } finally { page.off('dialog', acceptRefresh) }
    assert.ok(dialogs.every(type => type === 'beforeunload'), 'only explicit refresh may accept the existing unsaved-position or running-operation leave protection')
  }
  fixture.click = async (text, scope = '') => {
    await page.waitForFunction((label, root) => label === null ? !!document.querySelector(root) && !document.querySelector(root).disabled : [...(document.querySelector(root || 'body')?.querySelectorAll('button') || [])].some(node => node.textContent.trim() === label && !node.disabled), {}, text, scope)
    await page.evaluate((label, root) => { document.querySelector('[data-agent-test-click]')?.removeAttribute('data-agent-test-click'); const target = label === null ? document.querySelector(root) : [...document.querySelector(root || 'body').querySelectorAll('button')].find(node => node.textContent.trim() === label && !node.disabled); target.setAttribute('data-agent-test-click', '') }, text, scope)
    for (let attempt = 0; attempt < 30; attempt++) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const position = await page.$eval('[data-agent-test-click]', node => {
        const box = node.getBoundingClientRect(), footer = document.querySelector('.review-footer'), body = document.querySelector('.content-body')?.getBoundingClientRect()
        const max = footer && getComputedStyle(footer).position === 'fixed' && !footer.contains(node) && !node.closest('[role="dialog"]') ? footer.getBoundingClientRect().top - 8 : innerHeight
        return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.top, bottom: box.bottom, min: body?.top || 0, max, disabled: node.disabled, hit: node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) }
      })
      if (position.top >= position.min && position.bottom <= position.max && position.hit && !position.disabled) { await page.mouse.click(position.x, position.y); return }
      await page.mouse.move(width - 12, 250); await page.mouse.wheel({ deltaY: position.bottom > position.max ? 160 : -160 }); await new Promise(resolve => setTimeout(resolve, 40))
    }
    assert.fail(`unreachable button: ${text} at ${width}px`)
  }
  if (fixture.fromWrongbook) {
    await page.goto(`${base}/student/wrong-book?notebook=7&status=pending`)
    await fixture.click(null, width < 769 ? '.mobile-capture-button' : '.header-actions .capture-action.upload')
    await page.waitForFunction(() => location.pathname === '/student/photo-study')
    await page.waitForSelector(width < 769 ? '.photo-camera button[aria-label="从相册选图"]:not(:disabled)' : '.desktop-upload button:not(:disabled)', { visible: true })
    const input = await page.$(width < 769 ? 'input[aria-label="选择题目图片"]' : 'input[aria-label="选择题图"]')
    await input.uploadFile(imagePath)
    await page.waitForSelector('.capture-recognize:not(:disabled)', { visible: true })
    fixture.url = page.url()
    assert.equal(batch.collectionStyle, 'batch')
    assert.equal(batch.targetNotebookId, 7)
    assert.equal(batch.candidates.length, 0, 'upload does not pre-create a full-page single question')
  } else await fixture.open()
  return fixture
}

for (const width of [320, 390, 430, 1024, 1440]) test(`wrongbook upload, whole-page review, explicit collection and refresh at ${width}px`, { skip: !base || !chrome, timeout: 45_000 }, async () => {
  const f = await openFixture(width, fixture => { fixture.fromWrongbook = true; fixture.batch.pages = []; fixture.loseCollectionResponse = width === 390 })
  try {
    await f.click('识别全部题目')
    await f.page.waitForSelector('.whole-page-original img').catch(async cause => { throw new Error(`${cause.message}; ${JSON.stringify({ writes: f.writes, errors: f.errors, page: await f.page.$eval('.photo-study', node => node.textContent) })}`) })
    assert.equal(f.writes.filter(write => write.path.endsWith('/transcribe')).length, 1)
    assert.equal(f.writes.filter(write => write.path.endsWith('/agent-batch/pages')).length, 1)
    assert.equal(f.writes.some(write => /\/(locate|recognize|verify)$/.test(write.path)), false)
    assert.equal(await f.page.$$eval('.candidate-card', nodes => nodes.length), 3, 'all separately returned questions remain visible')
    assert.ok(await f.page.$('.whole-page-review .katex'), 'mathematical text is rendered on the existing review card')
    assert.equal(await f.page.$eval('.collection-primary', node => node.disabled), false, 'model-wrong candidate is preselected but not yet collected')
    assert.equal(f.writes.some(write => write.path.endsWith('/collect')), false)
    assert.equal(await f.page.$('.original-panel .region-stage'), null)
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
    await f.reload(); await f.page.waitForSelector('.whole-page-review')
    await f.click('收录已选题目（1道）')
    await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.equal(f.batch.status, 'draft')
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(new URL(f.page.url()).searchParams.get('notebook'), '7')
    assert.deepEqual(f.writes.find(write => write.path.endsWith('/collect')).body.candidates.map(item => item.id), ['agent-c1'])
    assert.equal(f.batch.candidates[1].review.decision, 'excluded')
    assert.equal(f.batch.candidates[2].review.decision, 'excluded')
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const width of [320, 390, 430, 1024, 1440]) test(`correct whole-page question can be saved without changing its verdict at ${width}px`, { skip: !base || !chrome, timeout: 45_000 }, async () => {
  const f = await openFixture(width)
  try {
    await f.click('识别全部题目')
    if (width >= 769) await f.click('下一题'); else await f.click(null, '.candidate-card:nth-child(2) .candidate-summary')
    await f.page.waitForFunction(() => document.querySelector('.whole-page-review')?.textContent.includes('当前判定：答对'))
    await f.page.click('.candidate-card.active .candidate-top input[type=checkbox]')
    await f.page.waitForFunction(() => !document.querySelector('.collection-primary')?.disabled && document.querySelector('.collection-primary')?.textContent.includes('2道'))
    await f.click('收录已选题目（2道）')
    await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.equal(f.batch.status, 'draft')
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.candidates[1].review.current.verdict, 'correct')
    assert.equal(f.batch.candidates[1].savedQuestionId, 'agent-c2')
    assert.equal(f.batch.candidates[1].wrongQuestionId, null)
    assert.equal(f.writes.filter(write => write.path.endsWith('/save-to-book')).length, 1)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

test('partial collection failure keeps the failed question visible and retries only the remainder', { skip: !base || !chrome, timeout: 45000 }, async () => {
  const f = await openFixture(1440, fixture => { fixture.failFavoriteOnce = true })
  try {
    await f.click('识别全部题目'); await f.click('下一题')
    await f.page.click('.candidate-card.active .candidate-top input[type=checkbox]')
    await f.page.waitForFunction(() => document.querySelector('.collection-primary')?.textContent.includes('2道') && !document.querySelector('.collection-primary').disabled)
    await f.click('收录已选题目（2道）')
    await f.page.waitForFunction(() => document.querySelector('.collection-problems')?.textContent.includes('合成收藏失败'))
    assert.match(await f.page.$eval('.collection-result h2', node => node.textContent), /已加入1题/)
    assert.match(await f.page.$eval('.collection-problems', node => node.textContent), /第 2 题/)
    assert.equal(f.batch.candidates[0].status, 'collected')
    assert.equal(f.batch.candidates[1].status, 'source_ready')
    await f.page.reload({ waitUntil: 'domcontentloaded' })
    await f.click('继续核对剩余2题')
    await f.page.waitForSelector('.whole-page-review')
    assert.equal(f.batch.candidates[1].selected, true)
    await f.click('收录已选题目（1道）')
    await f.page.waitForSelector('[aria-label="收录结果"]')
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.writes.filter(write => write.path.endsWith('/collect')).length, 1)
    assert.equal(f.writes.filter(write => write.path.endsWith('/save-to-book')).length, 2)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const width of [1024, 1440]) test(`desktop whole-page review switches one question at a time at ${width}px`, { skip: !base || !chrome, timeout: 45_000 }, async () => {
  const f = await openFixture(width)
  try {
    await f.click('识别全部题目')
    await f.page.waitForSelector('.desktop-question-navigation')
    assert.equal(await f.page.$$eval('.candidate-card', nodes => nodes.filter(node => node.getClientRects().length).length), 1)
    assert.match(await f.page.$eval('.desktop-question-navigation', node => node.textContent), /1\s*\/\s*3/)
    assert.equal(await f.page.$eval('[data-testid=photo-previous-question]', node => node.disabled), true)
    await f.click('下一题')
    await f.page.waitForFunction(() => document.querySelector('.candidate-card.active .candidate-summary strong')?.textContent.includes('第 2 题'))
    assert.match(await f.page.$eval('.desktop-question-navigation', node => node.textContent), /2\s*\/\s*3/)
    await f.click('修改')
    await f.page.type('.review-fields textarea', ' 修改')
    await f.page.waitForFunction(() => document.querySelector('[data-testid=photo-next-question]')?.disabled)
    assert.equal(await f.page.$eval('[data-testid=photo-next-question]', node => node.disabled), true, 'unsaved edits protect the current question')
    assert.match(await f.page.$eval('.desktop-question-navigation', node => node.textContent), /保存|确认/)
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
    const evidenceDir = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-harness-diagnosis', 'photo-review-navigation')
    mkdirSync(evidenceDir, { recursive: true }); await f.page.screenshot({ path: resolve(evidenceDir, `review-navigation-${width}.png`) })
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const width of [320, 390, 430]) test(`mobile whole-page review retains its question list at ${width}px`, { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const f = await openFixture(width)
  try {
    await f.click('识别全部题目'); await f.page.waitForSelector('.candidate-card')
    assert.equal(await f.page.$$eval('.candidate-card', nodes => nodes.filter(node => node.getClientRects().length).length), 3)
    assert.equal(await f.page.$eval('.desktop-question-navigation', node => node.getClientRects().length), 0)
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
    const evidenceDir = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-harness-diagnosis', 'photo-review-navigation')
    mkdirSync(evidenceDir, { recursive: true }); await f.page.screenshot({ path: resolve(evidenceDir, `review-navigation-${width}.png`) })
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

test('failed whole-page recognition stays manual until the user explicitly adds a frame', { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const f = await openFixture(390, fixture => { fixture.fail = true })
  try {
    await f.click('识别全部题目')
    await f.page.waitForFunction(() => document.body.textContent.includes('人工框选题目'))
    assert.equal(f.writes.some(write => /\/(locate|candidates)$/.test(write.path)), false)
    await f.click('人工框选题目')
    await f.page.waitForSelector('.region-stage')
    assert.equal(f.writes.filter(write => write.path.endsWith('/candidates')).length, 1)
    assert.equal(f.writes.some(write => write.path.endsWith('/locate')), false)
    await f.reload(); await f.page.waitForSelector('.region-stage')
    assert.equal(f.writes.filter(write => write.path.endsWith('/transcribe')).length, 1)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

test('editing a whole-page source clears its old answer and retains the original model judgment after review', { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const f = await openFixture(390)
  try {
    await f.click('识别全部题目'); await f.click('修改')
    const title = await f.page.$('.review-fields textarea')
    await title.click({ clickCount: 3 }); await title.press('Backspace'); await title.type('重新核对：计算 1+2。')
    assert.deepEqual(await f.page.$$eval('.review-fields textarea', nodes => nodes.slice(2).map(node => node.value)), ['', ''])
    assert.equal(await f.page.$eval('[data-testid=photo-review-verdict]', node => node.textContent.trim()), '待判断')
    assert.equal(await f.page.$$eval('.review-actions button', nodes => nodes.some(node => node.textContent.trim() === '保存修改')), true)
    await f.click(null, '.candidate-card:nth-child(2) .candidate-summary')
    assert.equal(await f.page.$eval('.candidate-card.active .candidate-summary strong', node => node.textContent), '第 1 题', 'an unsaved review cannot disappear by selecting a different question')
    await f.click(null, '[data-testid=photo-review-verdict] .el-select__wrapper'); await f.page.keyboard.press('ArrowDown'); await f.page.keyboard.press('Enter'); await f.page.waitForFunction(() => document.querySelector('[data-testid=photo-review-verdict]')?.textContent.includes('答错'))
    const fields = await f.page.$$('.review-fields textarea'); await fields[2].type('3'); await fields[3].type('先确认题面是 1+2，再将两个数相加。')
    await f.click('保存修改')
    await f.page.waitForFunction(() => !document.querySelector('.review-fields'))
    await f.reload(); await f.page.waitForSelector('.whole-page-review')
    assert.match(await f.page.$eval('.whole-page-review', node => node.textContent), /重新核对：计算 1\+2/)
    assert.equal(f.batch.candidates[0].review.model.correctAnswer, '2')
    assert.equal(f.batch.candidates[0].review.current.correctAnswer, '3')
    assert.equal(f.writes.some(write => write.path.endsWith('/collect')), false)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const { width, theme } of [...[320, 390, 430, 1024, 1440].map(width => ({ width, theme: 'garden' })), ...[390, 1440].map(width => ({ width, theme: 'smart-blue' }))]) test(`refresh restores an in-flight whole-page run and cancel binds its existing request ${theme} ${width}px`, { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const f = await openFixture(width, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'running', requestId: 'existing-run', deadlineAt: new Date(Date.now() + 60_000).toISOString(), message: null }
  }, theme)
  try {
    await f.page.waitForFunction(() => document.body.textContent.includes('停止整页识别'))
    await f.reload()
    await f.page.waitForSelector('[aria-label=整页识别进度] button')
    assert.equal(await f.page.$eval('.app-main-layout', node => node.dataset.studentStyle), theme)
    const focusAction = async selector => {
      await f.page.waitForSelector(selector)
      for (let i = 0; i < 60 && !await f.page.$eval(selector, node => node === document.activeElement); i++) await f.page.keyboard.press('Tab')
      const focus = await f.page.$eval(selector, node => ({ active: node === document.activeElement, formal: node.classList.contains('el-button'), visible: node.matches(':focus-visible'), outline: getComputedStyle(node).outlineStyle, width: parseFloat(getComputedStyle(node).outlineWidth) }))
      assert.deepEqual(focus, { active: true, formal: true, visible: true, outline: 'solid', width: 2 })
    }
    await focusAction('[aria-label=整页识别进度] button')
    await Promise.all([
      f.page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/transcribe/cancel') && response.request().method() === 'POST' && response.status() === 200),
      f.page.keyboard.press('Enter'),
    ])
    await f.page.waitForFunction(() => document.querySelector('[aria-label="整页识别未完成"]')?.textContent.includes('人工框选题目') && !document.querySelector('[aria-label="整页识别进度"]'))
    assert.equal(f.writes.some(write => write.path.endsWith('/transcribe')), false)
    const cancellations = f.writes.filter(write => write.path.endsWith('/transcribe/cancel'))
    assert.equal(cancellations.length, 1)
    assert.equal(cancellations[0].body.requestId, 'existing-run')
    assert.equal(f.batch.pages[0].agent.status, 'cancelled')
    await focusAction('[aria-label=整页识别未完成] button')
    await f.page.keyboard.press('Enter')
    await f.page.waitForSelector('.region-box.active:not(:disabled)')
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const width of [320, 1440]) test(`choice editing replaces the preview and keeps controls together at ${width}px`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(width, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = [{ ...candidate(1, 'wrong'), card: { title: '选择答案', type: 'single_choice', subject: '数学', userAnswer: 'B', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }] } }]
  })
  try {
    await f.page.waitForSelector('.question-preview')
    await f.click('修改')
    assert.equal(await f.page.$('.question-preview'), null)
    assert.equal(await f.page.$$eval('.option-fields', rows => rows.length), 2)
    const geometry = await f.page.$eval('.option-fields', row => { const input = row.querySelector('input')?.closest('.el-input'), button = row.querySelector('button'); return { input: input.getBoundingClientRect().top, button: button.getBoundingClientRect().top } })
    assert.ok(Math.abs(geometry.input - geometry.button) < 4)
    await f.page.type('.option-fields input[aria-label="选项 A 内容"]', '临时编辑')
    await f.click('取消')
    await f.page.waitForSelector('.question-preview')
    assert.equal(await f.page.$('.review-fields'), null)
    assert.equal(f.batch.candidates[0].card.options[0].content, '2')
    assert.doesNotMatch(await f.page.$eval('.question-preview', node => node.textContent), /临时编辑/)
    assert.equal(f.writes.some(write => write.path.endsWith('/review')), false)
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

test('stop remains available while an advanced correction is open on another page', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [{ ...candidate(1, 'wrong'), source: null, review: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }]
    fixture.holdSecondPage = true
  })
  try {
    await f.page.waitForSelector('.candidate-card')
    await f.click('修改题目')
    await f.click('更多调整')
    await f.click('第 2 页')
    await f.click('重试整页识别')
    await f.page.waitForSelector('.photo-agent-action:not(:disabled)')
    await f.click('停止整页识别')
    const deadline = Date.now() + 8000
    while (f.batch.pages[1].agent?.status !== 'cancelled' && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal(f.writes.filter(item => item.path.endsWith('/agent-page-2/transcribe/cancel')).length, 1)
    assert.equal(f.batch.pages[1].agent.status, 'cancelled')
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="整页识别进度"]') && !document.querySelector('.photo-transcription-preview'))
    assert.ok(f.releaseTranscribe, 'the original response is still held while the UI has exited recognition')
  } finally { if (f.releaseTranscribe) await f.releaseTranscribe(); await f.browser.close() }
})

test('stopping during a manual candidate prevents the next manual request', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [1, 2].map(n => ({ ...candidate(n, 'wrong'), source: null, review: null, status: 'located', card: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }))
    fixture.secondPageRunningReceipt = true
    fixture.holdFirstRecognize = true
  })
  try {
    await f.page.waitForSelector('.candidate-card')
    await f.click('第 2 页')
    await f.click('重试整页识别')
    const deadline = Date.now() + 8000
    while (!f.releaseRecognize && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseRecognize, 'the first manual candidate is still in flight')
    await f.click('停止整页识别')
    while (f.batch.pages[1].agent?.status !== 'cancelled' && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal(f.batch.pages[1].agent.status, 'cancelled')
    await f.page.waitForSelector('[aria-label="识别结果同步失败"]')
    f.holdNextRecognitionRead = true
    await f.page.click('[aria-label="识别结果同步失败"] button')
    while (!f.releaseRecognitionRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseRecognitionRead, 'the retry read captured the old batch')
    await f.releaseRecognize(); f.releaseRecognize = null
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('迟到保存的题面'))
    await f.releaseRecognitionRead(); f.releaseRecognitionRead = null
    await f.page.waitForSelector('[aria-label="识别结果同步失败"] button:not(:disabled)')
    await f.page.waitForFunction(() => document.body.textContent.includes('迟到保存的题面'))
    await f.page.click('[aria-label="识别结果同步失败"] button')
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="识别结果同步失败"]'))
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('迟到保存的题面'))
    assert.equal(f.writes.filter(item => item.path.endsWith('/recognize')).length, 1, 'the next manual candidate must not start')
    assert.doesNotMatch(await f.page.$eval('body', node => node.textContent), /页面或登录身份已变化/)
  } finally { if (f.releaseRecognize) await f.releaseRecognize(); await f.browser.close() }
})

test('stopping clears a transient manual candidate while its batch refresh is delayed', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [1, 2].map(n => ({ ...candidate(n, 'wrong'), source: null, review: null, status: 'located', card: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }))
    fixture.secondPageRunningReceipt = true
    fixture.holdRecognitionRead = true
  })
  try {
    await f.page.waitForSelector('.candidate-card')
    await f.click('第 2 页')
    await f.click('重试整页识别')
    const deadline = Date.now() + 8000
    while (!f.releaseRecognitionRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseRecognitionRead, 'manual recognition returned while its batch refresh is held')
    f.batch.candidates[0] = { ...candidate(1, 'wrong'), revision: 2, card: { ...candidate(1, 'wrong').card, title: '最新权威题面' } }
    f.batch.revision++
    await f.click('停止整页识别')
    await f.page.waitForFunction(() => document.body.textContent.includes('已停止识别'))
    await f.releaseRecognitionRead(); f.releaseRecognitionRead = null
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('最新权威题面'))
    assert.doesNotMatch(await f.page.$eval('body', node => node.textContent), /旧临时题面|页面或登录身份已变化/)
    assert.equal(f.writes.filter(item => item.path.endsWith('/recognize')).length, 1)
  } finally { if (f.releaseRecognitionRead) await f.releaseRecognitionRead(); await f.browser.close() }
})

test('stopping clears a failed manual recognition sync after loading the authoritative batch', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [1, 2].map(n => ({ ...candidate(n, 'wrong'), source: null, review: null, status: 'located', card: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }))
    fixture.secondPageRunningReceipt = true
    fixture.holdRecognitionRead = true
    fixture.holdCancel = true
  })
  try {
    await f.page.waitForSelector('.candidate-card')
    await f.click('第 2 页')
    await f.click('重试整页识别')
    const deadline = Date.now() + 8000
    while (!f.rejectRecognitionRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.rejectRecognitionRead)
    f.batch.candidates[0] = { ...candidate(1, 'wrong'), revision: 2, card: { ...candidate(1, 'wrong').card, title: '最新权威题面' } }
    f.batch.revision++
    await f.click('停止整页识别')
    while (!f.releaseCancel && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseCancel, 'the stop receipt is held until the recognition read fails')
    await f.rejectRecognitionRead(); f.rejectRecognitionRead = null; f.releaseRecognitionRead = null
    await f.page.waitForSelector('[aria-label="识别结果同步失败"]')
    await f.releaseCancel(); f.releaseCancel = null
    await f.page.waitForFunction(() => document.body.textContent.includes('已停止识别'))
    assert.equal(await f.page.$('[aria-label="识别结果同步失败"]'), null)
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('最新权威题面'))
    assert.doesNotMatch(await f.page.$eval('body', node => node.textContent), /旧临时题面/)
  } finally { if (f.releaseRecognitionRead) await f.releaseRecognitionRead(); if (f.releaseCancel) await f.releaseCancel(); await f.browser.close() }
})

test('a stale stop receipt preserves a newer manual candidate for retry', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [1, 2].map(n => ({ ...candidate(n, 'wrong'), source: null, review: null, status: 'located', card: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }))
    fixture.secondPageRunningReceipt = true
    fixture.holdRecognitionRead = true
    fixture.holdCancel = true
  })
  try {
    await f.page.waitForSelector('.candidate-card')
    await f.click('第 2 页')
    await f.click('重试整页识别')
    const deadline = Date.now() + 8000
    while (!f.rejectRecognitionRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.rejectRecognitionRead)
    await f.click('停止整页识别')
    while (!f.releaseCancel && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseCancel, 'stop snapshot is captured before the recognition result is saved')
    f.batch.candidates[0] = { ...candidate(1, 'wrong'), revision: 2, card: { ...candidate(1, 'wrong').card, title: '最新权威题面' } }
    f.batch.revision++
    await f.rejectRecognitionRead(); f.rejectRecognitionRead = null; f.releaseRecognitionRead = null
    await f.page.waitForSelector('[aria-label="识别结果同步失败"]')
    await f.releaseCancel(); f.releaseCancel = null
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="整页识别进度"]'))
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('旧临时题面'))
    await f.page.waitForSelector('[aria-label="识别结果同步失败"] button:not(:disabled)')
    await f.page.click('[aria-label="识别结果同步失败"] button')
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="识别结果同步失败"]'))
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('最新权威题面'))
  } finally { if (f.releaseRecognitionRead) await f.releaseRecognitionRead(); if (f.releaseCancel) await f.releaseCancel(); await f.browser.close() }
})

test('a lost late recognition receipt cannot let an earlier retry unlock stale state', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [1, 2].map(n => ({ ...candidate(n, 'wrong'), source: null, review: null, status: 'located', card: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }))
    fixture.secondPageRunningReceipt = true; fixture.holdFirstRecognize = true
  })
  try {
    await f.page.waitForSelector('.candidate-card'); await f.click('第 2 页'); await f.click('重试整页识别')
    const deadline = Date.now() + 8000
    while (!f.loseRecognize && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.loseRecognize); await f.click('停止整页识别')
    await f.page.waitForSelector('[aria-label="识别结果同步失败"]')
    f.holdNextRecognitionRead = true
    await f.page.click('[aria-label="识别结果同步失败"] button')
    while (!f.releaseRecognitionRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseRecognitionRead)
    await f.loseRecognize(); f.releaseRecognize = null
    await new Promise(resolve => setTimeout(resolve, 200))
    await f.releaseRecognitionRead(); f.releaseRecognitionRead = null
    await f.page.waitForSelector('[aria-label="识别结果同步失败"] button:not(:disabled)')
    await f.page.click('[aria-label="识别结果同步失败"] button')
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="识别结果同步失败"]'))
    await f.click('第 1 页')
    await f.page.waitForFunction(() => document.body.textContent.includes('回执丢失后保存的题面'))
  } finally { if (f.releaseRecognize) await f.releaseRecognize(); if (f.releaseRecognitionRead) await f.releaseRecognitionRead(); await f.browser.close() }
})

test('a newer batch replacing a recognized candidate unlocks synchronization', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [1, 2].map(n => ({ ...candidate(n, 'wrong'), source: null, review: null, status: 'located', card: null, regions: [{ pageId: 'agent-page', rect: { x: 0, y: 0, width: 100, height: 100 } }] }))
    fixture.secondPageRunningReceipt = true; fixture.holdRecognitionRead = true; fixture.holdCancel = true
  })
  try {
    await f.page.waitForSelector('.candidate-card'); await f.click('第 2 页'); await f.click('重试整页识别')
    const deadline = Date.now() + 8000
    while (!f.rejectRecognitionRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.rejectRecognitionRead); await f.click('停止整页识别')
    while (!f.releaseCancel && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.ok(f.releaseCancel)
    await f.rejectRecognitionRead(); f.rejectRecognitionRead = null; f.releaseRecognitionRead = null
    await f.page.waitForSelector('[aria-label="识别结果同步失败"]')
    await f.releaseCancel(); f.releaseCancel = null
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="整页识别进度"]'))
    const replacement = { ...candidate(3, 'wrong'), card: { ...candidate(3, 'wrong').card, title: '另一标签页拆分后的题目' } }
    f.batch.candidates = [replacement, f.batch.candidates[1]]; f.batch.revision++
    await f.page.click('[aria-label="识别结果同步失败"] button')
    await f.page.waitForFunction(() => !document.querySelector('[aria-label="识别结果同步失败"]'))
    await f.page.waitForFunction(() => document.body.textContent.includes('另一标签页拆分后的题目'))
  } finally { if (f.releaseRecognitionRead) await f.releaseRecognitionRead(); if (f.releaseCancel) await f.releaseCancel(); await f.browser.close() }
})

test('missing selected information reports the question without collecting it', { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const f = await openFixture(320, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.candidates = [candidate(1, 'pending')]
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'previous-run', deadlineAt: new Date().toISOString(), message: null }
  })
  try {
    await f.page.waitForSelector('.whole-page-review')
    await f.page.waitForSelector('.candidate-card.active .candidate-top input[type=checkbox]:not(:disabled)')
    const selected = f.page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/agent-c1') && response.ok())
    await f.page.click('.candidate-card.active .candidate-top input[type=checkbox]')
    await selected
    await f.page.waitForSelector('.collection-primary:not(:disabled)')
    await f.click('收录已选题目（1道）')
    await f.page.waitForFunction(() => document.body.textContent.includes('第 1 题信息不完整'))
    assert.match(await f.page.$eval('.collection-problems', node => node.textContent), /原作答.*参考答案.*解题说明/)
    assert.equal(f.writes.some(write => /\/(collect|save-to-book)$/.test(write.path)), false)
  } finally { await f.browser.close() }
})

for (const width of [320, 390, 430, 1024, 1440]) test(`compact multi-choice collection and duplicate-free preview survive a pending position save ${width}px`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const options = ['A', 'B', 'C', 'D'].map((label, index) => ({ label, content: `选项 ${index + 1}：$x^2+${index}$` }))
  const title = '第7题：下列结论正确的是（ ）\n' + options.map(option => `${option.label}. ${option.content}`).join('\n')
  const f = await openFixture(width, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'previous-run', deadlineAt: new Date().toISOString(), message: null }
    const item = candidate(7, 'wrong')
    item.card = { title, subject: '数学', type: 'multiple_choice', options, userAnswer: 'AC' }
    item.review.current.correctAnswer = 'ACD'
    fixture.batch.candidates = [item]
  })
  try {
    await f.page.setViewport({ width, height: 650, hasTouch: width < 769 })
    await f.page.waitForSelector('.question-preview')
    const preview = await f.page.$eval('.question-preview', node => node.textContent)
    for (const n of [1, 2, 3, 4]) assert.equal(preview.split(`选项 ${n}`).length - 1, 1, 'each option is displayed once')
    await f.click('修改')
    assert.equal(await f.page.$eval('.review-fields textarea', node => node.value), title, 'preview cleanup must not mutate the editable source')
    await f.click('取消')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = node.scrollTop > 0 ? 0 : 100; node.dispatchEvent(new Event('scroll')) })
    await blocked
    assert.equal(await f.page.$eval('.collection-primary', node => node.disabled), false)
    assert.equal(await f.page.$eval('.review-actions button', node => node.disabled), false)
    assert.equal(await f.page.evaluate(() => document.body.textContent.includes('正在保存本次上传的查看位置')), false)
    const evidenceDir = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-harness-diagnosis', 'photo-review-navigation')
    mkdirSync(evidenceDir, { recursive: true }); await f.page.screenshot({ path: resolve(evidenceDir, `collection-stable-${width}.png`), fullPage: true })
    await f.click('修改')
    assert.equal(await f.page.$eval('.review-fields textarea', node => node.value), title)
    await f.page.type('.review-fields textarea', '临时草稿')
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForNetworkIdle({ idleTime: 100 })
    assert.equal(await f.page.$eval('.review-fields textarea', node => node.value), title + '临时草稿', 'background acknowledgement preserves active editing')
    await f.click('取消')
    f.holdPresentation = true
    const nextBlocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    const savedTop = f.batch.viewState.scrollTop
    await f.page.evaluate(savedTop => { const node = document.querySelector('.content-body'); node.scrollTop = savedTop > 0 ? 0 : 100; node.dispatchEvent(new Event('scroll')) }, savedTop)
    assert.notEqual(await f.page.$eval('.content-body', node => Math.round(node.scrollTop)), savedTop, 'second save must request a position different from the acknowledged one')
    await nextBlocked
    await f.click('收录已选题目（1道）')
    assert.equal(f.writes.some(write => /\/(collect|review)$/.test(write.path)), false, 'collection waits for the position revision while controls stay stable')
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.candidates[0].status, 'collected')
    assert.equal(f.batch.candidates[0].review.current.correctAnswer, 'ACD')
    assert.equal(f.batch.candidates[0].card.title, title)
    assert.deepEqual(f.errors, [])
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

test('an explicit edit save locks its submitted draft while waiting for the position revision', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(1440, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'previous-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = [candidate(1, 'wrong')]
  })
  try {
    await f.page.waitForSelector('.question-preview')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = node.scrollTop > 0 ? 0 : 100; node.dispatchEvent(new Event('scroll')) })
    await blocked; await f.click('修改')
    await f.page.type('.review-fields > label:nth-of-type(2) input', '-修订')
    await f.click('保存修改')
    assert.equal(await f.page.$eval('.review-fields > label:nth-of-type(2) input', node => node.disabled), true)
    assert.equal(await f.page.$eval('.review-actions button:last-child', node => node.disabled), true)
    assert.equal(f.writes.some(write => write.path.endsWith('/review')), false)
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForSelector('.question-preview')
    assert.equal(f.batch.candidates[0].card.subject, '数学-修订')
    await f.reload(); await f.page.waitForSelector('.question-preview')
    assert.equal(f.batch.candidates[0].card.subject, '数学-修订')
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

test('a changed learner cannot resume collection after a held background save', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'previous-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = [candidate(1, 'wrong')]
  })
  try {
    await f.page.waitForSelector('.question-preview')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = node.scrollTop > 0 ? 0 : 100; node.dispatchEvent(new Event('scroll')) })
    await blocked
    await f.click('收录已选题目（1道）')
    await f.page.evaluate(() => localStorage.setItem('xy-token', 'synthetic.' + btoa(JSON.stringify({ sub: 999, activeRole: 'student' })) + '.synthetic'))
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForNetworkIdle({ idleTime: 100 })
    assert.equal(f.writes.some(write => /\/(collect|review|save-to-book)$/.test(write.path)), false)
    assert.equal(f.batch.candidates[0].wrongQuestionId, null)
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

test('preview keeps unmatched option text and trailing unique conditions', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const title = '选择正确项\nA. 正数\nB. 负数\n额外条件：x 必须大于 0。'
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'previous-run', deadlineAt: new Date().toISOString(), message: null }
    const item = candidate(1, 'wrong')
    item.card = { title, subject: '数学', type: 'single_choice', options: [{ label: 'A', content: '正数' }, { label: 'B', content: '负数' }], userAnswer: 'B' }
    fixture.batch.candidates = [item]
  })
  try {
    await f.page.waitForSelector('.question-preview')
    assert.match(await f.page.$eval('.question-preview .rich-question', node => node.textContent), /额外条件：x 必须大于 0/)
    assert.equal(f.batch.candidates[0].card.title, title)
  } finally { await f.browser.close() }
})

for (const title of ['选择正确项 A. 正数 B. 负数', '选择正确项\n  A. 正数\n  B. 负数']) test(`preview deduplicates complete trailing options with layout ${JSON.stringify(title)}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    const item = candidate(1, 'wrong')
    item.card = { title, subject: '数学', type: 'single_choice', options: [{ label: 'A', content: '正数' }, { label: 'B', content: '负数' }], userAnswer: 'B' }
    fixture.batch.candidates = [item]
  })
  try {
    await f.page.waitForSelector('.question-preview')
    assert.equal(await f.page.$eval('.question-preview .rich-question', node => node.textContent.trim()), '选择正确项')
    assert.equal((await f.page.$eval('.question-preview', node => node.textContent)).split('正数').length - 1, 1)
    await f.click('修改')
    assert.equal(await f.page.$eval('.review-fields textarea', node => node.value), title)
  } finally { await f.browser.close() }
})

test('preview preserves a word boundary that changes the option meaning', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const title = 'Choose the phrase\nA. notable\nB. other'
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    const item = candidate(1, 'wrong')
    item.card = { title, subject: '英语', type: 'single_choice', options: [{ label: 'A', content: 'not able' }, { label: 'B', content: 'other' }], userAnswer: 'B' }
    fixture.batch.candidates = [item]
  })
  try {
    await f.page.waitForSelector('.question-preview')
    assert.match(await f.page.$eval('.question-preview .rich-question', node => node.textContent), /notable/)
    assert.match(await f.page.$eval('.question-preview .option', node => node.textContent), /not able/)
    assert.equal(f.batch.candidates[0].card.title, title)
  } finally { await f.browser.close() }
})

test('switching batches while a position save is held cannot resume collection into either batch', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.candidates = [candidate(1, 'wrong')]
    fixture.otherBatch = structuredClone(fixture.batch)
    fixture.otherBatch.id = 'next-agent-batch'
    fixture.otherBatch.candidates[0].id = 'next-candidate'
    fixture.otherBatch.candidates[0].card.title = '另一批次的题目'
  })
  try {
    await f.page.waitForSelector('.question-preview')
    f.holdPresentation = true
    const blocked = f.page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/presentation') && request.method() === 'POST')
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = 100; node.dispatchEvent(new Event('scroll')) })
    await blocked; await f.click('收录已选题目（1道）')
    await f.page.evaluate(() => { history.pushState(history.state, '', location.href.replace('batch=agent-batch', 'batch=next-agent-batch')); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
    await f.page.waitForFunction(() => document.querySelector('.question-preview .rich-question')?.textContent.includes('另一批次的题目'))
    f.holdPresentation = false; await f.releasePresentation()
    await f.page.waitForNetworkIdle({ idleTime: 100 })
    assert.match(await f.page.$eval('.question-preview .rich-question', node => node.textContent), /另一批次的题目/)
    assert.equal(f.writes.some(write => /\/(collect|review|save-to-book)$/.test(write.path)), false)
    assert.equal(f.batch.candidates[0].wrongQuestionId, null)
    assert.equal(f.otherBatch.candidates[0].wrongQuestionId, null)
    assert.deepEqual(f.errors, [])
  } finally { if (f.releasePresentation) await f.releasePresentation().catch(() => {}); await f.browser.close() }
})

test('selection survives background view-position save', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(1440, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'ready', requestId: 'existing-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = [candidate(1, 'correct'), candidate(2, 'correct')]
  })
  try {
    await f.page.waitForSelector('.whole-page-review')
    await f.page.click('.candidate-card.active .candidate-top input[type=checkbox]')
    await f.page.waitForSelector('.collection-primary:not(:disabled)')
    const response = f.page.waitForResponse(response => response.url().includes('/presentation'), { timeout: 5000 })
    await f.page.evaluate(() => { const node = document.querySelector('.content-body'); node.scrollTop = 0; node.dispatchEvent(new Event('scroll')) })
    await response
    assert.equal(f.batch.candidates[0].selected, true)
    assert.equal(f.writes.some(write => /\/(collect|save-to-book)$/.test(write.path)), false)
  } finally { await f.browser.close() }
})

test('multi-page draft can resume an unprocessed image after collecting and pausing', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [candidate(1, 'wrong')]
    fixture.blockReadAfterCollection = true; fixture.succeedSecondPage = true
  })
  try {
    await f.click('收录已选题目（1道）')
    await f.page.waitForSelector('.collection-retry-read:not(:disabled)')
    f.blockBatchRead = false
    await f.click('重试读取收录结果')
    await f.page.waitForSelector('[aria-label="收录结果"]')
    assert.match(f.page.url(), /photo-study/)
    assert.equal(f.batch.status, 'draft')
    assert.equal(f.batch.candidates[0].wrongQuestionId, 987)
    await f.click('暂存退出')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    await f.open(); await f.page.waitForSelector('[aria-label="收录结果"]')
    await f.click('处理剩余图片')
    await f.page.waitForSelector('.capture-pages')
    assert.equal(f.batch.acquisitionStatus, 'collecting')
    assert.equal(await f.page.$eval('.capture-thumbnails button[aria-pressed=true]', node => node.getAttribute('aria-label')), '查看第 2 张图片')
    assert.equal(f.batch.candidates[0].wrongQuestionId, 987)
    assert.equal(f.writes.some(write => write.path.endsWith('/complete-selection')), false)
    await f.click('识别题框和剩余图片')
    await f.page.waitForFunction(() => document.querySelector('.whole-page-review')?.textContent.includes('第 2 题'))
    await f.click('结束本次'); await f.click('确认结束', '[aria-label="结束本次收录"]')
    await f.page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(f.batch.candidates[0].wrongQuestionId, 987)
    assert.equal(f.batch.candidates[0].status, 'collected')
  } finally { await f.browser.close() }
})

test('remaining image recognition opens its new question', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    const saved = candidate(1, 'wrong'); saved.status = 'collected'; saved.wrongQuestionId = 987
    fixture.batch.candidates = [saved]; fixture.succeedSecondPage = true
  })
  try {
    await f.click('处理剩余图片')
    await f.page.waitForSelector('.capture-pages')
    await f.click('1', '.capture-thumbnails')
    await f.click('识别题框和剩余图片')
    await f.page.waitForFunction(() => document.querySelector('.whole-page-review')?.textContent.includes('第 2 题'))
    assert.equal(await f.page.$eval('.page-switch button[aria-pressed=true]', node => node.textContent.trim()), '第 2 页')
    assert.equal(f.batch.candidates[0].wrongQuestionId, 987)
  } finally { await f.browser.close() }
})

test('second page recognition failure opens the failed page and its recovery', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages.push({ id: 'agent-page-2', order: 1, width: 1024, height: 1536 })
    fixture.batch.candidates = [candidate(1, 'wrong')]
    fixture.failSecondPage = true
  })
  try {
    await f.click('继续补拍')
    await f.page.waitForSelector('.photo-camera [aria-label=关闭拍题]')
    await f.page.click('.photo-camera [aria-label=关闭拍题]')
    await f.page.waitForSelector('.capture-thumbnails')
    await f.click('2', '.capture-thumbnails')
    await f.click('识别题框和剩余图片')
    await f.page.waitForSelector('[aria-label="整页识别未完成"]')
    assert.match(await f.page.$eval('[aria-label="整页识别未完成"]', node => node.textContent), /第二页识别失败/)
    assert.equal(await f.page.$eval('.page-switch button[aria-pressed=true]', node => node.textContent.trim()), '第 2 页')
    assert.equal(f.writes.filter(write => write.path.includes('/agent-page-2/') && write.path.endsWith('/transcribe')).length, 1)
  } finally { await f.browser.close() }
})

test('manual candidate prevents misleading whole-page retry', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'failed', requestId: 'failed-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = []
  })
  try {
    await f.click('人工框选题目', '[aria-label=整页识别未完成]')
    await f.page.waitForSelector('.region-box.active')
    assert.equal(f.batch.candidates.length, 1)
    assert.equal(await f.page.$eval('[aria-label=整页识别未完成]', node => [...node.querySelectorAll('button')].some(button => button.textContent.includes('重试整页识别'))), false)
    assert.equal(f.writes.some(write => write.path.endsWith('/transcribe')), false)
  } finally { await f.browser.close() }
})

test('desktop long question remains readable with collection actions in view', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(1440, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.candidates = [candidate(1, 'wrong')]
    fixture.batch.candidates[0].card.title = Array.from({ length: 120 }, (_, i) => `题面第 ${i + 1} 行，请计算并解释原因。`).join('\n\n')
    fixture.batch.candidates[0].review.current.analysis = Array.from({ length: 120 }, (_, i) => `解析第 ${i + 1} 段。`).join('\n\n') + '\n解析末尾可见。'
  })
  try {
    await f.page.setViewport({ width: 1440, height: 768 })
    await f.page.waitForSelector('.question-preview')
    const result = await f.page.$eval('.question-preview', node => { const before = { height: node.clientHeight, total: node.scrollHeight }; node.scrollTop = node.scrollHeight; return { ...before, scrolled: node.scrollTop, text: node.textContent } })
    assert.ok(result.total > result.height && result.scrolled > 0, JSON.stringify(result))
    assert.match(result.text, /解析末尾可见/)
    const visibleEnd = await f.page.$eval('.question-preview', node => { const area = node.getBoundingClientRect(); const walker = document.createTreeWalker(node.querySelector(':scope > .rich-question:last-child'), NodeFilter.SHOW_TEXT); let tail, text; while (text = walker.nextNode()) if (text.textContent.trim()) tail = text; const range = document.createRange(); range.setStart(tail, Math.max(0, tail.length - 8)); range.setEnd(tail, tail.length); const last = range.getBoundingClientRect(); return { areaTop: area.top, areaBottom: area.bottom, lastTop: last.top, lastBottom: last.bottom, children: [...node.children].map(x => ({cls:x.className, text:x.textContent.slice(0,25), top:x.getBoundingClientRect().top, bottom:x.getBoundingClientRect().bottom})) } })
    assert.ok(visibleEnd.lastTop >= visibleEnd.areaTop - 2 && visibleEnd.lastBottom <= visibleEnd.areaBottom + 2, JSON.stringify(visibleEnd))
    const footer = await f.page.$eval('.review-footer', node => { const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom } })
    assert.ok(footer.top >= 0 && footer.bottom <= 768, JSON.stringify(footer))
  } finally { await f.browser.close() }
})

test('failed whole-page recognition can retry successfully', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(390, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: 'failed', requestId: 'failed-run', deadlineAt: new Date().toISOString(), message: null }
    fixture.batch.candidates = []
  })
  try {
    await f.click('重试整页识别', '[aria-label=整页识别未完成]')
    await f.page.waitForSelector('.whole-page-review', { visible: true })
    assert.equal(f.batch.pages[0].agent.status, 'ready')
    assert.equal(f.writes.filter(write => write.path.endsWith('/transcribe')).length, 1)
    assert.equal(await f.page.$('[aria-label=整页识别未完成]'), null)
    assert.deepEqual(f.errors, [])
  } finally { await f.browser.close() }
})

for (const width of [320, 390, 430, 1024, 1440]) for (const state of ['running', 'failed', 'review']) test(`recognition ${state} keeps primary content in view ${width}px`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const f = await openFixture(width, fixture => {
    fixture.batch.acquisitionStatus = 'ended'
    fixture.batch.pages[0].agent = { status: state === 'review' ? 'ready' : state, requestId: 'layout-run', deadlineAt: new Date(Date.now() + 60000).toISOString(), message: null }
    fixture.batch.candidates = state === 'review' ? [candidate(1, 'wrong')] : []
  })
  try {
    await f.page.setViewport({ width, height: 768, hasTouch: width < 769 })
    const imageSelector = state === 'review' ? '.whole-page-original img' : '.photo-workspace .region-stage img'
    const statusSelector = state === 'running' ? '[aria-label="整页识别进度"]' : state === 'failed' ? '[aria-label="整页识别未完成"]' : '.candidate-card.active .whole-page-review .question-preview .rich-question'
    await f.page.waitForSelector(imageSelector, { visible: true })
    await f.page.waitForSelector(statusSelector, { visible: true })
    if (state === 'review') await f.page.waitForSelector('.collection-primary', { visible: true })
    const selectors = [imageSelector, statusSelector, ...(state === 'review' ? ['.collection-primary', '[data-testid="photo-pause-collection"]'] : [])]
    const rects = await f.page.evaluate(selectors => selectors.map(selector => { const node = document.querySelector(selector), r = node.getBoundingClientRect(); return { selector, top: r.top, bottom: r.bottom, height: r.height, viewport: innerHeight } }), selectors)
    assert.ok(rects.every(r => r.top >= 0 && r.bottom <= r.viewport && r.height > 0), `${state} at ${width}: ${JSON.stringify(rects)}`)
    if (state === 'review' && width <= 768) {
      const footerTop = await f.page.$eval('.collection-review .review-footer', node => node.getBoundingClientRect().top)
      assert.ok(rects[1].bottom <= footerTop, `question is obscured by the footer at ${width}px`)
    }
    if (state === 'running') assert.equal(await f.page.$('[aria-label="整页识别失败"]'), null, 'running recognition must not show failure')
    const evidence = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-layout', 'issue1149-layout')
    mkdirSync(evidence, { recursive: true })
    await f.page.screenshot({ path: resolve(evidence, `${state}-${width}.png`) })
  } finally { await f.browser.close() }
})
