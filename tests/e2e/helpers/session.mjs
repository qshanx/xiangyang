import { expect } from '@playwright/test'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { target } from './target.mjs'
export const root=fileURLToPath(new URL('../',import.meta.url))
export const source=await readFile(root+'fixtures/cases.json','utf8')
export const suite=JSON.parse(source)
export const runId=process.env.E2E_RUN_ID||'manual'
export const selected=target()
if(!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new Error('Invalid E2E_RUN_ID')
export async function login(page) {
 const account=selected.mode==='production'
  ? {username:process.env.E2E_USERNAME,password:process.env.E2E_PASSWORD}
  : JSON.parse(await readFile(root+'.runtime/account.json','utf8'))
 await page.goto('/login')
 await page.getByRole('textbox',{name:'手机号',exact:true}).fill(account.username)
 await page.getByRole('textbox',{name:'密码',exact:true}).fill(account.password)
 await page.getByRole('button',{name:'登录 · 开启向阳之旅'}).click()
 await expect(page).toHaveURL(/\/student\/dashboard(?:[?#]|$)/, {timeout:20000})
}
export async function evidence(page,c,kind,fn) {
 const path=root+`.runtime/runs/${runId}/${kind}-${c.id}`
 await mkdir(path,{recursive:true})
 const result={runId,caseId:c.id,subject:c.subject,kind,target:selected.mode,baseURL:selected.baseURL,releaseSha:selected.releaseSha,startedAt:new Date().toISOString(),datasetSha256:createHash('sha256').update(source).digest('hex'),gitHead:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),workingTreeDirty:!!execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim(),flow:'running',steps:[],defects:[],errors:[],responses:[],quality:{sourceFidelity:null,answerCorrect:null,challengeHandling:null,gradingCorrect:null,teaching:null}}
 const pending=new Set()
 const listener=response=>{const url=new URL(response.url());if(!url.pathname.startsWith('/api/student/'))return;if(!/wrong-question|chat-sessions|photo-study/.test(url.pathname))return;if(!response.headers()['content-type']?.includes('application/json'))return;const task=response.json().then(body=>{result.responses.push({path:url.pathname,method:response.request().method(),status:response.status(),body})}).catch(()=>{});pending.add(task);task.finally(()=>pending.delete(task))}
 page.on('response',listener)
 const step=async(name,action)=>{const start=Date.now();console.log(`${kind}/${c.id}: ${name}`);result.currentStep=name;await writeFile(path+'/progress.json',JSON.stringify(result,null,2)+'\n');await action();result.steps.push({name,passed:true,elapsedMs:Date.now()-start});await page.screenshot({path:`${path}/${String(result.steps.length).padStart(2,'0')}-${name}.png`,fullPage:true,timeout:5000});await writeFile(path+'/progress.json',JSON.stringify(result,null,2)+'\n')}
 try {await fn({result,step,path});result.flow=result.defects.length?'failed':'passed';result.flowCompleted=true}
 catch(error) {result.flow='failed';result.errors.push(String(error.message).slice(0,4000));throw error}
 finally {page.off('response',listener);await Promise.race([Promise.allSettled([...pending]),new Promise(resolve=>setTimeout(resolve,3000))]);result.endedAt=new Date().toISOString();result.url=page.url();result.visibleText=await page.locator('body').innerText().catch(()=> '');await page.screenshot({path:path+'/final.png',fullPage:true,timeout:5000}).catch(()=>{});await writeFile(path+'/result.json',JSON.stringify(result,null,2)+'\n')}
}
export async function wrongIdle(page) {
 await expect(page.locator('.coach-workspace')).toBeVisible({timeout:30000})
 await expect(page.locator('.thinking')).toHaveCount(0,{timeout:130000})
 const errors=await page.locator('.error-bar,.incomplete').allTextContents()
 expect(errors, 'AI response must complete without error').toEqual([])
}
export async function wrongSend(page,text) {
 const count=await page.locator('.messages .message.assistant').count()
 await page.getByRole('textbox',{name:'给教练的消息'}).fill(text)
 await page.locator('.composer').getByRole('button',{name:'发送',exact:true}).click()
 await expect(page.locator('.messages .message.assistant')).toHaveCount(count+1,{timeout:30000})
 await wrongIdle(page)
 await expect(page.locator('.messages .message.assistant').last()).toHaveAttribute('data-status','complete')
}
export async function stage(page,label) {
 await page.getByRole('navigation',{name:'四步学习目录'}).getByRole('button',{name:new RegExp(label)}).click()
 await expect(page.getByRole('navigation',{name:'四步学习目录'}).getByRole('button',{name:new RegExp(label)})).toHaveAttribute('aria-current','step')
 await wrongIdle(page)
}
