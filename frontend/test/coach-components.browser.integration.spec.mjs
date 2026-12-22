import { desktopRows } from './desktop-cases.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'

const skip = !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH
const viewports = desktopRows([[1920,1080], [1440,900], [1280,800], [1024,768], [768,1024], [390,844], [320,720]])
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
  if (saved?.theme) await page.evaluateOnNewDocument(theme => localStorage.setItem('xy-student-style-theme',theme),saved.theme)
  if (saved) await page.evaluateOnNewDocument(installStream, wrong)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const stage = saved?.stage || 'explain'
    const messages = saved?.history || [
      {id:1,role:'user',content:input,stage,status:'complete',requestId:stage==='guide'&&!saved?.ordinary?'learning-map-1':'req'},
      {id:2,role:'assistant',content:saved?.content ?? content,stage,status:saved?.status || 'complete',replyTo:1,agentUi:saved?.agentUi},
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
    if (path.endsWith('/coaching')) data={wrongQuestionId:1,learningMap:saved?.ordinary && stage==='guide' ? {content:'已生成的学习地图。'} : undefined,question:{title:'正方形有哪些特点？',userAnswer:'待补充',options:[],subject:'数学'},messages:[],conversation:{sessionId:'synthetic',revision:1,stage,drafts:{},collection:{status:'idle',through:0},messages}}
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

const marks = '| 科目 | 得分 | 满分 | 说明 |\n| --- | --- | --- | --- |\n| 数学 | 78 | 100 | 继续努力 |\n| 化学 | **68** | 100 | 未达标 |'
const ask = '这次数学78分，化学68分。请列成表，把化学的分数标绿。'
for (const coach of ['learning', 'wrong']) {
  test(coach + ' · 智能少年蓝桌面对话按本轮要求只标分数，刷新、复制保留原值', {skip}, () => run(async browser => {
    const {page, close} = await openCoach(browser, coach, marks, coach, ask, {theme:'smart-blue'})
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await page.waitForSelector('.assistant .xy-auto-table')
      await page.waitForSelector('.assistant .answer-table-tools button')
      const actual = await page.evaluate(() => {
        const style = selector => getComputedStyle(document.querySelector(selector))
        const cells = Array.from(document.querySelectorAll('.assistant tbody td'))
        const color = cell => getComputedStyle(cell.querySelector('strong') || cell).color
        return {
          ink:style('.assistant .coach-prose').color,
          paper:style('.chat-main, .wrong-coach .conversation').backgroundColor,
          bubble:style('.user .msg-bubble, .wrong-coach .message.user').backgroundColor,
          target:color(cells[5]), other:new Set(cells.filter((_,i)=>i!==5).map(color)).has(color(cells[5])),
          values:cells.map(cell=>cell.textContent),
        }
      })
      assert.deepEqual(actual, {
        ink:'rgb(25, 27, 31)', paper:'rgb(255, 255, 255)', bubble:'rgb(230, 241, 255)',
        target:'rgb(20, 113, 73)', other:false,
        values:['数学','78','100','继续努力','化学','68','100','未达标'],
      })
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:text=>{window.tableText=text}}}))
      await page.click('.assistant .answer-table-tools button')
      assert.equal(await page.evaluate(()=>window.tableText),'科目\t得分\t满分\t说明\n数学\t78\t100\t继续努力\n化学\t68\t100\t未达标')
    }
    await close()
  }))

  test(coach + ' · 有来源的成绩才补柱状图，分组和知识树复用现有结构', {skip, timeout:45000}, () => run(async browser => {
    const scores = '| 学科 | 分数 |\n| --- | --- |\n| 数学 | 78 |\n| 化学 | 68 |'
    const graph = '数学78分，化学68分，画柱状图，化学分数标绿'
    for (const [input, content, chartCount, markCount, tableCount=1] of [
      [graph, scores, 1, 2],
      [graph, table('gradechart','striped',scores), 1, 2],
      [graph.replace('78','7 8'), scores, 0, 1],
      [graph.replace('78','7:8'), scores, 0, 1],
      ['化学成绩标绿', scores.replace('68','`68`'), 0, 0],
      ['化学分数标绿', scores + '\n\n' + scores, 0, 0, 2],
      ['数学：78 分，化学：68 分，画柱状图，用绿色标出化学分数', scores, 1, 2],
      ['把化学那分数标个绿色', scores.replace('| 数学 | 78 |\n',''), 0, 1],
      ['把化学的分数标为绿色，数学不要调整', scores, 0, 1],
      ['用绿色标出化学实验的次数', scores, 0, 0],
      ['化学分数标绿色还是红色？', scores, 0, 0],
      [graph, scores.replace('68','88'), 0, 0],
      ['英语80分，' + graph, scores, 0, 1],
      ['只要表格，不要柱状图，化学分数不要标绿', scores, 0, 0],
      ['化学分数标绿', scores + '\n| 化学 | 75 |', 0, 0],
      ['把化学分数标绿', table('grades','striped',scores), 0, 1],
      ['把化学分数标绿', '本次成绩如下。\n\n' + table('one','striped',scores) + '\n\n请核对。', 0, 1],
      ['把化学分数标绿', table('one','striped',scores) + '\n\n' + table('two','striped',scores), 0, 0, 2],
      ['数学78分，化学68分，我先补哪门？化学分数标绿。', scores, 0, 1],
    ]) {
      const {page, close} = await openCoach(browser, coach, content, coach, input)
      await page.waitForSelector('.assistant .xy-table')
      assert.deepEqual(await page.$eval('.assistant .coach-prose', root => [
        root.querySelectorAll('.xy-plot.xy-bar').length, root.querySelectorAll('.xy-mark-green').length,
        root.querySelectorAll('table').length,
      ]), [chartCount, markCount, tableCount], input)
      await close()
    }
    const nested = '- 物质\n  - 纯净物\n    - 化合物\n  - 混合物'
    const {page,close} = await openCoach(browser, coach, nested, coach, '整理成知识树')
    await page.waitForSelector('.assistant .xy-tree')
    assert.equal(await page.$$eval('.assistant .xy-tree li', nodes=>nodes.length), 4)
    await close()
  }))
}

