import test from 'node:test'
import assert from 'node:assert/strict'

const skip = !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH
const viewports = [[1920,1080], [1440,900], [1280,800], [1024,768], [768,1024], [390,844], [320,720]]
const block = (id, meta, body) => "[xy1-" + id + "]: #xy '" + JSON.stringify(meta) + "'\n\n" + body + "\n\n[xy1-" + id + "-end]: #xy"
const table = (id, style, body, extra) => block(id, { type: 'table', style, ...extra }, body)
const basic = '| 图形 | 面积 | 单位 |\n| --- | --- | --- |\n| 正方形 | $a^2$ | 平方厘米 |\n| 长方形 | $ab$ | 平方米 |'
const wide = '| 组别 | 第一次 | 第二次 | 第三次 | 最小值 | 最大值 | 平均值 |\n| --- | --- | --- | --- | --- | --- | --- |\n| 甲组 | 12.30 | 12.45 | 12.60 | 12.30 | 12.60 | 12.45 |\n| 乙组 | 10.20 | 10.50 | 10.80 | 10.20 | 10.80 | 10.50 |'
const tables = [
  '正方形的四条边一样长。', basic,
  '## 测量记录', table('length', 'full_border', wide, { header: true, cols:[6], rows:[1], cells:[[0,2]], align:['left','right','center','right','right','right','right'] }),
  '### 常用词汇', table('words', 'striped', '| 单词 | 词性 | 含义 |\n| --- | --- | --- |\n' + ['measure|v.|测量','unit|n.|单位','width|n.|宽度','average|n.|平均值','length|n.|长度','square|n.|正方形'].map(row => '|' + row + '|').join('\n')),
  table('group', 'grouped', '| 章节 | 名称 |\n| --- | --- |\n| 长度 | 毫米 |\n| 长度 | 厘米 |\n| 面积 | 平方厘米 |\n| 面积 | 平方米 |', { groups:[0,2] }),
  table('outer', 'full_border', basic, { border:'outer' }),
  table('rows', 'horizontal', basic, { border:'rows' }),
  table('math', 'horizontal', basic),
  block('methods', {type:'list',style:'grouped'}, '1. **统一单位**\n   - 先看题目要求\n   - 再换算\n2. **比较**两个结果'),
  block('areas', {type:'list',style:'items'}, '- 正方形的面积是 $a^2$。\n- 长方形的面积是 $ab$。'),
].join('\n\n')
const invalid = [
  table('bad', 'full_border', basic, { cells:[[2,0]] }),
  table('extra', 'striped', basic, { onclick:'alert(1)' }),
  table('badgroup', 'grouped', basic, {groups:[0,0]}),
  table('depth', 'striped', basic, {align:[['right']]}),
  block('script', { type:'unknown', style:'<script>bad()</script>' }, '正文保留。<script>bad()</script>'),
  table('same', 'striped', basic), table('same', 'striped', basic),
  table('mismatch', 'striped', basic).replace('mismatch-end','another-end'),
  table('newer','striped',basic).replaceAll('[xy1-', '[xy2-'),
  table('nested', 'striped', table('inside','striped',basic)),
  '半截输出保留。\n\n[xy1-part]: #xy \'{"type":"table","style":"striped"}\'\n\n' + basic + '\n\n[xy1-part-end',
].join('\n\n')

async function openCoach(browser, coach, content, flags = 'learning wrong', input = '请对比这些数据。', saved) {
  const wrong = coach === 'wrong'
  const page = await (await browser.createBrowserContext()).newPage()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.setViewport({width:1440,height:900})
  await page.evaluateOnNewDocument(flags => {
    if (!localStorage.getItem('xy-token')) localStorage.setItem('xy-token','presentation-fixture')
    localStorage.setItem('xy-role','student')
    if (flags === null) return
    const observer = new MutationObserver(() => {
      if (!document.head) return
      observer.disconnect()
      const config = document.head.querySelector('meta[name="xy-coach-components"]') || document.createElement('meta')
      config.name = 'xy-coach-components'
      config.content = flags || 'off'
      if (!config.isConnected) document.head.append(config)
    })
    observer.observe(document, { childList:true, subtree:true })
  }, flags)
  if (saved) await page.evaluateOnNewDocument(installStream, wrong)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const stage = saved?.stage || 'explain'
    const messages = [
      {id:1,role:'user',content:input,stage,status:'complete',requestId:stage==='guide'?'learning-map-1':'req'},
      {id:2,role:'assistant',content:saved?.content ?? content,stage,status:'complete',replyTo:1,agentUi:saved?.agentUi},
    ]
    let data = []
    if (path === '/api/student/coach-components') {
      if (saved?.access) {
        return void Promise.resolve(saved.access(request.headers().authorization)).then(access => request.respond({
          status: access === null ? 503 : 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: access }),
        })).catch(error => { if (!request.failure()) errors.push(error.message) })
      }
      data = flags === null ? {} : activeGrant('learning wrong')
    }
    if (path.endsWith('/auth/me')) data={activeRole:'student',availableRoles:['student']}
    if (path.endsWith('/student/account')) data={name:'示例',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
    const models = [{id:1,label:'合成模型'}, {id:2,label:'备用示例'}]
    if (path.endsWith('/available-ai-models')) data=models
    if (saved && path.endsWith('/chat-sessions/1/model') && request.method()==='PUT') {
      saved.model=JSON.parse(request.postData()).modelId
      data={selectedModel:models[saved.model-1]}
    }
    if (path.endsWith('/chat-sessions')) data=[{id:1,title:'测量与图形',selectedModel:models[(saved?.model||1)-1],selectedKbIds:'[]',updatedAt:'2026-09-11T00:00:00Z'}]
    if (path.endsWith('/messages')) data=messages
    if (path.endsWith('/coaching')) data={wrongQuestionId:1,question:{title:'正方形有哪些特点？',userAnswer:'待补充',options:[],subject:'数学'},messages:[],conversation:{sessionId:'synthetic',revision:1,stage,drafts:{},collection:{status:'idle',through:0},messages}}
    if (saved && path.endsWith('/coaching/action') && JSON.parse(request.postData()).action === 'conversation_stop') {
      messages[0].requestId = saved.key
      messages[1].status='stopped'
      data = {wrongQuestionId:1,question:{title:'测试原题',userAnswer:'待补充',options:[]},messages:[],conversation:{sessionId:'synthetic',revision:3,stage,drafts:{},collection:{status:'idle',through:0},messages}}
    }
    return void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(process.env.TEST_BASE_URL + '/student/ai-teacher' + (wrong ? '/wrong-question/1' : '?session=1'))
  await page.waitForSelector('.assistant .coach-prose')
  await page.evaluate(() => document.fonts.ready)
  return { page, close:async () => { await page.browserContext().close(); assert.deepEqual(errors, []) } }
}

