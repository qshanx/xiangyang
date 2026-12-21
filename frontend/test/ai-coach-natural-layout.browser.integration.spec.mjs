import test from 'node:test'
import assert from 'node:assert/strict'

const skip = !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH
const question = '我分不清平移和旋转，怎么判断？'
const definitions = '- **平移**：整体移动，方向不变。\n- **旋转**：绕固定点或轴转动。'
const table = '| 物体 | 判断 | 理由 |\n| --- | --- | --- |\n| 推拉窗 | 平移 | 直线移动 |\n| 指针 | 旋转 | 绕中心 |\n| 风车 | 旋转 | 绕轴 |\n| 电梯 | 平移 | 上下移动 |'
const answer = definitions + '\n\n' + table

async function loadSession(page, messages, wrong = false, readAloud, readImage) {
  let allowed = true
  await page.setRequestInterception(true)
  page.on('request', async req => {
    const path = new URL(req.url()).pathname
    if (!path.startsWith('/api/')) return void req.continue()
    if (readImage && path.startsWith('/api/student/coach-illustrations/')) return void req.respond(readImage(req.method(), path))
    const serverTime = Date.now()
    const model = { id:1, label:'合成模型' }
    let data = []
    if (path.endsWith('/coach-components')) data = {learning:allowed, wrong:wrong && allowed, version:'03c-components-v1', serverTime, expiresAt:serverTime+120000, refreshAfterMs:60000}
    if (path.endsWith('/auth/me')) data = {activeRole:'student', availableRoles:['student']}
    if (path.endsWith('/student/account')) data = {name:'示例',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
    if (path.endsWith('/available-ai-models')) data = [model]
    if (path.endsWith('/chat-sessions')) data = [{id:1,title:'图形运动',selectedModel:model,selectedKbIds:'[]',updatedAt:'2026-12-17T00:00:00Z'}]
    if (path.endsWith('/messages')) data = messages
    if (path.includes('/read-aloud-blocks')) data = {blocks:await readAloud ?? [{id:'line-1',displayText:'She is drawing a map.',text:'She is drawing a map.'}]}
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
        window.figures = init.headers['X-Coach-Figures']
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
    assert.equal(await page.evaluate(() => window.figures), 'scene-v1')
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
    await chunk('重点是**“时间 $\\to$ 高度”**')
    assert.equal(await page.$eval(live + ' p:last-child', n => n.innerText.includes('**')),false)
    await chunk('的含义，记住**同一时刻 $t$ 只有一个高度 $h(t)$**。\n\n')
    const emphasized = await page.$eval(live + ' p:last-child', n => [n.innerText.includes('**'), ...[...n.querySelectorAll('strong')].map(x=>x.querySelectorAll('.katex').length)])
    assert.deepEqual(emphasized, [false,1,2])
    await chunk('例子：*')
    const tailText = () => page.$eval(live + ' p:last-child', n => n.innerText)
    assert.equal(await tailText(), '例子：')
    await chunk('*“一个输入”**对应**“一个输出”**')
    assert.equal(await tailText(), '例子：“一个输入”对应“一个输出”')
    await chunk('。\n\n* **含义：** 斜率 $m=2$ 意味着：**每当 $x$ 的值增加 $1$ 个单位，函数值 $y$ 的值就会增加 $2$ 个单位。')
    const item = () => page.$eval(live + ' li:last-child', n => n.innerText)
    assert.doesNotMatch(await item(), /\*/)
    await chunk('*')
    assert.doesNotMatch(await item(), /\*/)
    await chunk('*\n\n')
    assert.equal(await page.$eval(live + ' li:last-child strong:last-child', n => n.querySelectorAll('.katex').length), 4)
    await chunk('一个因子（长 $L$）**减')
    assert.doesNotMatch(await tailText(), /\*/)
    await chunk('小*')
    assert.doesNotMatch(await tailText(), /\*/)
    await chunk('*，另一个因子 (宽 $W$)**增大**。这里的“唯一”**限制')
    assert.doesNotMatch(await tailText(), /\*/)
    await chunk('输入**。\n\n')
    assert.deepEqual(await page.$$eval(live + ' p:last-child strong', nodes => nodes.map(el => el.innerText)), ['减小', '增大', '限制输入'])
    await chunk('算式 (2+1)**3')
    assert.match(await tailText(), /\(2\+1\)\*\*3$/)
    await chunk('，(x+1)**n')
    assert.match(await tailText(), /\(x\+1\)\*\*n$/)
    await chunk('。\n\n')
    await chunk('核对依据：函数要求“**')
    assert.equal(await tailText(), '核对依据：函数要求“')
    await chunk('一个输入')
    assert.equal(await tailText(), '核对依据：函数要求“一个输入')
    await chunk('对应唯一输出*')
    assert.equal(await tailText(), '核对依据：函数要求“一个输入对应唯一输出')
    await chunk('*”。\n\n')
    assert.equal(await page.$eval(live + ' p:last-child strong', n => n.innerText), '一个输入对应唯一输出')
    await chunk('对照一下——**')
    assert.equal(await tailText(), '对照一下——')
    await chunk('两次记录')
    assert.equal(await tailText(), '对照一下——两次记录')
    await chunk('可以相同*')
    assert.equal(await tailText(), '对照一下——两次记录可以相同')
    await chunk('*，保留 `——**原样`。\n\n')
    assert.deepEqual(await page.$eval(live + ' p:last-child', n => [n.querySelector('strong')?.innerText, n.querySelector('code')?.innerText]), ['两次记录可以相同', '——**原样'])
    await chunk('**先选一个时刻。**换个位置，**还是同一个时刻吗？**试试看。')
    assert.deepEqual(await page.$$eval(live+' p:last-child strong',nodes=>nodes.map(n=>n.innerText)),['先选一个时刻。','还是同一个时刻吗？'])
    assert.doesNotMatch(await tailText(), /\*/)
    await chunk('\n\n')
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
    // #1500: preserve the assistant's actual words during streaming and after completion,
    // even if they disagree with its own graph. No plot until a complete response.
    await page.evaluate(() => { window.write = undefined })
    await page.type('.chat-input', '为什么两个时刻会一样高？')
    await page.click('.send-btn')
    await page.waitForFunction(() => window.write)
    await chunk('固定一个座舱，每个时刻只有一个高度。\n\n')
    await chunk("[xy1-scene-inline]: #xy '" + JSON.stringify({
      type:'scene',param:['t',0,12,3],views:[{marks:[['plot','12-10*cos(pi*t/6)']]}],
    }) + "'\n\n")
    await chunk('输入：第 3 和第 9 分钟。\n\n输出：这两个时刻高度不同。')
    const held = await page.$eval(live, n=>n.innerText)
    assert.match(held, /固定一个座舱/)
    assert.match(held, /高度不同/)
    assert.doesNotMatch(held, /xy1-|#xy|正在核对实验数据/)
    assert.equal(await page.$(live+' .coach-scene'), null)
    await page.evaluate(() => window.write(''))
    await page.waitForSelector('.coach-scene')
    assert.match(await page.$eval('.coach-scene', n=>n.closest('.coach-prose').innerText), /这两个时刻高度不同/)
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

for (const wrong of [false, true]) {
  test((wrong ? '错题教练' : '学习教练') + ' · 已核对成绩与评语同行，比较概念分层，切换和复制不改原文', {skip, timeout:30000}, async t => {
    const {default:puppeteer} = await import('puppeteer-core')
    const browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']})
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
    const input = '语文107分，化学68分，数学80.5分，科学实验0分，我该怎么复习？'
    const scores = '| 说明 | 科目 | 分数 |\n| --- | --- | --- |\n| 回顾实验 | 科学实验 | 0 |\n| 复习基础 | 化学 | **68** |\n| 温习错题 | 数学 | 80.5 |\n| 保持 | 语文 | 107 |'
    const compare = (first,second) => [
      "[xy1-c]: #xy '{\"type\":\"cards\",\"kind\":\"contrast\",\"layout\":\"compare\"}'",
      first, '---', second, '[xy1-c-end]: #xy',
    ].join('\n\n')
    const items = [
      [input, scores],
      [question, compare('**平移（窗扇）**：保持**朝向**。', '**旋转（指针）：**绕中心转。')],
      [input + '只要表格，不需要图。', scores],
      [input, scores.replace('**68**','58')],
      [question, compare('**观察**窗扇。','**旋转**：围绕中心发生。')],
      [question, definitions],
      [question, compare('**直线平移和曲线运动的关系（推拉窗）**：保持朝向。','**旋转**：方向随时间变化。')],
      [question, compare('\\*\\*平移：\\*\\*保持方向。', '**旋转**：绕中心转。')],
    ]
    const messages = items.flatMap(([q,a],i) => [
      {stage:'explain',status:'complete',id:'u'+i,role:'user',requestId:'r'+i,content:q},
      {stage:'explain',status:'complete',id:'a'+i,role:'assistant',replyTo:'u'+i,content:a},
    ])
    const revoke = await loadSession(page,messages,wrong)
    const selector = '.assistant .coach-prose'
    const check = async () => {
      await page.waitForSelector(selector + ' .xy-bar')
      const detail = await page.$$eval(selector, nodes => nodes.map(el => ({
        bars:el.querySelectorAll('td svg[aria-hidden="true"]').length,
        headings:[...el.querySelectorAll('.answer-term')].map(n => n.textContent),
      })))
      assert.deepEqual(detail.map(d => d.bars),[4,0,0,0,0,0,0,0], '仅合并已核对并允许绘图的表格')
      assert.deepEqual(detail.map(d => d.headings),[[],['平移（窗扇）：','旋转（指针）：'],[],[],[],['平移：','旋转：'],
        ['直线平移和曲线运动的关系（推拉窗）：','旋转：'],[]])
      assert.match(await page.$$eval(selector, els => els.at(-1).textContent), /\*\*平移：\*\*保持方向/)
      assert.deepEqual(await page.$$eval('.xy-compare:first-child .xy-card', nodes => nodes.slice(0,2).map(n=>n.textContent.trim())),
        ['平移（窗扇）：保持朝向。','旋转（指针）：绕中心转。'])
      assert.equal(await page.$eval('.answer-term', n => getComputedStyle(n).display), 'block')
      assert.match(await page.$eval('.xy-bar figcaption', n => n.innerText), /0[–—]107 分.*本组最高/)
      const shape = await page.$$eval('td svg', nodes => nodes.map(n => [
        Math.round(n.getBoundingClientRect().x), n.clientWidth, Number(n.querySelector('rect').getAttribute('width')),
      ]))
      assert.ok(shape.every(([x,w],i) => x === shape[0][0] && w === shape[0][1] && w > 40 &&
        Math.abs(shape[i][2]-[0,68,80.5,107][i]/107*100)<1e-6))
      assert.equal(await page.$eval('.xy-bar table', n => n.scrollWidth <= n.clientWidth + 1),true)
    }
    await check()
    const toggle = await page.waitForSelector('button[aria-label="只看表格"]')
    await toggle.focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.$eval('td svg', el => el.clientWidth),0)
    assert.equal(await page.evaluate(() => document.activeElement.textContent),'显示条形图')
    await page.keyboard.press('Space')
    await check()
    await page.click('button[aria-label="复制表格"]')
    assert.equal(await page.evaluate(()=>window.copied),'说明\t科目\t分数\n回顾实验\t科学实验\t0\n复习基础\t化学\t68\n温习错题\t数学\t80.5\n保持\t语文\t107')
    await page.reload()
    await check()
    for (const width of [1024,1440]) {
      await page.setViewport({width,height:900})
      const starts = await page.$$eval(selector, async nodes => {
        // Sample after one layout and ResizeObserver delivery, on both shrink and expand.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return [...nodes[6].querySelectorAll('.xy-card')].map(card => {
          const range = new Range()
          range.selectNodeContents(card.querySelector('p').lastChild)
          return Math.round(range.getBoundingClientRect().top)
        })
      })
      assert.equal(starts.length,2)
      assert.equal(starts[0],starts[1], '一边标题换行或恢复单行时，两边解释仍然对齐')
    }
    const theme = style => page.$eval('[data-student-garden]', (n,s) => { n.dataset.studentStyle = s },style)
    await theme('garden')
    await page.waitForFunction(() => !document.querySelector('td svg, .answer-term, button[aria-label="只看表格"]'))
    assert.equal(await page.$$eval('.xy-graphic .xy-entry svg', n => n.length),4)
    await theme('smart-blue')
    await check()
    await revoke()
    await page.waitForFunction(() => !document.querySelector('.xy-bar, .answer-term, button[aria-label="只看表格"]'))
    assert.equal(await page.$$eval('.assistant tbody tr', rows => rows.length),12)
  })

  test((wrong ? '错题教练' : '学习教练') + ' · 英文对比卡保留整句朗读，时间和长分数不拆不遮', {skip, timeout:30000}, async t => {
    const {default:puppeteer} = await import('puppeteer-core')
    const browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']})
    t.after(() => browser.close())
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.setViewport({width:1440,height:900})
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token','synthetic')
      localStorage.setItem('xy-role','student')
      localStorage.setItem('xy-student-style-theme','smart-blue')
      navigator.clipboard.writeText = async () => { throw Error('请手动复制') }
    })
    const sentences = ['一般现在时：She goes to school every day.', '现在进行时：She is going to school now.', 'She is drawing a map.']
    const items = [
      ['一般现在时和现在进行时有什么区别？',sentences.join('\n\n')],
      ['这两个时刻分别在做什么？',["[xy1-t]: #xy '{\"type\":\"cards\",\"kind\":\"contrast\",\"layout\":\"compare\"}'",
        '上午8:30到校。','---','下午4:20放学。','[xy1-t-end]: #xy'].join('\n\n')],
      ['化学123456.1234分，科学实验0分，美术3.3分，我先看哪科？',
        '| 科目 | 得分 | 建议 |\n| --- | --- | --- |\n| 美术 | 3.3分 | 练习 |\n| 化学 | 123456.1234分 | 对照目标 |\n| 科学实验 | 0分 | 复习 |'],
    ]
    const messages = items.flatMap(([q,a],i) => [
      {stage:'explain',status:'complete',id:'u'+i,role:'user',requestId:'r'+i,content:q},
      {stage:'explain',status:'complete',id:'a'+i,role:'assistant',replyTo:'u'+i,content:a,createdAt:'2026-12-15T00:00:00Z'},
    ])
    let release
    const blocks = new Promise(resolve=>{release=resolve})
    await loadSession(page,messages,wrong,blocks)
    await page.waitForSelector('.xy-contrast .answer-term')
    release(sentences.map((displayText,i)=>({id:'line-'+i,displayText,text:displayText.split('：').at(-1)})))
    for (const width of [1440,1024]) {
      await page.setViewport({width,height:900})
      await page.waitForSelector('.coach-prose > p .inline-read-aloud')
      await page.waitForSelector('.answer-score')
      const check = await page.evaluate(() => {
        const [english,time] = document.querySelectorAll('.xy-compare')
        const values = [...document.querySelectorAll('.answer-score > span')]
        return {
          speakers:english.querySelectorAll('p .inline-read-aloud').length,
          terms:english.querySelectorAll('p .answer-term').length,
          timeLabels:time.querySelectorAll('.answer-term').length,
          clipped:values.filter(value=>value.scrollWidth > value.clientWidth + 1).length,
          values:values.map(value=>value.textContent),
        }
      })
      assert.deepEqual(check,{speakers:2,terms:2,timeLabels:0,clipped:0,values:['3.3分','123456.1234分','0分']})
      if (width===1440) await page.reload()
    }
    await page.click('button[aria-label="复制表格"]')
    await page.waitForSelector('.answer-table + textarea')
    await page.$eval('[data-student-garden]', n=>{n.dataset.studentStyle='garden'})
    await page.waitForFunction(()=>!document.querySelector('.answer-term'))
    assert.match(await page.$eval('.answer-table + textarea', n=>n.value), /化学\t123456\.1234分\t对照目标/)
    assert.equal((await page.$$('.xy-contrast p .inline-read-aloud')).length,2)
  })
}


