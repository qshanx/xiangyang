import { splitAiCoachMessage, buildAiCoachAnswerMessage } from '../../frontend/src/utils/aiCoachQuestion.ts'
export { splitAiCoachMessage, buildAiCoachAnswerMessage }
export const unwrap = x => x && Object.hasOwn(x, 'data') ? x.data : x
export const assert = (value, code) => { if (!value) throw new Error(code) }
export const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
export function percentile(values, q) {
  const sorted = values.filter(Number.isFinite).sort((a,b)=>a-b)
  return sorted.length ? sorted[Math.ceil(sorted.length*q)-1] : null
}
export function stateOf(body, id) {
  const value = unwrap(body)
  assert(value?.wrongQuestionId === id && value?.conversation?.sessionId === `wrong-question:${id}`, 'wrong_question_or_session_mismatch')
  assert(Array.isArray(value.conversation.messages), 'missing_messages')
  return value.conversation
}
export function replyOf(state, request) {
  const users = state.messages.filter(m => m.role === 'user' && m.requestId === request.requestId)
  assert(users.length === 1, 'missing_or_duplicate_answer')
  assert(users[0].content === request.message.trim() && users[0].stage === request.stage, 'saved_answer_mismatch')
  const replies = state.messages.filter(m => m.role === 'assistant' && m.replyTo === users[0].id)
  const reply = replies.at(-1)
  assert(reply?.status === 'complete' && reply.content?.trim() && reply.stage === request.stage, 'reply_not_complete')
  return reply
}
// SSE bytes may split UTF-8, CRLF, fields and JSON across arbitrary TCP chunks.
export async function consumeSse(response, { started, signal, onAccepted, onDelta } = {}) {
  assert(response.ok, `http_${response.status}`)
  assert(/text\/event-stream/i.test(response.headers.get('content-type') || ''), 'not_sse')
  const decoder = new TextDecoder(), reader = response.body.getReader()
  let buffer = '', firstMs = null, content = '', done, doneCount = 0
  const accept = frame => {
    const lines = frame.split(/\r?\n/)
    const event = lines.find(x=>x.startsWith('event:'))?.slice(6).trim()
    const data = lines.filter(x=>x.startsWith('data:')).map(x=>x.slice(5).replace(/^ /,'')).join('\n')
    if (!data) return
    let payload
    try { payload = JSON.parse(data) } catch { throw new Error('invalid_sse_json') }
    if (event === 'error') throw new Error(`sse_error_${Number(payload.status)||'unknown'}`)
    if (event === 'accepted') onAccepted?.(payload)
    if (event === 'delta' && typeof payload.content === 'string') {
      if (firstMs === null && payload.content.trim()) firstMs = Math.round(performance.now()-started)
      content += payload.content
      onDelta?.(payload.content)
    }
    if (event === 'done') { doneCount++; done=payload }
  }
  try {
    while (true) {
      signal?.throwIfAborted()
      const part = await reader.read()
      buffer += decoder.decode(part.value || new Uint8Array(), {stream:!part.done})
      let match
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        accept(buffer.slice(0,match.index)); buffer=buffer.slice(match.index+match[0].length)
      }
      if (part.done) break
    }
    assert(!buffer.trim(), 'truncated_sse_frame')
    assert(doneCount === 1, 'missing_or_duplicate_done')
    return {done,content,firstMs,totalMs:Math.round(performance.now()-started)}
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock() }
}
export function preserved(before, after) {
  for (const m of before.messages.filter(m=>m.status === 'complete')) {
    const saved=after.messages.find(n=>n.id===m.id)
    assert(saved && ['role','content','stage','status','replyTo','requestId','imageId'].every(k=>saved[k]===m[k]), 'persisted_message_changed_or_lost')
  }
}
export function collectionValid(state, id, originalAnswer) {
  const job=state.collection
  assert(job?.status === 'complete' && job.through === state.messages.length, 'collection_incomplete')
  assert(typeof job.summary === 'string' && job.summary.trim(), 'collection_summary_missing')
  const sources=new Set([`source:${id}`,`source-answer:${id}`,...state.messages.map(m=>m.id)])
  assert(Array.isArray(job.items) && job.items.length>0, 'collection_wrong_answer_missing')
  for (const item of job.items) {
    assert(item.wrongQuestionId===id && item.sessionId===state.sessionId && sources.has(item.questionMessageId) && sources.has(item.answerMessageId), 'collection_association_mismatch')
    if(originalAnswer!==undefined){
      const q=item.questionMessageId===`source:${id}`?{role:'assistant',content:job.sourceText}:state.messages.find(m=>m.id===item.questionMessageId)
      const a=item.answerMessageId===`source-answer:${id}`?{role:'user',content:originalAnswer}:state.messages.find(m=>m.id===item.answerMessageId)
      assert(q?.role==='assistant'&&a?.role==='user'&&typeof item.questionQuote==='string'&&item.questionQuote.trim()&&q.content?.includes(item.questionQuote)&&typeof item.answerQuote==='string'&&item.answerQuote.trim()&&a.content?.includes(item.answerQuote),'collection_quote_or_role_mismatch')
    }
    assert(item.id===`${state.sessionId}:${item.questionMessageId}:${item.answerMessageId}`, 'collection_item_id_mismatch')
  }
  assert(new Set(job.items.map(x=>x.id)).size===job.items.length, 'duplicate_collection_items')
  assert(job.items.some(x=>x.questionMessageId===`source:${id}`&&x.answerMessageId===`source-answer:${id}`), 'original_wrong_answer_not_collected')
}
export function answerFor(card, testCase) {
  if(card.type==='fill_blank') return testCase.answer
  const matches=card.options.filter(x=>new RegExp(testCase.optionPattern).test(x.text.replace(/\\(?:left|right)/g,'').replace(/[\s{}\\]/g,'')))
  assert(matches.length===1, 'variant_reference_not_unique_or_unmatched')
  return matches[0].label
}
export function latencySummary(runs, rubric, realModel) {
  const rows=runs.flatMap(r=>r.turns).filter(t=>t.status==='complete'&&!t.replay)
  const turnLabels=['map','ack','normal_question','feynman','variant','card_answer','reflection']
  const turns={}
  for(const label of turnLabels) {
    const values=rows.filter(t=>t.label===label)
    turns[label]={samples:values.length,firstP50Ms:percentile(values.map(t=>t.firstMs),.5),firstP95Ms:percentile(values.map(t=>t.firstMs),.95),totalP50Ms:percentile(values.map(t=>t.totalMs),.5),totalP95Ms:percentile(values.map(t=>t.totalMs),.95)}
  }
  const groups={}
  for(const key of ['short','guide','other']) {
    const values=rows.filter(t=>t.category===key)
    groups[key]={samples:values.length,firstP50Ms:percentile(values.map(t=>t.firstMs),.5),firstP95Ms:percentile(values.map(t=>t.firstMs),.95),totalP95Ms:percentile(values.map(t=>t.totalMs),.95)}
  }
  const score=rows.length&&realModel?Math.round(rows.reduce((sum,t)=>{
    const limits=rubric.latencyPolicy[t.category]
    const grade=(v,max)=>!Number.isFinite(v)?0:v<=max?10:v<=2*max?5:0
    return sum+grade(t.firstMs,limits.firstMs)+grade(t.totalMs,limits.totalMs)
  },0)/rows.length):null
  return {score,turns,groups,failedTurns:runs.flatMap(r=>r.turns).filter(t=>t.status==='failed').length}
}
