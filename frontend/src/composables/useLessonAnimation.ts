import {onBeforeUnmount,ref,watch,type Ref} from 'vue'
import {captureSessionEpoch,isSessionEpochCurrent,subscribeSessionEpoch} from '@/modules/auth-session'
import {lessonAnimationApi} from '@/api/lesson-animation'
import type {AnimationLesson,AnimationCommand,AnimationWriteResult} from '@/modules/lesson-animation'
export function useLessonAnimation(lessonRef:Ref<string>){
  const lesson=ref<AnimationLesson|null>(null),saving=ref(false),error=ref(''),loading=ref(false)
  const feedback=ref<{clipId:string;correct:boolean;text:string;commandId:string}|null>(null)
  let generation=0,abort=new AbortController(),queue=Promise.resolve(),pending:AnimationCommand|null=null
  let position:{clipId:string;positionMs:number}|null=null
  function current(run:number,epoch:number){return generation===run&&isSessionEpochCurrent(epoch)}
  function clear(){++generation;abort.abort();abort=new AbortController();lesson.value=null;feedback.value=null;error.value='';saving.value=false;loading.value=false;pending=null;position=null;queue=Promise.resolve()}
  async function load(){
    clear();const run=generation,epoch=captureSessionEpoch(),ref=lessonRef.value;loading.value=true
    try{const value=await lessonAnimationApi.read(ref,abort.signal);if(current(run,epoch))lesson.value=value}
    catch(e:any){if(current(run,epoch)&&e.code!=='ERR_CANCELED')error.value=e?.response?.data?.message||'动画加载失败，可重试或问问教练'}
    finally{if(current(run,epoch))loading.value=false}
  }
  async function execute(command:AnimationCommand,run:number,epoch:number,ref:string){
    if(!current(run,epoch)||!lesson.value)return
    saving.value=true
    try{
      const result=await lessonAnimationApi.write(ref,command,abort.signal)
      if(!current(run,epoch))return
      if(!Number.isSafeInteger(result?.progress?.revision)||result.progress.revision<=command.expectedRevision)throw Error('保存响应无效')
      lesson.value!.progress=result.progress;pending=null;error.value=''
      if(command.kind==='checkpoint')feedback.value={clipId:command.clipId,correct:result.correct===true,text:result.feedback||'请再试一次',commandId:command.commandId}
      return result
    }catch(e:any){
      if(!current(run,epoch))return
      if(e?.response?.status===409){
        pending=null;position=null;feedback.value=null
        const updated=await lessonAnimationApi.read(ref,abort.signal).catch(()=>null)
        if(current(run,epoch)){lesson.value=updated;error.value='进度已更新，请确认当前位置后继续'}
      }else error.value=e?.response?.data?.message||'进度未保存，请重试后继续'
    }finally{if(current(run,epoch))saving.value=false}
  }
  function enqueue(work:()=>Promise<unknown>){queue=queue.then(work,work).then(()=>undefined);return queue}
  function command(kind:'progress'|'checkpoint',clipId:string,value:number|string):AnimationCommand{
    return {commandId:crypto.randomUUID(),catalogVersion:lesson.value!.catalogVersion,expectedRevision:lesson.value!.progress.revision,clipId,
      ...(kind==='progress'?{kind,positionMs:value as number}:{kind,optionId:value as string})}
  }
  function savePosition(value:{clipId:string;positionMs:number}){
    if(!lesson.value||!Number.isFinite(value.positionMs))return Promise.resolve()
    position=value
    const run=generation,epoch=captureSessionEpoch(),ref=lessonRef.value
    return enqueue(async()=>{
      if(!current(run,epoch)||!lesson.value||pending||!position)return
      const value=position;position=null;pending=command('progress',value.clipId,value.positionMs)
      await execute(pending,run,epoch,ref)
    })
  }
  function confirmOption(value:{clipId:string;optionId:string}){
    const run=generation,epoch=captureSessionEpoch(),ref=lessonRef.value
    feedback.value=null
    return enqueue(async()=>{
      if(!current(run,epoch)||!lesson.value||pending)return
      pending=command('checkpoint',value.clipId,value.optionId)
      await execute(pending,run,epoch,ref)
    })
  }
  function retrySave(){
    const run=generation,epoch=captureSessionEpoch(),ref=lessonRef.value
    return enqueue(async()=>{if(pending)await execute(pending,run,epoch,ref);else if(current(run,epoch))error.value=''})
  }
  const unsubscribe=subscribeSessionEpoch(clear)
  watch(lessonRef,load,{immediate:true})
  onBeforeUnmount(()=>{unsubscribe();clear()})
  return {lesson,saving,error,loading,feedback,load,savePosition,confirmOption,retrySave,flush:()=>queue}
}