for (const coach of ['learning', 'wrong']) {
  test(coach + ' · 不指定格式时按回答结构呈现，简答、仅提示和格式拒绝优先', {skip,timeout:45000}, () => run(async browser => {
    const relation = '- **蒸发**：液体表面发生汽化。\n- **沸腾**：内部和表面同时发生汽化。'
    const data = '| 科目 | 得分 |\n| --- | --- |\n| 物理 | 83 |\n| 生物 | 74 |\n| 数学 | 91 |'
    const source = '物理83分，生物74分，数学91分，时间不多，先补哪一科更有用？'
    const order = '1. 先展开括号。\n2. 合并一次项。\n3. 代回原式检查。'
    const sorted = '| 科目 | 成绩 | 顺序 |\n| --- | --- | --- |\n| 数学 | **91分** | 1 |\n| 物理 | 83分 | 2 |\n| 生物 | 74分 | 3 |'
    const changedOrder = '这回物理 83 分、数学 91 分、生物 74 分。复习时间有限，精力先花在哪儿？'
    const tree = '- 生物\n  - 动物\n    - 鱼类\n  - 植物'
    for (const [q, answer, selector, count] of [
      ['蒸发和沸腾是一回事吗？',relation, '.xy-contrast',2],
      ['蒸发和沸腾是一回事吗？不要卡片。',relation, '.xy-contrast',0],
      ['我在哪一步出错了？',order, 'ol.xy-items > li',3],
      ['它们分别属于哪一类？',tree, 'ul.xy-tree',1],
      [changedOrder, sorted, '.xy-bar', 1],
      [changedOrder.replace('83 分','83.0 分'), sorted, '.xy-bar', 0],
      [changedOrder.replace('物理 83','物理 38'), sorted, '.xy-bar', 0],
      [changedOrder.replace('数学','物理'), sorted, '.xy-bar', 0],
      [changedOrder.replace('。','、历史92分。'), sorted, '.xy-bar', 0],
      [changedOrder, sorted.replace('生物','数学'), '.xy-bar', 0],
      [changedOrder + '不用任何图表。', sorted, '.xy-plot', 0],
      [changedOrder + '只用纯文本。', sorted, '.xy-bar', 0],
      [changedOrder + '只需要表格。', sorted, '.xy-bar', 0],
      [changedOrder + '不要表格。', sorted, '.xy-table', 0],
      ['我哪里出了问题？','1. 首先找出错误。\n   - 检查括号\n2. 再验证其他项。','ol.xy-items > li',2],
      [source,data,'.xy-bar',1],
      [source + '只用表格。',data,'.xy-bar',0],
      [source + '不需要图。',data,'.xy-bar',0],
      ['哪门分低？',data,'.xy-bar',0],
      ['哪门分低？', '生物。','[class*="xy-"]',0],
      ['能给我一点提示吗？', order,'.xy-items',0],
    ]) {
      const {page,close}=await openCoach(browser,coach,answer,coach,q)
      await page.waitForSelector('.assistant .coach-prose')
      if(count) await page.waitForSelector('.assistant .coach-prose '+selector)
      assert.equal(await page.$$eval('.assistant .coach-prose '+selector,nodes=>nodes.length),count,q)
      await close()
    }
  }))
}