async function run(check) {
  const {default: puppeteer} = await import('puppeteer-core')
  const browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']})
  try { await check(browser) } finally { await browser.close() }
}

test('03C · scoped desktop check never starts ordinary coach work, requests exactly one table and one comparison, reloads and revokes', { skip, timeout: 75000 }, () => run(async browser => {
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token', 'synthetic-session')
    localStorage.setItem('xy-role', 'student')
  })
  const dir = process.env.COACH_CHECK_EVIDENCE_DIR
  const shots = async name => {
    if (!dir) return
    await page.evaluate(() => document.fonts.ready)
    await new Promise(resolve => setTimeout(resolve, 700))
    await page.screenshot({ path: dir + '/' + name + '.png' })
    await new Promise(resolve => setTimeout(resolve, 1200))
  }
  const tableAnswer = table('compare', 'full_border', wide, { cols: [6] }) + '\n\n1. **三次差值**依次为 2.10、1.95、1.80 厘米。\n2. **平均值之差**为 1.95 厘米。'
  const cardsAnswer = block('polynomial', { type: 'cards', kind: 'contrast', layout: 'compare' },
    '### 完全平方公式\n\n首尾两项是平方，中间项为 $-2\\times 7x$。\n\n---\n\n### 配方法\n\n$x^2-14x$ 加上 $7^2$ 得到 $(x-7)^2$。')
  const start = process.env.TEST_BASE_URL + '/student/ai-teacher'
  const check = start + '?coachAcceptance=03c'
  const api = '/api/student/coach-acceptance'
  const errors = [], actions = []
  const ticket = '72.' + 'a'.repeat(64)
  let receipt = { state: 'inactive' }
  page.on('pageerror', error => errors.push(error.message))
  await page.setRequestInterception(true)
  page.on('request', req => {
    if (req.url().includes(ticket)) errors.push('ticket in URL')
    const path = new URL(req.url()).pathname
    if (!path.startsWith('/api/')) return void req.continue()
    const send = (data, status = 200) => req.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, data }) })
    if (path.endsWith('/auth/me')) return void send({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/student/account')) return void send({ name: '合成账号', capabilities: {}, enrollment: { status: 'available' } })
    if (path === api && req.method() === 'GET') return void send(receipt)
    if (path.startsWith(api + '/')) {
      const body = JSON.parse(req.postData())
      const action = path.slice(api.length + 1)
      actions.push(action + (body.coach || ''))
      if (action === 'open') {
        if (Object.keys(body).length !== 1 || body.ticket !== ticket) errors.push('wrong activation request')
        receipt = { state: 'active', expiresAt: new Date(Date.now() + 1799000).toISOString(), wrongQuestionId: 72,
          learning: { question: '甲、乙两组测量数据请用七列表格比较，并说明差值。', claimed: false, answer: null },
          wrong: { question: '合成原题：将 $x^2-14x+49$ 因式分解，用两张并排卡片对比两种方法。', claimed: false, answer: null } }
      } else if (action === 'ask') {
        if (req.headers()['x-coach-components'] !== '03c-components-v1' || Object.keys(body).length !== 1 || !receipt[body.coach] || receipt[body.coach].claimed) {
          errors.push('invalid or repeated question'); return void send(null, 409)
        }
        receipt[body.coach] = { ...receipt[body.coach], claimed: true, answer: body.coach === 'learning' ? tableAnswer : cardsAnswer }
        return void setTimeout(() => send(receipt), dir ? 850 : 150)
      } else if (action === 'revoke') receipt = { state: 'revoked' }
      else errors.push('unexpected acceptance operation')
      return void send(receipt)
    }
    if (/chat-sessions|coaching|agent|available-ai-models|learning-map|wrong-questions/.test(path)) errors.push(path)
    return void send([])
  })
  if (dir) {
    const old = await openCoach(browser, 'learning', tableAnswer, '')
    await old.page.screenshot({ path: dir + '/ordinary.png' })
    assert.equal(await old.page.$('table.xy-table'), null)
    await old.close()
  }
  await page.goto(check)
  await page.waitForSelector('#check-ticket')
  assert.deepEqual(actions, [])
  const video = dir && await page.screencast({ path: dir + '/coach-check.webm', ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg', fps: 12, overwrite: true })
  try {
    await shots('before')
    await page.type('#check-ticket', ticket, { delay: dir ? 8 : 0 })
    await page.click('.coach-check .el-button--primary')
    await page.waitForSelector('.check-question')
    assert.deepEqual(actions, ['open'])
    assert.equal(await page.evaluate(t => [JSON.stringify(localStorage), JSON.stringify(sessionStorage), location.href, document.body.innerText].some(txt => txt.includes(t)), ticket), false)
    await shots('activated')
    const submit = async () => {
      await page.waitForSelector('.coach-check .el-button--primary:not(:disabled)')
      await page.$eval('.coach-check .el-button--primary', el => { el.click(); el.click() })
    }
    await submit()
    await page.waitForSelector('.coach-prose.msg-text table.xy-full_border')
    const dimensions = await page.$eval('table.xy-full_border', el => [el.rows.length, el.rows[1].cells.length,
      el.rows[2].cells[6].textContent.trim(), getComputedStyle(el.rows[1].cells[1]).borderLeftWidth, document.body.scrollWidth <= innerWidth])
    assert.deepEqual(dimensions, [3, 7, '10.50', '1px', true])
    await shots('table')
    await page.reload()
    await page.waitForSelector('.xy-full_border')
    assert.equal(await page.$('.coach-check .el-button--primary'), null)
    await page.click('.coach-check a[href*="wrong-question"]')
    await page.waitForSelector('.check-question .katex')
    await shots('original')
    await submit()
    await page.waitForSelector('.coach-prose.rich-copy .xy-compare .xy-contrast .katex')
    const cards = await page.$$eval('.xy-contrast', nodes => nodes.map(node => node.getBoundingClientRect().left))
    assert.ok(cards.length === 2 && cards[0] < cards[1])
    await shots('comparison')
    await page.reload()
    await page.waitForSelector('.xy-compare')
    await shots('reloaded')
    assert.deepEqual(actions, ['open', 'asklearning', 'askwrong'])
    await page.click('.coach-check header .el-button')
    await page.waitForFunction(() => document.body.innerText.includes('验收已撤回'))
    await page.reload()
    await page.waitForFunction(() => document.body.innerText.includes('验收已撤回'))
    assert.equal(await page.$('.coach-prose, #check-ticket, .check-question'), null)
    await shots('revoked')
    assert.deepEqual(actions, ['open', 'asklearning', 'askwrong', 'revoke'])
    assert.deepEqual(errors, [])
  } finally {
    if (video) await video.stop()
    await page.close()
  }
}))

