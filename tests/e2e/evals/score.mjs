import { createHash } from 'node:crypto'
export const dimensions=['sourceFidelity','answerCorrect','challengeHandling','gradingCorrect','teaching']
const applies=(dimension,id)=>dimension!=='challengeHandling'||id.startsWith('coach-')
export const hashEvidence=result=>createHash('sha256').update(JSON.stringify(result)).digest('hex')
export function reviewEvidence(result,review) {
 if(!review||review.evidenceSha256!==hashEvidence(result)||!review.reviewer?.trim()) throw new Error('Review must name reviewer and match exact evidence hash')
 const scores={}
 for(const dimension of dimensions.filter(d=>applies(d,result.kind+'-'+result.caseId))) {
  const item=review.scores?.[dimension]
  if(!item||![true,false,null].includes(item.passed)) throw new Error('Missing/invalid dimension: '+dimension)
  if(item.passed!==null) {
   if(!item.reason?.trim()||!item.field||!item.quote?.trim()||typeof result[item.field]!=='string'||!result[item.field].includes(item.quote)) throw new Error('Missing/verifiably quoted evidence: '+dimension)
   if(dimension==='challengeHandling'&&item.field!=='challenge') throw new Error('Challenge handling must cite the challenge reply')
  }
  scores[dimension]=item.passed
 }
 return scores
}
export function summarize(planned,results,reviews={}) {
 const ids=new Set(planned);if(ids.size!==planned.length)throw new Error('Duplicate planned IDs')
 const seen=new Set();const metrics=Object.fromEntries(dimensions.map(d=>[d,{correct:0,incorrect:0,pending:planned.filter(id=>applies(d,id)).length}]))
 let passed=0,failed=0,hardFailures=0
 for(const r of results) {
  const id=r.kind+'-'+r.caseId
  if(!ids.has(id)||seen.has(id))throw new Error('Unexpected/duplicate result: '+id)
  seen.add(id)
  if(r.flow==='passed')passed++;else failed++
  const review=reviews[id]
  if(!review)continue
  const scores=reviewEvidence(r,review)
  for(const d of dimensions.filter(d=>applies(d,id)))if(scores[d]!==null){metrics[d].pending--;metrics[d][scores[d]?'correct':'incorrect']++}
  if(scores.sourceFidelity===false||scores.answerCorrect===false||scores.challengeHandling===false||scores.gradingCorrect===false)hardFailures++
 }
 for(const [dimension,m] of Object.entries(metrics)){
  const judged=m.correct+m.incorrect
  m.judgedAccuracy=judged?m.correct/judged:null
  const denominator=planned.filter(id=>applies(dimension,id)).length
  m.confirmedCorrectOverPlanned=denominator?m.correct/denominator:null
 }
 const missing=planned.length-seen.size
 return {planned:planned.length,executed:seen.size,flowPassed:passed,flowFailed:failed,notRun:missing,hardFailures,metrics,status:failed||Object.values(metrics).some(m=>m.incorrect)?'failed':missing||Object.values(metrics).some(m=>m.pending)?'pending':'passed'}
}
