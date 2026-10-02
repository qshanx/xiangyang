import request from './request'
import {decodeAnimationLesson,type AnimationCommand,type AnimationWriteResult} from '@/modules/lesson-animation'
function path(ref:string){
  if(!/^lesson:[1-9]\d*$/.test(ref))throw Error('课时编号无效')
  return '/student/learning-lessons/'+encodeURIComponent(ref)+'/animation'
}
function unwrap<T>(value:any):T { return (value && typeof value === 'object' && 'code' in value && 'data' in value ? value.data : value) as T }
export const lessonAnimationApi = {
  async read(ref:string,signal?:AbortSignal){return decodeAnimationLesson(unwrap(await request.get(path(ref),{signal})))},
  async write(ref:string,c:AnimationCommand,signal?:AbortSignal):Promise<AnimationWriteResult>{
    return unwrap<AnimationWriteResult>(await request.post(path(ref)+'/'+c.kind,c,{signal}))
  },
  async source(lesson:NonNullable<ReturnType<typeof decodeAnimationLesson>>,page:number){
    const {documentId,documentVersionId,fileHash}=lesson.source
    const result:any=unwrap(await request.get(`/student/sources/${documentId}/access-url`,{params:{fileHash,documentVersionId}}))
    if(typeof result?.url!=='string'||!result.url.startsWith('/api/student/source-files/'))throw Error('教材预览暂不可用')
    return result.url+'#page='+page
  },
}