for (const coach of ['learning','wrong']) {
  test(coach + ' · 桌面对比卡只在整条公式单独选中时复制一次原式', { skip }, () => run(async browser => {
    const source = 'x^2-14x+49=(x^2-14x+49)+49-49'
    const cards = block('pair', { type: 'cards', kind: 'contrast', layout: 'compare' },
      '### 直接识别\n\n使用完全平方公式。\n\n---\n\n### 配方法\n\n先补项，再减去同一项。\n\n$$' + source + '$$')
    const { page, close } = await openCoach(browser, coach, cards)
    const display = '.assistant .xy-compare .xy-card:nth-child(2) .katex-display'
    await page.waitForSelector(display)
    const result = await page.$eval(display, el => {
      const visual = el.querySelector('.katex-html')
      const selection = getSelection()
      const copy = (node, partial = false) => {
        const range = new Range()
        range.selectNodeContents(node)
        if (partial) range.setEndAfter(visual.querySelector('.mord'))
        selection.removeAllRanges()
        selection.addRange(range)
        const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: new DataTransfer() })
        node.dispatchEvent(event)
        selection.removeAllRanges()
        return event.defaultPrevented ? event.clipboardData.getData('text/plain') : null
      }
      el.scrollLeft = el.scrollWidth
      const end = el.scrollWidth - el.clientWidth - el.scrollLeft
      return [el.scrollLeft > 0 && end < 1, copy(visual), copy(el), copy(visual, true), copy(el.closest('.xy-card'))]
    })
    assert.deepEqual(result, [true, source, source, null, null])
    await close()
  }))

  test(coach + ' · table scope, emphasis, alignment, formulas, lists and keyboard reachability', {skip,timeout:90000}, () => run(async browser => {
    const {page,close} = await openCoach(browser,coach,tables)
    for (const [width,height] of viewports) {
      await page.setViewport({width,height})
      const result = await page.$eval('.assistant .coach-prose', root => {
        const [plain, wide, words, group, outer, rows, math] = root.querySelectorAll('table')
        const style = e => getComputedStyle(e)
        const data = (t,i,j) => style(t.rows[i].cells[j])
        const weight = (i,j) => data(wide,i,j).fontWeight
        const box = e => e.getBoundingClientRect()
        wide.focus()
        const cols = [...wide.rows[1].cells].map(c => {
          wide.scrollLeft += box(c).left - box(wide).left - 1
          const range = document.createRange()
          range.selectNodeContents(c)
          return box(c).left >= box(wide).left-1 && box(c).right <= box(wide).right+1 && range.getClientRects().length === 1
        })
        wide.scrollLeft = 0
        const ordered = root.querySelector('ol'), items = root.lastElementChild
        return {
          plain:root.firstElementChild.textContent, basic:data(plain,1,1).borderLeftWidth, count:root.querySelectorAll('.xy-table').length,
          weight:[weight(0,0),weight(1,1),weight(1,2),weight(1,6),weight(2,1)],
          borders:[data(wide,1,1).borderLeftWidth,data(wide,1,1).borderBottomWidth,style(outer).borderLeftWidth,data(outer,1,1).borderBottomWidth,style(rows).borderLeftWidth,data(rows,1,1).borderBottomWidth],
          grouped:data(group,3,0).borderTopWidth, striped:style(words.rows[1]).backgroundColor!==style(words.rows[2]).backgroundColor,
          align:[0,1,2].map(j=>data(wide,1,j).textAlign), math:math.querySelectorAll('.katex').length,
          values:[...wide.rows[1].cells].map(c=>c.textContent.trim()), cols, focused:wide===document.activeElement,
          lists:[style(ordered).listStyleType,style(ordered).borderLeftWidth,style(ordered.lastElementChild).borderTopWidth,ordered.querySelectorAll('ul li').length,style(items.firstElementChild).borderTopWidth,style(items).listStyleType],
          overflow:document.documentElement.scrollWidth > innerWidth, padding:data(wide,1,1).padding, size:style(wide).fontSize,
        }
      })
      assert.deepEqual(result, {
        plain:'正方形的四条边一样长。', basic:'0px', count:6, weight:['700','400','700','700','700'],
        borders:['1px','1px','1px','0px','0px','1px'], grouped:'2px', striped:true,
        align:['left','right','center'], math:2, values:['甲组','12.30','12.45','12.60','12.30','12.60','12.45'], cols:Array(7).fill(true), focused:true,
        lists:['decimal','1px','1px',2,'1px','disc'], overflow:false, padding:width<=768?'8px 10px':'10px 14px', size:width<=768?'14px':'15px',
      }, coach + ' ' + width + ' ' + JSON.stringify(result))
    }
    await close()
  }))

  test(coach + ' · reject ambiguous targets and unsafe metadata without losing content', {skip,timeout:60000}, () => run(async browser => {
    const {page,close} = await openCoach(browser, coach, invalid)
    const check = () => page.$eval('.assistant .coach-prose', root => [
      root.querySelectorAll('table').length, !!root.querySelector('script,[onclick],.xy-table'), root.innerText.includes('[xy'),
      root.innerText.includes('正文保留。'),root.innerText.includes('半截输出保留。'),
    ])
    assert.deepEqual(await check(),[10,false,false,true,true])
    await page.reload()
    await page.waitForSelector('.assistant .coach-prose')
    assert.deepEqual(await check(),[10,false,false,true,true])
    await close()
  }))

  test(coach + ' · independent rollout and readable history', {skip,timeout:80000}, () => run(async browser => {
    for (const flags of ['', 'learning', 'wrong', 'learning wrong']) {
      const {page,close} = await openCoach(browser, coach, table('a','striped',basic), flags)
      assert.deepEqual(await page.$eval('.assistant .coach-prose', root => [
        !!root.querySelector('.xy-striped'), root.querySelectorAll('.katex').length, root.innerText.includes('正方形'),root.innerText.includes('[xy'),
      ]),[flags.includes(coach),2,true,false])
      await close()
    }
  }))
}

for (const coach of ['learning', 'wrong']) {
  test(coach + ' · account-scoped ordinary entry without build flags renders and declares only an authorized grant', {skip,timeout:50000}, () => run(async browser => {
    for (const allowed of [true, false]) {
      const saved = { access: () => allowed ? activeGrant(coach) : {} }
      const {page, close} = await openCoach(browser, coach, table('scoped','striped',basic), allowed ? null : 'learning wrong', '合成原文', saved)
      if (allowed) await page.waitForFunction(() => document.querySelector('.assistant .xy-striped'), {timeout:3000})
      assert.deepEqual(await page.$eval('.assistant .coach-prose', e => [!!e.querySelector('.xy-striped'), e.querySelectorAll('.katex').length, e.innerText.includes('[xy')]), [allowed,2,false])
      await sendOrdinary(page, coach)
      assert.equal(await page.evaluate(() => window.opens[0].version ?? null), allowed ? '03c-components-v1' : null)
      await page.evaluate(() => window.feed('读完了。', true))
      await page.waitForFunction(() => document.body.innerText.includes('读完了。'))
      await close()
    }
  }))
}

