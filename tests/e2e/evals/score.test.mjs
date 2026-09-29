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