const declaration = scene => "[xy1-scene-inline]: #xy '" + JSON.stringify({type:'scene', ...scene}) + "'"
const moving = {
  title:'时间与高度',param:['t',0,12,3,'时间（分）'],let:{a:'2*pi*t/12',h:'12-10*cos(a)',u:'10*sin(a)'},
  views:[{marks:[['circle',0,12,10],['line',0,12,'u','h'],['point','u','h','座舱']]},
    {axes:['时间（分）','高度（米）'],marks:[['plot','h']]}],
}
const sceneQuestion = '输入变了，输出是怎么变化的？'
const words = '输入：第 3 和第 9 分钟。\n\n输出：这两个时刻高度不同。'
const explained = (scene, prose=words) => prose+'\n\n'+declaration(scene)
const agentUi = (block, afterTextOffset=0) => ({version:2,presentations:[{
  version:2,id:'show',layout:'stack',status:'active',afterTextOffset,blocks:[{id:'demo',...block}],submissions:[],
}]})
const step = {type:'steps',title:'观察',items:[{title:'起点',description:'先选择一个数。'}]}
const sceneRoot = '.assistant .coach-prose'
async function openScenes(t, wrong, samples, readImage) {
  const {default:puppeteer} = await import('puppeteer-core')
  const browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true})
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(9000)
  await page.setViewport({width:1440,height:950})
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token','synthetic')
    localStorage.setItem('xy-role','student')
  })
  const failures = []
  page.on('pageerror', e => failures.push(e.message))
  page.on('request', req => {
    if (req.method() !== 'GET' && /messages|coaching|submissions|\/stream/.test(new URL(req.url()).pathname)) failures.push(req.method())
  })
  const messages = samples.flatMap(([q, content, overrides], i) => [
    {id:2*i+1,role:'user',content:q,stage:'explain',status:'complete',requestId:'r'+i},
    {id:2*i+2,role:'assistant',content,replyTo:2*i+1,stage:'explain',status:'complete',createdAt:'2026-12-15T00:00:00Z',...overrides},
  ])
  const revoke = await loadSession(page, messages, wrong, undefined, readImage)
  await page.waitForFunction((s,n) => document.querySelectorAll(s).length >= n, {}, sceneRoot, samples.length)
  return {page, revoke, failures}
}