for (const coach of ['learning','wrong']) {
  test(coach + ' · all students use a renewable grant, recheck before sending and fall back after withdrawal', {skip,timeout:45000}, () => run(async browser => {
    let allowed = true, reads = 0
    const saved = { access: () => {
      reads++
      return allowed ? { ...activeGrant('learning wrong', 120000), refreshAfterMs:60000 } : { learning:false, wrong:false }
    } }
    const {page,close} = await openCoach(browser, coach, table('scoped','striped',basic), null, '合成原文', saved)
    await page.waitForSelector('.assistant .xy-striped', { timeout: 5000 })
    const first = reads
    await new Promise(resolve => setTimeout(resolve, 5500))
    assert.equal(reads, first, 'all-student pages must not keep the 5-second pilot poll')
    await sendOrdinary(page, coach)
    assert.equal(await page.evaluate(() => window.opens[0].version), '03c-components-v1')
    assert.ok(reads > first)
    await page.evaluate(() => window.feed('已核对。', true))
    await page.waitForFunction(() => document.body.innerText.includes('已核对。'))
    await page.reload()
    await page.waitForSelector('.assistant .xy-striped')
    const before = reads
    allowed = false
    await sendOrdinary(page, coach)
    assert.equal(await page.evaluate(() => window.opens[0].version ?? null), null)
    assert.ok(reads > before)
    assert.equal(await page.$('.xy-striped'), null)
    await page.evaluate(() => window.feed('基础回答。', true))
    await page.waitForFunction(() => document.body.innerText.includes('基础回答。'))
    await page.reload()
    await page.waitForSelector('.assistant .coach-prose table')
    assert.deepEqual(await page.$eval('.assistant .coach-prose', e =>
      [!!e.querySelector('.xy-striped'), e.querySelectorAll('.katex').length, e.innerText.includes('[xy')]), [false,2,false])
    await close()
  }))

  test(coach + ' · account-scoped access expires using server time, revokes before send and tolerates unavailable status', {skip,timeout:70000}, () => run(async browser => {
    for (const mode of ['expires','revoked','unavailable','unregistered','other-coach']) {
      let revoked = false, reads = 0
      const saved = { access: () => {
        ++reads
        if (mode === 'unavailable') return null
        if (mode === 'unregistered') return { ...activeGrant(coach), version: 'unknown' }
        if (mode === 'other-coach') return activeGrant(coach === 'learning' ? 'wrong' : 'learning')
        if (mode === 'expires') return { ...activeGrant(coach), serverTime: 1_500_000_000_000, expiresAt: 1_500_000_001_100 }
        return revoked ? {learning:false,wrong:false} : activeGrant(coach)
      } }
      const {page,close} = await openCoach(browser, coach, table('scoped','striped',basic), null,'合成原文',saved)
      if (mode === 'revoked' || mode === 'expires') await page.waitForSelector('.assistant .xy-striped')
      if (mode === 'revoked') revoked = true
      if (mode === 'expires') await page.waitForFunction(() => !document.querySelector('.xy-striped'))
      if (mode !== 'revoked') assert.equal(await page.$('.xy-striped'), null)
      await sendOrdinary(page, coach)
      assert.equal(await page.evaluate(() => window.opens[0].version ?? null), null, mode)
      assert.ok(reads >= (mode === 'revoked' ? 2 : 1), mode)
      assert.equal(await page.$('.xy-striped'), null)
      await page.evaluate(() => window.feed('普通内容保留。', true))
      await page.waitForFunction(() => document.body.innerText.includes('普通内容保留。'))
      await close()
    }
  }))

  test(coach + ' · account-scoped access discards a delayed response across an actual cross-tab identity change', {skip,timeout:45000}, () => run(async browser => {
    let release
    const held = new Promise(resolve => { release = resolve })
    const tokens = []
    const saved = { access: authorization => {
      tokens.push(authorization)
      return authorization === 'Bearer presentation-fixture' ? held : {learning:false,wrong:false}
    } }
    const {page,close} = await openCoach(browser, coach, table('scoped','striped',basic), null,'合成原文',saved)
    const other = await page.browserContext().newPage()
    await other.setRequestInterception(true)
    other.on('request', request => void request.respond({status:200, contentType:'text/html',body:'<p>第二个标签页</p>'}))
    await other.goto(process.env.TEST_BASE_URL + '/session-fixture')
    const navigated = page.waitForNavigation()
    await other.evaluate(() => localStorage.setItem('xy-token','second-student'))
    await navigated
    await page.bringToFront()
    await page.waitForSelector('.assistant .coach-prose')
    release(activeGrant(coach))
    await page.waitForFunction(() => localStorage.getItem('xy-token') === 'second-student')
    assert.ok(tokens.includes('Bearer presentation-fixture') && tokens.includes('Bearer second-student'))
    assert.equal(await page.$('.xy-striped'), null)
    await sendOrdinary(page, coach)
    assert.equal(await page.evaluate(() => window.opens[0].version ?? null), null)
    await page.evaluate(() => window.feed('第二个账号。', true))
    await close()
  }))
}

function activeGrant(scope, ttl = 60000) {
  const serverTime = Date.now()
  return { version:'03c-components-v1', learning:scope.includes('learning'), wrong:scope.includes('wrong'), serverTime, expiresAt:serverTime + ttl }
}

async function sendOrdinary(page, coach) {
  const wrong = coach === 'wrong'
  await page.type(wrong ? 'textarea[aria-label="给教练的消息"]' : '.chat-input', '说明一下')
  if (wrong) await page.evaluate(() => [...document.querySelectorAll('button')].find(e => e.innerText.trim() === '问教练').click())
  else await page.click('.send-btn')
  await page.waitForFunction(() => window.opens.length === 1)
}

