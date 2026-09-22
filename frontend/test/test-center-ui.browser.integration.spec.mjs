import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base=process.env.TEST_CENTER_UI_BASE_URL
const chrome=process.env.CHROME_EXECUTABLE_PATH

test('public test-center UI preview completes teacher/student interactions without production API requests', {skip:!base||!chrome,timeout:90000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const page=await browser.newPage(),errors=[],apiRequests=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))apiRequests.push(r.url())});page.on('dialog',d=>d.accept())
 async function click(text){await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled&&b.getBoundingClientRect().height>0),{},text);await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled&&b.getBoundingClientRect().height>0).click(),text)}
 async function waitText(text){await page.waitForFunction(t=>document.body.innerText.includes(t),{},text)}
 const output=process.env.TEST_CENTER_UI_SCREENSHOTS||'/tmp/xiangyang-test-center-ui-screenshots';await mkdir(output,{recursive:true})
 try{
  await page.setViewport({width:1440,height:1050});await page.goto(base+'/prototype/test-center?role=teacher',{waitUntil:'networkidle0'});await waitText('分数与几何');assert.equal(await page.$('.preview-bar'),null);await page.screenshot({path:output+'/teacher-library.png',fullPage:true})
  await click('查看 / 派发 →');await waitText('逐题核对');await page.screenshot({path:output+'/teacher-editor.png',fullPage:true});await click('派发');await page.$eval('dialog[open] select',e=>{e.value='1';e.dispatchEvent(new Event('change',{bubbles:true}))});await waitText('已选 4 人');await page.$$eval('.member-list input',els=>els[3].click());await waitText('已选 3 人');await page.screenshot({path:output+'/teacher-dispatch.png',fullPage:true});await click('确认派发');await waitText('已派发给 3 位学生')
  await click('返回列表');await page.evaluate(()=>[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('已派发测试')).click());await page.$$eval('.task-row',rows=>rows.find(r=>r.querySelector('.pending')).querySelector('button').click());await waitText('已公布平均分');await page.screenshot({path:output+'/teacher-task-overview.png',fullPage:true});await page.evaluate(()=>[...document.querySelectorAll('.task-tabs button')].find(b=>b.textContent.includes('题目')).click());await waitText('本页展示派发时的题目版本');await page.screenshot({path:output+'/teacher-task-questions.png',fullPage:true});await page.evaluate(()=>[...document.querySelectorAll('.task-tabs button')].find(b=>b.textContent.includes('学生作答')).click());await click('复核作答');await waitText('复核完成并公布成绩');await page.screenshot({path:output+'/teacher-review.png',fullPage:true});await click('复核完成并公布成绩');await waitText('成绩已公布');await click('返回本次测试');await waitText('学生作答')
  await page.goto(base+'/prototype/test-center',{waitUntil:'networkidle0'});await waitText('待完成');await page.screenshot({path:output+'/student-list.png',fullPage:true});await click('进入测试 →');await waitText('答案已保存');assert.equal(await page.$$eval('.answer-option',els=>els.some(e=>e.innerText.includes('\\frac'))),false);await page.click('input[type=radio][value=B]');await page.waitForFunction(()=>document.body.innerText.includes('答案已保存'));await page.screenshot({path:output+'/student-answer.png',fullPage:true});await click('交卷');await waitText('已提交，等待老师复核')
  await page.setViewport({width:390,height:844});await page.screenshot({path:output+'/student-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false)
  await click('返回测试列表');await page.evaluate(()=>[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes('已完成')).click());await click('查看结果 →');await waitText('正确答案');await page.screenshot({path:output+'/student-result-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false)
  assert.deepEqual(apiRequests,[]);assert.deepEqual(errors,[])
 }catch(e){console.error(await page.evaluate(()=>document.body.innerText));await page.screenshot({path:output+'/failure.png',fullPage:true});throw e}finally{await browser.close()}
})
