import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const directory=resolve(__dirname,'../scripts/policies/grade7-math-wholebook')
const names=['chapters1-2-source.json','chapter3-source.json','chapter4-source.json','chapter5-source.json','chapter6-head-source.json','chapter6-tail-source.json','book-end-source.json']
const policies=names.map(name=>JSON.parse(readFileSync(resolve(directory,name),'utf8')))
const pages=policies.flatMap(p=>p.pages)
test('manual source policies cover all remaining original teaching pages and no chapter divider',()=>{
 const sourcePages=[...new Set(pages.map(p=>p.physicalPage))].sort((a:number,b:number)=>a-b)
 const expected=Array.from({length:201},(_,i)=>i+9).filter(n=>![50,80,102,132,162].includes(n)&&!(n>=9&&n<=22)&&!(n>=40&&n<=42))
 assert.deepEqual(sourcePages,expected);assert.ok(policies.every(p=>p.humanApproval===false&&p.pdfHash==='6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea'))
 const items=pages.flatMap(p=>p.items),regions=pages.flatMap(p=>p.figures)
 assert.equal(items.filter(item=>item.question).length,476);assert.equal(regions.length,367)
 const ids=pages.flatMap(page=>page.items.map((item:any)=>`${item.sectionCode||page.sectionCode}:p${page.physicalPage}:${item.slug}`));assert.equal(new Set(ids).size,ids.length)
})
test('same-page ownership, cross-page parents, nested subquestions and procedure numbering stay distinct',()=>{
 const item=(page:number,slug:string)=>pages.filter(p=>p.physicalPage===page).flatMap(p=>p.items).find(i=>i.slug===slug)
 assert.equal(pages.find(p=>p.physicalPage===26).sectionCode,'1-3');assert.ok(pages.filter(p=>p.physicalPage===26).flatMap(p=>p.items).some(i=>i.sectionCode==='1-2'))
 const procedure=pages.filter(p=>p.physicalPage===76).flatMap(p=>p.items).find(i=>i.numberedItemsRole==='procedure_steps');assert.ok(procedure);assert.equal(procedure.question.parts?.length||0,0)
 const {flattenParts,textParts}=require('../scripts/compile-grade7-math-wholebook')
 const nested=item(194,'exercise-3-q3');assert.ok(nested);const parts=flattenParts(nested.question.parts,'q');assert.ok(parts.some((p:any)=>p.parentKey));assert.equal(new Set(parts.map((p:any)=>p.key)).size,parts.length)
 assert.deepEqual(textParts('（1）第一问；（2）第二问。','q').map((p:any)=>p.label),['1','2'])
 assert.ok(pages.flatMap(p=>p.items).some(i=>i.sourcePages?.length>1&&i.question))
})
test('original partial solutions, empty answer table and original editorial errors are retained',()=>{
 const all=pages.flatMap(p=>p.items)
 assert.equal(all.filter(i=>i.question?.answerState==='original_partial').length,3)
 assert.ok(all.filter(i=>i.question?.answerState==='original_partial').every(i=>i.question.originalSolutionText))
 const total=all.find(i=>i.slug==='total-q10');assert.ok(total.sourceEditorialIssues.length);assert.match(total.text,/km\/s/)
 const end=all.find(i=>i.slug==='total-q5');assert.match(end.text,/2π/)
 const cells=all.filter(i=>i.table).flatMap(i=>i.table.rows.flat());assert.ok(cells.some(cell=>cell===''))
 assert.ok(all.filter(i=>i.question).every(i=>i.knowledgePointKeys?.length))
})