const records = '| 项目 | 数值 | 总量 | 单位 | 说明 | 状态 |\n| --- | --- | --- | --- | --- | --- |\n| 练习 | 8 | 10 | 道 | 基础题 | 达标 |\n| 订正 | 2 | 4 | 道 | 复查步骤 | 注意 |\n| 阅读 | 20 | — | 分钟 | — | 正常 |'
const supplied = '本周自测\n' + records
const metrics = (id, rows, source='example') => block(id,{type:'metrics',source},'#### '+(source==='example'?'示例数据':'用户提供')+' · 本周自测\n\n'+rows)
const cards = [
  '## 面积和周长',
  block('key',{type:'cards',kind:'knowledge'},'### 两个不同的问题\n\n**面积**描述覆盖的大小，**周长**描述边界的总长度。'),
  block('compare',{type:'cards',kind:'contrast',layout:'compare'},'### 面积\n\n铺满桌面，需要多少张纸？\n\n- 用平方厘米表示。\n- 长方形面积为 $ab$。\n\n---\n\n### 周长\n\n围住桌面，需要多长的线？\n\n- 用厘米表示。\n- 周长为 $2(a+b)$。'),
  block('steps',{type:'cards',kind:'example',layout:'grid'},'**① 读题**\n\n先看条件。\n\n---\n\n**② 列式**\n\n确认单位。\n\n---\n\n**③ 检查**\n\n回看问题。'),
  block('rule',{type:'cards',kind:'formula'},'### 常见公式\n\n'+basic+'\n\n$$S=a_1b_1+a_2b_2+a_3b_3+a_4b_4+a_5b_5+a_6b_6$$'),
  block('mistake',{type:'cards',kind:'mistake'},'**容易混淆**\n\n先换算单位，再比较。'+'LengthWithoutAnySpaces'.repeat(8)),
  block('result',{type:'cards',kind:'result'},'**本次小结**\n\n先判断是量边界还是量覆盖范围。'),
  metrics('real',records,'input'),
  metrics('cases',records.replace('8 | 10','0 | 0').replace('2 | 4 | 道','87.5 | — | %').replace('注意','有误').replace('20 | —','— | —')),
  metrics('forged',records.replace('8 | 10','9 | 10'),'input'),
  metrics('over',records.replace('8 | 10','11 | 10')),
  metrics('invalid',records.replace('8 | 10 | 道','110 | — | %')),
  metrics('wrong',records.replace('达标','已保存')),
].join('\n\n')

for (const coach of ['learning','wrong']) {
  test(coach + ' · adaptive cards, provenance, percentages, missing data and read-only states', {skip,timeout:70000}, () => run(async browser => {
    const {page,close} = await openCoach(browser,coach,cards,'learning wrong',supplied)
    for (const [width,height] of viewports) {
      await page.setViewport({width,height})
      const result = await page.$eval('.assistant .coach-prose', root => {
        const columns = s => getComputedStyle(root.querySelector(s)).gridTemplateColumns.split(' ').length
        const card = root.querySelector('.xy-card'), data = [...root.querySelectorAll('.xy-data')]
        const group = [...root.querySelectorAll('.xy-cards,.xy-data,.xy-card,.xy-metric')]
        return {
          cards:[...root.querySelectorAll('.xy-cards')].map(c=>c.childElementCount), math:root.querySelectorAll('.xy-card .katex').length,
          comparison:columns('.xy-compare'), metrics:columns('.xy-metrics'),
          size:getComputedStyle(root.querySelector('.xy-amount')).fontSize, padding:getComputedStyle(card).padding,
          borders:[getComputedStyle(card).borderWidth,getComputedStyle(card).borderRadius],
          consistent:[...root.querySelectorAll('progress')].every(p=>getComputedStyle(p).color===getComputedStyle(p.closest('.xy-metric').querySelector('.xy-status')).color),
          colors:new Set([...root.querySelectorAll('progress')].map(p=>getComputedStyle(p).color)).size,
          bars:[...root.querySelectorAll('progress')].map(p=>[p.value,p.max,p.getAttribute('aria-label')]),
          sources:data.map(d=>d.firstElementChild.textContent), status:[...root.querySelectorAll('.xy-status')].map(s=>s.textContent),
          empty:root.querySelector('.xy-data + .xy-data .xy-metric')?.innerText.includes('暂无数据'),
          ratio:root.querySelector('.xy-ratio')?.textContent, overflow:document.documentElement.scrollWidth>innerWidth || group.some(e=>e.scrollWidth>e.clientWidth+1),
          interactive:group.some(e=>e.querySelector('button,input,form,details')), tables:root.querySelectorAll('table').length,
        }
      })
      assert.deepEqual(result, {cards:[1,2,3,1,1,1], math:5, comparison:width<=390?1:2, metrics:width<=390?1:result.metrics,
        size:width<=768?'28px':'32px', padding:width<=768?'12px':'16px', borders:['1px','12px'],
        consistent:true, colors:3, bars:[[8,10,'练习'],[2,4,'订正'],[87.5,100,'订正']], sources:['用户提供 · 本周自测','示例数据 · 本周自测'],
        status:['达标','注意','正常','待确认','有误','待确认'],empty:true,ratio:'80%',overflow:false,interactive:false,tables:5,
      }, coach + ' ' + width + ' ' + JSON.stringify(result))
      if (width>=1280) assert.ok(result.metrics>=2)
    }
    await close()
  }))
}


// Browser transport only. The two real clients retain their own stop, retry and replay logic.
function installStream(wrong) {
  const native = window.fetch.bind(window)
  window.opens = []
  window.fetch = async (url, init) => {
    if (!String(url).endsWith('/stream')) return native(url, init)
    const body = JSON.parse(init.body)
    const key = wrong ? body.requestId : init.headers['Idempotency-Key']
    window.opens.push({key,version:init.headers['X-Coach-Components']})
    const user = {id:'u',role:'user',content:'列出测量数据。',status:'complete',stage:'explain',requestId:key}
    const reply = {id:'a',replyTo:'u',role:'assistant',content:'',status:'streaming',stage:'explain'}
    const conversation = {sessionId:'synthetic',revision:window.opens.length*2,stage:'explain',drafts:{},collection:{status:'idle',through:0},messages:[user,reply]}
    const stream = new ReadableStream({start(c) {
      const frame = (event,value) => c.enqueue(new TextEncoder().encode((event?'event: '+event+'\n':'')+'data: '+JSON.stringify(value)+'\n\n'))
      if (wrong) frame('accepted',{conversation})
      window.interrupt = () => c.close()
      window.feed = (text,end) => {
        reply.content += text
        frame(wrong?'delta':'', wrong?{content:text}:{t:text})
        if (end) {
          reply.status='complete'
          conversation.revision++
          frame('done',wrong?{wrongQuestionId:1,question:{title:'测试原题',userAnswer:'待补充',options:[]},conversation,messages:[]}:{id:8,sources:[]})
          c.close()
        }
      }
    }})
    return new Response(stream,{status:200,headers:{'Content-Type':'text/event-stream'}})
  }
}

