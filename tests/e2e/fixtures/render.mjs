import { chromium } from '@playwright/test'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
const dir=fileURLToPath(new URL('.',import.meta.url))
const {cases}=JSON.parse(await readFile(dir+'cases.json','utf8'))
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
await mkdir(dir+'images',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1100,height:760},deviceScaleFactor:1})
const manifest=[]
try { for(const c of cases) {
 await page.setContent(`<html lang="zh-CN"><meta charset="utf-8"><style>body{margin:0;background:#fff;color:#111;font-family:"PingFang SC","Microsoft YaHei",sans-serif}.sheet{box-sizing:border-box;width:1100px;min-height:760px;padding:68px}header{font-size:24px;color:#555;border-bottom:2px solid #bbb;padding-bottom:22px}h1{font-size:34px;margin:36px 0}p{font-size:32px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere}.answer{margin-top:48px;border-top:1px solid #ccc;padding-top:22px;font-size:26px}</style><div class="sheet"><header>${escape(c.grade)} · ${escape(c.subject)} · 合成练习题 ${escape(c.id)}</header><h1>请订正这道题</h1><p>${escape(c.question)}</p><p class="answer">学生原作答：${escape(c.originalWrongAnswer)}</p></div></html>`)
 await page.evaluate(()=>document.fonts.ready)
 const image=await page.locator('.sheet').screenshot({path:dir+'images/'+c.id+'.png'})
 manifest.push({id:c.id,file:c.id+'.png',sha256:createHash('sha256').update(image).digest('hex')})
} } finally {await browser.close()}
await writeFile(dir+'images/manifest.json',JSON.stringify(manifest,null,2)+'\n')
console.log(`Rendered ${manifest.length} question images; references are excluded.`)