for (const coach of ['learning', 'wrong']) {
  test(coach + ' · 颜色仅落在与本轮可核对的唯一成绩上，错列或歧义不标色', {skip,timeout:45000}, () => run(async browser => {
    const source = '科目|分数\n数学|78\n化学|68\n把化学分数标绿'
    const wrong = marks.replace('68','88')
    const escaped = '| 项目\\|数值\\|总量 | 单位\\|说明\\|状态 |\n|---|---|\n| 化学 | 68 |'
    const actual = []
    for (const [q,answer] of [
      ['化学考了68分，化学分数标绿',wrong],
      ['化学考了68分，化学分数标绿',marks],
      [source,wrong], [source,marks],
      ['分数|学科|满分\n68|化学|100\n把化学分数标绿',marks],
      ['化学6 8分，化学分数标绿',marks],
      ['化学上次88分，这次68分，化学分数标绿',wrong],
      ['化学分数标绿',escaped],
    ]) {
      const {page,close} = await openCoach(browser,coach,answer,coach,q)
      await page.waitForSelector('.assistant table', {timeout:4000})
      actual.push(await page.$$eval('.assistant .xy-mark-green', nodes=>nodes.map(n=>n.textContent)))
      await close()
    }
    assert.deepEqual(actual,[[],['68'],[],['68'],['68'],[],[],[]])
  }))

  test(coach + ' · 同次 Agent 工具两侧出现成绩表时不跨段推断标色与图表', {skip,timeout:30000}, () => run(async browser => {
    const lead = marks + '\n\n'
    const agentUi = {version:1,presentations:[{
      id:'audit',version:1,status:'active',afterTextOffset:lead.length,layout:'stack',submissions:[],
      blocks:[{id:'note',type:'steps',title:'检查',items:[{title:'核对',description:'确认分数。'}]}],
    }]}
    for (const tail of [marks, table('later','striped',marks.replace('68','88'))]) {
      const {page,close}=await openCoach(browser,coach,lead+'\n\n'+tail,coach,'数学78分，化学68分，画柱状图，化学分数标绿',{agentUi})
      await page.waitForSelector('.coach-agent-content .xy-table')
      assert.deepEqual(await page.$eval('.assistant .coach-agent-content',r=>[
        r.querySelectorAll('table').length,r.querySelectorAll('.xy-mark-green,.xy-plot').length,
      ]),[2,0])
      await close()
    }
  }))

  test(coach + ' · 正文里的括注术语可以加粗，保留既有粗体、代码、转义与未闭合文本', {skip}, () => run(async browser => {
    const answer = [
      '指针围绕一个**固定点（中心轴）**转动。观察**方向**和**“位置”**的变化。',
      '看**甲**变化（速度）**乙**。**电流（I）**通过导线。',
      '`**原文（示例）**示范` 与 \\*\\*原样（保留）\\*\\*显示。',
      '最大的**“提升空间”**。这是**重点**之一。按照**“错误类型”**（概念或计算）分类。',
      '**尚未闭合（术语）',
    ].join('\n\n')
    const {page,close}=await openCoach(browser,coach,answer)
    const v=await page.$eval('.assistant .coach-prose',root=>({
      strong:[...root.querySelectorAll('strong')].map(n=>n.innerText),
      text:root.innerText,code:root.querySelector('code')?.innerText
    }))
    assert.deepEqual(v.strong, ['固定点（中心轴）','方向','“位置”','甲','乙','电流（I）','“提升空间”','重点','“错误类型”'])
    assert.equal(v.code,'**原文（示例）**示范')
    assert.ok(v.text.includes('**原样（保留）**显示。') && v.text.includes('**尚未闭合（术语）'))
    await close()
  }))

  test(coach + ' · 指定成绩用列表回答时只标记原分数，不执行模型样式', {skip,timeout:45000}, () => run(async browser => {
    const input = '数学78分、化学68分、语文95分、英语86分。列出我的各科成绩，把化学那分数标个绿色。'
    const list = '*   **语文**：95分\n*   **英语**：86分\n*   **数学**：78分\n*   **化学**：'
    const literal = '<span style="color:green;">68分</span>'
    for (const [q,answer,green,blocked] of [
      [input,list+literal,['68分']],
      [input,list+'68分',['68分']],
      ['把化学分数标绿。','- 化学：88分\n- 化学：**68**分',[]],
      ['把化学分数标绿。','- 化学：**68**分\n- 化学：88分',[]],
      ['把化学分数标绿。','- 化学：88分\n- 化学：68分，目标80分',[]],
      [input,list+'**68**分',['68']],
      [input,list+literal.replace('green','red'),['68分']],
      [input,block('grade',{type:'list',style:'grouped'},list+literal),['68分']],
      [input,marks.replace('**68**',literal),['68分']],
      [input,list+literal.replace('68','88'),[]],
      [input,list+'68分\n*   **化学**：88分',[]],
      [input,list+'68分，目标80分',[]],
      [input,list+'\x60'+literal+'\x60',[],true],
      [input,list+literal.replace('style=', 'onclick="alert(1)" style='),[],true],
      [input.replace('标个绿色','不要标绿'),list+'68分',[]],
    ]) {
      const {page,close}=await openCoach(browser,coach,answer,coach,q)
      const result=await page.$eval('.assistant .coach-prose',root=>({
        marks:[...root.querySelectorAll('.xy-mark-green')].map(el=>el.innerText),
        colors:[...root.querySelectorAll('.xy-mark-green')].map(el=>getComputedStyle(el).color),
        text:root.innerText,unsafe:!!root.querySelector('[style*="color:"],[onclick],.xy-mark-red'),
      }))
      assert.deepEqual(result.marks,green)
      assert.deepEqual(result.colors,green.map(()=>'rgb(20, 113, 73)'))
      assert.equal(result.unsafe,false)
      assert.equal(result.text.includes('<span'),!!blocked)
      assert.ok(result.text.includes(answer.includes('88分') && !answer.includes('68分') ? '88分':'68分'))
      await close()
    }
  }))

  test(coach + ' · 电脑端普通回答的偏好不影响专用题卡附带的原有协议', {skip,timeout:25000}, () => run(async browser => {
    const raw = table('scores','striped',marks)
    const saved = {content:raw}
    const {page,close} = await openCoach(browser,coach,raw,coach,'请给个思路提示。',saved)
    assert.equal(await page.$$eval('.assistant .xy-striped',els=>els.length),0)
    saved.content = raw + '\n\n[AI_COACH_QUESTION]{"id":"q","type":"fill_blank","stem":"一米是几厘米？"}[/AI_COACH_QUESTION]'
    await page.reload()
    await page.waitForSelector('.assistant .xy-striped',{timeout:4500})
    assert.ok(await page.$eval('.assistant .coach-prose',e=>e.innerText.includes('68')&&!e.innerText.includes('[xy')))
    await close()
  }))

  test(coach + ' · 提示、否定提示和拒绝格式在长回答及组件协议前优先', {skip,timeout:45000}, () => run(async browser => {
    const order = '1. 确认已知条件。\n2. 观察两个角。'
    const panel = table('length','full_border',wide)
    const result=[]
    for (const [q,answer] of [
      ['给我一个小提示',order],['请给个思路提示',order],['提示',order],['不要提示，请完整解析',order],
      ['别只给我提示，讲完原理。',order],['不要用表格',panel],['只要提示','补充说明。'.repeat(2500)+'\n\n'+panel],
      ['只用表格。',block('steps',{type:'list',style:'items'},order)],
    ]) {
      const {page,close}=await openCoach(browser,coach,answer,coach,q)
      result.push(await page.$$eval('.assistant .xy-items,.assistant .xy-table',nodes=>nodes.length))
      await close()
    }
    assert.deepEqual(result,[0,0,0,1,1,0,0,0])
  }))
}