for (const coach of ['learning','wrong']) {
  test(coach + ' · live deltas, interruption, re-entry and exactly one final presentation', {skip,timeout:70000}, () => run(async browser => {
    const wrong = coach === 'wrong'
    const saved = {content:'前一次回答。'}
    const {page,close} = await openCoach(browser,coach,'','learning wrong','上一个问题',saved)
    const field = wrong ? 'textarea[aria-label="给教练的消息"]' : '.chat-input'
    await page.waitForSelector(field)
    await page.type(field,'列出测量数据。')
    if (wrong) await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='问教练').click())
    else await page.click('.send-btn')
    await page.waitForFunction(()=>window.opens.length===1)
    const lead = '先看甲组。'
    const chart = table('length','full_border',wide)
    const final = lead + '\n\n' + chart + '\n\n' + block('note',{type:'cards',kind:'knowledge'},'比较平均值。')
    const prefix = final.slice(0,final.indexOf('[xy1-length-end]'))
    const first = prefix.slice(0,prefix.indexOf('"full_border"'))
    const state = () => page.evaluate(() => {
      const root = [...document.querySelectorAll('.assistant .coach-prose')].at(-1)
      return [root.innerText.includes('先看甲组。'),root.innerText.includes('[xy'),root.innerText.includes('"type"'),root.querySelectorAll('.xy-table').length,root.querySelectorAll('.xy-card').length]
    })
    await page.evaluate(t=>window.feed(t,false),first)
    await page.waitForFunction(()=>document.body.innerText.includes('先看甲组。'))
    assert.deepEqual(await state(),[true,false,false,0,0])
    await page.evaluate(t=>window.feed(t,false),prefix.slice(first.length))
    await page.waitForFunction(()=>document.body.innerText.includes('12.45'))
    assert.deepEqual(await state(),[true,false,false,0,0])
    if (wrong) {
      saved.key=await page.evaluate(()=>window.opens[0].key)
      saved.content=prefix
      await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='停止').click())
      await page.waitForSelector('.incomplete button:not(:disabled)')
      assert.deepEqual(await state(),[true,false,false,0,0])
      await page.click('.incomplete button')
    } else {
      await page.evaluate(()=>window.interrupt())
    }
    await page.waitForFunction(()=>window.opens.length===2)
    const opens = await page.evaluate(()=>window.opens)
    assert.ok(opens[0].key)
    assert.deepEqual(opens.map(o=>o.version),['03c-components-v1','03c-components-v1'])
    assert.equal(opens[0].key,opens[1].key)
    await page.evaluate(t=>window.feed(t,false),final.slice(0,final.indexOf('[xy1-note-end]')))
    await page.waitForSelector('.xy-table')
    assert.deepEqual(await state(),[true,false,false,1,0])
    saved.content=final
    await page.evaluate(()=>window.feed('[xy1-note-end]: #xy',true))
    await page.waitForSelector('.xy-card')
    assert.deepEqual(await state(),[true,false,false,1,1])
    if (!wrong) {
      await page.click('.model-selector')
      await page.waitForSelector('#teacher-model-list button:nth-child(2)',{visible:true})
      await page.click('#teacher-model-list button:nth-child(2)')
      await page.waitForFunction(()=>document.querySelector('.model-name')?.textContent.includes('备用示例'))
      assert.equal(saved.model,2)
      assert.deepEqual(await state(),[true,false,false,1,1])
    }
    await page.reload()
    await page.waitForSelector('.xy-card')
    if (!wrong) assert.ok(await page.$eval('.model-name', e=>e.textContent.includes('备用示例')))
    assert.deepEqual(await state(),[true,false,false,1,1])
    await close()
  }))
}

test('legacy Markdown renders one readable copy without the protocol decoder', {skip,timeout:45000}, () => run(async browser => {
  const old = table('area','striped',basic,{cols:[1],cells:[[0,0]]}) + '\n\n' + block('word',{type:'cards',kind:'knowledge'},'一句话说明。')
  // The assistant opt-in never runs in this user slot. It still calls the original Markdown renderer.
  const {page,close} = await openCoach(browser, 'learning', '旧回答。', '', old)
  const result = await page.$eval('.message-row.user .msg-text', e=>[e.innerText.includes('[xy'),e.innerText.includes('一句话说明。'),e.querySelectorAll('table').length,e.querySelectorAll('.katex').length,e.querySelectorAll('.xy-card,.xy-table').length])
  assert.deepEqual(result,[false,true,1,2,0])
  await close()
}))

test('metadata inside code stays literal and card boundaries cannot inject controls', {skip,timeout:45000}, () => run(async browser => {
  const example = table('demo','striped',basic)
  const content = [
    '\x60\x60\x60markdown\n'+example+'\n\x60\x60\x60',
    block('control',{type:'cards',kind:'knowledge',layout:'compare'},'A\n\n---\n\nB\n\n---\n\nC'),
    block('action',{type:'cards',kind:'knowledge',action:'save'},'<button onclick="bad()">示例</button>'),
    metrics('forged',records,'input'),
    table('outer','full_border',basic,{border:'1px'}),
    table('wrong','striped',basic,{cols:[-1]}),
  ].join('\n\n')
  const {page,close} = await openCoach(browser,'wrong',content)
  assert.deepEqual(await page.$eval('.assistant .coach-prose', e=>[
    e.querySelector('pre').textContent.includes('[xy1-demo]'),
    !!e.querySelector('.xy-table,.xy-card,.xy-metric,button,form,[onclick]'),
    e.innerText.includes('示例'),e.querySelectorAll('table').length,
  ]),[true,false,true,3])
  await close()
}))

const series = (id,kind,values,unit='次') => block(id,{type:'chart',kind,source:'example'},'#### 示例数据 · '+({bar:'练习题型比较',line:'每月阅读趋势',pie:'练习构成'})[kind]+'\n\n| '+(kind==='line'?'时间':'类别')+' | 数值 | 单位 |\n| --- | --- | --- |\n'+values.map(([label,n])=>'| '+label+' | '+n+' | '+unit+' |').join('\n'))
const tree = '- 平面图形\n  - 三角形\n    - 等腰三角形\n    - 直角三角形\n  - 四边形\n    - 长方形\n      - 正方形\n    - 梯形'
const charts = [
  '## 怎样读懂一组数据',
  series('types','bar',[['计算题',12],['几何题',8],['应用题',4]],'道'),
  series('trend','line',[['2026-01',10],['2026-02',25],['2026-04',20],['2026-05',40]],'篇'),
  series('share','pie',[['基础题',50],['提升题',30],['拓展题',20]],'%'),
  '### 按图形的特征分类', block('shapes',{type:'tree'},tree),
  series('long','bar',[['练习项目'.repeat(12),1234.56],['WorkingWithLongContinuousLabelsWithoutSpaces'.repeat(1),123456]],'分钟'),
].join('\n\n')

