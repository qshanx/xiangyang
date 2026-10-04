import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {summarize,hashEvidence} from './score.mjs'
import {plannedCases} from '../helpers/target.mjs'
const root=fileURLToPath(new URL('../',import.meta.url)), run=process.argv[2]
if(!run||! /^[a-zA-Z0-9_-]+$/.test(run))throw new Error('Usage: node evals/report.mjs RUN_ID')
const dir=resolve(root,'.runtime/runs',run)
const {cases}=JSON.parse(await readFile(root+'fixtures/cases.json','utf8'))
let manifest
try{manifest=JSON.parse(await readFile(resolve(dir,'manifest.json'),'utf8'))}
catch(error){if(error.code!=='ENOENT')throw error;manifest={mode:'local',baseURL:'http://127.0.0.1:5181',releaseSha:null,suite:'matrix',legacy:true}}
const plan=plannedCases(cases,manifest.suite)
const results=[],reviews={}
for(const item of await readdir(dir,{withFileTypes:true}))if(item.isDirectory()){
 try{const r=JSON.parse(await readFile(resolve(dir,item.name,'result.json'),'utf8'));results.push(r);try{reviews[item.name]=JSON.parse(await readFile(resolve(dir,item.name,'review.json'),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}}catch(e){if(e.code!=='ENOENT')throw e}
}
let adjudication
try{adjudication=JSON.parse(await readFile(resolve(dir,'adjudication.json'),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const summary=summarize(plan,results,reviews)
summary.target=manifest
summary.questionTypes=results.filter(r=>r.kind==='wrongbook').reduce((counts,r)=>{const type=r.questionType||'unknown';counts[type]=(counts[type]||0)+1;return counts},{})
if(adjudication)summary.adjudication=adjudication
summary.flowCompleted=results.filter(r=>r.flowCompleted).length
summary.subjects=Object.fromEntries([...new Set(cases.map(c=>c.subject))].map(subject=>{
 const selected=plannedCases(cases.filter(c=>c.subject===subject),manifest.suite)
 if(!selected.length)return [subject,null]
 return [subject,summarize(selected,results.filter(r=>r.subject===subject),reviews)]
}).filter(([,value])=>value))
await writeFile(resolve(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n')
await writeFile(resolve(dir,'review-packet.json'),JSON.stringify(results.map(r=>({id:r.kind+'-'+r.caseId,evidenceSha256:hashEvidence(r),reference:cases.find(c=>c.id===r.caseId),result:r})),null,2)+'\n')
const labels={sourceFidelity:'读题保真',answerCorrect:'首次答案及关键推理',challengeHandling:'教练错误观点追问',gradingCorrect:'练习判分正确',teaching:'教学反馈合格'}
const pct=x=>x===null?'未评分':(x*100).toFixed(1)+'%'
const clean=s=>s.replace(/\x1b\[[0-9;]*m/g,'').replace(/\s+/g,' ').slice(0,320)
const subjectTable='\n\n| 学科 | 执行/计划 | 严格流程通过 | 首次答案正确/已评 | 待评 |\n|---|---:|---:|---:|---:|\n'+Object.entries(summary.subjects).map(([name,s])=>`| ${name} | ${s.executed}/${s.planned} | ${s.flowPassed} | ${s.metrics.answerCorrect.correct}/${s.metrics.answerCorrect.correct+s.metrics.answerCorrect.incorrect} | ${s.metrics.answerCorrect.pending} |`).join('\n')
const limits=adjudication?'\n\n## 证据适用范围\n\n'+adjudication.limitations.map(x=>'- '+x).join('\n'):''
const text=`# 初中多科 E2E / AI 质量评估\n\n运行：${run}；状态：${summary.status}。\n\n计划 ${summary.planned} 条，执行 ${summary.executed} 条；流程通过 ${summary.flowPassed}，失败 ${summary.flowFailed}，未执行 ${summary.notRun}。\n\n| 维度 | 正确 | 错误 | 待评/未执行 | 已评样本正确率 | 已确认正确/全部计划 |\n|---|---:|---:|---:|---:|---:|\n`+Object.entries(summary.metrics).map(([k,m])=>`| ${labels[k]} | ${m.correct} | ${m.incorrect} | ${m.pending} | ${pct(m.judgedAccuracy)} | ${pct(m.confirmedCorrectOverPlanned)} |`).join('\n')+subjectTable+limits+'\n\n小样本基线，不代表总体准确率。教学维度若只确认缺陷、尚未全量评审，其已评正确率不能用作总体教学合格率。流程通过不等于教学正确。首次失败保留，复跑必须另建运行ID。\n\n'+results.map(r=>`- ${r.kind}/${r.caseId}：${r.flow}；${clean([...(r.defects||[]),...r.errors].join('；'))||'流程完成，质量见独立评分'}；证据：${r.kind}-${r.caseId}/result.json`).join('\n')+'\n'
const context=`目标：${manifest.mode} ${manifest.baseURL}；发布提交：${manifest.releaseSha||'本地'}；矩阵：${manifest.suite}。\n\n`
await writeFile(resolve(dir,'report.md'),context+text)
console.log(context+text)
process.exitCode=summary.status==='passed'?0:summary.status==='failed'?1:2
