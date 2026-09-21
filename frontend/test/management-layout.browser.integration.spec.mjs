import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const chrome = process.env.CHROME_EXECUTABLE_PATH

test('后台教材与学科列表统一工具栏、正常分页且手机不溢出', {skip: !chrome, timeout: 60000}, async () => {
 const server = await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen()
 const {default:puppeteer}=await import('puppeteer-core');const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 try {
  for (const view of ['textbooks','subjects']) {
   const page=await browser.newPage();await page.setViewport({width:1280,height:900});await page.setRequestInterception(true)
   const queries=[]
   page.on('request',async r=>{const url=new URL(r.url());if(!url.pathname.startsWith('/api/'))return r.continue();let data=[];if(url.pathname==='/api/'+view){const current=Number(url.searchParams.get('page'));queries.push(current);data={total:21,list:Array.from({length:10},(_,i)=>({id:(current-1)*10+i+1,name:`第${current}页教材 ${i+1}`,code:`subject-${i}`,publisher:'人民教育出版社',description:i===0?'适用于日常课程教学':'',isActive:1,sortOrder:i}))}}await r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})})
   await page.goto(server.resolvedUrls.local[0]+`test/fixtures/management-layout.html?view=${view}`)
   await page.waitForFunction(()=>document.querySelector('.el-table')?.textContent.includes('第1页教材'))
   assert.equal(await page.$eval('.search-bar',e=>!!e.querySelector('.action-bar')),true)
   assert.ok(await page.$eval('.search-bar .el-select',e=>e.getBoundingClientRect().width)>=100)
   const next=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+view);await page.$eval('.el-pager li:nth-child(2)',e=>e.click());await next;assert.equal(queries.at(-1),2)
   await page.waitForFunction(()=>document.querySelector('.el-table')?.textContent.includes('第2页教材'))
   const colors=await page.$$eval('.el-table__body tr td:first-child',els=>els.slice(0,2).map(e=>getComputedStyle(e).backgroundColor));assert.equal(colors[0],colors[1])
   await page.screenshot({path:`/tmp/xiangyang-${view}-desktop.png`,fullPage:true})
   await page.setViewport({width:390,height:844});await page.waitForFunction(()=>document.querySelector('.sidebar').getBoundingClientRect().right<=1);await page.screenshot({path:`/tmp/xiangyang-${view}-mobile.png`,fullPage:true})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
   await page.close()
  }
 } finally {await browser.close();await server.close()}
})