test('错题桌面历史图表延迟展开时保留当前变式题位置，翻阅时不拉回', {skip,timeout:25000}, () => run(async browser => {
  const history = []
  for (let i = 0; i < 6; i++) history.push(
    {id:'u'+i,role:'user',stage:'explain',status:'complete',content:'物理83分，生物74分，数学91分，复习先看哪门？'},
    {id:'a'+i,role:'assistant',replyTo:'u'+i,stage:'explain',status:'complete',content:'| 科目 | 得分 |\n|---|---|\n| 物理 | 83 |\n| 生物 | 74 |\n| 数学 | 91 |'},
  )
  history.push({id:'current',role:'assistant',stage:'practice',status:'complete',
    content:'[AI_COACH_QUESTION]{"id":"square","type":"fill_blank","stem":"边长 6 米的正方形，周长是多少米？"}[/AI_COACH_QUESTION]'})
  for (const manual of [false,true]) {
    let grant
    const access = new Promise(resolve=>{ grant=resolve })
    const {page,close}=await openCoach(browser,'wrong','','wrong','',{stage:'practice',history,access:()=>access})
    const field = '[data-message-id="current"] input[aria-label="题卡答案"]'
    await page.waitForSelector(field + ':enabled')
    if (manual) await page.$eval('.conversation',log=>{ log.scrollTop=0 })
    const position = () => page.$eval(field,async input=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const {x,y,width,height}=input.getBoundingClientRect()
      return {y,hit:document.elementFromPoint(x+width/2,y+height/2)===input,scroll:input.closest('.conversation').scrollTop}
    })
    const before = await position()
    assert.equal(before.hit,!manual)
    grant(activeGrant('wrong'))
    await page.waitForSelector('.xy-bar',{timeout:4000})
    const after = await position()
    assert.equal(after.hit,!manual)
    if (manual) assert.equal(after.scroll,0)
    else assert.ok(Math.abs(after.y-before.y)<=1)
    await close()
  }
}))