for(const coach of ['learning','wrong']){
  test(coach+' · chart geometry, labels, data alternatives and tree hierarchy across seven widths',{skip,timeout:90000},()=>run(async browser=>{
    const {page,close}=await openCoach(browser,coach,charts)
    await page.waitForSelector('.xy-tree')
    for(const [width,height] of viewports){
      await page.setViewport({width,height})
      const plots=await page.$eval('.assistant .coach-prose',root=>{
        const first=sel=>root.querySelector(sel), all=sel=>[...root.querySelectorAll(sel)]
        const point=first('.xy-line polyline').points
        return {
          bar:all('.xy-bar:first-of-type rect').map(e=>Math.round(e.width.baseVal.value*100)/100),
          line:Array.from(point,p=>[p.x,p.y]), pie:all('.xy-pie circle').map(e=>[+e.getAttribute('stroke-dasharray').split(' ')[0],+e.getAttribute('stroke-dashoffset')]),
          labels:all('.xy-pie .xy-entry').map(e=>e.textContent), legend:all('.xy-line .xy-amount-label').map(e=>e.textContent),
          title:all('.xy-plot figcaption').map(e=>e.textContent), colors:new Set(all('.xy-pie circle').map(e=>getComputedStyle(e).stroke)).size,
          hierarchy:all('.xy-tree li').length, indent:first('.xy-tree li li li').getBoundingClientRect().left>first('.xy-tree li li').getBoundingClientRect().left,
          alt:all('.xy-plot svg').every(e=>e.getAttribute('aria-hidden')==='true'&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0),
          overflow:document.documentElement.scrollWidth>innerWidth || all('.xy-plot,.xy-label,.xy-amount-label,.xy-tree').some(e=>e.scrollWidth>e.clientWidth+1),
          full:first('.xy-plot:last-of-type .xy-label').textContent,
        }
      })
      assert.deepEqual(plots,{bar:[100,66.67,33.33],line:[[6,126],[123,66],[357,86],[474,6]],pie:[[50,0],[30,-50],[20,-80]],
        labels:['基础题50%','提升题30%','拓展题20%'],legend:['10篇','25篇','20篇','40篇'],
        title:['示例数据 · 练习题型比较单位 · 道','示例数据 · 每月阅读趋势单位 · 篇','示例数据 · 练习构成单位 · %','示例数据 · 练习题型比较单位 · 分钟'],
        colors:3,hierarchy:8,indent:true,alt:true,overflow:false,full:'练习项目'.repeat(12)}, coach+' '+width+' '+JSON.stringify(plots))
    }
    await close()
  }))
}
test('unverified values, invalid slices, time order and invalid trees retain readable data', {skip,timeout:40000},()=>run(async browser=>{
  const content=[
    series('a','pie',[['甲',-1],['乙',2]]),
    series('b','pie',[['甲',0],['乙',0]]),
    series('c','pie',[['甲',20],['乙',30]],'%'),
    series('d','line',[['2026-03',3],['2026-02',8]]),
    series('e','line',[['2026-02-30',3],['2026-03-01',8]]),
    series('f','bar',[['甲',8],['乙',5]]).replace('5 | 次','5 | 小时'),
    block('two',{type:'tree'},tree+'\n- 无关节点'),
    block('deep',{type:'tree'},'- 一\n  - 二\n    - 三\n      - 四\n        - 五'),
    series('g','bar',[['甲',1],['乙',2]]).replace('example','input').replace('示例数据','用户提供'),
  ].join('\n\n')
  const {page,close}=await openCoach(browser,'wrong',content)
  assert.deepEqual(await page.$eval('.assistant .coach-prose',e=>[e.querySelectorAll('table').length,e.innerText.includes('2026-02-30'),
    e.innerText.includes('无关节点'),e.innerText.includes('数据来源待确认'),!!e.querySelector('.xy-tree,svg')]),[7,true,true,true,false])
  await close()
}))

for (const coach of ['learning','wrong']) {
  test(coach + ' · text remains in order around an existing Agent tool after reload', {skip,timeout:45000}, () => run(async browser => {
    const first = table('area','striped',basic) + '\n\n'
    const last = block('topic',{type:'cards',kind:'knowledge'},'**检查**面积单位。')
    const agentUi = {version:1,presentations:[{
      id:'steps',version:1,status:'active',afterTextOffset:first.length,layout:'stack',submissions:[],
      blocks:[{id:'flow',type:'steps',title:'两个动作',items:[{title:'观察',description:'找到已知条件。'},{title:'验证',description:'代回检查。'}]}],
    }]}
    const {page,close} = await openCoach(browser, coach, first + last, 'learning wrong','请按次序说明。',{agentUi})
    for (const refresh of [false,true]) {
      if (refresh) await page.reload()
      await page.waitForSelector('.assistant .coach-agent-content .xy-card')
      const result = await page.$eval('.assistant .coach-agent-content', root => ({
        order:[...root.children].map(e => e.querySelector('.xy-striped') ? 'table' : e.querySelector('.xy-card') ? 'card' : e.innerText.includes('找到已知条件。') ? 'steps' : 'other'),
        math:root.querySelectorAll('.katex').length, markers:root.innerText.includes('[xy'),
      }))
      assert.deepEqual(result,{order:['table','steps','card'],math:2,markers:false})
    }
    await close()
  }))
  for (const flags of [null, '']) test(coach + (flags === null ? ' · unconfigured' : ' · disabled') + ' clients omit capabilities and preserve ordinary text even with similar links', {skip,timeout:45000}, () => run(async browser => {
    const {page,close} = await openCoach(browser, coach, '[xy1-note](https://example.org)\n\n' + table('word','striped',basic),flags,'原文',{})
    assert.equal(await page.evaluate(() => document.head.querySelector('meta[name="xy-coach-components"]')?.content ?? null), flags === null ? null : 'off')
    assert.deepEqual(await page.$eval('.assistant .coach-prose', e=>[e.querySelector('a')?.textContent,e.querySelectorAll('table').length,!!e.querySelector('.xy-striped')]), ['xy1-note',1,false])
    const wrong = coach==='wrong'
    await page.type(wrong?'textarea[aria-label="给教练的消息"]':'.chat-input','说明一下')
    if (wrong) await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='问教练').click())
    else await page.click('.send-btn')
    await page.waitForFunction(()=>window.opens.length===1)
    assert.equal(await page.evaluate(()=>window.opens[0].version || null),null)
    await page.evaluate(()=>window.feed('可以。',true))
    await page.waitForFunction(()=>document.body.innerText.includes('可以。'))
    await close()
  }))
}

