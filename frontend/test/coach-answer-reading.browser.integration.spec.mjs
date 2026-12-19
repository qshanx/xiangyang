import { includeMobile } from './desktop-cases.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'

const { TEST_BASE_URL, CHROME_EXECUTABLE_PATH } = process.env
const skip = !TEST_BASE_URL || !CHROME_EXECUTABLE_PATH
const table = [
  '| 组别 | 第一次 | 第二次 | 第三次 | 最小值 | 最大值 | 平均值 |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  '| 甲组 | 12.30 | 12.45 | 12.60 | 12.30 | 12.60 | **12.45** |',
  '| 乙组 | 10.20 | 10.50 | 10.80 | 10.20 | 10.80 | **10.50** |',
].join('\n')
const answer = [
  '甲组的平均值比乙组高 **1.95**。', '### 测量记录', table,
  '#### 查看计算过程', '12.45 − 10.50 = **1.95**。',
  '### 图形对比', '> #### 面积\n> 铺满整个桌面，面积是 $ab$。', '> #### 周长\n> 沿边绕一圈，周长是 $2(a+b)$。',
  '### 常见公式', '| 图形 | 面积 | 单位 |\n| --- | --- | --- |\n| 正方形 | $a^2$ | 平方米 |\n| 长方形 | $ab$ | 平方米 |',
  '$$S = a_1 b_1 + a_2 b_2 + a_3 b_3 + a_4 b_4 + a_5 b_5 + a_6 b_6$$',
  '### 注意单位', '先圈出两个面积的单位。', '#### 再看一步提示', '换成相同单位再比较。',
].join('\n\n')

async function openCoach(browser, wrong, content = answer, conversation = {}) {
  const page = await browser.newPage()
  page.setDefaultTimeout(9000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({ width: 1440, height: 1000 })
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token', 'reading-fixture')
    localStorage.setItem('xy-role', 'student')
    navigator.clipboard.writeText = async text => { window.pasted = text }
  })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    if (!url.pathname.startsWith('/api/')) return void request.continue()
    const path = url.pathname
    const messages = [
      { id: 1, role: 'user', content: '帮我整理测量结果。\n\n' + table, stage: 'explain', status: 'complete', requestId: 'read' },
      { id: 2, role: 'assistant', content, stage: 'explain', status: 'complete', replyTo: 1, createdAt: '2026-12-15T00:00:00Z' },
    ]
    let data = []
    if (path.endsWith('/auth/me')) data = { activeRole: 'student', availableRoles: ['student'] }
    if (path.endsWith('/student/account')) data = { name: '示例', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级' } }
    if (path.endsWith('/available-ai-models')) data = [{ id: 1, label: '合成模型' }]
    if (path.endsWith('/chat-sessions')) data = [{ id: 1, title: '测量与图形', selectedKbIds: '[]' }]
    if (path.endsWith('/messages')) data = messages
    if (path.includes('/read-aloud-blocks')) data = { blocks: [{ id: 'english-block:0', displayText: 'She is doing her homework.', text: 'She is doing her homework.' }] }
    if (path.endsWith('/coaching')) data = {
      wrongQuestionId: 1, question: { title: '正方形有哪些特点？', userAnswer: '待补充', options: [], subject: '数学' }, messages: [],
      conversation: { sessionId: 'read', revision: 1, stage: 'explain', drafts: {}, collection: { status: 'idle', through: 0 }, messages, ...conversation },
    }
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  await page.goto(TEST_BASE_URL + '/student/ai-teacher' + (wrong ? '/wrong-question/1' : '?session=1'))
  await page.waitForSelector('.assistant .coach-prose table', { visible: true })
  await page.evaluate(() => document.fonts.ready)
  return { page, errors }
}