test('错题讲解自动比较与步骤，提示、练习、无权限和停止时保留原文', {skip, timeout:45000}, () => run(async browser => {
  const content = '- 平移：方向不变。\n- 旋转：绕点转动。\n\n1. 找到对应点。\n2. 观察位置变化。'
  const input = '平移和旋转怎么区分？分步骤说明。'
  for (const [q, stage, flags, status, count] of [
    [input, 'explain', 'wrong', 'complete', 2],
    [input, 'guide', 'wrong', 'complete', 2],
    [input + '只给提示。', 'explain', 'wrong', 'complete', 0],
    [input + '提示一下，不要说答案。', 'explain', 'wrong', 'complete', 0],
    [input, 'practice', 'wrong', 'complete', 0],
    [input, 'explain', 'learning', 'complete', 0],
    [input, 'explain', 'wrong', 'stopped', 0],
  ]) {
    const {page,close} = await openCoach(browser, 'wrong', content, flags, q, {stage, status, ordinary:true})
    assert.equal(await page.evaluate(()=>window.opens.length),0)
    const answer = '.messages .assistant .coach-prose'
    await page.waitForSelector(answer)
    if (count) await page.waitForSelector(answer + ' .xy-compare')
    assert.deepEqual(await page.$eval(answer,root=>[
      root.querySelectorAll('.xy-compare .xy-card').length, root.querySelectorAll('.xy-items > li').length,
      root.textContent.includes('观察位置变化'),
    ]), [count, count, true], q + stage + flags + status)
    await close()
  }
}))

