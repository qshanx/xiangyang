/** Real UI acceptance only. No request interception, response mocking, injected auth,
 * product state injection or direct business API mutations. Requires explicit ready. */
import assert from 'node:assert/strict'
import { compareRealOutputs } from './quality-evaluation.mjs'
import { runExtendedScenario } from './extended-scenarios.mjs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const require = createRequire(path.join(root, 'frontend/package.json'))
const puppeteer = require('puppeteer-core')
const BASE = 'http://127.0.0.1:5182'
const BACKEND = 'http://127.0.0.1:3012'
if (process.env.PHOTO_ACCEPTANCE_READY !== '1') throw new Error('Wait for root staging ready; set PHOTO_ACCEPTANCE_READY=1 only after confirmation')
assert.equal(process.env.PHOTO_ACCEPTANCE_BASE || BASE, BASE, 'Only authorized isolated frontend origin')
assert.equal(process.env.PHOTO_ACCEPTANCE_BACKEND || BACKEND, BACKEND, 'Only authorized isolated backend origin')
const username = process.env.PHOTO_ACCEPTANCE_USERNAME
const password = process.env.PHOTO_ACCEPTANCE_PASSWORD
assert.ok(username && password, 'Isolated student credentials must be supplied via environment')
const mobile = process.env.PHOTO_ACCEPTANCE_MOBILE === '1'
assert.ok(process.env.PHOTO_ACCEPTANCE_CASES,'Explicit root-authorized case list required; no automatic model matrix')
const cases = process.env.PHOTO_ACCEPTANCE_CASES.split(',')
const allowed = new Set(['A-solve','A-recognize','B','F-answer-only','F-missing-options','F-blurred','H','H-collect-first','C','D','D-manual-box','E-merge','E-split','E-protected','legacy-solve','F-answer-only-repair','F-missing-options-repair','F-blurred-repair','F-answer-only-restore','source-gates'])
assert.ok(cases.every(x => allowed.has(x)), 'Unknown scenario')
const out = path.join(here, 'results', `${new Date().toISOString().replace(/[:.]/g,'-')}-${mobile ? 'mobile-viewport':'desktop'}`)
await mkdir(out, { recursive: true })
const truth = JSON.parse(await readFile(path.join(here,'ground-truth.json'),'utf8'))
const manifest = JSON.parse(await readFile(path.join(here,'manifest.json'),'utf8'))
for (const p of Object.values(manifest.pages)) assert.equal(createHash('sha256').update(await readFile(path.join(here,p.path))).digest('hex'),p.sha256)
const freezePaths = [
 'docs/acceptance/photo-two-entry/run-real-acceptance.mjs',
 'docs/acceptance/photo-two-entry/extended-scenarios.mjs',
 'docs/acceptance/photo-two-entry/quality-evaluation.mjs',
 'docs/acceptance/photo-two-entry/manifest.json',
 'docs/acceptance/photo-two-entry/ground-truth.json',
 'backend/src/student/photo-study/photo-recognition.service.ts',
 'backend/src/student/photo-study/photo-study.service.ts',
 'backend/src/student/photo-study/photo-collection.service.ts',
 'backend/src/student/student-wrong-question-ai-analysis.service.ts',
 'backend/src/student/wrong-question-ai-request.ts',
 'backend/src/student/wrong-question-coach-instructions.ts',
 'frontend/src/views/student/PhotoStudy.vue',
 'frontend/src/views/student/PhotoSessionCoach.vue',
 'frontend/src/components/photo-study/PhotoBatchReview.vue',
 'frontend/src/components/photo-study/PhotoRegionPicker.vue',
 '.local-staging/backend-runtime/dist/student/photo-study/photo-recognition.service.js',
 '.local-staging/backend-runtime/dist/student/photo-study/photo-study.service.js',
 '.local-staging/backend-runtime/dist/student/photo-study/photo-collection.service.js',
 '.local-staging/backend-runtime/dist/student/student-wrong-question-ai-analysis.service.js',
 '.local-staging/backend-runtime/dist/student/wrong-question-ai-request.js',
 '.local-staging/backend-runtime/dist/student/wrong-question-coach-instructions.js',
]
async function freezeArtifacts() { return Object.fromEntries(await Promise.all(freezePaths.map(async file=>{try{return [file,createHash('sha256').update(await readFile(path.join(root,file))).digest('hex')]}catch{return [file,null]}}))) }
const frozenArtifacts=await freezeArtifacts()
const evidenceArtifacts=Object.fromEntries(Object.entries(frozenArtifacts).filter(([file])=>file.startsWith('docs/acceptance/')))
const applicationArtifacts=Object.fromEntries(Object.entries(frozenArtifacts).filter(([file])=>!file.startsWith('docs/acceptance/')))
const worktreeDiffSha256=createHash('sha256').update(execFileSync('git',['diff','--binary','HEAD'],{cwd:root})).digest('hex')
const summary = { status:'running', scope:'Real UI + real services/model, synthetic print images; mobile viewport is NOT real device/camera acceptance', base:BASE, backend:BACKEND, manifestSha256:createHash('sha256').update(await readFile(path.join(here,'manifest.json'))).digest('hex'), codeVersion:process.env.PHOTO_ACCEPTANCE_COMMIT || 'UNFROZEN', frozenArtifacts, applicationArtifacts, evidenceArtifacts, driverSha256:evidenceArtifacts['docs/acceptance/photo-two-entry/run-real-acceptance.mjs'], worktreeDiffSha256, costAvailability:'Record only exposed provider/model/token/cost fields in real responses; no estimate if absent', acceptanceKind:process.env.PHOTO_ACCEPTANCE_COMMIT?.includes('working-tree')?'mixed/dirty integration smoke':'Exact application commit with separately hashed uncommitted driver/evidence; per-case acceptance only', runs:[] }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, args:['--no-sandbox'] })
let page = await browser.newPage()
page.setDefaultTimeout(20000)
await page.setViewport(mobile ? {width:390,height:844,isMobile:true,hasTouch:true} : {width:1440,height:1000})
let active = null
const pending = new Set()
const requestStarted = new WeakMap()
function onRequest(request){if(relevant(request.url()))requestStarted.set(request,Date.now())}
function redact(v, key='') {
 if (/token|password|authorization|cookie|secret|username|phone|mobile|email|account|signed|url|avatar/i.test(key)) return '[redacted]'
 if (Array.isArray(v)) return v.map(x => redact(x))
 if (v && typeof v==='object') return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,redact(x,k)]))
 if (typeof v==='string') return v.split(username).join('[test-account]').split(password).join('[redacted]').replace(/https?:\/\/[^\s"<>]+/g,'[url-redacted]')
 return v
}
function relevant(url) { const u=new URL(url); return [BASE,BACKEND].includes(u.origin) && u.pathname.startsWith('/api/student/photo-study') }
function onResponse(response) {
 if (!active || !relevant(response.url())) return
 const run=active, request=response.request(), u=new URL(response.url())
 const task=(async()=> {
  const entry={at:new Date().toISOString(),method:request.method(),path:u.pathname,status:response.status(),elapsedMs:requestStarted.has(request)?Date.now()-requestStarted.get(request):null,phase:run.manualEditStarted?'after_manual_edit':'before_manual_edit',sourceKind:/\/(locate|recognize|map\/stream)$/.test(u.pathname)?'real_model_output':/\/verify$/.test(u.pathname)?'human_verification':request.method()==='PATCH'?'manual_edit':/\/teacher$/.test(u.pathname)?'learning_handoff':'persisted_business_state'}
  try { const body=request.postData(); if(body && !body.startsWith('------')) entry.request=redact(JSON.parse(body)) } catch {}
  if(response.headers()['content-type']?.includes('application/json')) { try { entry.response=redact(await response.json()) } catch { entry.responseReadFailed=true } }
  if(entry.sourceKind==='real_model_output'&&/10分钟预算|45秒/.test(entry.response?.data?.error || ''))entry.sourceKind='service_budget_rejection_no_provider_call'
  if(response.headers()['content-type']?.includes('text/event-stream')) { try { entry.stream=redact((await response.text()).slice(0,500000)) } catch { entry.streamReadFailed=true } }
  run.network.push(entry)
 })()
 pending.add(task); task.finally(()=>pending.delete(task))
}
function onFailed(request) {if(active&&relevant(request.url()))active.network.push({at:new Date().toISOString(),path:new URL(request.url()).pathname,requestFailure:request.failure()?.errorText})}
function observePage(surface){surface.on('request',onRequest);surface.on('response',onResponse);surface.on('requestfailed',onFailed);surface.on('dialog',async dialog=>{const entry={type:dialog.type(),action:dialog.type()==='beforeunload'&&active?.authorizedNavigation?'accept':'dismiss',scope:'Only explicit user-authorized navigation after persisted mutations; unknown native dialogs are not accepted'};if(active)(active.nativeDialogs ||= []).push(entry);if(entry.action==='accept')await dialog.accept();else await dialog.dismiss()})}
observePage(page)
async function login(){await page.goto(`${BASE}/login?role=student`,{waitUntil:'domcontentloaded'});await fill('#login-account',username);await fill('#login-password',password);await page.click('.btn-login');await page.waitForFunction(()=>location.pathname.startsWith('/student/'))}
async function flush() { await Promise.all([...pending]) }
async function save() { await flush(); summary.qualityEvaluations=summary.runs.map(run=>({scenario:run.scenario,...compareRealOutputs(run,truth)})); await writeFile(path.join(out,'result.json'),JSON.stringify(redact(summary),null,2)+'\n') }
async function shot(label) { const file=`${active.scenario}-${label}.png`; await page.screenshot({path:path.join(out,file),fullPage:true}); active.screenshots.push(file) }
async function clickText(selector, text) {
 const list=await page.$$(selector)
 for(const handle of list) { if((await handle.evaluate(el=>el.textContent.trim())).includes(text)) { await handle.click(); return } }
 throw new Error(`Visible control missing: ${text}`)
}
async function replaceInput(input,value) {
 await input.click(); const length=await input.evaluate(x=>x.value.length)
 // Real keys select across wrapped CJK lines; Home/End only selects a visual line on mobile.
 for(let i=0;i<=length;i++)await input.press('ArrowLeft')
 await page.keyboard.down('Shift');for(let i=0;i<=length;i++)await input.press('ArrowRight');await page.keyboard.up('Shift')
 if(await input.evaluate(x=>typeof x.selectionStart==='number'))assert.deepEqual(await input.evaluate(x=>[x.selectionStart,x.selectionEnd]),[0,length],'Real keyboard must select the whole value')
 await input.press('Backspace');if(value)await input.type(value);assert.equal(await input.evaluate(x=>x.value),value,'Actual DOM input must match intended edit');await input.press('Tab')
}
async function fill(selector,value) { await replaceInput(await page.waitForSelector(selector),value) }
async function captureState(label) {
 const state=await page.evaluate(()=>({path:location.pathname,query:location.search,heading:document.querySelector('.photo-header h1')?.textContent,candidateTitles:[...document.querySelectorAll('.candidate-title')].map(x=>x.textContent),fields:[...document.querySelectorAll('.card-fields textarea,.card-fields input,.card-fields select')].map(x=>({value:x.value,tag:x.tagName})),missing:document.querySelector('.verification input:not([type=checkbox])')?.value,alerts:[...document.querySelectorAll('[role=alert]')].map(x=>x.textContent),confirmDisabled:document.querySelector('.verification button.primary')?.disabled,bodyText:document.body.innerText.slice(0,12000)}))
 active.states.push({label,at:new Date().toISOString(),...redact(state)}); await shot(label)
}
async function newBatch(mode='teacher') {
 active.authorizedNavigation=true;await page.goto(`${BASE}/student/photo-study${mode==='solve'?'?mode=solve':''}`,{waitUntil:'domcontentloaded'});active.authorizedNavigation=false
 await page.waitForFunction(()=>!!document.querySelector('.desktop-upload, .photo-camera, .draft-choice'))
 if(await page.$('.draft-choice')) await clickText('.draft-choice button','开始新一批')
 await page.waitForSelector(mobile?'input[aria-label="选择题目图片"]':'input[aria-label="选择题图"]')
 assert.equal(await page.$eval('.photo-header h1',el=>el.textContent),mode==='solve'?'直接解答':'解题')
 if(mode==='collect') {
  if(mobile) await page.select('.mode-switch select','collect')
  else await clickText('.desktop-modes button','识别题目')
  await page.waitForFunction(()=>document.querySelector('.photo-header h1')?.textContent==='识别题目')
 }
}
async function upload(ids, expectedCount) {
 const selector=mobile?'input[aria-label="选择题目图片"]':'input[aria-label="选择题图"]'
 await (await page.$(selector)).uploadFile(...ids.map(id=>path.join(here,'images',`${id}.png`)))
 await page.waitForFunction(count=>document.querySelector('.photo-header span')?.textContent===`${count} 页`,{},expectedCount)
 assert.equal(new URL(page.url()).pathname,'/student/photo-study','Upload cannot start teaching')
 active.batchId=new URL(page.url()).searchParams.get('batch')
 assert.ok(active.batchId,'Uploaded batch must be recoverable in URL')
}
async function start(mode) {
 await clickText(mobile?'.captured-pages > button':'.capture-pages > button',mode==='collect'?'开始识别':'开始解题')
 await page.waitForFunction(()=>!!document.querySelector('.batch-review') && document.querySelector('.desktop-modes button')?.disabled===false && ![...document.querySelectorAll('.candidate-title')].some(x=>x.textContent.includes('识别中')),{timeout:660000})
 await captureState('initial-review')
 assert.equal(new URL(page.url()).pathname,'/student/photo-study','Recognition cannot auto-start teaching')
}
async function repairVisibleBlankAThird() {
 const cards=await page.$$('.candidate-title');assert.equal(cards.length,4);await cards[2].click()
 await page.waitForSelector('.card-fields')
 let answerInput
 for(const label of await page.$$('.card-fields label')) if((await label.evaluate(x=>x.textContent)).trim()==='原作答') {answerInput=await label.$('input');break}
 assert.ok(answerInput,'Actual original-answer edit control')
 const before=await answerInput.evaluate(x=>x.value)
 let editedCandidateId=null
 active.manualEditStarted=true
 active.manualEdits=[{unitId:'A-Q3',source:'Visible empty answer slot in frozen A-01 pixels, not AI inferred blank',beforeAnswer:before,intendedAnswer:'',intendedStatus:'blank',savedObservedAnswer:null,verificationObserved:null}]
 if(before) {
  const saved=page.waitForResponse(r=>relevant(r.url())&&r.request().method()==='PATCH'&&r.request().postData()?.includes('userAnswer'));saved.catch(()=>{})
  await replaceInput(answerInput,'');const response=await saved;assert.ok(response.status()<400);const body=await response.json();const candidate=(body.data?.candidates || []).find(x=>x.card?.title?.includes('3/4') || x.id===new URL(response.url()).pathname.split('/').at(-1));
  editedCandidateId=candidate?.id;active.manualEdits[0].savedObservedAnswer=candidate?.card?.userAnswer ?? null;assert.equal(active.manualEdits[0].savedObservedAnswer,'','PATCH receipt must prove empty original answer')
 }
 await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)
 // Card edits invalidate readiness. Re-recognize through the actual public UI, then verify the final persisted answer.
 if(await page.$eval('.candidate-card.active .candidate-title',x=>/待识别|需补充核对/.test(x.textContent))) {
  await clickText('.candidate-detail .card-actions button','识别');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false,{timeout:120000});await flush()
 }
 if(await page.$('[aria-label="识别已暂停"] button')){active.budgetRecoveries ||= [];active.budgetRecoveries.push({source:'Actual stored 10-minute batch budget rejection; no provider timeout inferred',action:'Public continue-recognition UI'});await clickText('[aria-label="识别已暂停"] button','继续识别未完成题目');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false,{timeout:120000});await flush()}
 await page.waitForSelector('.card-fields');
 let currentAnswer=null;for(const label of await page.$$('.card-fields label'))if((await label.evaluate(x=>x.textContent)).trim()==='原作答')currentAnswer=await (await label.$('input')).evaluate(x=>x.value);
