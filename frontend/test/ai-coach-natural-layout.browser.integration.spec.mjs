import test from 'node:test'
import assert from 'node:assert/strict'

const skip = !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH
const question = '我分不清平移和旋转，怎么判断？'
const definitions = '- **平移**：整体移动，方向不变。\n- **旋转**：绕固定点或轴转动。'
const table = '| 物体 | 判断 | 理由 |\n| --- | --- | --- |\n| 推拉窗 | 平移 | 直线移动 |\n| 指针 | 旋转 | 绕中心 |\n| 风车 | 旋转 | 绕轴 |\n| 电梯 | 平移 | 上下移动 |'
const answer = definitions + '\n\n' + table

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
    let allowed = true
    await page.setRequestInterception(true)
    page.on('request', req => {
      const path = new URL(req.url()).pathname
      if (!path.startsWith('/api/')) return void req.continue()
      const serverTime = Date.now()
      const model = { id:1, label:'合成模型' }
      let data = []
      if (path.endsWith('/coach-components')) data = {learning:allowed, wrong:false, version:'03c-components-v1', serverTime, expiresAt:serverTime+120000, refreshAfterMs:60000}
      if (path.endsWith('/auth/me')) data = {activeRole:'student', availableRoles:['student']}
      if (path.endsWith('/student/account')) data = {name:'示例',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
      if (path.endsWith('/available-ai-models')) data = [model]
      if (path.endsWith('/chat-sessions')) data = [{id:1,title:'图形运动',selectedModel:model,selectedKbIds:'[]',updatedAt:'2026-12-17T00:00:00Z'}]
      if (path.endsWith('/messages')) data = messages
      void req.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(process.env.TEST_BASE_URL + '/student/ai-teacher?session=1')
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
    await page.evaluate(text => window.write(text),answer)
    await page.waitForSelector('.assistant[data-status="streaming"] table')
    assert.equal(await page.$('.assistant[data-status="streaming"] [class*="xy-"]'),null)
    await page.evaluate(() => window.write(''))
    await page.waitForFunction(() => document.querySelectorAll('.assistant .xy-compare').length === 3)
    allowed = false
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.waitForFunction(() => !document.querySelector('.assistant .xy-table, .assistant .xy-compare, .assistant .xy-list'))
    assert.equal(await page.$$eval('.assistant table', tables => tables.length),7)
    await capture('plain')
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})