test('单题教练只按正式回执引导完成或重答，聊天答对不解锁，刷新后仍看实际资格', { skip, timeout: 30000 }, async t => {
  const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
  t.after(() => browser.close())
  const proof = [{ requestId: 'submit', questionId: 'variant', questionType: 'open', questionMessageId: 'q', answer: '（1）xy （2）xy/(y-3)', verdict: 'correct' }]
  const feedback = ['### 本次作答', '总量不变，天数改为 $y-3$。', '| 问题 | 核对 |\n| --- | --- |\n| 原计划总量 | $xy$ |\n| 现在每天 | $xy/(y-3)$ |', '分母要保留括号，$y>3$。'].join('\n\n')
  const prompt = '每天 x 件，原计划 y 天，提前 3 天完成。求总量及现每天件数。'
  const card = '[AI_COACH_QUESTION]' + JSON.stringify({ id: 'variant', type: 'open', stem: prompt }) + '[/AI_COACH_QUESTION]'
  const failed = [{ ...proof[0], verdict: 'incorrect' }]
  for (const [receipts, ready, expected, next] of [
    [proof, true, /可.*完成本题/], [[], false, /请求.*题卡/],
    [failed, false, /修改.*提交/],
    [[{ ...proof[0], verdict: 'unclear' }], false, /补充.*提交/],
    [proof, false, /尚未确认/], [failed, false, /当前题卡/, card],
    [failed, false, /请求.*题卡/, '[AI_COACH_QUESTION]{}[/AI_COACH_QUESTION]'],
  ]) {
    const { page, errors } = await openCoach(browser, true, feedback, {
      stage: 'practice', canComplete: ready, practiceSubmissions: receipts,
      messages: [
        { id: 'q', role: 'assistant', stage: 'practice', status: 'complete', content: receipts.length ? card : prompt },
        { id: 'u', role: 'user', stage: 'practice', status: 'complete', content: proof[0].answer, requestId: 'submit' },
        { id: 'r', role: 'assistant', stage: 'practice', status: 'complete', content: feedback, replyTo: 'u' },
        ...(next ? [{ id: 'q2', role: 'assistant', stage: 'practice', status: 'complete', content: next }] : []),
      ],
    })
    const check = async () => {
      assert.equal(await page.$eval('.stage-continue button', button => button.disabled), !ready)
      const hint = await page.$eval('.completion-hint', node => node.innerText)
      assert.match(hint, expected)
      if (next) assert.doesNotMatch(hint, /修改|重新提交/)
      if (ready) {
        const visible = await page.$eval('.completion-hint', node => {
          const rect = node.getBoundingClientRect(), pane = node.closest('.conversation').getBoundingClientRect()
          return rect.height > 0 && rect.top >= pane.top - 1 && rect.bottom <= pane.bottom + 1
        })
        assert.ok(visible, '重新进入时完成提示应在电脑端对话可视区域内')
      }
      assert.equal(await page.$('.coaching-completed'), null)
    }
    await check()
    if (ready) {
      await page.reload()
      await page.waitForSelector('.assistant .coach-prose table')
      await check()
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
})

for (const wrong of [false, true]) {
  test((wrong ? '错题单题' : '学习教练 V1') + ' · 中文引号强调紧邻汉字，复制和重进保留正文', { skip }, async t => {
    const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
    t.after(() => browser.close())
    const { page, errors } = await openCoach(browser, wrong, [
      '**“有没有绕固定点转”**才是关键。观察**“固定点”**再看 **方向**。',
      '看**甲**“中间”**乙**。分辨**平移**与**“旋转”**的不同，观察**“固定点”**再判断。',
      '保留 `**“代码”**原样` 和 \\*\\*“转义”\\*\\*原样。',
      '| 概念 | 例子 |\n| --- | --- |\n| **“平移”**的例子 | 电梯 |\n| **“旋转”**的例子 | 风车 |',
    ].join('\n\n'))
    const root = '.assistant .coach-prose'
    const copy = root + ' button[aria-label="复制表格"]'
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await page.waitForSelector(copy)
      assert.deepEqual(await page.$$eval(root + ' p', nodes => nodes.map(n => n.innerText)), [
        '“有没有绕固定点转”才是关键。观察“固定点”再看 方向。',
        '看甲“中间”乙。分辨平移与“旋转”的不同，观察“固定点”再判断。',
        '保留 **“代码”**原样 和 **“转义”**原样。',
      ])
      assert.deepEqual(await page.$$eval(root + ' strong', nodes => nodes.map(n => n.textContent)),
        ['“有没有绕固定点转”', '“固定点”', '方向', '甲', '乙', '平移', '“旋转”', '“固定点”', '“平移”', '“旋转”'])
      await page.click(copy)
      assert.equal(await page.evaluate(() => window.pasted), '概念\t例子\n“平移”的例子\t电梯\n“旋转”的例子\t风车')
    }
    assert.deepEqual(errors, [])
  })

  test((wrong ? '错题单题' : '学习教练 V1') + ' · 英语例句保留词间空格、精确强调，同格搭配独立分行', { skip }, async t => {
    const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
    t.after(() => browser.close())
    const { page, errors } = await openCoach(browser, wrong, [
      '### 现在进行时',
      'She **is doing** her homework.',
      '- **否定句：** She **is not doing** her homework.\n- **Is** she **doing** her homework?\n- **Does** she **play** volleyball every day?',
      "He is **sleeping** now. Yes, she **is**. I'm ready. She isn’t late.",
      '### 常用搭配',
      '| 动词 | 常用搭配 |\n| --- | --- |\n| be | **be ready for** 为……做好准备<br>be good at 擅长…… |\n| have | have breakfast 吃早餐<br/>have an English lesson 上一节英语课 |\n| do | do homework 做作业<br />do housework 做家务 |',
      '原样保留：a；b、/ɪz/、`<br>`、<br>。',
      '| 语法 | 例子 |\n| --- | --- |\n| 代码 | `<br>`；$a^2$ |\n| 文本 | x；y<br onclick="bad()">z、\\<br>、&lt;br&gt; |',
      ...(wrong ? [] : ['短语：** swam well**，保留 `** keep literal**`。']),
    ].join('\n\n'))
    const root = '.assistant .coach-prose'
    await page.waitForSelector(root + ' button[aria-label="复制表格"]')
    await page.waitForSelector(root + ' .inline-read-aloud')
    assert.deepEqual(await page.$$eval(root + ' li', nodes => nodes.map(n => n.innerText)), [
      '否定句： She is not doing her homework.', 'Is she doing her homework?', 'Does she play volleyball every day?',
    ])
    assert.deepEqual(await page.$$eval(root + ' li strong', nodes => nodes.map(n => n.textContent)),
      ['否定句：', 'is not doing', 'Is', 'doing', 'Does', 'play'])
    assert.deepEqual(await page.$$eval(root + ' p', nodes => nodes.map(n => n.innerText)), [
      'She is doing her homework.', "He is sleeping now. Yes, she is. I'm ready. She isn’t late.", '原样保留：a；b、/ɪz/、<br>、<br>。',
      ...(wrong ? [] : ['短语： swam well，保留 ** keep literal**。']),
    ])
    if (!wrong) assert.equal(await page.$eval(root + ' p:last-child strong', node => node.textContent), 'swam well')
    const pairs = ['be ready for 为……做好准备\nbe good at 擅长……', 'have breakfast 吃早餐\nhave an English lesson 上一节英语课', 'do homework 做作业\ndo housework 做家务']
    assert.deepEqual(await page.$eval(root + ' table', table => [...table.tBodies[0].rows].map(row => row.cells[1].innerText)), pairs)
    assert.equal(await page.$$eval(root + ' br', nodes => nodes.length), 3)
    assert.equal(await page.$$eval(root + ' [onclick], ' + root + ' .katex-error', nodes => nodes.length), 0)
    assert.ok(await page.$(root + ' td .katex'))
    await page.click(root + ' button[aria-label="复制表格"]')
    assert.equal(await page.evaluate(() => window.pasted), '动词\t常用搭配\n' + pairs.map(p => p.split(' ')[0] + '\t' + p.replace('\n', ' ')).join('\n'))
    assert.deepEqual(errors, [])
  })

  test((wrong ? '错题单题' : '学习教练 V1') + ' · 电脑窗口跨过紧凑布局边界后还原原文，放宽时只增强一次', { skip, timeout: 60000 }, async t => {
    const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
    t.after(() => browser.close())
    const { page, errors } = await openCoach(browser, wrong)
    const root = '.assistant .coach-prose'
    const resize = async (width, height) => {
      await page.setViewport({ width, height })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    }
    const assertOriginal = async () => {
      const state = await page.$eval(root, el => ({
        actions: el.querySelectorAll('.answer-table-tools, .answer-table-nav, .answer-number, .answer-table, .answer-sum, .answer-pair, details.answer-step, textarea').length,
        headings: [...el.querySelectorAll(':scope > h4')].map(h => h.textContent),
        quotes: el.querySelectorAll(':scope > blockquote').length,
        hints: el.innerText.includes('换成相同单位再比较。') && el.innerText.includes('12.45 − 10.50'),
        tables: el.querySelectorAll(':scope > h3 + table').length,
      }))
      assert.deepEqual(state, { actions: 0, headings: ['查看计算过程', '再看一步提示'], quotes: 2, hints: true, tables: 2 })
    }
    const copy = root + ' button[aria-label="复制表格"]'
    const assertDesktop = async () => {
      assert.equal(await page.$$eval(copy, nodes => nodes.length), 2)
      assert.equal(await page.$$eval(root + ' .answer-step', nodes => nodes.length), 2)
      assert.equal(await page.$$eval(root + ' .answer-pair', nodes => nodes.length), 1)
    }
    await assertDesktop()
    if (includeMobile) {
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => new Promise((_, reject) => { window.rejectCopy = reject })
      })
      await page.click(copy)
      await resize(768, 840)
      await page.evaluate(() => window.rejectCopy(new DOMException('denied', 'NotAllowedError')))
      await assertOriginal()
      await page.reload()
      await page.waitForSelector(root + ' table', { visible: true })
      await assertOriginal()
    }
    await resize(769, 840)
    await assertDesktop()
    await resize(900, 500)
    if (wrong) await assertDesktop()
    else await assertOriginal()
    await resize(900, 501)
    await assertDesktop()
    await page.click(copy)
    assert.match(await page.evaluate(() => window.pasted), /12\.30\t12\.45/)
    assert.deepEqual(errors, [])
  })

  test((wrong ? '错题单题' : '学习教练 V1') + ' · 正文表格、可选步骤和图文对照随历史正确重建', { skip, timeout: 60000 }, async t => {
    const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
    t.after(() => browser.close())
    const { page, errors } = await openCoach(browser, wrong)
    const root = '.assistant .coach-prose'
    const buttons = root + ' button[aria-label="复制表格"]'
    const first = root + ' table'
    assert.equal(await page.$$eval(buttons, items => items.length), 2, '两张独立的表各有一个复制入口')
    assert.equal(await page.$$eval('.user button[aria-label="复制表格"]', items => items.length), 0)
    assert.equal(await page.$$eval(first, tables => tables.every(table => {
      const box = table.getBoundingClientRect(), tools = table.previousElementSibling
      const title = tools.querySelector('h3').getBoundingClientRect()
      const copy = tools.querySelector('button').getBoundingClientRect()
      return Math.abs(title.left - box.left) < 2 && Math.abs(copy.right - box.right) < 2
        && Math.abs((title.top + title.bottom - copy.top - copy.bottom) / 2) < 2
    })), true, '标题在左，复制按钮靠齐当前表格右侧')
    for (const width of [1440, 1024]) {
      await page.setViewport({ width, height: 1000 })
      await page.waitForFunction(selector => [...document.querySelectorAll(selector)].every(t =>
        Math.abs(t.previousElementSibling.getBoundingClientRect().right - t.getBoundingClientRect().right) < 2
      ), {}, first)
      const edges = await page.$eval(root, prose => [...prose.querySelectorAll('table')].map(t => ({
        section: getComputedStyle(t.previousElementSibling).marginTop === getComputedStyle(prose.querySelector(':scope > h3')).marginTop,
        fits: t.scrollWidth <= t.clientWidth + 1,
        aligned: Math.abs(t.tHead.getBoundingClientRect().right - prose.getBoundingClientRect().right) < 2,
      })))
      assert.ok(edges.every(t => t.section), '带复制入口的标题和同级正文标题使用相同的段前距')
      assert.ok(edges.every(t => t.fits && t.aligned), `${width}px 下两张短数据表与回答对齐，平均值无需横滚`)
    }
    await page.setViewport({ width: 1440, height: 1000 })
    await page.click(buttons)
    assert.equal(await page.evaluate(() => window.pasted), [
      '组别\t第一次\t第二次\t第三次\t最小值\t最大值\t平均值',
      '甲组\t12.30\t12.45\t12.60\t12.30\t12.60\t12.45',
      '乙组\t10.20\t10.50\t10.80\t10.20\t10.80\t10.50',
    ].join('\n'))
    const cell = await page.$eval(first, table => [getComputedStyle(table.rows[1].cells[1]).textAlign, table.rows[1].cells[6].innerText])
    assert.deepEqual(cell, ['right', '12.45'])
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new DOMException('denied', 'NotAllowedError') } })
    await (await page.$$(buttons))[1].click()
    await page.waitForSelector(root + ' textarea[readonly]', { visible: true })
    const manual = await page.$eval(root + ' textarea', el => el.value)
    assert.equal(manual, '图形\t面积\t单位\n正方形\ta^2\t平方米\n长方形\tab\t平方米')
    assert.equal(await page.$eval(root + ' textarea', el => el.selectionEnd - el.selectionStart), manual.length)
    await page.click(root + ' button[aria-label="收起文本"]')
    assert.equal(await page.$(root + ' textarea'), null)
    assert.equal(await page.$$eval(buttons, items => items.length), 2)
    const steps = await page.$$(root + ' details > summary')
    assert.equal(steps.length, 2)
    assert.doesNotMatch(await page.$eval(root, el => el.innerText), /换成相同单位|12\.45 − 10\.50/)
    for (const step of steps) await step.click()
    assert.match(await page.$eval(root, el => el.innerText), /12\.45 − 10\.50 = 1\.95。/)
    assert.match(await page.$eval(root, el => el.innerText), /换成相同单位再比较。/)
    const sameRow = () => page.$$eval(root + ' blockquote', els => els.length === 2 && Math.abs(els[0].getBoundingClientRect().top - els[1].getBoundingClientRect().top) < 1)
    assert.equal(await sameRow(), true)
    // Exercise narrow content inside the desktop page, without switching the coach to its compact UI.
    await page.$eval(root, el => { el.style.maxWidth = '390px' })
    const jump = root + ' button[aria-label="查看平均值"]'
    await page.waitForSelector(jump, { visible: true })
    assert.equal(await sameRow(), false)
    await page.click(jump)
    const start = root + ' button[aria-label="回到开头"]'
    await page.waitForSelector(start, { visible: true })
    assert.equal(await page.$eval(first, table => {
      const box = table.getBoundingClientRect()
      const row = table.rows[1]
      return table.scrollLeft > 0 && row.cells[0].getBoundingClientRect().left >= box.left - 1
        && row.cells[6].getBoundingClientRect().right <= box.right + 1
    }), true)
    await page.click(start)
    await page.waitForSelector(jump, { visible: true })
    assert.equal(await page.$eval(first, el => el.scrollLeft), 0)
    assert.equal(await page.$eval(root, el => el.querySelectorAll('details[open]').length), 2)
    assert.equal(await page.$eval(root, el => el.scrollWidth <= el.clientWidth + 1 && !el.querySelector('.katex-error')), true)
    await page.$eval(root, el => { el.style.maxWidth = '320px' })
    assert.equal(await page.$eval(root + ' .katex-display', math => {
      const terms = [...math.querySelectorAll('.katex-html > .katex-base')].slice(1)
      const rows = new Set(terms.map(el => Math.round(el.getBoundingClientRect().top)))
      return terms.length === 6 && rows.size > 1 && math.scrollWidth <= math.clientWidth + 1
        && math.querySelector('annotation').textContent.includes('a_6 b_6')
    }), true, '桌面窄栏保留六项原式，按完整项换行')
    await page.reload()
    await page.waitForSelector(first)
    assert.equal(await page.$$eval(buttons, els => els.length), 2)
    assert.equal(await page.$$eval(root + ' details[open]', els => els.length), 0)
    assert.deepEqual(errors, [])
  })
}

