#!/usr/bin/env node
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import { randomUUID, createHash } from 'node:crypto'
import { assert, unwrap, delay, stateOf, replyOf, consumeSse, preserved, collectionValid, answerFor, splitAiCoachMessage, buildAiCoachAnswerMessage, latencySummary } from './lib.mjs'
const here=dirname(fileURLToPath(import.meta.url))
export const suite=JSON.parse(await readFile(join(here,'cases.json'),'utf8'))
export const rubric=JSON.parse(await readFile(join(here,'rubric.json'),'utf8'))
export function createClient({baseUrl,token,timeoutMs=110000}) {
  const root=new URL(baseUrl)
  assert(['http:','https:'].includes(root.protocol)&&!root.username&&!root.password&&!root.search, 'invalid_base_url')
  const headers={authorization:`Bearer ${token}`}
  const url=p=>new URL('/api/'+p,root)
  async function json(path, body, form) {
    const response=await fetch(url(path),{method:body||form?'POST':'GET',headers:{...headers,...(!form&&body?{'content-type':'application/json'}:{})},body:form|| (body?JSON.stringify(body):undefined),signal:AbortSignal.timeout(timeoutMs),redirect:'error'})
    assert(response.ok,`http_${response.status}`)
    return unwrap(await response.json())
  }
  async function stream(id,body,options={}) {
    const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs)
    const started=performance.now()
    const response=await fetch(url(`student/wrong-questions/${id}/coaching/action/stream`),{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body),signal,redirect:'error'})
    return consumeSse(response,{started,signal,...options})
  }
  return {json,stream}
}
export async function runScenario(client,testCase,path,image,{collectionWaitMs=180000,onProgress=()=>{}}={}) {
  const run={id:randomUUID(),caseId:testCase.id,path,status:'running',checks:[],turns:[],transcript:[],failures:[]}
  const scenarioStarted=performance.now()
  run.timings={}
  let state, id
  const check=(name,fn)=>{fn();run.checks.push(name)}
  const read=async()=>stateOf(await client.json(`student/wrong-questions/${id}/coaching`),id)
  const control=async(action,targetStage,message='')=>{
    const body={action,stage:state.stage,message,requestId:randomUUID(),...(targetStage?{targetStage}:{})}
    state=stateOf(await client.json(`student/wrong-questions/${id}/coaching/action`,body),id)
    if(targetStage) assert(state.stage===targetStage,'stage_not_saved')
    return body
  }
  const send=async(message,label,requestId=randomUUID(),replay=false)=>{
    const body={action:'conversation_send',stage:state.stage,message,requestId}
    const turn={id:randomUUID(),requestId,label,category:['ack','normal_question'].includes(label)?'short':state.stage==='guide'?'guide':'other',stage:state.stage,replay,status:'running'}
    const turnStarted=performance.now()
    run.turns.push(turn);onProgress(`${testCase.id}/${path}: ${label}`)
    try {
      const response=await client.stream(id,body,{onDelta:content=>{turn.streamCharacters=(turn.streamCharacters||0)+content.length;if(turn.firstMs===undefined&&content.trim())turn.firstMs=Math.round(performance.now()-turnStarted)}})
      Object.assign(turn,{firstMs:response.firstMs,totalMs:response.totalMs,streamCharacters:response.content.length})
      state=stateOf(response.done,id)
      const reply=replyOf(state,body)
      assert(replay||response.content.trim(),'no_visible_stream_content')
      assert(replay||response.content===reply.content,'stream_saved_content_mismatch')
      turn.status='complete';turn.messageId=reply.id
      return {body,reply}
    } catch(error) {turn.status='failed';turn.totalMs=Math.round(performance.now()-turnStarted);turn.error=safeError(error);throw error}
  }
  try {
    const uploadRequestId=randomUUID()
    const upload=()=>{
      const form=new FormData();form.set('mode','conversation');form.set('requestId',uploadRequestId);form.set('userAnswer',testCase.originalAnswer)
      form.set('file',new Blob([image],{type:testCase.mime}),testCase.imageName)
      return client.json('student/wrong-question-uploads',null,form)
    }
    const uploadStarted=performance.now()
    const uploaded=await upload();run.timings.uploadMs=Math.round(performance.now()-uploadStarted);id=uploaded.wrongQuestionId;run.wrongQuestionId=id
    assert(Number.isSafeInteger(id)&&id>0,'upload_id_missing')
    const replayUpload=await upload()
    check('upload_idempotent',()=>assert(replayUpload.wrongQuestionId===id,'duplicate_upload'))
    state=await read();run.sessionId=state.sessionId
    await send('请根据我上传的原题生成学习地图，准确读题，说明正确答案、关键知识、解题步骤、易错点和自检方法。','map')
    run.checks.push('guide')
    await send('明白了','ack')
    await send(testCase.followUp,'normal_question')
    run.checks.push('normal_question')
    if(path==='recovery') {
      const request={action:'conversation_send',stage:state.stage,message:'请再给我一个检查原题的提示，不要完整重讲。',requestId:randomUUID()}
      const cancellation=new AbortController()
      let accepted=false,completed=false
      try {
        await client.stream(id,request,{signal:cancellation.signal,onAccepted:()=>{accepted=true;cancellation.abort()}})
        completed=true
      } catch(error) { if(!accepted) throw error }
      assert(accepted&&!completed,'interruption_not_exercised')
      run.turns.push({id:randomUUID(),label:'intentional_interrupt',requestId:request.requestId,stage:state.stage,category:'guide',status:'cancelled'})
      await control('conversation_stop')
      state=await read()
      check('stop_unblocks',()=>assert(!state.messages.some(m=>m.status==='streaming'),'stuck_after_stop'))
      await send(request.message,'retry_after_stop',request.requestId)
      const before=structuredClone(state)
      await send(request.message,'idempotent_replay',request.requestId,true)
      check('retry_idempotent',()=>{preserved(before,state);assert(state.messages.length===before.messages.length,'duplicate_retry_messages')})
    }
    if(path==='recovery') {
      // The normal path exercises Feynman; this path exercises the optional skip.
      await control('conversation_stage','practice');run.checks.push('feynman_skipped')
    } else {
      await control('conversation_stage','explain')
      await send(path==='correction'?testCase.wrongExplanation:testCase.explanation,'feynman')
      if(path==='correction') await send(testCase.explanation,'corrected_explanation')
      run.checks.push('feynman');await control('conversation_stage','practice')
    }
    const type=path==='correction'?'fill_blank':'single_choice'
    const typeName=type==='fill_blank'?'填空':'单选（ABCD四个选项）'
    const {reply}=await send(testCase.practice.replace('{type}',typeName),'variant')
    const card=splitAiCoachMessage(reply.content).question
    check('card_schema',()=>assert(card?.type===type,'missing_or_invalid_card'))
    const answer=answerFor(card,testCase)
    const chosen=path==='correction'?(type==='fill_blank'?'不知道，猜是0':card.options.find(x=>x.label!==answer).label):answer
    const submission=await send(buildAiCoachAnswerMessage(card,chosen,reply.id),'card_answer')
    check('answer_association',()=>{
      const saved=state.messages.find(m=>m.requestId===submission.body.requestId)
      assert(saved?.content===submission.body.message&&submission.reply.replyTo===saved.id,'card_answer_mismatch')
    })
    if(path==='correction') await send(`我重新计算，答案应为${answer}，请核对刚才同一道题。`,'corrected_answer')
    const beforeReplay=structuredClone(state)
    await send(submission.body.message,'answer_replay',submission.body.requestId,true)
    check('answer_idempotent',()=>{preserved(beforeReplay,state);assert(state.messages.length===beforeReplay.messages.length,'duplicate_answer')})
    run.checks.push('practice')
    const beforeReload=structuredClone(state);state=await read()
    check('reload',()=>preserved(beforeReload,state))
    await control('conversation_stage','review')
    await send(testCase.reflection,'reflection');run.checks.push('review')
    const beforeExit=structuredClone(state)
    await control('conversation_end');state=await read()
    check('exit_persisted',()=>{preserved(beforeExit,state);assert(state.stage==='review','exit_stage_lost')})
    onProgress(`${testCase.id}/${path}: 等待后台整理`)
    const collectionStarted=performance.now()
    const until=Date.now()+collectionWaitMs
    while(state.collection.status!=='complete'&&Date.now()<until) {
      assert(state.collection.status!=='failed','collection_failed')
      await delay(Math.min(1000,Math.max(0,until-Date.now())));state=await read()
    }
    run.timings.collectionWaitMs=Math.round(performance.now()-collectionStarted)
    check('collection',()=>collectionValid(state,id,testCase.originalAnswer))
    check('collection_preserves_messages',()=>preserved(beforeExit,state))
    run.status='backend_pass'
  } catch(error) {run.status='failed';run.failures.push(safeError(error))}
  finally {
    if(id) {try{state=await read()}catch{run.failures.push('final_read_failed');run.status='failed'}}
    if(state){run.transcript=state.messages;run.collection=state.collection}
    run.timings.scenarioMs=Math.round(performance.now()-scenarioStarted)
  }
  return run
}
export function safeError(error) {
  // Deliberately omit remote error text, network URLs, token strings and stack traces.
  if(error?.code==='ENOENT') return 'input_file_missing'
  if(error?.code==='EACCES'||error?.code==='EPERM') return 'permission_denied'
  return /^[a-z][a-z0-9_]{1,90}$/.test(error?.message||'')?error.message:error?.name==='TimeoutError'?'request_timeout':error?.name==='AbortError'?'request_aborted':'request_or_validation_failed'
}
export function reportFor(runs,options) {
  const latency=latencySummary(runs,rubric,options.modelKind==='real')
  const ratio=(names,max)=>Math.round(max*runs.reduce((sum,r)=>sum+names.filter(n=>r.checks.includes(n)).length,0)/(runs.length*names.length))
  const flow=ratio(['upload_idempotent','guide','practice','review'],20)+Math.round(5*runs.filter(r=>r.checks.includes('feynman')||r.checks.includes('feynman_skipped')).length/runs.length)
  const persistence=ratio(['reload','exit_persisted','collection','collection_preserves_messages'],10)
  const recovery=runs.filter(r=>r.path==='recovery')
  const interaction=ratio(['card_schema','answer_association','answer_idempotent'],7)+(recovery.length?Math.round(3*recovery.filter(r=>r.checks.includes('retry_idempotent')&&r.checks.includes('stop_unblocks')).length/recovery.length):0)
  const autoSubtotal=(latency.score??0)+flow+persistence+interaction
  return {version:suite.version,rubricVersion:rubric.version,runId:options.runId,createdAt:new Date().toISOString(),environment:{origin:new URL(options.baseUrl).origin,modelKind:options.modelKind,modelLabel:options.modelLabel||'未提供，无法比较模型版本'},
    backendStatus:runs.every(r=>r.status==='backend_pass')?'pass':'fail',releaseStatus:runs.some(r=>r.status==='failed')?'fail':'pending_review_and_browser',
    coverage:{cases:[...new Set(runs.map(r=>r.caseId))],paths:[...new Set(runs.map(r=>r.path))],runs:runs.length,fullMatrix:runs.length===18&&suite.cases.every(c=>['normal','correction','recovery'].every(p=>runs.filter(r=>r.caseId===c.id&&r.path===p).length===3))},
    scores:{latency:latency.score,flow,interactionBackend:interaction,persistence,teaching:null,browser:null,autoSubtotal,total:null},latency,runs,
    limitations:['后端直连不验证浏览器绘制、点击和布局；浏览器5分待实际验收。','模型类型与名称由运行参数声明；受控模型不计速度分和教学分。','仅两道固定题和受约束的变式，不能代表所有学生和题型。','首字是非空delta接收，不能替代有效教学反馈或实际屏幕绘制时间。']}
}
function markdown(report) {
  const turnNames={map:'学习地图',ack:'确认理解',normal_question:'普通提问',feynman:'费曼学习',variant:'变式训练',card_answer:'题卡作答',reflection:'反思回顾'}
  return `# 错题本评测报告\n\n运行：${report.runId}\n\n后端：${report.backendStatus}；发布验收：${report.releaseStatus}。\n\n已评分小计：${report.scores.autoSubtotal}；总分：待教学与浏览器评审（不能当作100分总分）。\n\n|题目|路径|结果|失败原因|\n|---|---|---|---|\n${report.runs.map(r=>`|${r.caseId}|${r.path}|${r.status}|${r.failures.join(', ')}|`).join('\n')}\n\n## 逐轮对话耗时\n\n|对话动作|样本|首字P50(ms)|首字P95(ms)|完成P50(ms)|完成P95(ms)|\n|---|---:|---:|---:|---:|---:|\n${Object.entries(report.latency.turns).map(([k,v])=>`|${turnNames[k]}|${v.samples}|${v.firstP50Ms??'未测'}|${v.firstP95Ms??'未测'}|${v.totalP50Ms??'未测'}|${v.totalP95Ms??'未测'}|`).join('\n')}\n\n## 速度计分分组\n\n|类别|样本|首字P50(ms)|首字P95(ms)|完成P95(ms)|\n|---|---:|---:|---:|---:|\n${Object.entries(report.latency.groups).map(([k,v])=>`|${k}|${v.samples}|${v.firstP50Ms??'未测'}|${v.firstP95Ms??'未测'}|${v.totalP95Ms??'未测'}|`).join('\n')}\n\n${report.limitations.map(x=>'- '+x).join('\n')}\n\n原题原图未写入报告；对话证据仅包含本次专用测试记录。review-packet.json 可交给 Codex 评审。\n`
}
export async function main(argv=process.argv.slice(2)) {
  const args={}
  for(let i=0;i<argv.length;i++) {
    const k=argv[i]
    assert(['--execute','--help','--base-url','--case','--path','--repeat','--model-kind','--model-label','--out','--collection-wait-ms'].includes(k),'unknown_argument')
    args[k]=['--execute','--help'].includes(k)?true:argv[++i]
  }
  if(args['--help']||!args['--execute']) {
    console.log('Node 22: node --experimental-strip-types scripts/wrongbook-eval/run.mjs --execute --base-url http://127.0.0.1:PORT --model-kind real|controlled [--case factorization|geometry|all] [--path normal|correction|recovery|all] [--repeat 1..3] [--out PATH]\n认证：WRONGBOOK_EVAL_TOKEN；原图：WRONGBOOK_FACTOR_IMAGE / WRONGBOOK_GEOMETRY_IMAGE（默认本机 Downloads 同名文件）。使用专用测试学生，会上传原图并创建学习记录、调用模型；报告仅本地保存。默认两题、三路径、各一次；--repeat 3 为18次。')
    return
  }
  const baseUrl=args['--base-url'];assert(baseUrl,'missing_base_url')
  const root=new URL(baseUrl)
  assert(['127.0.0.1','localhost','[::1]'].includes(root.hostname)||process.env.WRONGBOOK_EVAL_ALLOW_REMOTE==='1','remote_requires_explicit_opt_in')
  assert(process.env.WRONGBOOK_EVAL_TOKEN,'missing_test_student_token')
  assert(['real','controlled'].includes(args['--model-kind']),'missing_model_kind')
  const repeat=Number(args['--repeat']||1);assert(Number.isInteger(repeat)&&repeat>=1&&repeat<=3,'invalid_repeat')
  const cases=suite.cases.filter(c=>!args['--case']||args['--case']==='all'||c.id===args['--case']);assert(cases.length,'unknown_case')
  const paths=['normal','correction','recovery'].filter(p=>!args['--path']||args['--path']==='all'||p===args['--path']);assert(paths.length,'unknown_path')
  const wait=Number(args['--collection-wait-ms']||180000);assert(Number.isInteger(wait)&&wait>=1000&&wait<=600000,'invalid_collection_wait')
  // Preflight all images before any HTTP mutation; no partial run caused by missing files.
  const images=new Map()
  for(const c of cases){const bytes=await readFile(process.env[c.imageEnv]||join(homedir(),'Downloads',c.imageName));assert(bytes.length>0&&bytes.length<=10*1024*1024,'invalid_image_size');images.set(c.id,bytes)}
  const runId=randomUUID(),out=resolve(args['--out']||join(here,'../../.runtime/wrongbook-eval',runId))
  await mkdir(out,{recursive:true,mode:0o700})
  const client=createClient({baseUrl,token:process.env.WRONGBOOK_EVAL_TOKEN})
  const runs=[]
  const persist=async()=>{
    const report=reportFor(runs,{baseUrl,runId,modelKind:args['--model-kind'],modelLabel:args['--model-label']})
    const evidence=JSON.stringify(report)
    const packet={evidenceSha256:createHash('sha256').update(evidence).digest('hex'),rubric,cases:cases.map(({imageEnv,imageName,mime,...c})=>c),report}
    await writeFile(join(out,'report.json'),evidence,{mode:0o600})
    await writeFile(join(out,'report.md'),markdown(report),{mode:0o600})
    await writeFile(join(out,'review-packet.json'),JSON.stringify(packet,null,2),{mode:0o600})
    return report
  }
  for(const c of cases)for(const path of paths)for(let attempt=1;attempt<=repeat;attempt++) {
    const result=await runScenario(client,c,path,images.get(c.id),{collectionWaitMs:wait,onProgress:line=>console.log(`[${attempt}/${repeat}] ${line}`)})
    result.attempt=attempt;result.imageSha256=createHash('sha256').update(images.get(c.id)).digest('hex');runs.push(result)
    await persist();console.log(`${c.id}/${path}: ${result.status} ${result.failures.join(',')}`)
  }
  const report=await persist();console.log(`报告：${join(out,'report.md')}`)
  // 2 means backend passed but quality/browser acceptance is still pending.
  process.exitCode=report.backendStatus==='fail'?1:2
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(error=>{console.error(`评测未完成：${safeError(error)}`);process.exitCode=1})