test('wrong-question practice and guide keep their respective component restrictions with stored Markdown', {skip,timeout:45000}, () => run(async browser => {
  for (const stage of ['guide','practice']) {
    const text = table('base','striped',basic) + '\n\n' + metrics('data',records)
    const {page,close} = await openCoach(browser, 'wrong', text, 'wrong','我只想看这一步。',{stage})
    const result = await page.evaluate(()=>[document.querySelectorAll('.assistant .xy-striped').length,
      document.querySelectorAll('.assistant .xy-metric').length,document.body.innerText.includes('基础题'),
      document.body.innerText.includes('[xy'),document.querySelectorAll('.assistant .xy-card button').length])
    assert.deepEqual(result,[stage==='guide'?1:0,0,true,false,0])
    await close()
  }
}))


test('data must cover the complete source table, and a rounded figure cannot imply completion', {skip,timeout:45000}, () => run(async browser => {
  const input = '小组构成\n| 类别 | 数值 | 单位 |\n| --- | --- | --- |\n| 一组 | 10 | 人 |\n| 二组 | 8 | 人 |\n| 三组 | 2 | 人 |'
  const pie = {type:'chart',kind:'pie',source:'input'}
  const chart = '#### 用户提供 · ' + input.replace('小组构成\n','小组构成\n\n')
  const text = [block('cut',pie,chart.slice(0,chart.lastIndexOf('\n'))), block('whole',pie,chart),
    metrics('round', records.replace('8 | 10','2 | 3').replace('2 | 4','9999 | 10000').replace('20 | —','1 | 10000'))].join('\n\n')
  const {page,close}=await openCoach(browser,'learning',text,'learning',input)
  assert.deepEqual(await page.$eval('.assistant .coach-prose', e=>[
    e.querySelectorAll('.xy-pie').length,e.querySelectorAll('.xy-pie circle').length,
    e.innerText.includes('数据来源待确认'),[...e.querySelectorAll('.xy-ratio')].map(el=>el.textContent),
  ]), [1,3,true,['66.7%','>99.9%','<0.1%']])
  await close()
}))

for (const coach of ['learning','wrong']) {
  test(coach + ' · preserve mismatched table rows, escaped pipes and absolute-value formulas', {skip,timeout:45000}, () => run(async browser => {
    const ragged = '| 类别 | 数值 | 单位 |\n| --- | --- | --- |\n| 甲 | 8 | 次 | 估算，未经确认 |\n| 乙 | 2 | 次 | 仅供参考 |'
    const complete = '运算 | 示例\n--- | ---\n绝对值 | $|x|$\n转义 | 甲\\|乙'
    const text = [table('ragged','striped',ragged),block('plot',{type:'chart',kind:'pie',source:'example'},'#### 示例数据 · 次数\n\n'+ragged),
      table('valid','horizontal',complete)].join('\n\n')
    for (const enabled of ['', coach]) {
      const {page,close}=await openCoach(browser,coach,text,enabled)
      assert.deepEqual(await page.$eval('.assistant .coach-prose', e=>[
        e.querySelectorAll('.xy-plot,.xy-striped').length, (e.textContent.match(/估算，未经确认/g)||[]).length,
        (e.textContent.match(/仅供参考/g)||[]).length, e.querySelectorAll('table .katex').length,
        e.textContent.includes('甲|乙'),e.querySelectorAll('.xy-horizontal').length,
      ]),[0,2,2,1,true,Number(!!enabled)])
      await close()
    }
  }))
  test(coach + ' · unverified source stays pending on incomplete, invalid and disabled historical data', {skip,timeout:45000}, () => run(async browser => {
    const content = [metrics('first', records, 'input'),
      metrics('styled', records, 'input').replace('用户提供', '**用户**提供'),
      metrics('space', records, 'input').replace('用户提供 · ', '用户提供·'),
      metrics('extra', records, 'input').replace('"type":"metrics"', '"type":"metrics","unregistered":true'),
      metrics('broken', records, 'input').split('[xy1-broken-end]')[0]].join('\n\n')
    for (const flags of ['',coach]) {
      const {page,close}=await openCoach(browser,coach,content,flags,'我没有提供数据。',{stage:coach==='wrong'?'guide':'explain'})
      for (const reload of [false,true]) {
        if (reload) { await page.reload(); await page.waitForSelector('.assistant .coach-prose') }
        assert.deepEqual(await page.evaluate(()=>[
          document.querySelectorAll('.assistant .xy-metric').length,
          (document.body.innerText.match(/数据来源待确认 · 本周自测/g)||[]).length,
          /用户提供\s*·/.test(document.body.innerText),(document.body.innerText.match(/基础题/g)||[]).length,
        ]),[0,5,false,5])
      }
      await close()
    }
  }))
}

for (const coach of ['learning','wrong']) {
  test(coach + ' · marked paper and long vocabulary list retain every row and the final item', {skip, timeout:60000}, () => run(async browser => {
    const paper = '| 题号 | 得分 | 满分 | 说明 |\n| --- | --- | --- | --- |\n| 1 | 3 | 3 | 正确 |\n| 2 | 1 | 3 | 单位不符 |\n| 3 | — | 4 | 待确认 |'
    const words = 'apple banana berry cherry grape orange plum pear lemon peach desk chair table pencil book notebook school classroom student teacher day night week month year hour minute second time clock sun sky rain snow cloud wind river mountain lake tree hand ear eye head foot leg arm hair mouth nose house window door room wall floor garden bridge street road'.split(' ')
    const list = '| 序号 | 单词 | 词性 |\n| --- | --- | --- |\n' + words.map((w,i)=>'| '+(i+1)+' | '+w+' | n. |').join('\n')
    const text = ['### 示例数据 · 试卷批改',table('paper','full_border',paper,{cells:[[1,1]]}),'### 词汇整理', table('words','striped',list)].join('\n\n')
    const {page,close}=await openCoach(browser,coach,text)
    for (const [width,height] of viewports) {
      await page.setViewport({width,height})
      const result = await page.$eval('.assistant .coach-prose', e=>{
        const [paper,list] = e.querySelectorAll('table')
        const rows = [...list.tBodies[0].rows]
        rows.at(-1).scrollIntoView({block:'center',behavior:'instant'})
        const bottom = rows.at(-1).getBoundingClientRect()
        return [getComputedStyle(paper.rows[2].cells[1]).borderLeftWidth,
          getComputedStyle(paper.rows[2].cells[1]).fontWeight, paper.rows[3].cells[3].textContent,
          rows.map(row=>row.cells[1].textContent),
          rows.every((row,i)=>!i||getComputedStyle(row).backgroundColor!==getComputedStyle(rows[i-1]).backgroundColor),
          bottom.top>=0 && bottom.bottom<=innerHeight && document.documentElement.scrollWidth<=innerWidth]
      })
      assert.deepEqual(result,['1px','700','待确认',words,true,true],coach+' '+width)
    }
    await close()
  }))
}
