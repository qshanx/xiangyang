import {test} from 'node:test'
import assert from 'node:assert/strict'
import {safeAnimationTime,selectAnimationOption,receiveAnimationFeedback,decodeAnimationLesson} from '../src/modules/lesson-animation.ts'
test('choice and server success require a separate continue action',()=>{
 const state={phase:'question',selectedOptionId:null,passed:false}
 const selected=selectAnimationOption(state,'c');assert.equal(selected.phase,'question');assert.equal(selected.passed,false)
 const wrong=receiveAnimationFeedback(selected,false);assert.equal(wrong.phase,'feedback');assert.equal(wrong.passed,false)
 const retry=selectAnimationOption(wrong,'c');assert.equal(retry.phase,'question')
 const saved=receiveAnimationFeedback(retry,true);assert.equal(saved.phase,'feedback');assert.equal(saved.passed,true)
 assert.equal(receiveAnimationFeedback(saved,false).passed,true)
})
test('seek and restore respect unsolved gate, invalid time is safe',()=>{
 const clip={gateMs:10000,durationMs:15000}
 assert.equal(safeAnimationTime(clip,false,14900),10000);assert.equal(safeAnimationTime(clip,true,14900),14900)
 for(const time of [-100,NaN,Infinity])assert.equal(safeAnimationTime(clip,false,time),0)
 assert.equal(safeAnimationTime(clip,true,18000),15000)
})
test('public decoder rejects leaked authority or unsafe media paths',()=>{
 const lesson={lessonRef:'lesson:92735',catalogVersion:'v1',progress:{revision:0,clips:{},currentClipId:null},
  source:{documentId:4,documentVersionId:6,fileHash:'a'.repeat(64)},
  clips:[{id:'u1-02',gateMs:10000,durationMs:15000,video:'/learning-media/english-unit1/v1/u1-02-abcdef12.mp4',
   captions:'/learning-media/english-unit1/v1/u1-02-abcdef12.vtt',poster:'/learning-media/english-unit1/v1/u1-02-abcdef12.jpg',
   cues:[],checkpoint:{id:'q1',prompt:'?',options:[{id:'a',text:'a'},{id:'b',text:'b'},{id:'c',text:'c'}]}}]}
 assert.equal(decodeAnimationLesson(null),null);assert.equal(decodeAnimationLesson(lesson),lesson)
 const leaked=structuredClone(lesson);leaked.clips[0].checkpoint.correctOptionId='c';assert.throws(()=>decodeAnimationLesson(leaked))
 const unsafe=structuredClone(lesson);unsafe.clips[0].video='https://example.com/movie.mp4';assert.throws(()=>decodeAnimationLesson(unsafe))
})