active.manualEdits[0].answerAfterReRecognition=currentAnswer;
 assert.equal(currentAnswer,'','Human blank repair remains blocked if re-recognition restores an invented answer placeholder')
 await page.select('.verification select','blank')
 for(const cb of await page.$$('.verification input[type=checkbox]')) if(!(await cb.evaluate(x=>x.checked)))await cb.click()
 await page.waitForFunction(()=>[...document.querySelectorAll('.verification button')].some(x=>x.textContent.includes('确认本题核对，准备收录')&&!x.disabled))
 const verified=page.waitForResponse(r=>relevant(r.url())&&new URL(r.url()).pathname.endsWith('/verify'));await clickText('.verification button','确认本题核对，准备收录');const receipt=await (await verified).json();
 active.manualEdits[0].rawAnswerAtVerification=receipt.data?.candidates?.find(x=>editedCandidateId?x.id===editedCandidateId:x.card?.userAnswer==='')?.rawCard?.userAnswer ?? null;
 active.manualEdits[0].verificationObserved=receipt.data?.candidates?.find(x=>editedCandidateId?x.id===editedCandidateId:x.card?.userAnswer==='')?.verification || null;assert.equal(active.manualEdits[0].verificationObserved?.answerStatus,'blank')
 await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)
 await captureState('manual-Q3-blank-repair-original-output-preserved')
}
async function selectASecond() {
 const candidates=await page.$$('.candidate-title')
 assert.equal(candidates.length,4,'A real model initial question count; do not silently repair missed units')
 await candidates[1].click(); await page.waitForSelector('.verification')
 const title=await page.$eval('.card-fields textarea',x=>x.value)
 assert.match(title,/18|因数/,'Chosen candidate must be A-Q2, not merely second in unexpected order')
 const optionContent=await page.$$eval('.card-fields .card-grid',nodes=>nodes.map(node=>[...node.querySelectorAll('input')].map(x=>x.value)).filter(x=>x.length===2))
 assert.deepEqual(optionContent.map(x=>x[1].replace(/\s/g,'')),['2','4','6','12'],'A-Q2 options need independent human verification')
 const selectedBox=await page.$('.candidate-card.active .candidate-top input[type=checkbox]')
 if(selectedBox && await selectedBox.evaluate(x=>x.checked)) { const saved=page.waitForResponse(r=>relevant(r.url())&&r.request().method()==='PATCH');await selectedBox.click();await saved }
 active.cancelledCollectionBeforeLearning=true
 assert.equal(await page.$eval('.verification button.primary',x=>x.disabled),true,'No automatic verification')
 await page.select('.verification select','readable')
 for(const checkbox of await page.$$('.verification input[type=checkbox]')) if(!(await checkbox.evaluate(x=>x.checked))) await checkbox.click()
 await captureState('human-verified')
 active.currentStep='A-Q2 confirmation must be enabled after true batch completion and human verification'
 await page.waitForFunction(()=>document.querySelector('.verification button.primary')?.disabled===false)
 await page.click('.verification button.primary')
 await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000})
 active.sessionPath=new URL(page.url()).pathname
 await page.waitForSelector('[aria-label="四步学习目录"]',{timeout:120000})
 if(await page.$('.learning-map button')) await clickText('.learning-map button','查看讲解')
 await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim(),{timeout:120000})
 await flush();const coaching=active.network.filter(e=>e.path?.endsWith('/coaching')).map(e=>e.response?.data).filter(Boolean);assert.ok(coaching.some(x=>x.wrongQuestionId===null),'Cancelled collection still learns without creating a WrongQuestion')
 await captureState('learning-map-real-model')
 active.learningMapText=await page.$eval('.learning-map .rich-copy',x=>x.textContent)
 assert.match(active.learningMapText,/18/); assert.match(active.learningMapText,/因数/)
 assert.ok((await page.evaluate(()=>document.body.innerText)).includes('学习地图'),'Must enter existing four-step teaching')
 const draft='阶段A独立验收草稿：18的因数为2和6。'
 const composer=await page.$('[aria-label="给教练的消息"]')
 if(composer) { await composer.type(draft); await composer.press('Tab'); active.draft=draft }
 active.returnStartedAt=new Date().toISOString();await page.click('[aria-label="返回本次上传"]')
 await page.waitForFunction(()=>location.pathname==='/student/photo-study')
 await page.waitForSelector('.candidate-title')
 await captureState('restored-batch')
 const restored=await page.$$('.candidate-title'); assert.equal(restored.length,4,'Other three units survive learning exit')
 await restored[1].click();await page.waitForSelector('.candidate-detail');
 assert.ok(await page.$$eval('.candidate-detail button',nodes=>nodes.some(x=>x.textContent.trim()==='继续学习')),'Existing session must expose its actual continue-learning control');await clickText('.candidate-detail button','继续学习')
 await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000})
 assert.equal(new URL(page.url()).pathname,active.sessionPath,'Uncollected restoration reuses same effective session')
 if(composer) { await page.waitForSelector('[aria-label="给教练的消息"]'); assert.equal(await page.$eval('[aria-label="给教练的消息"]',x=>x.value),draft,'Same question draft restored') }
 await captureState('restored-learning');await flush();
 const presentation=active.network.filter(e=>e.method==='POST'&&e.path.endsWith('/presentation')&&e.at>=active.returnStartedAt);active.restorationPresentationWrites=presentation.length;
 assert.ok(presentation.length<=8,'Return/restore must have bounded presentation writes, not a persistence feedback loop')
}
try {
 await login()
 for(const scenario of cases) {
  if(summary.runs.length){await flush();page.off('request',onRequest);page.off('response',onResponse);page.off('requestfailed',onFailed);active=null;const context=await browser.createBrowserContext();page=await context.newPage();observePage(page);page.setDefaultTimeout(20000);await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1440,height:1000});await login()}
  active={scenario,status:'running',startedAt:new Date().toISOString(),network:[],states:[],screenshots:[],manualEditStarted:false,limitations:[]}
  summary.runs.push(active)
  try {
   const collect=scenario==='A-recognize', mode=collect?'collect':scenario==='legacy-solve'?'solve':'teacher'
   const extended=['C','D','D-manual-box','E-merge','E-split','E-protected','H-collect-first','F-answer-only-repair','F-missing-options-repair','F-blurred-repair','F-answer-only-restore','source-gates'].includes(scenario)
   if(extended) await runExtendedScenario({page,active,newBatch,upload,start,captureState,clickText,fill,replaceInput,flush,relevant,BASE,manifest,here,priorA:summary.runs.find(x=>x.scenario==='A-solve'&&x.status==='pass_for_executed_scope') || (process.env.PHOTO_ACCEPTANCE_BATCH_ID?{batchId:process.env.PHOTO_ACCEPTANCE_BATCH_ID}:null)})
   else if(scenario!=='H' && !(scenario==='legacy-solve'&&process.env.PHOTO_ACCEPTANCE_RESUME_LEGACY_BATCH_ID) && !(scenario==='B'&&process.env.PHOTO_ACCEPTANCE_RESUME_B_BATCH_ID) && !(scenario.startsWith('A-') && process.env.PHOTO_ACCEPTANCE_RESUME_BATCH_ID)) await newBatch(mode)
   if(scenario.startsWith('A-')) {
    if(scenario.startsWith('A-') && process.env.PHOTO_ACCEPTANCE_RESUME_BATCH_ID) {
     const id=process.env.PHOTO_ACCEPTANCE_RESUME_BATCH_ID;assert.match(id,/^[a-zA-Z0-9-]+$/)
     const evidence=path.resolve(here,process.env.PHOTO_ACCEPTANCE_PRIOR_RESULT || 'results/2026-10-02T09-35-25-808Z-desktop/result.json')
     assert.ok(evidence.startsWith(path.join(here,'results')+path.sep),'Prior evidence must be in owned result directory')
     const prior=JSON.parse(await readFile(evidence,'utf8'));assert.equal(prior.runs[0].batchId,id)
     active.priorRecognitionProvenance={path:path.relative(here,evidence),sha256:createHash('sha256').update(await readFile(evidence)).digest('hex'),codeVersion:prior.codeVersion,frozenArtifacts:prior.frozenArtifacts,manifestSha256:prior.manifestSha256}
     active.batchId=id;active.resumeExistingRecognizedBatch=true
     await page.goto(`${BASE}/student/photo-study?batch=${encodeURIComponent(id)}`,{waitUntil:'domcontentloaded'})
     await page.waitForFunction(()=>!!document.querySelector('.batch-review') && document.querySelector('.desktop-modes button')?.disabled===false)
     await captureState('resumed-earlier-frozen-recognition')
    } else {await upload(['A-01'],1);await shot('uploaded');await start(mode)}
    if(collect)assert.equal(await page.$eval('.photo-header h1',x=>x.textContent),'识别题目');
    if(!collect||process.env.PHOTO_ACCEPTANCE_RECOGNIZE_LEARN==='1'){
     if(process.env.PHOTO_ACCEPTANCE_ONLY_CURRENT_Q2==='1'){
      active.limitations.push('Only Q2 is verified for independent learning; Q3 raw blank/completeness failures remain unconfirmed, not a global gate.')
      if(process.env.PHOTO_ACCEPTANCE_RETRY_Q2_ONCE==='1'){
       await (await page.$$('.candidate-title'))[1].click();await page.waitForSelector('.card-fields');await captureState('Q2-before-one-public-recognition-retry');
       await clickText('.candidate-detail .card-actions button','识别');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false,{timeout:120000});await flush();await captureState('Q2-after-one-public-recognition-retry');
      }
     }else await repairVisibleBlankAThird();await selectASecond()
    }else active.limitations.push('This A-recognize run covers real upload/review only; new-session teaching from this entry needs separate execution.')
   }
   if(scenario==='legacy-solve') {
    if(process.env.PHOTO_ACCEPTANCE_RESUME_LEGACY_BATCH_ID){active.batchId=process.env.PHOTO_ACCEPTANCE_RESUME_LEGACY_BATCH_ID;assert.match(active.batchId,/^[a-zA-Z0-9-]+$/);active.priorRecognitionEvidence='results/2026-10-02T11-04-52-605Z-desktop/result.json';await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)}else{await upload(['A-01'],1);await start('solve')}await flush();const legacyView=[...active.network].reverse().map(e=>e.response?.data).find(d=>d?.candidates&&d?.pages);const eligible=legacyView.candidates.find(c=>c.status==='ready'&&c.recognitionEvidence?.complete===true&&/12.*结果|结果.*12/.test(c.card?.title||''));assert.ok(eligible,'Legacy compatibility requires a complete ready real source unit');active.legacyUnit='A-Q1';const legacyIds=await page.$$eval('.structure-choices input',xs=>xs.map(x=>x.value));await (await page.$$('.candidate-title'))[legacyIds.indexOf(eligible.id)].click();await page.waitForSelector('.verification');
    const direct=page.waitForResponse(r=>relevant(r.url())&&new URL(r.url()).pathname.endsWith('/solve'));
    await clickText('.verification button','查看完整答案和过程');assert.ok((await direct).status()<400);
    await page.waitForFunction(()=>!!document.querySelector('[aria-label="直接解答结果"] div')?.textContent.trim(),{timeout:120000});
    await captureState('legacy-direct-answer');await flush();active.directAnswerText=await page.$eval('[aria-label="直接解答结果"]',x=>x.textContent);
    assert.equal(new URL(page.url()).pathname,'/student/photo-study');assert.ok(!active.network.some(x=>x.path.endsWith('/teacher')||x.path.endsWith('/collect')),'Direct solve cannot auto-teach or collect');
    await page.select('.verification select','readable');for(const cb of await page.$$('.verification input[type=checkbox]'))if(!(await cb.evaluate(x=>x.checked)))await cb.click();
    await page.waitForFunction(()=>document.querySelector('.verification button.primary')?.disabled===false);await page.click('.verification button.primary');
    await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000});active.sessionPath=new URL(page.url()).pathname;
    await page.waitForSelector('[aria-label="四步学习目录"]');await clickText('.learning-map button','查看讲解');await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim(),{timeout:120000});await captureState('legacy-explicit-teaching-real-map');
   }
   if(scenario==='B') {
    if(process.env.PHOTO_ACCEPTANCE_RESUME_B_BATCH_ID){const id=process.env.PHOTO_ACCEPTANCE_RESUME_B_BATCH_ID;assert.match(id,/^[a-zA-Z0-9-]+$/);active.batchId=id;active.resumeExistingAssociatedBatch=true;await page.goto(`${BASE}/student/photo-study?batch=${id}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title')}else{
    await upload(['B-01'],1); await shot('first-page-can-append')
    assert.equal(await page.$('.batch-review'),null,'First page must remain in acquisition')
    await upload(['B-02','B-03'],3); await shot('all-three-pages'); await start(mode)}
    active.manualEditStarted=true
    const initialCount=await page.$$eval('.candidate-title',nodes=>nodes.length)
    assert.ok(initialCount>0,'B needs source candidates for manual cross-page association')
    if(initialCount>1) {
     await page.waitForSelector('[data-testid="merge-photo-questions"]')
     for(const cb of await page.$$('.structure-choices input[type=checkbox]')) await cb.click()
     await page.click('[data-testid="merge-photo-questions"]')
     await page.waitForFunction(()=>document.querySelectorAll('.candidate-title').length===1)
    }
    await page.click('.candidate-title')
    const present=await page.$$eval('.region-relation span',nodes=>nodes.map(x=>Number(x.textContent.match(/第\s*(\d+)\s*页/)?.[1])))
    for(const number of [1,2,3]) if(!present.includes(number)) {
     await clickText('.page-switch button',`第 ${number} 页`)
     await page.waitForSelector('.region-buttons button')
     const saved=page.waitForResponse(r=>relevant(r.url()) && r.request().method()==='PATCH')
     await clickText('.region-buttons button','添加本页材料区域'); await saved
     await page.waitForFunction(()=>[...document.querySelectorAll('.region-relation select')].every(el=>!el.disabled))
    }
    const roles=await page.$$('.region-relation')
    const seenPages=new Set()
    for(let index=0;index<roles.length;index++) {
     const label=await roles[index].evaluate(el=>el.querySelector('span')?.textContent || '')
     const number=Number(label.match(/第\s*(\d+)\s*页/)?.[1]); seenPages.add(number)
     const role=number===1?'stem':number===2?'material':'answer'
     const select=await roles[index].$('select'); assert.ok(select,'Visible region role control')
     await page.waitForFunction(()=>[...document.querySelectorAll('.region-relation select')].every(el=>!el.disabled))
     if(await select.evaluate(el=>el.value)!==role) {
      const saved=page.waitForResponse(r=>relevant(r.url()) && r.request().method()==='PATCH')
      await select.select(role); await saved
     }
    }
    assert.deepEqual([...seenPages].sort(),[1,2,3],'All three physical pages must belong to B-Q1')
    await captureState('manually-associated-three-pages')
    await page.waitForFunction(()=>document.querySelector('.candidate-detail .card-actions button')?.disabled===false)
    await page.click('.candidate-detail .card-actions button')
    await page.waitForFunction(()=>!!document.querySelector('.verification') && document.querySelector('.candidate-detail .card-actions button')?.disabled===false,{timeout:120000})
    await captureState('after-association-real-recognition')
    const btitle=await page.$eval('.card-fields textarea',x=>x.value)
    assert.match(btitle,/长方形/); assert.match(btitle,/6/); assert.match(btitle,/4/)
    assert.equal(await page.$eval('.verification input:not([type=checkbox])',x=>x.value),'','B full source must be complete after true relation verification')
    await page.select('.verification select','readable')
    for(const cb of await page.$$('.verification input[type=checkbox]')) if(!(await cb.evaluate(x=>x.checked))) await cb.click()
    await page.waitForFunction(()=>document.querySelector('.verification button.primary')?.disabled===false)
    await page.click('.verification button.primary')
    await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000})
    await page.waitForSelector('[aria-label="四步学习目录"]',{timeout:120000})
    if(await page.$('.learning-map button')) await clickText('.learning-map button','查看讲解')
    await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim(),{timeout:120000})
    await captureState('B-one-complete-learning-unit')
   }
   if(scenario==='H') {
    const prior=summary.runs.find(r=>r.scenario==='A-solve' && r.sessionPath)
    const batchId=process.env.PHOTO_ACCEPTANCE_BATCH_ID || prior?.batchId
    const sessionPath=process.env.PHOTO_ACCEPTANCE_SESSION_PATH || prior?.sessionPath
    assert.ok(batchId && sessionPath,'H requires the earlier real A-solve batch and session, not an invented record')
    assert.match(batchId,/^[a-zA-Z0-9-]+$/); assert.match(sessionPath,/^\/student\/photo-study\/sessions\/[a-zA-Z0-9-]+$/)
    active.batchId=batchId; active.sessionPath=sessionPath
    await page.goto(`${BASE}/student/photo-study?batch=${encodeURIComponent(batchId)}`,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('.candidate-title')
    if(!mobile&&await page.$eval('.photo-header h1',x=>x.textContent)!=='识别题目') {
     await clickText('.desktop-modes button','识别题目')
     await page.waitForSelector('[role=alertdialog]')
     await page.waitForFunction(()=>[...document.querySelectorAll('[role=alertdialog] button')].some(x=>x.textContent.includes('确认切换，保留图片')&&!x.disabled))
     await clickText('[role=alertdialog] button','确认切换，保留图片')
    }
    await page.waitForSelector('.target-row select');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)
    const buttons=await page.$$('.candidate-title'); assert.equal(buttons.length,4)
    await flush();const observedBatch=[...active.network].reverse().map(e=>e.response?.data).find(d=>d?.candidates&&d?.pages);const stableHId=observedBatch.candidates.find(c=>c.sessionId===sessionPath.split('/').at(-1))?.id;assert.ok(stableHId);const hIds=await page.$$eval('.structure-choices input',xs=>xs.map(x=>x.value));const hIndex=hIds.indexOf(stableHId);assert.ok(hIndex>=0);await buttons[hIndex].click()
    if(process.env.PHOTO_ACCEPTANCE_RESUME_H_AFTER_COLLECTION!=='1'){
    await clickText('.candidate-detail button','继续学习');await page.waitForSelector('[aria-label="四步学习目录"]');assert.equal(new URL(page.url()).pathname,sessionPath);await page.waitForSelector('.learning-map .rich-copy');active.preCollectionMapText=await page.$eval('.learning-map .rich-copy',x=>x.textContent);assert.ok(active.preCollectionMapText.trim());active.localDraft='H同题未发送草稿：保持原讲解与进度。';await replaceInput(await page.$('[aria-label="给教练的消息"]'),active.localDraft);await captureState('H-valid-cached-map-and-draft-before-collection');await page.click('[aria-label="返回本次上传"]');await page.waitForSelector('.candidate-title');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false);await (await page.$$('.candidate-title'))[hIndex].click();
    const selections=await page.$$('.candidate-top input[type=checkbox]')
    for(let index=0;index<selections.length;index++) if(await selections[index].evaluate(x=>x.checked)!==(index===hIndex)) {
     const saved=page.waitForResponse(r=>relevant(r.url()) && r.request().method()==='PATCH')
     await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false);await selections[index].click(); await saved;await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)
    }
    await clickText('.target-row button','新建错题本')
    await fill('.create-row input',`阶段A验收${Date.now()}`)
    await page.click('.create-row button[type=submit]')
    await page.waitForFunction(()=>!!document.querySelector('.target-row select')?.value)
    if(await page.$('.verification')) {
     await page.select('.verification select','readable');for(const cb of await page.$$('.verification input[type=checkbox]')) if(!(await cb.evaluate(x=>x.checked))) await cb.click();await clickText('.verification button','确认本题核对，准备收录')
    } else active.limitations.push('Existing learned session retains earlier explicit verification; hidden verification is not clicked again.')
    await page.waitForFunction(()=>[...document.querySelectorAll('.review-footer button')].some(el=>el.textContent.includes('确认收录 1 道') && !el.disabled))
    await captureState('explicit-target-before-collection')
    await clickText('.review-footer button','确认收录 1 道')
    await page.waitForFunction(()=>document.body.innerText.includes('已收录 1 道'),{timeout:120000})
    await captureState('one-explicitly-collected')
    }else{active.priorCollectionEvidence=process.env.PHOTO_ACCEPTANCE_H_COLLECTION_EVIDENCE || 'results/2026-10-02T10-50-34-477Z-desktop/result.json';active.resumedExistingExplicitCollection=true;await captureState('H-existing-explicit-collection-after-map-fix')}
    await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)
    await (await page.$$('.candidate-title'))[hIndex].click()
    await clickText('.candidate-detail button','继续学习')
    await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000})
    assert.equal(new URL(page.url()).pathname,sessionPath,'Learning then explicit collection must continue the same session')
    await page.waitForSelector('[aria-label="四步学习目录"]')
    await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim())
    if(active.preCollectionMapText)assert.equal(await page.$eval('.learning-map .rich-copy',x=>x.textContent),active.preCollectionMapText,'Explicit collection must preserve the actual pre-collection cached map');if(active.localDraft)assert.equal(await page.$eval('[aria-label="给教练的消息"]',x=>x.value),active.localDraft,'Explicit collection must preserve same-browser unsent draft');await flush();assert.equal(active.network.filter(e=>e.path?.includes('/map/stream')).length,0,'H cached-map collection/restoration issues no new model map');
    active.mathRendering=await page.$$eval('.learning-map .katex-mathml',xs=>xs.map(x=>{const s=getComputedStyle(x);return {position:s.position,height:s.height,width:s.width,overflow:s.overflow,clip:s.clip}}));if(active.mathRendering.length)assert.ok(active.mathRendering.every(x=>x.position==='absolute'&&x.overflow==='hidden'),'KaTeX MathML must be visually clipped, not displayed twice');await captureState('same-session-after-collection')
    active.mapTextBeforeSourceRestore=await page.$eval('.learning-map .rich-copy',x=>x.textContent);active.localDraft='H同题未发送草稿：保持原讲解与进度。';const hComposer=await page.$('[aria-label="给教练的消息"]');assert.ok(hComposer);await replaceInput(hComposer,active.localDraft);
    await page.click('[aria-label="返回本次上传"]');await page.waitForSelector('.source-name input');
    const name=`同提交来源组续学-${Date.now()}`;await fill('.source-name input',name);const renamed=page.waitForResponse(r=>relevant(r.url())&&new URL(r.url()).pathname.endsWith('/presentation'));await page.click('.source-name button[type=submit]');assert.ok((await renamed).status()<400);active.sourceGroupName=name;
    await (await page.$$('.candidate-title'))[hIndex].click();if(hIndex>0){const reordered=page.waitForResponse(r=>relevant(r.url())&&new URL(r.url()).pathname.endsWith('/presentation'));await clickText('.candidate-card.active .card-actions button','题序上移');assert.ok((await reordered).status()<400)}else active.reusedAlreadyReorderedQ2=true;await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false);await captureState('source-renamed-question-reordered');
    await clickText('.candidate-detail button','继续学习');await page.waitForSelector('[aria-label="四步学习目录"]');assert.equal(new URL(page.url()).pathname,sessionPath);await page.waitForSelector('.learning-map .rich-copy');assert.equal(await page.$eval('.learning-map .rich-copy',x=>x.textContent),active.mapTextBeforeSourceRestore);assert.equal(await page.$eval('[aria-label="给教练的消息"]',x=>x.value),active.localDraft,'Same browser same-session draft must survive source rename/reorder');await captureState('H-same-session-map-draft-source-edit-restored');await page.click('[aria-label="返回本次上传"]');await page.waitForSelector('.candidate-title');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false);
    await flush();const freshContext=await browser.createBrowserContext();page=await freshContext.newPage();observePage(page);page.setDefaultTimeout(20000);await page.setViewport(mobile?{width:1440,height:1000}:{width:390,height:844,isMobile:true,hasTouch:true});await login();active.newAuthenticatedContext=true;active.crossViewportRestoration=true;
    await page.goto(`${BASE}/student/wrong-book`,{waitUntil:'domcontentloaded'});await page.waitForSelector('[aria-label="本次上传"] > button');await clickText('[aria-label="本次上传"] > button','本次上传');
    let found=false;for(let tries=0;tries<10;tries++) {
     await page.waitForFunction(()=>!document.querySelector('.upload-sources [role=status]'));
     const sources=await page.$$('.source-group');for(const source of sources)if((await source.evaluate(x=>x.textContent)).includes(name)){await source.click();found=true;break}
     if(found)break;const more=await page.$$eval('.upload-sources button',xs=>xs.some(x=>x.textContent.trim()==='查看更多上传组'));if(!more)break;await clickText('.upload-sources button','查看更多上传组');
    }
    assert.ok(found,'Renamed actual source group must be discoverable through the public wrong-book UI');await page.waitForSelector('.candidate-title');assert.equal(new URL(page.url()).searchParams.get('batch'),batchId);
    await (await page.$$('.candidate-title'))[0].click();assert.match(await page.$eval('.card-fields textarea',x=>x.value),/18|因数/);await clickText('.candidate-detail button','继续学习');await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000});assert.equal(new URL(page.url()).pathname,sessionPath,'Rename/reorder/source-group navigation retain the exact learning session');await captureState('source-group-same-session-resumed');await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1440,height:1000});
    active.limitations.push('This run covers learn-then-collect. Collect-then-learn and wrong-event database projection need independent execution/evidence.')
   }
   if(scenario.startsWith('F-')&&!scenario.endsWith('-repair')&&scenario!=='F-answer-only-restore') {
    await upload([scenario==='F-answer-only'?'B-03':scenario==='F-blurred'?'F-blurred':'F-missing-options'],1); await start(mode)
    await flush()
    const locateOrRecognize=active.network.filter(e=>e.sourceKind==='real_model_output')
    const observed=locateOrRecognize.map(e=>e.response?.data || e.response).filter(Boolean)
    function evidenceObjects(value) { if(!value || typeof value!=='object') return []; return [...(value.recognitionEvidence?[value.recognitionEvidence]:[]),...Object.values(value).flatMap(evidenceObjects)] }
    active.initialCompletenessEvidence=observed.flatMap(evidenceObjects)
    const candidateCount=await page.$$eval('.candidate-title',nodes=>nodes.length)
    if(scenario==='F-blurred') assert.ok(active.initialCompletenessEvidence.every(e=>e.answerStatus!=='blank'),'Illegible answers cannot all become blank')
    if(candidateCount>0) assert.ok(active.initialCompletenessEvidence.some(e=>e.complete===false && e.missing?.length),'F system must independently identify missing conditions, before human entry')
    if(await page.$('.verification')) {
     assert.equal(await page.$eval('.verification button.primary',x=>x.disabled),true,'Initial system missing source cannot confirm learning')
     await page.select('.verification select','readable')
     for(const cb of await page.$$('.verification input[type=checkbox]')) if(!(await cb.evaluate(x=>x.checked))) await cb.click()
     assert.equal(await page.$eval('.verification button.primary',x=>x.disabled),true,'System evidence blocks checkbox-only bypass before manual missing input')
     await captureState('system-initial-missing-blocked')
     active.manualEditStarted=true
     await fill('.verification input:not([type=checkbox])',scenario==='F-answer-only'?'缺少原始题干与必要图表；请补B-01和B-02':scenario==='F-blurred'?'题面/作答不可读；请补清晰原图':'底边可见选项截断；请补清晰完整原图（隐藏选项数量不能由裁图确定）')
     for(const checkbox of await page.$$('.verification input[type=checkbox]')) if(!(await checkbox.evaluate(x=>x.checked))) await checkbox.click()
     assert.equal(await page.$eval('.verification button.primary',x=>x.disabled),true,'Known missing source blocks learning even if checkboxes selected')
     await captureState('explicit-missing-blocked')
    } else { assert.equal(candidateCount,0,'Nonzero candidate without system completeness evidence needs manual investigation'); active.limitations.push('Actual zero-candidate result blocked teaching; inspect reason and retry affordance separately') }
    assert.equal(new URL(page.url()).pathname,'/student/photo-study')
   }
   assert.ok(active.states.length>0,'Scenario must have actual recorded observations')
   active.status=active.status==='partial'?'partial':'pass_for_executed_scope'
  } catch(error) { active.status='fail'; active.error=redact(String(error.message)); try { await captureState('failure') } catch {} }
  active.finishedAt=new Date().toISOString(); active.elapsedMs=Date.parse(active.finishedAt)-Date.parse(active.startedAt); await save()
  console.log(`${scenario}: ${active.status}`)
  if(active.status==='fail') break
 }
 summary.status=summary.runs.some(r=>r.status==='fail')?'failed':summary.runs.some(r=>r.status==='partial')?'partial':'passed_for_executed_scope'
} finally { summary.artifactsAfterRun=await freezeArtifacts(); summary.applicationArtifactsChangedDuringRun=Object.keys(applicationArtifacts).some(file=>summary.artifactsAfterRun[file]!==applicationArtifacts[file]);summary.evidenceArtifactsChangedDuringRun=Object.keys(evidenceArtifacts).some(file=>summary.artifactsAfterRun[file]!==evidenceArtifacts[file]);summary.artifactsChangedDuringRun=summary.applicationArtifactsChangedDuringRun||summary.evidenceArtifactsChangedDuringRun; summary.provenanceDirty=summary.artifactsChangedDuringRun; if(summary.artifactsChangedDuringRun && !summary.runs.some(r=>r.status==='fail')) summary.status='invalidated_by_source_or_runtime_change'; await save(); await browser.close(); console.log(`Evidence: ${out}`) }
if(summary.runs.some(r=>r.status==='fail') || summary.artifactsChangedDuringRun) process.exitCode=1