test('自然排版只用学生当轮的完整结构化数据，不猜成绩或改状态', {skip, timeout:45000}, () => run(async browser => {
  const report = '| 项目 | 数值 | 总量 | 单位 | 说明 | 状态 |\n|---|---|---|---|---|---|\n| 数学 | 78 | 100 | 分 | — | 正常 |\n| 化学 | 68 | 100 | 分 | 核对 | 注意 |'
  const series = '| 时间 | 数值 | 单位 |\n|---|---|---|\n| 2026-01 | 8 | 次 |\n| 2026-02 | 10 | 次 |'
  for (const [kind, data, instruction] of [
    ['.xy-metrics', report, '整理成指标卡，化学分数标绿'],
    ['.xy-line', series, '画折线图'],
    ['.xy-pie', series.replace('时间','类别').replace('2026-01','甲').replace('2026-02','乙'), '画饼图'],
  ]) {
    const output = '### 练习记录\n\n' + data
    const req = instruction + '\n练习记录\n' + data
    for (const valid of [true, false]) {
      const {page,close} = await openCoach(browser,'learning',output,'learning',valid ? req : req.replace('练习记录','其他数据'))
      await page.waitForSelector('.xy-auto-table')
      assert.equal(await page.$$eval('.assistant ' + kind, nodes=>nodes.length), valid ? 1 : 0)
      if (kind === '.xy-metrics' && valid) {
        assert.equal(await page.$eval('.xy-auto-table td.xy-mark-green',node=>node.textContent),'68')
        assert.deepEqual(await page.$eval('.xy-metric:last-child',node=>[
          node.querySelector('.xy-amount.xy-mark-green')?.textContent, node.querySelector('.xy-status')?.textContent,
        ]),['68','注意'])
      }
      await close()
    }
  }
}))

test('分组清单保留项目，现有 Agent 工具前后仍按原顺序显示', {skip, timeout:45000}, () => run(async browser => {
  const lead = '- 先看题干\n- 再找条件\n\n'
  const tail = '\n\n' + marks
  const agentUi = {version:1,presentations:[{
    id:'steps',version:1,status:'active',afterTextOffset:lead.length,layout:'stack',submissions:[],
    blocks:[{id:'flow',type:'steps',title:'检查',items:[{title:'观察',description:'核对已知条件。'}]}],
  }]}
  for (const coach of ['learning','wrong']) {
    const {page,close} = await openCoach(browser,coach,lead + tail,coach,'做一份分组清单，化学分数标绿。',{agentUi})
    await page.waitForSelector('.coach-agent-content .xy-mark-green')
    assert.deepEqual(await page.$eval('.assistant .coach-agent-content',root=>[...root.children].map(el=>
      el.querySelectorAll('ul.xy-grouped li').length === 2 ? 'list' : el.innerText.includes('核对已知条件') ? 'steps' : el.querySelector('table') ? 'table' : 'other'
    )),['list','steps','table'])
    await close()
  }
}))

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
    const source = 'x^2-14x+49=(x^2-14x+49)+49-49=(x^2-2\\times7\\times x+7^2)+49-49=(x-7)^2+49-49=(x-7)^2=(x-7)(x-7)'
    const cards = block('pair', { type: 'cards', kind: 'contrast', layout: 'compare' },
      '### 直接识别\n\n使用完全平方公式。\n\n---\n\n### 配方法\n\n先补项，再减去同一项。\n\n$$' + source + '$$')
    const { page, close } = await openCoach(browser, coach, cards)
    const display = '.assistant .xy-compare .xy-card:nth-child(2) .katex-display'
    await page.waitForSelector(display)
    assert.ok(await page.$eval(display, el => el.scrollWidth > el.clientWidth), '测试公式必须宽于对比卡的可视区域')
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

