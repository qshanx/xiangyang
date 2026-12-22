import { desktopWidth } from './desktop-cases.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'

const content = String.raw`# 数据分析

## 离散程度

### 方差怎么算

#### 公式

##### 计算

###### 检查

先求**平均数**，再算离差平方和。
每一步分别计算，最后除以数据个数。

$$\bar{x}=4$$

$$s^2=\frac{(2-4)^2+(4-4)^2+(6-4)^2}{3}$$

因此，最终答案是：

$$\boxed{s^2=\frac{8}{3}}$$

> **重要结论：** 平移不改变方差。

1. 求平均数
2. 计算离差

- 核对单位

| 样本编号 | 第一组 | 第二组 | 第三组 | 第四组 | 第五组 | 第六组 |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | 12345.67 | 16.5 | 23.4 | 12.3 | 45.6 | 78.9 |

| 名称 | 测量说明和样本编号（同一组实验记录应当使用相同的编号） |
| --- | --- |
| 样本 | MeasurementSeriesWithAVeryLongContinuousIdentifierWithoutAnySpaces123456789012345678901234567890 |
| 面积 | $a^2$ |

句中的 $x\to ax+b$ 保持行内。

$$s^2=\frac{(x_1-\bar{x})^2+(x_2-\bar{x})^2+\cdots+(x_n-\bar{x})^2}{n}$$`
const skip = !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH

test('英语原题保留原卷跳号，订正表突出标志词并可刷新读回', {skip, timeout:60000}, async () => {
  const {default:puppeteer} = await import('puppeteer-core')
  const browser = await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']})
  try {
    const page = await browser.newPage()
    await page.setViewport({width:1440,height:1000})
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'english-correction-fixture'))
    const source = [
      '1. I ____ to the library yesterday.',
      '3. She ____ her work already.',
    ].join('\n')
    const correction = [
      '| 原题号 | 正确答案 | 标志词 | 简要理由 |',
      '| --- | --- | --- | --- |',
      '| 1 | went | **yesterday** | 用过去时 |',
      '| 3 | has finished | **already** | 语境表明动作已完成 |',
    ].join('\n')
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      let data = []
      if (path === '/api/auth/me') data = {activeRole:'student',availableRoles:['student']}
      if (path === '/api/student/account') data = {name:'预览学生',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
      if (path.endsWith('/coaching')) {
        const question = {type:'fill_blank',subject:'英语',title:source,userAnswer:'go; finish',options:[],hasSourceImage:false}
        const learningMap = {content:correction,recordedAt:'2026-10-01T00:00:00Z'}
        data = path.includes('/photo-study/')
          ? {sessionId:'english-layout',wrongQuestionId:null,version:1,phase:'guide',question,messages:[],learningMap}
          : {
            wrongQuestionId:1, question, messages:[], learningMap,
            conversation:{sessionId:'english-layout',revision:1,stage:'guide',drafts:{},collection:{status:'idle',through:0},messages:[]},
          }
      }
      void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    const assertReview = async (stemSelector) => {
      await page.waitForSelector('.learning-map table', {visible:true})
      const result = await page.evaluate((selector) => {
        const source = document.querySelector(selector).innerText.replace(/\s+/g, ' ').trim()
        const rows = [...document.querySelectorAll('.learning-map table tbody tr')]
        const clue = rows[0].querySelector('strong')
        return {
          source,
          answers:rows.map(row => [...row.cells].slice(0,2).map(cell => cell.innerText.trim())),
          highlighted:Number(getComputedStyle(clue).fontWeight) >= 700 && getComputedStyle(clue).color !== getComputedStyle(clue.parentElement).color,
        }
      }, stemSelector)
      assert.deepEqual(result, {
        source:'1. I ____ to the library yesterday. 3. She ____ her work already.',
        answers:[['1','went'],['3','has finished']],
        highlighted:true,
      })
    }
    for (const [path, stemSelector] of [
      ['/student/ai-teacher/wrong-question/1', '.source-title'],
      ['/student/photo-study/sessions/english-layout', 'aside details .rich-copy'],
    ]) {
      await page.goto(process.env.TEST_BASE_URL + path)
      await assertReview(stemSelector)
      await page.reload({waitUntil:'domcontentloaded'})
      await assertReview(stemSelector)
    }
  } finally { await browser.close() }
})

