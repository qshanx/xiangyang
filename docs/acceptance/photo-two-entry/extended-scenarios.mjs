import {readFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
/** UI actions exclusively. Data is read only from real observed responses. */
export async function runExtendedScenario(ctx) {
 const { page, active, newBatch, upload, start, captureState, clickText, fill, replaceInput, flush, relevant, BASE, manifest }=ctx
 const ready=()=>page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false)
 async function batch() {await flush();let view;for(const e of [...active.network].sort((a,b)=>a.at.localeCompare(b.at))){const data=e.response?.data;if(data?.candidates&&data.pages)view=structuredClone(data);else if(view&&data?.id&&data.regions&&data.status&&Object.hasOwn(data,'card')){const index=view.candidates.findIndex(c=>c.id===data.id);if(index>=0)view.candidates[index]=structuredClone(data)}}if(view)return view;throw new Error('No real batch snapshot observed')}
 async function selectedId(){return page.evaluate(()=>{const ids=[...document.querySelectorAll('.structure-choices input')].map(x=>x.value);const titles=[...document.querySelectorAll('.candidate-title')];return ids[titles.findIndex(x=>x.getAttribute('aria-pressed')==='true')] || (titles.length===1?null:null)})}
 async function choose(id){await ready();const ids=await page.$$eval('.structure-choices input',xs=>xs.map(x=>x.value));if(ids.length){const index=ids.indexOf(id);assert.ok(index>=0,'Stable candidate id must exist in current real UI');const titles=await page.$$('.candidate-title');assert.equal(titles.length,ids.length,'Expected all-candidate filter');await titles[index].click();await ready();assert.equal(await selectedId(),id,'Actual UI active candidate must match stable id')}else{const b=await batch();assert.equal(b.candidates.length,1);assert.equal(b.candidates[0].id,id);await (await page.$('.candidate-title')).click();await ready()}}
 async function saved(action, method='PATCH', suffix='') { const response=page.waitForResponse(r=>relevant(r.url()) && r.request().method()===method && new URL(r.url()).pathname.endsWith(suffix)); await action(); const r=await response; assert.ok(r.status()<400,`Real UI mutation HTTP ${r.status()}`); await ready(); await flush() }
 async function merge(ids) {
  const before=await batch(); assert.ok(ids.length>=2)
  for(const cb of await page.$$('.structure-choices input')) if((await cb.evaluate(x=>x.checked))!==ids.includes(await cb.evaluate(x=>x.value))) await cb.click()
  const response=page.waitForResponse(r=>relevant(r.url()) && new URL(r.url()).pathname.endsWith('/structure'))
  await page.click('[data-testid="merge-photo-questions"]')
  if(await page.$('[aria-label="确认纠正识别"]')) await clickText('[aria-label="确认纠正识别"] button','确认纠正，建立新版本')
  assert.ok((await response).status()<400); await ready(); const after=await batch()
  const created=after.candidates.filter(x=>!before.candidates.some(y=>y.id===x.id)); assert.equal(created.length,1)
  return created[0].id
 }
 async function clickInRegion(row,text){for(const button of await row.$$('button'))if((await button.evaluate(x=>x.textContent)).trim()===text){assert.equal(await button.evaluate(x=>x.disabled),false,'Public removal must be editable');await button.click();return}throw new Error('Public region action unavailable: '+text)}
 async function role(index,value) { const el=(await page.$$('.region-relation select'))[index]; assert.ok(el); if(await el.evaluate(x=>x.value)!==value) await saved(()=>el.select(value)) }
 async function rect(box) {
  const values=[box[0],box[1],box[2]-box[0],box[3]-box[1]]
  for(let i=0;i<4;i++) {
   const el=(await page.$$('.region-fields input'))[i]; assert.ok(el)
   if(Number(await el.evaluate(x=>x.value))!==values[i]){const id=await selectedId() || (await batch()).candidates[0].id;await saved(async()=>{await replaceInput(el,String(values[i]))},'PATCH',`/candidates/${id}`);assert.equal(await selectedId() || (await batch()).candidates[0].id,id,'Saving a region coordinate must retain the actual candidate id')}
  }
 }
 async function addMaterial(pageIndex,box,kind='material') {
  await clickText('.page-switch button',`第 ${pageIndex+1} 页`)
  await page.waitForSelector('.region-fields input')
  await saved(()=>clickText('.region-buttons button','添加本页材料区域'))
  const choices=await page.$$('.region-buttons[aria-label="当前题的材料区域"] button'); if(choices.length) await choices.at(-1).click()
  await rect(box)
  await role((await page.$$('.region-relation select')).length-1,kind)
 }
 async function recognize(id,label) {
  await choose(id);const receipt=page.waitForResponse(r=>relevant(r.url())&&new URL(r.url()).pathname===`/api/student/photo-study/candidates/${id}/recognize`);receipt.catch(()=>{});await clickText('.candidate-detail .card-actions button','识别');const response=await receipt;assert.ok(response.status()<400);const initial=(await response.json()).data;
  if(/10分钟预算|45秒/.test(initial?.error || '')){(active.budgetRecoveries ||= []).push({candidateId:id,initialError:initial.error,source:'Real service budget rejection; provider timeout is not inferred',action:'Public continue-recognition button'});await page.waitForSelector('[aria-label="识别已暂停"] button');await clickText('[aria-label="识别已暂停"] button','继续识别未完成题目');await page.waitForFunction(()=>document.querySelector('.desktop-modes button')?.disabled===false,{timeout:120000})}
  await page.waitForFunction(()=>!!document.querySelector('.verification') && document.querySelector('.candidate-detail .card-actions button')?.disabled===false,{timeout:120000})
  await captureState(label)
 }
 async function verify(answerStatus,learn=false,generateMap=true) {
  if(answerStatus==='blank'){
   let answerInput;for(const label of await page.$$('.card-fields label'))if((await label.evaluate(x=>x.textContent)).trim()==='原作答')answerInput=await label.$('input');assert.ok(answerInput);
   const before=await answerInput.evaluate(x=>x.value);if(before){
    const cardIndex=await page.$$eval('.candidate-title',xs=>xs.findIndex(x=>x.getAttribute('aria-pressed')==='true'));const id=(await batch()).candidates[cardIndex].id;
    active.manualEdits ||= [];active.manualEdits.push({source:'Visible blank printed answer slot; human correction, original raw retained',candidateId:id,beforeAnswer:before,intendedAnswer:''});await saved(()=>replaceInput(answerInput,''));await recognize(id,'human-blank-after-real-re-recognition');
    for(const label of await page.$$('.card-fields label'))if((await label.evaluate(x=>x.textContent)).trim()==='原作答')assert.equal(await (await label.$('input')).evaluate(x=>x.value),'');
   }
  }
  const latest=await batch(), selectedIndex=await page.$$eval('.candidate-title',xs=>xs.findIndex(x=>x.getAttribute('aria-pressed')==='true'));const selectedCandidate=latest.candidates[selectedIndex];
  if(selectedCandidate?.recognitionEvidence?.complete===true && await page.$eval('.verification input:not([type=checkbox])',x=>!!x.value))await fill('.verification input:not([type=checkbox])','');
  assert.equal(await page.$eval('.verification input:not([type=checkbox])',x=>x.value),'','Observed source must be complete; do not erase model missingness')
  await page.select('.verification select',answerStatus)
  for(const cb of await page.$$('.verification input[type=checkbox]')) if(!(await cb.evaluate(x=>x.checked))) await cb.click()
  await clickText('.verification button',learn?'确认题目，开始学习':'确认本题核对，准备收录')
  if(learn) {
   await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000})
   active.sessionPath=new URL(page.url()).pathname
   await page.waitForSelector('[aria-label="四步学习目录"]',{timeout:120000})
   if(generateMap){if(await page.$('.learning-map button'))await clickText('.learning-map button','查看讲解');await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim(),{timeout:120000})}
  } else await ready()
 }
 async function notebook(name) { await clickText('.target-row button','新建错题本');await fill('.create-row input',name);await page.click('.create-row button[type=submit]');await page.waitForFunction(()=>!!document.querySelector('.target-row select')?.value);await ready() }
 async function selected(ids) {
  const b=await batch(), inputs=await page.$$('.candidate-top input[type=checkbox]')
  for(let i=0;i<inputs.length;i++) if(!(await inputs[i].evaluate(x=>x.disabled)) && await inputs[i].evaluate(x=>x.checked)!==ids.includes(b.candidates[i].id)) await saved(()=>inputs[i].click())
 }
 async function collect(ids) { await selected(ids);await clickText('.review-footer button',`确认收录 ${ids.length} 道`);await page.waitForFunction(n=>document.body.innerText.includes(`已收录 ${n} 道`),{timeout:120000},ids.length);await ready();return batch() }
 async function split(id,assignments) {
  const before=await batch();await choose(id);await clickText('.candidate-detail summary','误合并？拆分为两道独立题')
  const selects=await page.$$('.candidate-detail details select');assert.equal(selects.length,assignments.length)
  for(let i=0;i<selects.length;i++)await selects[i].select(assignments[i])
  const response=page.waitForResponse(r=>relevant(r.url())&&new URL(r.url()).pathname.endsWith('/structure'))
  await clickText('.candidate-detail details button','确认拆分为两道题')
  if(await page.$('[aria-label="确认纠正识别"]'))await clickText('[aria-label="确认纠正识别"] button','确认纠正，建立新版本')
  assert.ok((await response).status()<400);await ready();const after=await batch()
  return after.candidates.filter(x=>!before.candidates.some(y=>y.id===x.id)).map(x=>x.id)
 }
 if(active.scenario==='source-gates'){
  active.batchId='aea0b135-2def-4a08-9348-72cfb3513d34';await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title');await ready();await clickText('.review-footer button','继续补拍');await page.waitForSelector('.capture-pages');await ready();
  const gates=await page.$$eval('.capture-pages article button',xs=>xs.filter(x=>['上移','下移','移除'].includes(x.textContent.trim())).map(x=>({text:x.textContent.trim(),disabled:x.disabled})));assert.equal(gates.length,6);assert.ok(gates.every(x=>x.disabled),'Already recognized pages cannot reorder or delete');active.captureGates=gates;await page.click('[aria-label="预览第 1 张图片"]');const preview=await page.$$eval('.image-preview button',xs=>xs.filter(x=>x.textContent.trim()==='移除此图').map(x=>x.disabled));assert.deepEqual(preview,[true]);await clickText('.image-preview button','关闭预览，继续添加');
  await captureState('recognized-source-removal-reorder-disabled');await clickText('.capture-pages button','手动框选题目');await page.waitForSelector('.batch-review');await ready();
  active.completedBatchId='a0e3cc84-ade7-4704-86c9-ec970df03e8c';active.authorizedNavigation=true;await page.goto(`${BASE}/student/photo-study?batch=${active.completedBatchId}`,{waitUntil:'domcontentloaded'});active.authorizedNavigation=false;await page.waitForSelector('.candidate-title');await ready();assert.equal((await batch()).status,'completed');assert.equal(await page.$eval('input[aria-label="选择题图"]',x=>x.disabled),true);assert.equal(await page.$eval('.desktop-upload .upload-target > button',x=>x.disabled),true);const controls=await page.$$eval('.review-footer button',xs=>xs.filter(x=>x.textContent.includes('继续补拍')).map(x=>({text:x.textContent,disabled:x.disabled})));assert.ok(controls.length&&controls.every(x=>x.disabled));await captureState('completed-source-addition-capture-disabled');await flush();assert.equal(active.network.filter(e=>e.path?.endsWith('/recognize')||e.path?.includes('/map/stream')).length,0,'Gate check issues no models');active.limitations.push('Actual disabled file/button gates observed; synthetic drop/paste handler boundaries covered separately by frontend regression, not claimed as physical device input.');return;
 }
 if(active.scenario==='F-answer-only-restore'){
  const prior=JSON.parse(await readFile(path.join(ctx.here,'results/2026-10-02T10-33-48-279Z-desktop/result.json'),'utf8')).runs.find(r=>r.scenario==='F-answer-only-repair');assert.equal(prior.status,'pass_for_executed_scope');active.batchId=prior.batchId;active.sessionPath=prior.sessionPath;active.priorMapEvidence='results/2026-10-02T10-33-48-279Z-desktop/result.json';
  await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title');await ready();await choose(prior.repairedCandidateId);await clickText('.candidate-detail button','继续学习');await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim(),{timeout:120000});assert.equal(new URL(page.url()).pathname,prior.sessionPath);await captureState('F-answer-only-cached-map-final-version-restored');await flush();assert.equal(active.network.filter(e=>e.path?.includes('/map/stream')).length,0,'Cached map restoration must not issue another model map');return;
 }
 if(active.scenario.startsWith('F-')&&active.scenario.endsWith('-repair')){
  const originalCase=active.scenario.replace(/-repair$/,'');const priorPath=path.join(ctx.here,'results/2026-10-02T10-24-21-225Z-desktop/result.json');const prior=JSON.parse(await readFile(priorPath,'utf8'));const original=prior.runs.find(r=>r.scenario===originalCase);assert.ok(original?.batchId);active.batchId=original.batchId;active.initialNegativeEvidence=path.relative(ctx.here,priorPath);active.initialNegativeApplication=prior.codeVersion;
  await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title,.capture-pages,.captured-pages');await ready();await captureState('F-original-negative-before-source-repair');
  const before=await batch(), oldPage=before.pages[0].id;const candidate=[...before.candidates].sort((a,b)=>Math.min(...a.regions.map(r=>r.rect.y))-Math.min(...b.regions.map(r=>r.rect.y)))[0];assert.ok(candidate);active.repairedCandidateId=candidate.id;active.manualEditStarted=true;active.sourceRepair='Actual additional frozen PNG uploaded through public acquisition UI, no hidden text fill';
  const isAnswer=originalCase==='F-answer-only', expectedPages=isAnswer?3:2;
  if(before.pages.length===1){await clickText('.review-footer button','继续补拍');await page.waitForSelector('.capture-pages,.captured-pages');await upload(isAnswer?['B-01','B-02']:['A-01'],expectedPages)}else{assert.equal(before.pages.length,expectedPages,'Reuse actual already uploaded clear sources');active.resumedUploadedSourcesEvidence=isAnswer?'results/2026-10-02T10-30-00-195Z-desktop/result.json':'results/2026-10-02T10-33-48-279Z-desktop/result.json'}
  active.uploadedClearSources=isAnswer?['B-01','B-02']:['A-01'];active.physicalPageOrder=isAnswer?['B-03','B-01','B-02']:[originalCase,'A-01'];active.readingOrderUsesPublicRegionControls=true;
  if(await page.$('.capture-pages,.captured-pages'))await clickText('.capture-pages button,.captured-pages button','手动框选题目');await page.waitForSelector('.batch-review');await ready();await choose(candidate.id);
  const view=await batch();assert.equal(view.pages[0].id,oldPage,'Original negative page retained at its actual physical index');
  const existing=(await batch()).candidates.find(c=>c.id===candidate.id);for(let i=0;i<existing.regions.length;i++)if(existing.regions[i].pageId===oldPage)await role(i,isAnswer?'answer':'material');
  if(isAnswer){await addMaterial(1,manifest.pages['B-01'].regions['B-Q1-stem'],'stem');await addMaterial(2,manifest.pages['B-02'].regions['B-Q1-diagram'],'material')}
  else if(!(await batch()).candidates.find(c=>c.id===candidate.id).regions.some(r=>r.pageId===view.pages[1].id&&r.role==='stem'))await addMaterial(1,manifest.pages['A-01'].regions['A-Q1'],'stem');
  if(!isAnswer){const current=(await batch()).candidates.find(c=>c.id===candidate.id);const index=current.regions.findIndex(r=>r.pageId===oldPage);assert.ok(index>=0,'Original negative association must remain until explicit public removal');const row=(await page.$$('.region-relation'))[index];assert.match(await row.evaluate(x=>x.textContent),/第 1 页/,'Removal row must reference original negative physical page');assert.equal(await (await row.$('select')).evaluate(x=>x.value),'material');await saved(()=>clickInRegion(row,'本题不使用此区域'),'PATCH',`/candidates/${candidate.id}`);const after=await batch();assert.equal(after.pages[0].id,oldPage,'Unlinking must retain original source page');assert.deepEqual(after.candidates.find(c=>c.id===candidate.id).rawCard,current.rawCard,'Unlinking must preserve pre-recognition raw card');assert.deepEqual(after.candidates.find(c=>c.id===candidate.id).regions.map(r=>r.pageId),[view.pages[1].id],'Only actual clear source remains associated');active.oldNegativeRegionExplicitlyUnlinked=true;active.unlinkedSourceRetained=true;await captureState('F-public-old-negative-association-removed-source-retained')}
  const wanted=isAnswer?['stem','material','answer']:['stem'];
  for(let target=0;target<wanted.length;target++){const current=(await batch()).candidates.find(c=>c.id===candidate.id);let index=current.regions.findIndex((r,i)=>i>=target&&r.role===wanted[target]);assert.ok(index>=0);while(index>target){const row=(await page.$$('.region-relation'))[index];const buttons=await row.$$('button');const response=page.waitForResponse(r=>relevant(r.url())&&r.request().method()==='PATCH'&&new URL(r.url()).pathname.endsWith(`/candidates/${candidate.id}`));for(const button of buttons)if((await button.evaluate(x=>x.textContent)).trim()==='提前阅读'){await button.click();break}assert.ok((await response).status()<400);await ready();index--}}
  await captureState('F-real-complete-sources-associated-before-recognition');await recognize(candidate.id,'F-after-clear-source-real-recognition');const repaired=(await batch()).candidates.find(c=>c.id===candidate.id);assert.equal(repaired.recognitionEvidence?.complete,true,'New full sources must independently pass model completeness');assert.match(repaired.card?.title || '',isAnswer?/长方形/:/12.*结果|结果.*12/);if(!isAnswer)assert.equal(repaired.card.options.length,4);
  await verify('readable',true,isAnswer);await captureState('F-source-repair-real-learning');active.sessionPath=new URL(page.url()).pathname;active.recoveryScope=isAnswer?'Complete B stem+diagram+answer association, real nonempty map':'One Q1 repaired from actual clear/full source; original negative other units remain unconfirmed, raw classification preserved';return;
 }
 if(active.scenario==='C') {
  if(process.env.PHOTO_ACCEPTANCE_RESUME_C_BATCH_ID){const id=process.env.PHOTO_ACCEPTANCE_RESUME_C_BATCH_ID;assert.match(id,/^[a-zA-Z0-9-]+$/);active.batchId=id;active.resumeExistingInitialC=true;await page.goto(`${BASE}/student/photo-study?batch=${id}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title');await ready()}else{await newBatch('teacher');await upload(['C-01','C-02'],2);await start('teacher')}
  if(process.env.PHOTO_ACCEPTANCE_RESTORE_C_AFTER_REGION_FIX==='1'){
   assert.equal(active.batchId,'18331169-1027-4991-a45a-d799f52b23e8','Restore only the observed C defect batch');
   await choose('5664ca34-4046-4ee6-a2d4-154524997df2');await clickText('.page-switch button','第 1 页');await clickText('[aria-label="当前题的材料区域"] button','区域 1');await rect([64,264,1536,594]);await role(0,'material');
   await clickText('[aria-label="当前题的材料区域"] button','区域 2');await rect(manifest.pages['C-01'].regions['C-Q1']);await role(1,'stem');
   const restored=(await batch()).candidates.find(c=>c.id==='5664ca34-4046-4ee6-a2d4-154524997df2');assert.deepEqual(restored.regions.map(r=>r.rect),[{x:64,y:264,width:1472,height:330},{x:85,y:637,width:1430,height:170}],'Both exact regions must persist before any new model call');active.restoredRegionDefectByPublicUI=true;await captureState('C-public-region-restoration-after-product-fix');
  }
  const initial=await batch(), groups={1:[],2:[],3:[]};active.initialModelUnitCount=initial.candidates.length
  for(const c of initial.candidates) {
   const title=c.card?.title || c.rawCard?.title || ''
   let group=active.restoredRegionDefectByPublicUI&&c.id==='5664ca34-4046-4ee6-a2d4-154524997df2'?1:/一共|总共/.test(title)?1:/平均/.test(title)?2:/26|长方形/.test(title)?3:0
   if(/一共|总共/.test(title)&&/平均/.test(title))active.initialModelAggregatedIndependentUnits=true
   if(!group && c.regions.some(r=>r.pageId===initial.pages[1].id))group=3
   if(!group && c.regions.every(r=>r.pageId===initial.pages[0].id && r.rect.y<600))group=1
   assert.ok(group,'Unmatched original candidate requires explicit human source review, not an inferred grouping');groups[group].push(c.id)
  }
  assert.ok(Object.values(groups).every(x=>x.length),'All three source questions require observed candidates')
  active.manualEditStarted=true;active.manualStructureSource='Authored truth + observed pixels, not a model-quality correction hidden from initial output'
  const ids={}
  for(const number of [1,2,3])ids[number]=groups[number].length>1?await merge(groups[number]):groups[number][0]
  for(const number of [1,2,3]) {
   await choose(ids[number]);const b=await batch(), candidate=b.candidates.find(x=>x.id===ids[number])
   for(let i=0;i<candidate.regions.length;i++) {
    const r=candidate.regions[i];await role(i,r.pageId===b.pages[1].id?'answer':r.rect.y<600?'material':'stem')
   }
   if(number===1&&active.initialModelAggregatedIndependentUnits){
    await clickText('.page-switch button','第 1 页');const stemIndex=candidate.regions.filter(r=>r.pageId===b.pages[0].id).findIndex(r=>r.rect.y>=600);assert.ok(stemIndex>=0,'Human Q1 source correction needs original broad stem region');await clickText('[aria-label="当前题的材料区域"] button',`区域 ${stemIndex+1}`);await rect(manifest.pages['C-01'].regions['C-Q1']);await captureState('C-human-overmerged-Q1-frame-corrected')
   }
   if(number<3 && !candidate.regions.some(r=>r.pageId===b.pages[0].id&&r.rect.y<600))await addMaterial(0,manifest.pages['C-01'].regions['C-M1'])
   if(number===3 && !candidate.regions.some(r=>r.pageId===b.pages[1].id))await addMaterial(1,manifest.pages['C-02'].regions['C-Q3-answer'],'answer')
   await recognize(ids[number],`C-Q${number}-real-after-association`)
   const title=await page.$eval('.card-fields textarea',x=>x.value)
   assert.match(title,number===1?/一共|总共/:number===2?/平均/:/26/)
   await verify(number===2?'blank':'readable',number===3)
  }
  assert.equal((await batch()).candidates.length,3,'Shared material is not an independent question; dependent subparts stay together')
  await captureState('C-three-independent-units-one-dependent-session')
  return
 }
 if(active.scenario==='D') {
  if(process.env.PHOTO_ACCEPTANCE_RESUME_D_BATCH_ID){active.batchId=process.env.PHOTO_ACCEPTANCE_RESUME_D_BATCH_ID;assert.match(active.batchId,/^[a-zA-Z0-9-]+$/);await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.capture-pages');active.priorDuplicateUploadEvidence='results/2026-10-02T10-04-45-031Z-desktop/result.json'}else{await newBatch('teacher');await upload(['A-01','D-duplicate'],1)}
  active.exactDuplicateIsSinglePersistedPage=true;await start('teacher')
  const b=await batch();assert.equal(b.candidates.length,4,'Exact duplicate page must not add independent units');active.actualModelMissedUnitCount=0
  await captureState('D-real-duplicate-four-units')
  active.limitations.push('No actual model omission in this run; manual empty-batch box path is separately labelled, never counted as observed model miss')
  return
 }
 if(active.scenario==='D-manual-box') {
  await newBatch('teacher');await upload(['A-01'],1)
  const manual=await page.$$eval('.capture-pages button,.captured-pages button',nodes=>nodes.some(x=>x.textContent.includes('手动框选')))
  assert.ok(manual,'UI gap: no explicit manual review acquisition completion entry; do not invent delete/seed API')
  await clickText('.capture-pages button,.captured-pages button','手动框选');await page.waitForSelector('.batch-review')
  active.manualEditStarted=true;active.modelQualityDenominatorEligible=false;active.manualStructureSource='Human manual frame path from no auto-location; NOT a model omission'
  await clickText('.region-buttons button','添加题目区域');await ready();await rect(manifest.pages['A-01'].regions['A-Q3'])
  const b=await batch();assert.equal(b.candidates.length,1);await recognize(b.candidates[0].id,'D-manual-added-Q3-real-recognition');await verify('blank')
  await captureState('D-manual-box-confirmed')
  return
 }
 if(active.scenario==='E-split') {
  await newBatch('teacher');await upload(['A-01'],1);await start('teacher')
  const b=await batch();assert.equal(b.candidates.length,4);active.manualEditStarted=true;active.modelQualityDenominatorEligible=false
  const merged=await merge(b.candidates.slice(0,2).map(x=>x.id));await choose(merged);await captureState('E-intentional-human-merge-of-independent-Q1-Q2')
  const current=await batch(), item=current.candidates.find(x=>x.id===merged)
  for(let i=0;i<item.regions.length;i++)await role(i,'stem')
  const ids=await split(merged,item.regions.map(r=>r.rect.y<780?'1':'2'))
  assert.equal(ids.length,2);assert.equal((await batch()).candidates.length,4)
  for(const id of ids){await recognize(id,'E-independent-after-split-'+ids.indexOf(id));await verify('readable')}
  await captureState('E-two-independent-questions-restored-four-total')
  return
 }
 if(active.scenario==='E-protected' || active.scenario==='E-merge') {
  let b,original,duplicate;
  if(process.env.PHOTO_ACCEPTANCE_RESUME_E_PROTECTED_BATCH_ID){
   active.batchId=process.env.PHOTO_ACCEPTANCE_RESUME_E_PROTECTED_BATCH_ID;assert.match(active.batchId,/^[a-zA-Z0-9-]+$/);await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title');await ready();b=await batch();
   const collected=b.candidates.filter(c=>c.status==='collected'&&c.wrongQuestionId);assert.equal(collected.length,2);for(const c of collected)assert.match(c.card?.title || '',/12.*结果|结果.*12/,'Both observed precondition records must be complete Q1');[original,duplicate]=collected.map(c=>c.id);active.resumedCorrectProtectedPrecondition=true;active.preconditionEvidence='results/2026-10-02T10-21-30-585Z-desktop/result.json';active.manualEditStarted=true;active.modelQualityDenominatorEligible=false;await captureState('E-resumed-two-actual-Q1-collected');
  }else{
  await newBatch('teacher');await upload(['A-01'],1);await start('teacher')
  b=await batch();assert.equal(b.candidates.length,4);original=b.candidates[0].id
  await choose(original);active.manualEditStarted=true;active.modelQualityDenominatorEligible=false
  active.manualStructureSource='Deliberate duplicate human full-question frame for A-Q1; not reported as model mis-split'
  const beforeAddIds=new Set(b.candidates.map(c=>c.id));const added=page.waitForResponse(r=>relevant(r.url())&&r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/candidates'));await clickText('.region-buttons button','添加题目区域');const addedView=(await (await added).json()).data;await ready();const newCandidates=addedView.candidates.filter(c=>!beforeAddIds.has(c.id));assert.equal(newCandidates.length,1);duplicate=newCandidates[0].id;assert.equal(await selectedId(),duplicate,'Add-region product UI must automatically select the actual new stable id');await choose(duplicate);await rect(manifest.pages['A-01'].regions['A-Q1']);b=await batch();assert.deepEqual(b.candidates.find(c=>c.id===duplicate).regions[0].rect,{x:85,y:272,width:1430,height:442});assert.notEqual(duplicate,original)
  await recognize(duplicate,'E-human-duplicate-full-Q1-real-recognition');const duplicateCard=(await batch()).candidates.find(c=>c.id===duplicate);assert.match(duplicateCard.card?.title || '',/12.*结果|结果.*12/,'Artificial duplicate must be the actual complete Q1, not a different original candidate')
  await notebook('结构修订验收'+Date.now())
  for(const id of [original,duplicate]){await choose(id);await verify('readable')}
  await collect([original,duplicate]);await captureState('E-two-collected-human-structure-defects')
  }
  const before=await batch();assert.equal(before.candidates.filter(c=>[original,duplicate].includes(c.id)&&c.wrongQuestionId).length,2,'Capture legal UI collection dedup/precondition limitation if two cannot exist');assert.equal(new Set(before.candidates.filter(c=>[original,duplicate].includes(c.id)).map(c=>c.wrongQuestionId)).size,2,'Two actual distinct effective collection records are required for the E 2-to-1 precondition')
  const successor=await merge([original,duplicate]);await captureState('E-protected-two-to-pending-one')
  b=await batch();assert.equal(b.candidates.filter(c=>c.wrongQuestionId).length,0,'Old effective collection references leave current batch projection')
  assert.equal(b.candidates.find(c=>c.id===successor).status,'located');assert.equal(b.candidates.find(c=>c.id===successor).sessionId,null,'Do not inherit old completed session')
  await recognize(successor,'E-successor-real-recognition');await choose(successor);await verify('readable');await collect([successor])
  b=await batch();assert.equal(b.candidates.filter(c=>c.wrongQuestionId).length,1)
  await captureState('E-two-to-pending-to-one-effective-collected')
  active.limitations.push('Current batch effective-reference 2→0→1 is observed in real UI/HTTP. Historical audit and wrong-event count need root isolated HTTP evidence; no claim of those from UI alone.')
  return
 }
 if(active.scenario==='H-collect-first') {
  if(ctx.priorA&&process.env.PHOTO_ACCEPTANCE_H_COLLECT_FIRST_NEW_MANUAL!=='1') { active.batchId=ctx.priorA.batchId;active.reusedSameRunA=true;await page.goto(`${BASE}/student/photo-study?batch=${active.batchId}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.candidate-title');await ready() } else {await newBatch('collect');await upload(['A-01'],1);if(process.env.PHOTO_ACCEPTANCE_H_COLLECT_FIRST_NEW_MANUAL==='1'){active.manualEditStarted=true;active.manualStructureSource='Public manual frame of complete A-Q1 for independent collect-before-learn; not auto-location quality';await clickText('.capture-pages button,.captured-pages button','手动框选题目');await page.waitForSelector('.batch-review');await clickText('.region-buttons button','添加题目区域');await ready();await rect(manifest.pages['A-01'].regions['A-Q1']);const manual=await batch();assert.equal(manual.candidates.length,1);await recognize(manual.candidates[0].id,'H-collect-first-manual-Q1-real-recognition')}else await start('collect')}
  if(process.env.PHOTO_ACCEPTANCE_ASSERT_COMPLETED_RECOVERY==='1'){
   const initial=await batch();assert.equal(initial.status,'draft','Owned public batch read must recover erroneous partial-completed state');active.partialCompletedRecovery={source:'Old real completed/409 evidence in results/2026-10-02T10-59-20-543Z-desktop/result.json',firstReadRevision:initial.revision,status:initial.status};const receipt=page.waitForResponse(r=>relevant(r.url())&&r.request().method()==='GET'&&new URL(r.url()).pathname===`/api/student/photo-study/batches/${active.batchId}`);active.authorizedNavigation=true;await page.reload({waitUntil:'domcontentloaded'});active.authorizedNavigation=false;const repeated=(await (await receipt).json()).data;assert.equal(repeated.status,'draft');assert.equal(repeated.revision,initial.revision,'Repeated public owned read must not add another recovery revision');active.partialCompletedRecovery.repeatReadRevision=repeated.revision;await page.waitForSelector('.candidate-title');await ready();await captureState('H-partial-completed-owned-read-recovered-stable')
  }
  const b=await batch(), id=b.candidates.find(x=>(x.card?.title||'').includes('12')&&!x.sessionId)?.id;assert.ok(id,'A-Q1 not previously learned must exist for collect-first')
  await choose(id);assert.equal(b.candidates.find(x=>x.id===id).sessionId,null,'Precondition: not previously learned');if(!b.targetNotebookId)await notebook('先收录后学习'+Date.now());await verify('readable')
  const collected=await collect([id]), saved=collected.candidates.find(c=>c.id===id);assert.ok(saved.wrongQuestionId)
  active.collectionWrongQuestionId=saved.wrongQuestionId;await captureState('H-collected-before-first-learning')
  await choose(id);await clickText('.candidate-detail button','继续学习');await page.waitForFunction(()=>location.pathname.includes('/photo-study/sessions/'),{timeout:120000})
  active.sessionPath=new URL(page.url()).pathname;await page.waitForSelector('[aria-label="四步学习目录"]')
  if(await page.$('.learning-map button'))await clickText('.learning-map button','查看讲解')
  await page.waitForFunction(()=>!!document.querySelector('.learning-map .rich-copy')?.textContent.trim(),{timeout:120000});await captureState('H-first-learning-after-explicit-collection')
  await flush();const snapshots=active.network.filter(e=>e.path?.endsWith('/coaching')).map(e=>e.response?.data).filter(Boolean)
  assert.ok(snapshots.some(x=>x.wrongQuestionId===saved.wrongQuestionId),'Coach resolves the exact earlier collection record')
  return
 }
 throw new Error('Unimplemented extended scenario: '+active.scenario)
}