async function sendOrdinary(page, coach, question = '说明一下') {
  const wrong = coach === 'wrong'
  await page.type(wrong ? 'textarea[aria-label="给教练的消息"]' : '.chat-input', question)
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
    const user = {id:'u',role:'user',content:body.message || body.content || body.text,status:'complete',stage:'explain',requestId:key}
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
  test(coach + ' · 只在收到完整分数后标色，流式普通列表不闪标签或提前强调', {skip,timeout:30000}, () => run(async browser => {
    const {page,close}=await openCoach(browser,coach,'上一轮。',coach,'上一个问题',{})
    await sendOrdinary(page,coach,'这次化学68分，把化学分数标绿。')
    await page.evaluate(()=>window.feed('成绩如下：\n\n* **化学**：<spa',false))
    await page.waitForFunction(()=>document.body.innerText.includes('化学：') || document.body.innerText.includes('成绩如下'))
    const inspect=()=>page.evaluate(()=>{
      const root=[...document.querySelectorAll('.assistant .coach-prose')].at(-1)
      return [root.innerText.includes('化学'),root.innerText.includes('<'),root.querySelector('.xy-mark-green')?.textContent ?? null]
    })
    for (const fragment of ['', 'n style="color:green;">','68分</sp','an>']) {
      if (fragment) await page.evaluate(t=>window.feed(t,false),fragment)
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      assert.deepEqual(await inspect(),[true,false,null])
    }
    await page.evaluate(()=>window.feed('',true))
    await page.waitForSelector('.assistant .xy-mark-green',{timeout:3500})
    assert.deepEqual(await inspect(),[true,false,'68分'])
    assert.equal(await page.evaluate(()=>window.opens.length),1)
    await close()
  }))

  test(coach + ' · 流式及完成后都遵守拒绝格式，保留原表正文', {skip,timeout:30000}, () => run(async browser => {
    const wrong = coach === 'wrong'
    const {page,close} = await openCoach(browser,coach,'前一条回答。',coach,'上一个问题',{})
    const field = wrong ? 'textarea[aria-label="给教练的消息"]' : '.chat-input'
    await page.type(field,'不要用表格，简单说。')
    if (wrong) await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='问教练').click())
    else await page.click('.send-btn')
    await page.waitForFunction(()=>window.opens.length===1)
    await page.evaluate(t=>window.feed(t,false),table('length','full_border',wide)+'\n\n正在说明。')
    await page.waitForFunction(()=>document.body.innerText.includes('正在说明。'))
    const inspect=()=>page.evaluate(()=>{
      const answer=[...document.querySelectorAll('.assistant .coach-prose')].at(-1)
      return [answer.innerText.includes('12.45'),!!answer.querySelector('.xy-table'),answer.innerText.includes('[xy')]
    })
    const during=await inspect()
    await page.evaluate(()=>window.feed('已完成。',true))
    await page.waitForFunction(()=>document.body.innerText.includes('已完成。'))
    assert.deepEqual([during,await inspect()],[[true,false,false],[true,false,false]])
    await close()
  }))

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
  test(coach+' · chart geometry, labels, data alternatives and tree hierarchy across selected widths',{skip,timeout:90000},()=>run(async browser=>{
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
