// Conservative independent truth comparison. Exact mismatch means human semantic
// review is required; do not silently count paraphrases as wrong or copy answers.
const anchors = {
 'A-Q1':/结果.*12|12.*结果/, 'A-Q2':/18.*因数|因数.*18/,
 'A-Q3':/3\s*[/／]\s*4|frac\{3\}\{4\}/, 'A-Q4':/x\s*\+\s*3/,
 'B-Q1':/长方形/, 'C-Q1':/一共|总共/, 'C-Q2':/平均/,
 'C-Q3':/26/,
}
const normalize = value => (typeof value === 'string' ? value : JSON.stringify(value ?? null)).replace(/\$|\s|[。；;]/g,'').replace(/×/g,'*').replace(/÷/g,'/').replace(/[（]/g,'(').replace(/[）]/g,')')
function optionPairs(options=[]) { return Object.fromEntries(options.map(x=>[x.label,normalize(x.content)])) }
export function compareRealOutputs(run, truth) {
 const sourceRepair=run.scenario.startsWith('F-')&&run.scenario.endsWith('-repair')
 const prefix=sourceRepair?(run.scenario==='F-answer-only-repair'?'B-':'A-'):run.scenario.startsWith('A-') || run.scenario.startsWith('H') || run.scenario.startsWith('D') || run.scenario.startsWith('E') || run.scenario==='legacy-solve' ? 'A-' : run.scenario.startsWith('B') ? 'B-' : run.scenario.startsWith('C') ? 'C-' : null
 if(!prefix) return { scope:'negative case', modelQuality:run.initialCompletenessEvidence || [], humanRepairSeparate:true }
 const expected=truth.units.filter(x=>sourceRepair?x.id===(prefix==='B-'?'B-Q1':'A-Q1'):x.id.startsWith(prefix))
 const recognized=run.network.filter(e=>e.path?.endsWith('/recognize') && e.response?.data).map(e=>({at:e.at,phase:e.phase,candidate:e.response.data}))
 return {
  scope:'independent authored truth; printed answers; no real photo quality claim',
  rule:'Exact normalized comparison is conservative. review_needed requires independent semantic adjudication; never auto-promote to pass.',
  expectedUnitCount:expected.length,
  expectedUnits:expected.map(unit=>({
   unitId:unit.id,
   expected:{stem:unit.stem,options:unit.options,studentAnswer:unit.student_answer,answerStatus:unit.student_answer_status,referenceAnswer:unit.reference_answer,materials:unit.material_ids,subquestions:unit.subquestions},
   outputs:recognized.filter(x=>anchors[unit.id]?.test(x.candidate.rawCard?.title || x.candidate.card?.title || '')).map(x=>{
    const card=x.candidate.rawCard || x.candidate.card || {}
    const expectedOptions=Object.fromEntries(Object.entries(unit.options).map(([k,v])=>[k,normalize(v)]))
    const actualOptions=optionPairs(card.options)
    return {at:x.at,phase:x.phase,candidateId:x.candidate.id,status:x.candidate.status,error:x.candidate.error || null,
     actual:{stem:card.title,options:card.options,studentAnswer:card.userAnswer,answerStatus:x.candidate.recognitionEvidence?.answerStatus,referenceAnswer:x.candidate.referenceAnswer,regions:x.candidate.regions},
     comparisons:{
      stem:normalize(card.title)===normalize(unit.stem)?'exact_match':'review_needed',
      options:JSON.stringify(actualOptions)===JSON.stringify(expectedOptions)?'exact_match':'mismatch',
      studentAnswer:normalize(card.userAnswer)===normalize(unit.student_answer)?'exact_match':'review_needed',
      answerStatus:x.candidate.recognitionEvidence?.answerStatus===unit.student_answer_status?'match':'mismatch',
      referenceAnswer:normalize(x.candidate.referenceAnswer?.value)===normalize(unit.reference_answer)?'exact_match':x.candidate.referenceAnswer?'review_needed':'missing',
      materialAndSubquestionRelations:'requires_review_of_original_regions_and_confirmed_structure',
     }}
   })
  })),
  unmatchedCandidates:recognized.filter(x=>!expected.some(u=>anchors[u.id]?.test(x.candidate.rawCard?.title || x.candidate.card?.title || ''))).map(x=>({candidateId:x.candidate.id,phase:x.phase,status:x.candidate.status,title:x.candidate.rawCard?.title || x.candidate.card?.title || null})),
 }
}
