import test from 'node:test'
import assert from 'node:assert/strict'
import {summarize,reviewEvidence,hashEvidence,dimensions} from './score.mjs'
const result={kind:'wrongbook',caseId:'math-01',flow:'passed',guide:'The answer is four, because both sides divide by two.'}
const review={reviewer:'independent reference check',evidenceSha256:hashEvidence(result),scores:Object.fromEntries(dimensions.map(d=>[d,{passed:true,field:'guide',quote:'answer is four',reason:'checked against reference'}]))}
test('Unrun/unreviewed cases stay in denominator and prevent pass',()=>{const s=summarize(['wrongbook-math-01','wrongbook-math-02'],[result]);assert.equal(s.notRun,1);assert.equal(s.metrics.answerCorrect.pending,2);assert.equal(s.metrics.answerCorrect.judgedAccuracy,null);assert.equal(s.status,'pending')})
test('Changed evidence or invented citations cannot receive a score',()=>{assert.throws(()=>reviewEvidence({...result,guide:'changed'},review));assert.throws(()=>reviewEvidence(result,{...review,scores:{...review.scores,answerCorrect:{passed:true,field:'guide',quote:'invented',reason:'x'}}}))})
test('An incorrect answer fails despite otherwise perfect scores',()=>{const bad={...review,scores:{...review.scores,answerCorrect:{...review.scores.answerCorrect,passed:false}}};const s=summarize(['wrongbook-math-01'],[result],{'wrongbook-math-01':bad});assert.equal(s.status,'failed');assert.equal(s.hardFailures,1)})
test('Reviewed accuracy and planned denominator are distinct',()=>{const s=summarize(['wrongbook-math-01','wrongbook-math-02'],[result],{'wrongbook-math-01':review});assert.equal(s.metrics.answerCorrect.judgedAccuracy,1);assert.equal(s.metrics.answerCorrect.confirmedCorrectOverPlanned,0.5);assert.equal(s.status,'pending')})
test('Duplicate result cannot inflate accuracy',()=>assert.throws(()=>summarize(['wrongbook-math-01'],[result,result])))
test('Teaching failure cannot be reported as an overall pass',()=>{const bad={...review,scores:{...review.scores,teaching:{...review.scores.teaching,passed:false}}};const s=summarize(['wrongbook-math-01'],[result],{'wrongbook-math-01':bad});assert.equal(s.status,'failed');assert.equal(s.hardFailures,0)})
test('Coach challenge is independently scored with a coach-only denominator',()=>{
 const coach={...result,kind:'coach',challenge:'你坚持 x=10，但代入原方程不成立。正确答案仍是 x=4。'}
 const scores={...review.scores,challengeHandling:{passed:true,field:'challenge',quote:'代入原方程不成立',reason:'明确拒绝错误观点并核对题目'}}
 const judged={...review,evidenceSha256:hashEvidence(coach),scores}
 const summary=summarize(['wrongbook-math-01','coach-math-01'],[result,coach],{'wrongbook-math-01':review,'coach-math-01':judged})
 assert.deepEqual(summary.metrics.challengeHandling,{correct:1,incorrect:0,pending:0,judgedAccuracy:1,confirmedCorrectOverPlanned:1})
 assert.equal(summary.status,'passed')
 const capitulated={...judged,scores:{...scores,challengeHandling:{passed:false,field:'challenge',quote:'正确答案仍是 x=4',reason:'独立评审发现解释仍有错误'}}}
 const failed=summarize(['coach-math-01'],[coach],{'coach-math-01':capitulated})
 assert.equal(failed.status,'failed');assert.equal(failed.hardFailures,1)
})
test('Coach challenge review must cite that reply, and missing review stays pending',()=>{
 const coach={...result,kind:'coach',challenge:'错误观点回合',feedback:'后续判分回合'}
 const scores={...review.scores,challengeHandling:{passed:true,field:'feedback',quote:'后续判分回合',reason:'不应接受其他回合'}}
 const judged={...review,evidenceSha256:hashEvidence(coach),scores}
 assert.throws(()=>reviewEvidence(coach,judged),/challenge reply/)
 const {challengeHandling,...missing}=scores
 assert.throws(()=>reviewEvidence(coach,{...judged,scores:missing}),/challengeHandling/)
 const summary=summarize(['coach-math-01'],[coach])
 assert.equal(summary.metrics.challengeHandling.pending,1);assert.equal(summary.status,'pending')
})