test('表格复制保留显式对齐和带符号数字，公式型单元格按文本复制，普通章节保持展开', { skip }, async t => {
  const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
  t.after(() => browser.close())
  const { page } = await openCoach(browser, false, [
    '### 这三组实验中哪些条件保持不变，哪些数值能直接拿来比较，最后如何检验平均值？', '| 项目 | 差值 | 内容 |\n| --- | :---: | --- |\n| 甲 | -2.50 | =1+2 |\n| 乙 | +0.15 | @示例 |',
    '#### 计算过程', '保留所有计算步骤。',
    '1. **先找单位**\n   - 长度\n   - 面积\n2. 再比较。',
    '- 长度\n  - 米\n  - 千米',
    '| 换算规则 | 米 | 厘米 |\n| --- | --- | --- |\n| 小数点向右移动两位，检查单位换算是否正确，然后核对数量级。 | 1.20 | 120 |',
  ].join('\n\n'))
  const root = '.assistant .coach-prose'
  assert.equal(await page.$eval(root + ' td:nth-child(2)', cell => getComputedStyle(cell).textAlign), 'center')
  await page.setViewport({ width: 1024, height: 960 })
  const tools = root + ' .answer-table-tools'
  const besideTitle = () => page.$eval(tools, el => {
    const title = el.querySelector('h3').getBoundingClientRect(), copy = el.querySelector('button').getBoundingClientRect()
    return title.right <= copy.left && copy.top < title.bottom && el.scrollWidth <= el.clientWidth + 1
  })
  assert.ok(await besideTitle(), '长标题换行时保留右侧复制入口')
  const widths = await page.$$eval(root + ' table', tables => Array.from(tables[1].rows[0].cells, cell => cell.offsetWidth))
  assert.ok(widths[0] > widths[1] && widths[0] > widths[2], '首列包含长解释时，按内容分配列宽')
  const list = await page.$eval(root, el => {
    const style = selector => getComputedStyle(el.querySelector(selector))
    return {
      primary: style(':scope > ul').listStyleType, secondary: style('ul ul').listStyleType,
      stepGap: parseFloat(style('ol > li + li').marginTop), noteGap: parseFloat(style('ol ul > li + li').marginTop),
    }
  })
  assert.notEqual(list.primary, list.secondary, '两级列表有不同的项目符号')
  assert.ok(list.stepGap > list.noteGap, '带子项的步骤之间比细节之间留出更多间距')
  assert.equal(await page.$$eval(root + ' details', items => items.length), 0)
  await page.click(root + ' button[aria-label="复制表格"]')
  await page.waitForSelector(tools + ' [role="status"]:not(:empty)')
  assert.ok(await besideTitle(), '复制成功提示与标题同列可见，不遮挡操作')
  assert.equal(await page.evaluate(() => window.pasted), "项目\t差值\t内容\n甲\t-2.50\t'=1+2\n乙\t+0.15\t'@示例")
})

test('字面控件示例只读，不能引入可点击的动作', { skip }, async t => {
  const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true })
  t.after(() => browser.close())
  const { page } = await openCoach(browser, true, '<button onclick="bad()">示例</button>\n\n' + table)
  assert.equal(await page.$$eval('.assistant .coach-prose :is(button,form,[onclick])', nodes => nodes.length), 0)
})
