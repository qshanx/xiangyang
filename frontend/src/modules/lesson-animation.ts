export type AnimationPosition = {positionMs:number;passed:boolean;attempts:number}
export type AnimationProgress = {revision:number;currentClipId:string|null;clips:Record<string,AnimationPosition>}
export type PublicAnimationClip = {
  id:string;title:string;optional:boolean;durationMs:number;gateMs:number
  video:string;captions:string;poster:string;physicalPages:number[];knowledgePointId:number|null
  checkpoint:{id:string;prompt:string;options:Array<{id:string;text:string}>}
  cues:Array<{startMs:number;endMs:number;text:string;translation:string}>
}
export type AnimationLesson = {
  catalogVersion:string;lessonRef:string;clips:PublicAnimationClip[]
  source:{documentId:number;documentVersionId:number;fileHash:string;physicalPages:number[]}
  progress:AnimationProgress
}
export type AnimationCommand = {
  commandId:string;catalogVersion:string;clipId:string;expectedRevision:number
} & ({kind:'progress';positionMs:number}|{kind:'checkpoint';optionId:string})
export type AnimationWriteResult = {progress:AnimationProgress;correct?:boolean;feedback?:string}
export type AnimationPlayerPhase = 'watching'|'question'|'feedback'|'continuing'|'ended'
export type AnimationPlayerState = {phase:AnimationPlayerPhase;selectedOptionId:string|null;passed:boolean}
export function safeAnimationTime(clip:Pick<PublicAnimationClip,'durationMs'|'gateMs'>,passed:boolean,requestedMs:number):number {
  return Math.max(0,Math.min(Number.isFinite(requestedMs)?requestedMs:0,passed?clip.durationMs:clip.gateMs))
}
export function selectAnimationOption(state:AnimationPlayerState,optionId:string):AnimationPlayerState {
  return {...state,phase:'question',selectedOptionId:optionId}
}
export function receiveAnimationFeedback(state:AnimationPlayerState,correct:boolean):AnimationPlayerState {
  return {...state,phase:'feedback',passed:state.passed||correct}
}
export function decodeAnimationLesson(value:unknown):AnimationLesson|null {
  if(value===null)return null
  const lesson=value as AnimationLesson
  if(!lesson||!/^lesson:[1-9]\d*$/.test(lesson.lessonRef)||typeof lesson.catalogVersion!=='string'
    ||!Array.isArray(lesson.clips)||!lesson.clips.length||!lesson.progress||!Number.isSafeInteger(lesson.progress.revision)
    ||!lesson.source||!Number.isSafeInteger(lesson.source.documentId)||!Number.isSafeInteger(lesson.source.documentVersionId)
    ||!/^[a-f0-9]{64}$/.test(lesson.source.fileHash))throw Error('动画信息暂不可用')
  for(const c of lesson.clips){
    if(!/^u1-\d{2}$/.test(c.id)||!(c.gateMs>0&&c.gateMs<c.durationMs)||!c.checkpoint||!Array.isArray(c.cues)
      ||!Array.isArray(c.checkpoint.options)||c.checkpoint.options.length!==3
      ||'correctOptionId' in c.checkpoint||'hint' in c.checkpoint||'explanation' in c.checkpoint)throw Error('动画信息暂不可用')
    for(const [name,ext] of [['video','mp4'],['captions','vtt'],['poster','jpg']] as const){
      if(!new RegExp('^/learning-media/english-unit1/v1/u1-\\d{2}-[a-f0-9]{8}\\.'+ext+'$').test(c[name]))throw Error('动画文件地址无效')
    }
  }
  return lesson
}