for (const wrong of [false,true]) {
  const name = wrong ? '错题单题' : '普通学习'
  test(name+' · 讲解中中文引号起头的整句加粗，刷新后仍保留正文和代码', {skip, timeout:30000}, async t => {
    const phrase = '“两次记录相同”为什么不影响判断'
    const body = '先看**时刻**，再看**' + phrase + '**。保留 `**“词”后文**` 和 (x+1)**n。'
    const {page,failures} = await openScenes(t,wrong,[['我试着讲一下。',body]])
    const check = async () => {
      await page.waitForSelector(sceneRoot+' code')
      const actual = await page.$eval(sceneRoot, el => ({
        text:el.innerText.trim(), bold:[...el.querySelectorAll('strong')].map(n=>n.innerText),
      }))
      assert.deepEqual(actual,{text:'先看时刻，再看'+phrase+'。保留 **“词”后文** 和 (x+1)**n。',bold:['时刻',phrase]})
    }
    await check()
    await page.reload()
    await check()
    assert.deepEqual(failures,[])
  })

  test(name+' · 可直接输入可达值，越界不改变位置，不提交学习行为', {skip, timeout:30000}, async t => {
    const plot = { title:'数量和总价', param:['x',0,10,2,'数量'], views:[{axes:['数量','总价'],marks:[['plot','3*x']]}] }
    const { page, failures } = await openScenes(t,wrong,[['买散装的坚果要花多少钱？',explained(plot,'按每千克三元计算。')]])
    const root = '.assistant .coach-scene '
    const input = root+'input[type=number]'
    const edit = async value => {
      await page.click(root+'button.edit-value')
      await page.waitForSelector(input)
      await page.keyboard.type(value)
      await page.keyboard.press('Enter')
    }
    await page.waitForSelector(root+'button.edit-value')
    await edit('1.375')
    assert.equal(await page.$eval(root+'[data-result] b',n=>n.textContent), '4.125')
    await page.click(root+'.pin')
    await edit('100')
    assert.equal(await page.$eval(root+'output',n=>n.dataset.value), '1.375')
    assert.ok(await page.$eval(input,n=>!n.validity.valid))
    await page.keyboard.press('Escape')
    await edit('0.5')
    assert.equal(await page.$eval(root+'output',n=>n.dataset.value), '0.5')
    assert.match(await page.$eval(root+'.pinned',n=>n.innerText), /1\.375.*4\.125/)
    assert.equal(await page.$eval(root+'input[type=range]',n=>n.value),'0.5')
    await edit('0.3333')
    assert.equal(await page.$eval(root+'[data-result] b',n=>n.textContent), '≈1')
    assert.ok(Math.abs(await page.$eval(root+'[data-result]',n=>Number(n.dataset.result)) - .9999) < 1e-12)
    assert.equal(await page.$eval(root+'button.edit-value b',n=>n.textContent), '≈0.333')
    assert.deepEqual(failures, [])
  })

  test(name+' · 只读已保存的情境图，等待与失败不挡计算，拒图和撤权不取图', {skip, timeout:35000}, async t => {
    const reads = []
    const ref = (wrong ? 'wrong' : 'learning') + '.1.' + 'c'.repeat(64)
    const broken = ref.replace(/c$/, 'b')
    const ui = illustration => ({ agentUi: { version:2, presentations:[], illustration } })
    const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
    let pending = true
    const {page, revoke, failures} = await openScenes(t, wrong, [
      ['每个时刻的高度怎么确定？',explained(moving,'先看离地高度。'),ui(ref)],
      ['我想了解根部。','根可以吸收水分。',ui(broken)],
      ['请用文字就好','只读文字。',ui(ref)],
      ['我不想要图片，只讲原理。',explained(moving,'只看原理。'),ui(ref)],
      ['请用纯文字讲解',explained(moving,'只读讲解。'),ui(ref)],
      ['为什么会这样？请用纯文字讲解。',explained(moving,'只看文字。'),ui(ref)],
      ['上一段我没懂\n用文字就好',explained(moving,'只读文字。'),ui(ref)],
      ['请只用\n文字讲解',explained(moving,'保持原理说明。'),ui(ref)],
      ['不要直接告诉我\n答案',explained(moving,'先想想这个量。'),ui(ref)],
      ['我不想\n要图片',explained(moving,'只读文字。'),ui(ref)],
      ['不要图','拒绝插图。',ui(ref)],
      ['只给提示','先比较两个量。',ui(ref)],
      ['我试试','<div data-coach-illustration="'+ref+'"></div>'],
      ['我再看看','不可信地址。',ui('https://example.invalid')],
    ], (method, path) => {
      reads.push([method, path.split('/').at(-1)])
      if (path.endsWith(broken)) return {status:404,body:''}
      return pending ? {status:202,body:''} : {status:200,contentType:'image/png',body:picture}
    })
    await page.waitForSelector('.coach-illustration')
    await page.waitForFunction(() => document.body.innerText.includes('插图暂不可用'))
    assert.equal((await page.$$('.coach-scene')).length,1)
    assert.ok(await page.$('[data-coach-scene] input[type="range"]'))
    assert.match(await page.$eval(sceneRoot, e=>e.textContent), /先看离地高度/)
    assert.equal((await page.$$('.coach-illustration')).length,2)
    const figureTop = () => page.$eval('.coach-scene', e => e.offsetTop)
    const resting = await figureTop()
    pending = false
    const visible = () => page.waitForFunction(() => document.querySelector('.coach-illustration img')?.naturalWidth > 0)
    await visible()
    assert.equal(await figureTop(),resting,'插图返回时不挤动已可用的画布')
    assert.match(await page.$eval('.coach-illustration figcaption',e=>e.innerText),/不能用于测量或判分/)
    const button = '.coach-illustration button'
    await page.focus(button)
    await page.keyboard.press('Enter')
    assert.equal(await page.$eval(button,e=>e.getAttribute('aria-expanded')),'true')
    await page.keyboard.press('Escape')
    assert.equal(await page.$eval(button,e=>e.getAttribute('aria-expanded')),'false')
    assert.equal(await figureTop(),resting)
    await page.reload()
    await visible()
    assert.equal((await page.$$('.coach-illustration')).length,2)
    assert.ok(reads.every(([method,id])=>method==='GET' && [ref,broken].includes(id)))
    assert.equal(reads.filter(([,id])=>id===broken).length,2)
    await revoke()
    await page.waitForFunction(()=>!document.querySelector('.coach-illustration'))
    assert.deepEqual(failures,[])
  })
  test(name+' · 高于地面的等比轨迹与时间图共用零点、标题不重叠，标记后能比较等高位置', {skip, timeout:35000}, async t => {
    const scene = {
      title:'位置和高度', param:['t',0,12,0,'时间（秒）'],
      let:{r:1,b:2,p:12,w:'r+b/2',a:'2*pi*t/p',x:'r*sin(a)',h:'b+r*(1-cos(a))'},
      views:[
        {axes:['位置示意','离地高度（米）'],marks:[['trace','x','h'],['line','-w',0,'w',0],['text','w',0,'地面 0'],['point',0,'b+r','圆心']]},
        {axes:['时间（秒）','离地高度（米）'],marks:[['plot','h'],['line',0,0,'p',0],
          ['text',0,'b','起点（最低）'],['text','p/2','b+2*r','最高'],['text','p','b','终点（最低）']]},
      ],
    }
    const source = '#### 查看 AI 原讲解（可能有误）\n\n比较两个时刻的位置。\n\n试着标记。'
    const reading = '**图上核对**　每个时刻都对应唯一的高度，所以高度是时间的函数。比如，第 3 秒和第 9 秒的高度相同。'
      + '\n\n从最低点出发转一圈，只有中间高度在上升和下降时各经过一次。最高点和最低点各只有一个位置。首尾是两个不同时刻，位于同一最低点。'
    const answer = explained(scene, reading) + '\n\n' + source
    const reference = (wrong ? 'wrong' : 'learning') + '.1.' + 'd'.repeat(64)
    const withPicture = { agentUi: { version:2, presentations:[], illustration: reference } }
    const {page,failures} = await openScenes(t,wrong,[
      [sceneQuestion,answer],
      ['看一段文字。','普通段落。\n\n' + source],
      [sceneQuestion,explained(scene,'原有讲解。') + '\n\n' + source],
      [sceneQuestion,explained(moving,reading) + '\n\n' + source],
      [sceneQuestion,answer,withPicture],
      [sceneQuestion,explained(moving,reading) + '\n\n' + source,withPicture],
    ], () => ({status:404,body:''}))
    const plainRoot = sceneRoot+':not(:has(> [data-coach-illustration]))'
    const fig = plainRoot+':has(> details.answer-step) .coach-scene'
    await page.waitForSelector(fig+' input')
    await page.evaluate(() => document.fonts.ready)
    const original = plainRoot+' details.answer-step'
    await page.waitForSelector(original)
    assert.equal((await page.$$(original)).length,1)
    assert.equal(await page.$eval(original,el=>el.open),false)
    const visible = await page.$$eval(sceneRoot,els=>els.map(el=>el.innerText))
    assert.match(visible[0],/图上核对/)
    assert.doesNotMatch(visible[0],/比较两个时刻/)
    assert.equal(visible.length,6)
    for (const other of [...visible.slice(1,4),visible[5]]) assert.match(other,/比较两个时刻/)
    const combined = sceneRoot+':has(> [data-coach-illustration]) details.answer-step'
    assert.equal((await page.$$(combined)).length,1,'插图不应改变经计算复核的运动图与原讲解分区')
    assert.match(visible[4],/图上核对/)
    assert.doesNotMatch(visible[4],/比较两个时刻/)
    await page.click(combined+' summary')
    assert.deepEqual(await page.$$eval(combined+' p',ps=>ps.map(p=>p.innerText)),['比较两个时刻的位置。','试着标记。'])
    await page.click(combined+' summary')
    await page.click(original+' summary')
    assert.deepEqual(await page.$$eval(original+' p',ps=>ps.map(p=>p.innerText)),['比较两个时刻的位置。','试着标记。'])
    await page.click(original+' summary')
    const gaps = await page.$$eval(fig+' .axis', axes=>axes.map(axis=>{
      const [left,right] = [...axis.querySelectorAll(':scope > text')].map(node=>node.getBBox())
      return right.x-left.x-left.width
    }))
    assert.equal(gaps.length,2)
    const labels = await page.$$eval(fig+' .scene-view:last-child .label', nodes=>nodes.map(node=>node.textContent))
    assert.deepEqual(labels,['起点（最低）','最高','终点（最低）'])
    assert.ok(gaps.every(gap=>gap>0))
    for (const [i,height] of [2,3,4,3,2].entries()) {
      if (i) {
        await page.focus(fig+' input')
        await page.keyboard.down('Shift')
        await page.keyboard.press('ArrowRight')
        await page.keyboard.up('Shift')
      }
      await page.waitForFunction((s,t)=>Number(document.querySelector(s+' output').dataset.value)===t,{},fig,i*3)
      const [a,b] = await page.$$eval(fig+' .scene-view', views=>views.map(v=>{
        const dot = v.querySelector('[data-mark="trace"] .dot, [data-mark="plot"] .dot').getBoundingClientRect()
        return [dot.top+dot.height/2, v.querySelector('.segment').getBoundingClientRect().top]
      }))
      assert.ok(Math.abs(a[0]-b[0])<1 && Math.abs(a[1]-b[1])<1)
      assert.ok(Math.abs(await page.$eval(fig+' [data-result]',n=>Number(n.dataset.result))-height)<1e-9)
      if (i===1) await page.click(fig+' .pin')
      if (i===3) assert.match(await page.$eval(fig+' .pinned',el=>el.textContent),/3.*→.*3/)
    }
    assert.deepEqual(failures,[])
  })

  test(name+' · 定长转动只开放角度，重合点保留两个名称，拖动轴线不选中文字', {skip, timeout:30000}, async t => {
    const scene = { title:'定长转动', param:['t',0,360,0,'转角（度）'], let:{a:'pi*t/180'},
      views:[{marks:[['circle',0,0,5],['point',0,0,'A'],['point',5,0,'B'],['point','5*cos(a)','5*sin(a)','C']]},
        {axes:['转角（度）','距离'], marks:[['plot','10*sin(a/2)']]}] }
    const {page, failures} = await openScenes(t,wrong,[[sceneQuestion, explained(scene,'从一端转到另一端。')]])
    const fig = '.assistant .coach-scene'
    await page.waitForSelector(fig+' input')
    assert.equal((await page.$$(fig+' input')).length,1)
    const labels = () => page.$$eval(fig+' .label', labels=>labels.map(node=>node.textContent))
    assert.deepEqual(await labels(),['A','B、C'])
    const [start,end] = await page.$eval(fig+' .curve', n=>[0,n.getTotalLength()].map(d=>{
      const p=n.getPointAtLength(d).matrixTransform(n.getScreenCTM())
      return {x:p.x,y:p.y}
    }))
    await page.mouse.move(start.x,start.y)
    await page.mouse.down()
    await page.mouse.move((start.x+end.x)/2,end.y,{steps:12})
    await page.mouse.up()
    assert.deepEqual(await labels(),['A','B','C'])
    assert.equal(await page.$eval(fig+' [data-result]',n=>Number(n.dataset.result)),10)
    assert.equal(await page.evaluate(()=>String(getSelection())), '')
    await page.focus(fig+' input')
    await page.keyboard.press('End')
    assert.deepEqual(await labels(),['A','B、C'])
    assert.deepEqual(failures,[])
  })

  test(name+' · 同一张画布组合轨迹、函数和静态图元，拖动、标记、播放与重进不产生作答', {skip, timeout:35000}, async t => {
    const items = [
      [sceneQuestion, explained(moving)],
      [sceneQuestion, explained({param:['x',-2,4,1],views:[{axes:['x','y'],marks:[['plot','2*x+1']]}]}, '斜率的值越大，函数图像就越陡。')],
      [sceneQuestion, explained({param:['x',1,6,2],views:[{marks:[['plot','12/x']]}]}, '长与宽的关系。')],
      [sceneQuestion, explained({param:['a',-2,2,0],views:[{marks:[['trace','a','a^2'],['arrow',0,0,'a','a^2']]}]}, '沿路径移动。')],
      [sceneQuestion, explained({views:[{marks:[['point',0,0,'A'],['arrow',0,0,4,2],['text',3,1,'方向']]}]}, '方向保持不变。')],
      [sceneQuestion, explained({param:['x',0,1,0.5],views:[{axes:['x','y'],marks:[['plot','1+x/10000']]}]}, '小幅变化。')],
      [sceneQuestion, explained({param:['t',-10,10,0.05],views:[{axes:['t','y'],marks:[['plot','1/(1+10000*(t-0.05)^2)']]}]}, '尖峰。')],
      [sceneQuestion, explained(moving), {agentUi:agentUi(step)}],
      ['我坐摩天轮时高度是时间的函数吗？', words],
      ['应该怎么看？', '**看清输入。**再看输出。保留 `**示例。**后文`。'],
      ['这个说法对吗？', '函数的定义要求每个输出只能有一个输入。'],
    ]
    const {page,revoke,failures} = await openScenes(t,wrong,items)
    const fig = '.assistant .coach-scene'
    const range = fig+' input[type=range]'
    await page.waitForFunction(s=>document.querySelectorAll(s).length===8,{},fig)
    assert.equal((await page.$$('.coach-agent-content .coach-scene')).length,1)
    const texts = await page.$$eval(sceneRoot, els => els.map(e=>e.innerText))
    assert.match(texts[0],/这两个时刻高度不同/)
    assert.match(texts[1],/斜率的值越大，函数图像就越陡/)
    assert.equal(texts.at(-2).trim(), '看清输入。再看输出。保留 **示例。**后文。')
    assert.match(texts.at(-1),/每个输出只能有一个输入/)
    assert.equal((await page.$$(fig+' .scene-view')).length,10)
    assert.equal((await page.$$(fig+' [data-mark="arrow"]')).length,2)
    assert.equal((await page.$$(fig+' [data-mark="text"]')).length,1)
    const read = () => page.$$eval(fig+' output',els => els.map(el=>[Number(el.dataset.value),Number(el.querySelector('[data-result]').dataset.result)]))
    assert.deepEqual(await read(),[[3,12],[1,3],[2,6],[0,0],[0.5,1.00005],[0.05,1],[3,12]])
    const detail = await page.$$eval(fig, nodes => {
      const ys = [...nodes[5].querySelectorAll('.axis text[text-anchor="end"]')].slice(1).map(n=>n.textContent)
      const dot = nodes[6].querySelector('.dot').getBoundingClientRect()
      const plot = nodes[6].querySelector('svg.scene-view').getBoundingClientRect()
      return { distinct: ys.length >= 2 && new Set(ys).size === ys.length, inside: dot.top > plot.top && dot.bottom < plot.bottom }
    })
    assert.deepEqual(detail,{distinct:true,inside:true})
    // Pressing a moving point must use both coordinates, not jump to the time
    // represented by its horizontal fraction of the card.
    const dot = await page.$eval(fig+' .scene-view:first-child .dot', n=>{
      const r=n.getBoundingClientRect()
      return {x:r.left+r.width/2,y:r.top+r.height/2}
    })
    await page.mouse.click(dot.x,dot.y)
    assert.deepEqual((await read())[0],[3,12])
    await page.click(fig+' .pin')
    await page.focus(range)
    const quarter = () => page.keyboard.down('Shift').then(()=>page.keyboard.press('ArrowRight')).finally(()=>page.keyboard.up('Shift'))
    await quarter()
    assert.deepEqual((await read())[0],[6,22])
    await quarter()
    const snapshot = await read()
    assert.ok(Math.abs(snapshot[0][1]-12)<1e-8)
    assert.equal(snapshot[0][0],9)
    assert.deepEqual(snapshot.at(-1),[3,12])
    assert.match(await page.$eval(fig+' .pinned',el=>el.innerText), /3.*12/)
    await page.click(fig+' .reset')
    assert.deepEqual((await read())[0],[3,12])
    await page.click(fig+' [data-play]')
    await page.waitForFunction(sel=>Number(document.querySelector(sel)?.value)>3.05,{},range)
    await page.click(fig+' [data-play]')
    const pos = await page.$eval(fig+' svg.scene-view:nth-child(2)', n=>{
      const r=n.getBoundingClientRect()
      return {x:r.left+r.width*(56+310/2)/390,y:r.top+r.height/2}
    })
    await page.mouse.click(pos.x,pos.y)
    assert.deepEqual((await read())[0],[6,22])
    assert.ok(await page.$$eval(fig, els=>els.every(e=>e.scrollWidth<=e.clientWidth+1 && !/NaN|Infinity/.test(e.innerHTML))))
    await page.reload()
    await page.waitForFunction(s=>document.querySelectorAll(s).length===8,{},fig)
    assert.deepEqual((await read())[0],[3,12])
    assert.equal(await page.$(fig+' .pinned'),null)
    await page.click(fig+' [data-play]')
    await revoke()
    await page.waitForFunction(s=>!document.querySelector(s),{},fig)
    assert.match(await page.$eval(sceneRoot,n=>n.innerText), /这两个时刻高度不同/)
    assert.deepEqual(failures,[])
  })

  test(name+' · 不改错句，无授权或声明损坏时保留正文，既有静态图和作答卡优先', {skip, timeout:35000}, async t => {
    const show = explained(moving)
    const attack = s => explained({param:['t',0,1],views:[{marks:[['plot',s]]}]})
    const invalid = [
      'window.alert(1)','t.constructor','foo(42)','sqrt(-1)','1/(t-0.123)','2^99999',
      '('.repeat(20)+'1'+')'.repeat(20),'1+'.repeat(36)+'t','z','1e309',
    ].map(s=>[sceneQuestion,attack(s)])
    const broken = show.replace(',"param":', ',\n"param":') + '\n\n原有说明。'
    const pretty = words + "\n\n[xy1-scene-inline]: #xy '" + JSON.stringify({ type:'scene',
      param:['t',0,1,0.5],views:[{marks:[['plot','t*t']]}],title:'Distance over time.' }, null, 2) + "'\n\n原有说明。"
    const split = show + '\n\n原有说明。'
    const data = '{"points":[{"x":0,"y":0}]}'
    const samples = [
      ...invalid,
      [sceneQuestion, explained({param:['t',0,160,0.5],views:[{axes:['x','y'],marks:[['plot','sin(pi*t)']]}]})],
      [sceneQuestion, broken],
      [sceneQuestion, pretty],
      [sceneQuestion, split, {agentUi:agentUi(step, split.indexOf('"param"'))}],
      [sceneQuestion, show+'\n\n'+data],
      [sceneQuestion, show+'\n\n'+'```json\n'+data+'\n```'],
      [sceneQuestion, explained({...moving,onload:'alert(1)'})],
      [sceneQuestion, explained({...moving,title:'<iframe src=bad>'})],
      [sceneQuestion, explained({...moving,let:{x:'y',y:'x'}})],
      [sceneQuestion, explained({...moving,param:['t',3,3]})],
      [sceneQuestion, explained({...moving,views:[{marks:[['circle',0,0,'(t-0.123)^2']]}]})],
      [sceneQuestion, explained({...moving,views:[{marks:[['image','https://example.invalid/']]}]})],
      [sceneQuestion, explained({...moving,title:'长'.repeat(1100)})],
      [sceneQuestion, show.slice(0,-4)],
      [sceneQuestion, show.replace('"type":','"type":"scene","type":')],
      [sceneQuestion, show+'\n\n'+declaration(moving)],
      [sceneQuestion, show+'\n\n~~~geometry\nA=point(0,0)\n~~~'],
      [sceneQuestion, words+"\n\n[xy1-fn-inline]: #xy '{\"type\":\"function\",\"kind\":\"wheel\",\"period\":12,\"radius\":10,\"low\":2}'"],
      ['只给我一点提示，不要告诉我答案。',show],
      ['不要画图。',show],
      ['我不想看图，解释一下原因。',show],
      ['只要一个简短的提示',show],
      ['这题我只要一个小提示。',show],
      ['不画图，讲讲这个过程。',show],
      ['只给我文字',show],
      ['这次只用文字讲。',show],
      [sceneQuestion,show,{status:'stopped',contentType:'process_stopped'}],
      [sceneQuestion,show+'\n\n[AI_COACH_QUESTION]{"type":"true_false","id":"q1","stem":"正确吗？"}[/AI_COACH_QUESTION]'],
      [sceneQuestion,show,{agentUi:agentUi({type:'choice',purpose:'practice',prompt:'选一个',options:[{id:'a',label:'是'},{id:'b',label:'否'}]})}],
    ]
    const {page,failures} = await openScenes(t,wrong,samples)
    await page.waitForSelector('.coach-agent-content')
    assert.equal(await page.$('.coach-scene, .coach-function, .coach-prose iframe, .coach-prose script'),null)
    const prose = await page.$$eval(sceneRoot,nodes=>nodes.map(node=>node.innerText))
    assert.equal(prose.filter(text => text.includes('原有说明。')).length,3)
    assert.equal((await page.$$(sceneRoot+' .math-diagram:not(.geometry-diagram)')).length,2)
    assert.equal((await page.$$(sceneRoot+' .geometry-diagram')).length,1)
    assert.ok(prose.length >= samples.length)
    assert.doesNotMatch(prose.join(''), /"param"|"marks"|"views"|Distance over time/)
    // A native presentation can split one message into two text segments.
    for (const text of prose) {
      if (text.trim()==='原有说明。') continue
      assert.match(text,/这两个时刻高度不同/)
      assert.doesNotMatch(text,/xy1-|#xy|正在核对实验|实验信息不完整/)
    }
    assert.deepEqual(failures,[])
  })
}
