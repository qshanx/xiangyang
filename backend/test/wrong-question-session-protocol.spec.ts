import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import type { CoachTarget, QuestionCoachingStore, CoachingContext } from '../src/student/question-coaching/question-coaching.store'
function fixture(target: CoachTarget) {
 const calls: unknown[]=[]
 const row: CoachingContext={id:target.id,target,userId:8,coachingState:newCoaching(),question:{title:'原题',type:'short_answer',options:[],knowledgePoints:[]},userAnswer:'B',correctAnswer:'A',difficulty:2,hasSourceImage:false,
  runConversationAction:async body=>{calls.push(body)},readConversation:async()=>({stage:'practice',revision:1,messages:[]}),readTraining:async()=>null,readHistory:async()=>[]}
 const store:QuestionCoachingStore={load:async()=>row,compareAndSwap:async()=>{throw Error('not used')},saveImageAndState:async()=>{throw Error('not used')},readImage:async()=>{throw Error('not used')},readSourceImage:async()=>{throw Error('not used')}}
 return {coaching:new QuestionCoachingService(store,{} as any),calls}
}
test('the common learning Interface delegates legacy commands without rewriting request identity',async()=>{
 const target={kind:'wrong-question' as const,id:7},fixtureValue=fixture(target)
 const body={action:'conversation_stage',targetStage:'practice',stage:'guide',message:'未发送草稿',requestId:'original'}
 const result=await fixtureValue.coaching.learningAction(8,target,body)
 assert.deepEqual(fixtureValue.calls,[body]);assert.equal(result.conversation.stage,'practice')
})
test('a resolved photo target rejects legacy conversation writes before touching its Adapter',async()=>{
 const target={kind:'photo-session' as const,id:'original-photo'},fixtureValue=fixture(target)
 await assert.rejects(fixtureValue.coaching.learningAction(8,{kind:'wrong-question',id:7},{action:'conversation_send'}),/拍题四步辅导/)
 assert.equal(fixtureValue.calls.length,0)
})