// Actual Vue routes and CSS; synthetic API replies isolate presentation from model variability.
for (const surface of ['ordinary', 'wrong']) {
 test(`AI 教练公式排版 ${surface}：独立公式、结论框和窄屏滚动`, {skip, timeout:60000}, async()=>{
  const {default:puppeteer}=await import('puppeteer-core')
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']})
  try {
   const page=await browser.newPage()
   await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','formula-layout-fixture'))
   await page.setRequestInterception(true)
   page.on('request',request=>{
    const path=new URL(request.url()).pathname
    if(!path.startsWith('/api/'))return void request.continue()
    let data=[]
    if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
    if(path==='/api/student/account')data={name:'预览学生',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
    if(path.endsWith('/available-ai-models'))data=[{id:1,label:'测试教练'}]
    if(path.endsWith('/chat-sessions'))data=[{id:1,title:'方差计算',selectedKbIds:'[]'}]
    if(path.endsWith('/messages'))data=[{role:'assistant',content}]
    if(path.endsWith('/coaching'))data={wrongQuestionId:1,question:{type:'short_answer',subject:'数学',title:'求 2、4、6 的方差。',userAnswer:'',options:[]},messages:[],conversation:{sessionId:'layout',revision:1,stage:'guide',drafts:{},collection:{status:'idle',through:0},messages:[]},learningMap:{content,recordedAt:'2026-10-01T00:00:00Z'}}
    void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   })
   const selector=surface==='ordinary'?'.message-row.assistant .msg-text':'.learning-map .rich-copy'
   for(const width of [1920, 1440, 1280, 1024, 768, 390, 320].filter(desktopWidth)){
    await page.setViewport({width,height:1000})
    await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher${surface==='ordinary'?'?session=1':'/wrong-question/1'}`)
    await page.waitForSelector(`${selector} .katex-display`)
    const result=await page.$eval(selector,el=>{
     const quote=el.querySelector('blockquote'),formula=el.querySelector('.katex-display'),strong=el.querySelector('strong')
     return {formulas:el.querySelectorAll('.katex-display').length,lineBreaks:el.querySelectorAll('br').length,font:parseFloat(getComputedStyle(el).fontSize),bold:Number(getComputedStyle(strong).fontWeight),quoteBorders:['borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth'].map(key=>parseFloat(getComputedStyle(quote)[key])),overflow:getComputedStyle(formula).overflowX,formulaAlign:getComputedStyle(formula).textAlign,fits:el.scrollWidth<=el.clientWidth+1,pageFits:document.documentElement.scrollWidth<=innerWidth,errors:el.querySelectorAll('.katex-error').length,boxed:el.innerHTML.includes('\\boxed'),longFormulaScrollable:[...el.querySelectorAll('.katex-display')].some(f=>f.scrollWidth>f.clientWidth)}
    })
    const reading = await page.$eval(selector, el => {
      const style = query => getComputedStyle(el.querySelector(query))
      const table = el.querySelector('table')
      const notes = el.querySelectorAll('table')[1]
      const cell = table.querySelector('td:nth-child(2)')
      const range = document.createRange()
      range.selectNodeContents(cell)
      table.scrollLeft = 50
      const moved = table.scrollLeft > 0
      table.scrollLeft = 0
      return {
        leading: ['p','li'].map(tag => parseFloat(style(tag).lineHeight) / parseFloat(style(tag).fontSize)),
        headings: ['h1','h2','h3','h4','h5','h6'].map(tag => parseFloat(style(tag).fontSize)),
        weights: ['h1','h2','h3','h4','h5','h6','th','td','strong'].map(tag => Number(style(tag).fontWeight)),
        cell: [style('td').fontSize,style('td').padding,style('th').borderBottomWidth],
        markers: ['ol li','ul li'].map(tag => style(tag).listStyleType),
        lines: range.getClientRects().length,
        wideOverflow: table.scrollWidth - table.clientWidth,
        notesOverflow: notes.scrollWidth - notes.clientWidth,
        math: notes.querySelectorAll('td .katex').length,
        moved,
      }
    })
    assert.deepEqual(reading.leading, [1.75,1.75])
    assert.deepEqual(reading.headings, width <= 768 ? [23,20,18,17,16,15] : [26,22,20,18,16,15])
    assert.deepEqual(reading.weights, [700,700,600,600,600,600,700,400,700])
    assert.deepEqual(reading.cell, width <= 768 ? ['14px','8px 10px','1px'] : ['15px','10px 14px','1px'])
    assert.deepEqual(reading.markers, ['decimal','disc'])
    assert.equal(reading.lines, 1)
    assert.equal(reading.math, 1)
    assert.equal(reading.notesOverflow, 0, JSON.stringify({width, reading}))
    if (width >= 1280) assert.equal(reading.wideOverflow, 0, JSON.stringify({width, reading}))
    if (width <= 390) assert.ok(reading.moved, 'wide table scrolls independently')
    assert.equal(result.formulas,4)
    assert.ok(result.lineBreaks>=1,'authored line breaks survive')
    assert.ok(result.font>=16,'phone and desktop copy stays readable')
    assert.ok(result.bold>=700,JSON.stringify(result))
    assert.ok(result.quoteBorders.every(border=>border>=1),'conclusion has all four borders')
    assert.equal(result.overflow,'auto')
    assert.equal(result.formulaAlign,'center')
    assert.ok(result.fits&&result.pageFits,'long formulas scroll internally without widening the page')
    assert.equal(result.errors,0)
    assert.ok(result.boxed)
    if(width===320)assert.ok(result.longFormulaScrollable,'long formula is scrollable on narrow phones')
    if(process.env.CAPTURE_SCREENSHOTS)await page.screenshot({path:`${process.env.CAPTURE_SCREENSHOTS}/formula-${surface}-${width}.png`})
   }
  }finally{await browser.close()}
 })
}
