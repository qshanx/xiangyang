import test from 'node:test'
import assert from 'node:assert/strict'

const skip = !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH
const question = '我分不清平移和旋转，怎么判断？'
const definitions = '- **平移**：整体移动，方向不变。\n- **旋转**：绕固定点或轴转动。'
const table = '| 物体 | 判断 | 理由 |\n| --- | --- | --- |\n| 推拉窗 | 平移 | 直线移动 |\n| 指针 | 旋转 | 绕中心 |\n| 风车 | 旋转 | 绕轴 |\n| 电梯 | 平移 | 上下移动 |'
const answer = definitions + '\n\n' + table

async function loadSession(page, messages, wrong = false) {
  let allowed = true
  await page.setRequestInterception(true)
  page.on('request', req => {
    const path = new URL(req.url()).pathname
    if (!path.startsWith('/api/')) return void req.continue()
    const serverTime = Date.now()
    const model = { id:1, label:'合成模型' }
    let data = []
    if (path.endsWith('/coach-components')) data = {learning:allowed, wrong:wrong && allowed, version:'03c-components-v1', serverTime, expiresAt:serverTime+120000, refreshAfterMs:60000}
    if (path.endsWith('/auth/me')) data = {activeRole:'student', availableRoles:['student']}
    if (path.endsWith('/student/account')) data = {name:'示例',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
    if (path.endsWith('/available-ai-models')) data = [model]
    if (path.endsWith('/chat-sessions')) data = [{id:1,title:'图形运动',selectedModel:model,selectedKbIds:'[]',updatedAt:'2026-12-17T00:00:00Z'}]
    if (path.endsWith('/messages')) data = messages
    if (path.includes('/read-aloud-blocks')) data = {blocks:[{id:'line-1',displayText:'She is drawing a map.',text:'She is drawing a map.'}]}
    if (path.endsWith('/coaching')) data = {
      wrongQuestionId:1, question:{title:'比较这几科的成绩',userAnswer:'还没想好',options:[],subject:'数学'}, messages:[],
      conversation:{sessionId:'synthetic',revision:1,stage:'explain',drafts:{},collection:{status:'idle',through:0},messages},
    }
    void req.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(process.env.TEST_BASE_URL + '/student/ai-teacher' + (wrong ? '/wrong-question/1' : '?session=1'))
  return async () => {
    allowed = false
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  }
}

test('学习教练桌面普通对话只增强已完成且有资格的结构化回答', { skip, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath:process.env.CHROME_EXECUTABLE_PATH, headless:true, args:['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.setViewport({ width:1440, height:900 })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token','synthetic')
      localStorage.setItem('xy-role','student')
      const original = window.fetch.bind(window)
      window.fetch = (url, init) => {
        if (!String(url).endsWith('/stream')) return original(url, init)
        window.version = init.headers['X-Coach-Components']
        return Promise.resolve(new Response(new ReadableStream({ start(controller) {
          window.write = text => {
            const frame = text ? 'data: ' + JSON.stringify({ t:text }) : 'event: done\ndata: {"id":30,"sources":[]}'
            controller.enqueue(new TextEncoder().encode(frame + '\n\n'))
            if (!text) controller.close()
          }
        }}), { headers:{ 'Content-Type':'text/event-stream' } }))
      }
    })
    const samples = [
      [question, answer],
      ['怎么解方程？', '1. 两边减 $1$。\n2. 再除以 $2$。\n3. 代回检验。'],
      ['一加一等于几？','等于二。'],
      ['列出两种水果。','- **苹果**：红色。\n- **香蕉**：黄色。'],
      [question, "[xy1-t]: #xy '{\"type\":\"table\",\"style\":\"striped\"}'\n\n" + table + '\n\n[xy1-t-end]: #xy'],
      [question, "[xy1-m]: #xy '{}'\n\n" + table + '\n\n[xy1-m-end]: #xy'],
      [question, answer, 'process_stopped'],
      ['看这组数据', '| 组 | 分数 |\n| --- | --- |\n| 甲 | 12.45 |\n| 乙 | 10.50 |'],
      [question, definitions + '\n\n[AI_COACH_QUESTION]{"type":"true_false","id":"q1","stem":"电梯是平移吗？"}[/AI_COACH_QUESTION]'],
      ['面积和周长有什么区别？','**面积**：图形占地的大小。\n\n**周长**：边界的长度。'],
      [question, '~~~\n' + answer + '\n~~~'],
      [question, definitions + '\n\n[AI_COACH_QUESTION]{"type":'],
      ['核对数据', '| 组 | 分数 |\n| --- | --- |\n| 甲 | 12.45 | 99 |\n| 乙 | 10.50 |'],
    ]
    const messages = samples.flatMap(([input,content,contentType],i) => [
      {id:2*i+1, role:'user', content:input},
      {id:2*i+2, role:'assistant', content, contentType},
    ])
    const revoke = await loadSession(page, messages)
    const root = '.assistant .coach-prose'
    const count = selector => page.$$eval(root, (nodes,sel) => nodes.map(n => n.querySelectorAll(sel).length), selector)
    await page.waitForSelector(root + ' .xy-striped')
    assert.deepEqual(await count('.xy-compare > .xy-contrast'), [2,0,0,0,0,0,0,0,0,2,0,0,0])
    assert.deepEqual(await count('table.xy-table'), [1,0,0,0,1,0,0,1,0,0,0,0,0])
    assert.deepEqual(await count('ol.xy-list > li'), [0,3,0,0,0,0,0,0,0,0,0,0,0])
    assert.equal(await page.$$eval('.xy-contrast', cards => cards[0].offsetTop === cards[1].offsetTop), true)
    assert.deepEqual(await page.$$eval('table.xy-full_border tr td:nth-child(2)', cells => cells.map(c => c.textContent)), ['平移','旋转','旋转','平移','12.45','10.50'])
    assert.equal(await page.$$eval('table.xy-full_border .answer-number', cells => cells.length),3)
    await page.waitForSelector('.answer-table-tools button')
    await page.waitForSelector('.ai-coach-question-card')
    assert.ok(await page.$$eval('.assistant pre', nodes => nodes.some(n => n.textContent.includes('12.45 | 99'))))
    assert.ok(await page.$$eval('.assistant .coach-prose', nodes => !nodes.some(n => n.textContent.includes('[AI_COACH_QUESTION]'))))
    assert.equal(await page.$eval('.xy-auto-table', table => Math.abs(table.offsetWidth - table.parentElement.clientWidth) <= 2),true)
    assert.equal(await page.$eval('ol.xy-list', steps => !!steps.querySelector('.katex')),true)
    const capture = async name => {
      const dir = process.env.COACH_CHECK_EVIDENCE_DIR
      if (!dir) return
      await page.evaluate(() => document.fonts.ready)
      const first = await page.$(root)
      await first.screenshot({path: dir + '/' + name + '.png'})
    }
    await capture('enhanced')
    await page.type('.chat-input', question)
    await page.click('.send-btn')
    await page.waitForFunction(() => window.write)
    assert.equal(await page.evaluate(() => window.version), '03c-components-v1')
    const gap = () => page.$eval('.messages-area', el => el.scrollHeight - el.scrollTop - el.clientHeight)
    const chunk = async text => page.evaluate(async text => {
      window.write(text)
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }, text)
    const live = '.assistant[data-status="streaming"] .coach-prose'
    await chunk('先看 **')
    assert.equal(await page.$eval(live, el => el.innerText.trim()), '先看')
    await chunk('共同点')
    assert.equal(await page.$eval(live, el => el.innerText.trim()), '先看 共同点')
    await chunk('*')
    assert.equal(await page.$eval(live, el => el.innerText.trim()), '先看 共同点')
    await chunk('*。\n\n')
    assert.equal(await page.$eval(live + ' strong', el => el.innerText), '共同点')
    await chunk('成绩 **78*')
    assert.match(await page.$eval(live, el => el.innerText), /成绩 78$/)
    await chunk('* 分。\n\n')
    assert.equal(await page.$eval(live + ' p:nth-child(2) strong', el => el.innerText), '78')
    await chunk('示例：`**原样`，2**3。\n\n')
    assert.match(await page.$eval(live, el => el.innerText), /\*\*原样，2\*\*3/)
    const explanation = '先找参照点，再观察它的运动方向。\n\n'.repeat(5)
    for (let i=0; i<4; i++) await chunk(explanation)
    assert.ok(await gap() < 2, '在末尾连续阅读应跟上最新一段')
    const up = await page.$eval('.messages-area', el => {
      el.scrollTo({top:el.scrollTop - 110,behavior:'instant'})
      return el.scrollTop
    })
    await page.waitForFunction(() => !document.querySelector('.messages-area[data-reading-history]'))
    await chunk(explanation.repeat(3))
    assert.ok(up > 0 && Math.abs(await page.$eval('.messages-area', el => el.scrollTop) - up) < 2)
    await page.waitForSelector('.messages-area[data-reading-history]')
    await page.$eval('.messages-area', el => el.scrollTo({top:el.scrollHeight,behavior:'instant'}))
    await chunk(explanation)
    assert.ok(await gap() < 2, '回到末尾后恢复跟随')
    await page.evaluate(text => window.write(text),answer)
    await page.waitForSelector('.assistant[data-status="streaming"] table')
    assert.equal(await page.$('.assistant[data-status="streaming"] [class*="xy-"]'),null)
    await page.evaluate(() => window.write(''))
    await page.waitForFunction(() => document.querySelectorAll('.assistant .xy-compare').length === 3)
    await revoke()
    await page.waitForFunction(() => !document.querySelector('.assistant .xy-table, .assistant .xy-compare, .assistant .xy-list'))
    assert.equal(await page.$$eval('.assistant table', tables => tables.length),7)
    await capture('plain')
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})

for (const wrong of [false, true]) {
  test((wrong ? '错题单题' : '学习教练 V1') + ' · 桌面对比卡限定文字和公式时仍保留两张卡，纯文字、提示和拒绝优先', {skip, timeout:30000}, async t => {
    const {default:puppeteer} = await import('puppeteer-core')
    const browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']})
    t.after(() => browser.close())
    const page = await browser.newPage()
    await page.setViewport({width:1440,height:900})
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token','synthetic')
      localStorage.setItem('xy-role','student')
    })
    const pair = [
      "[xy1-p]: #xy '{\"type\":\"cards\",\"kind\":\"contrast\",\"layout\":\"compare\"}'",
      '### 原式', '$$x^2-14x+49$$', '---', '### 配方', '$$x^2-14x+49=(x^2-14x+49)+49-49$$', '[xy1-p-end]: #xy',
    ].join('\n\n')
    const cases = [
      ['请用两张并排对比卡分别讲两种方法，只用文字和公式。',2],
      ['做成对比卡，卡内只用文字与数学公式。',2],
      ['只用文字和公式。',0],
      ['请用对比卡，只用文字。',0],
      ['不要用两张对比卡，只用文字和公式。',0],
      ['不使用对比卡，只用文字及公式。',0],
      ['请用对比卡，只用文字和公式。只给当前这一步的提示，不要解析。',0],
      ['请用对比卡，只用文字和公式。还是别做成对比卡了。',0],
      ['请用对比卡，只用文字和公式。对比卡不要了。',0],
      ['只用文字和公式解释对比卡是什么。',0],
      ['请解释对比卡是什么意思，只用文字和公式。',0],
      ['请用对比卡，只用文字和公式。只给提示。',0],
      ['请用对比卡，只用文字和公式。只要表格。',0],
      ['请用对比卡，只用文字和公式。',0,pair.replace('contrast','unknown')],
      ['请用对比卡，只用文字和公式。',0,definitions],
      ['请用对比卡，只用文字和公式。',0,pair.replace('compare','grid')],
    ]
    const common = {stage:'explain',status:'complete'}
    const history = cases.flatMap(([input,,content = pair],i) => [
      {...common,id:2*i+1,role:'user',requestId:'r'+i,content:input},
      {...common,id:2*i+2,role:'assistant',replyTo:2*i+1,content},
    ])
    const revoke = await loadSession(page,history,wrong)
    const root = '.assistant .coach-prose'
    const check = async () => {
      await page.waitForFunction((selector,n) => document.querySelectorAll(selector).length === n, {timeout:8000}, root, cases.length)
      const counts = await page.$$eval(root, replies => replies.map(el => el.querySelectorAll('.xy-card').length))
      assert.deepEqual(counts,cases.map(([,n]) => n))
      assert.deepEqual(await page.$eval('.xy-compare', el => [...el.querySelectorAll('annotation')].map(n => n.textContent)),
        ['x^2-14x+49','x^2-14x+49=(x^2-14x+49)+49-49'])
    }
    await check()
    await page.reload()
    await check()
    await revoke()
    await page.waitForFunction(() => !document.querySelector('.xy-card'))
    assert.equal(await page.$$eval(root + ' .katex-display', els => els.length), 2 * (cases.length-1))
  })

  test((wrong ? '错题单题' : '学习教练 V1') + ' · 电脑端输入复用历史排版，成绩与步骤易读，撤权后回到原文', {skip, timeout:30000}, async t => {
    const { default: puppeteer } = await import('puppeteer-core')
    const browser = await puppeteer.launch({ executablePath:process.env.CHROME_EXECUTABLE_PATH, headless:true, args:['--no-sandbox'] })
    t.after(() => browser.close())
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.setViewport({width:1440,height:900})
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token','synthetic')
      localStorage.setItem('xy-role','student')
      localStorage.setItem('xy-student-style-theme','smart-blue')
      navigator.clipboard.writeText = async text => { window.copied = text }
    })
    const scores = '| 科目 | 分数 |\n| --- | --- |\n| 数学 | 78 |\n| 语文 | 105 |\n| 科学实验 | 86 |\n| 化学 | 68 |'
    const steps = '1. **观察**\n\n   先读懂题目。\n\n2. **比较**\n\n   留意原来的条件。'
    const common = {stage:'explain', status:'complete'}
    const history = [
      {...common, id:'u',role:'user',requestId:'r',content:'数学78分，语文105分，科学实验86分，化学68分，我先复习哪科？'},
      {...common, id:'a',role:'assistant',replyTo:'u',createdAt:'2026-12-15T00:00:00Z',
        content:scores + '\n\n' + steps + '\n\nShe is drawing a map.'},
      {...common, id:'u2',role:'user',requestId:'r2',content:'怎样配方？'},
      {...common, id:'a2',role:'assistant',replyTo:'u2',content:[
        "[xy1-p]: #xy '{\"type\":\"cards\",\"kind\":\"contrast\",\"layout\":\"compare\"}'",
        '#### 原式', '$$x^2-14x+49$$', '---', '#### 同加同减',
        '$$x^2-14x+49=(x^2-14x+49)+49-49$$', '[xy1-p-end]: #xy',
      ].join('\n\n')},
      {...common, id:'u3',role:'user',requestId:'r3',content:'我想看看前面的记录。'},
      {...common, id:'a3',role:'assistant',replyTo:'u3',content:Array.from({length:14}, (_,i) => '第' + (i+1) + '次复习记录。').join('\n\n')},
    ]
    const revoke = await loadSession(page,history,wrong)
    const root = '.assistant .coach-prose'
    await page.waitForSelector(root + ' .xy-bar')
    await page.waitForSelector(root + ' .answer-table-tools button')
    const speaker = await page.waitForSelector(root + ' .inline-read-aloud')
    if (!wrong) {
      const ink = await page.$eval('.sidebar-new-chat', button =>
        ['span','svg'].map(tag => getComputedStyle(button.querySelector(tag)).color))
      assert.deepEqual(ink, ['rgb(255, 255, 255)', 'rgb(255, 255, 255)'], '蓝底新建对话的文字与加号都应清晰可见')
    }
    await page.evaluate(() => {
      const create = document.createElement
      window.parsers = 0
      document.createElement = function(name,...args) {
        const node = create.call(this,name,...args)
        if (name === 'template') window.parsers++
        return node
      }
      window.restore = () => { document.createElement = create }
    })
    await page.type(wrong ? 'textarea[aria-label="给教练的消息"]' : '.chat-input', 'abc')
    const result = await page.$eval(root, el => {
      window.restore()
      const table = el.querySelector('table'), plot = el.querySelector('.xy-bar')
      const first = el.querySelector('ol > li')
      const t = table.getBoundingClientRect(), g = plot.getBoundingClientRect()
      return {parsers:window.parsers, aligned:t.right <= g.left && t.bottom > g.top && t.top < g.bottom,
        fits:table.scrollWidth <= table.clientWidth + 1, step:first.querySelector('strong').getBoundingClientRect().top - first.getBoundingClientRect().top < 24}
    })
    assert.deepEqual(result, {parsers:0,aligned:true,fits:true,step:true})
    assert.equal(await speaker.evaluate(button => button.isConnected),true,'草稿输入不能替换已有朗读控件')
    const log = wrong ? '.conversation' : '.messages-area'
    const jump = 'button[aria-label="回到最新消息"]'
    await page.$eval(log, el => el.scrollTo({top:el.scrollHeight,behavior:'instant'}))
    await page.waitForSelector(jump,{hidden:true})
    await page.$eval(log, el => el.scrollTo({top:0,behavior:'instant'}))
    await page.waitForSelector(jump,{visible:true})
    assert.ok(await page.$eval(jump, (button, log) =>
      button.getBoundingClientRect().top >= document.querySelector(log).getBoundingClientRect().bottom - 1, log),
    '回到最新不能挡住正文、表格或题卡')
    await page.click(jump)
    await page.waitForSelector(jump,{hidden:true})
    assert.ok(await page.$eval(log, el => el.scrollHeight - el.scrollTop - el.clientHeight < 2))
    assert.equal(await page.$eval(wrong ? 'textarea[aria-label="给教练的消息"]' : '.chat-input', el => el.value),'abc')
    await page.click(root + ' .answer-table-tools button')
    assert.equal(await page.evaluate(() => window.copied),'科目\t分数\n数学\t78\n语文\t105\n科学实验\t86\n化学\t68')
    const scale = await page.$$eval('.xy-bar svg', nodes => nodes.map(node => {
      const {left,width} = node.getBoundingClientRect()
      return [Math.round(left),Math.round(width)]
    }))
    assert.ok(scale.length === 4 && scale.every(([x,w]) => x === scale[0][0] && w === scale[0][1] && w > 0), '各科长短不同也共用同一标尺')
    for (const width of [1440, 1024]) {
      await page.setViewport({width,height:900})
      const formulas = await page.$$eval('.xy-compare .katex-display', nodes => nodes.map(n => [n.scrollWidth <= n.clientWidth + 1,n.querySelector('annotation').textContent]))
      assert.deepEqual(formulas,[[true,'x^2-14x+49'],[true,'x^2-14x+49=(x^2-14x+49)+49-49']])
    }
    await revoke()
    await page.waitForFunction(() => !document.querySelector('.xy-bar, .xy-table, .xy-list, .xy-compare'))
    assert.equal(await page.$$eval('.assistant tbody tr', rows => rows.length),4)
    assert.equal(await page.$$eval(root + ' .inline-read-aloud', buttons => buttons.length),1,'撤权重绘后保留对应句的一个朗读入口')
  })
}
