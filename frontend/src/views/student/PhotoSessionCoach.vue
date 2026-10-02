<template>
  <main class="photo-session-coach">
    <header><button type="button" :aria-label="returnToUpload ? '返回本次上传' : '返回错题本'" @click="back">← {{ returnToUpload ? '本次上传' : '错题本' }}</button><nav v-if="snapshot" aria-label="四步学习目录"><button v-for="step in steps" :key="step.id" type="button" :aria-current="phase === step.id ? 'step' : undefined" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="navigate(step.id)">{{ step.label }}</button></nav></header>
    <p v-if="!snapshot" role="status">{{ error || '正在恢复原拍题会话…' }} <button v-if="error" type="button" @click="load">重试读取</button></p>
    <p v-if="snapshot?.historicalVersion" class="error" role="status">旧版本依据 · 仅供查看历史。请返回本次上传，核对并学习有效新版题目。</p>
    <div v-if="snapshot" class="workspace">
      <aside><details :open="wide"><summary>查看原题</summary><div class="rich-copy" v-html="renderRichMarkdown(snapshot.question.title)" /><WrongQuestionSourceImage :photo-session-id="sessionId" :wrong-question-id="snapshot.wrongQuestionId || undefined" :has-source-image="snapshot.question.hasSourceImage" /></details></aside>
      <section class="learning-panel" aria-label="原拍题会话">
        <div ref="conversation" class="conversation" role="log" aria-label="学习对话">
          <article v-if="phase === 'guide'" class="learning-map"><h2>学习地图</h2><div v-if="snapshot.learningMap" class="rich-copy" v-html="renderRichMarkdown(snapshot.learningMap.content)" /><WrongQuestionGeometryDiagram v-if="snapshot.learningMap?.diagram" :diagram="snapshot.learningMap.diagram" /><button v-else-if="!snapshot.learningMap && !busy" type="button" @click="prepareMap">查看讲解</button></article>
          <article v-for="(message,index) in snapshot.messages" :key="index" class="message" :class="message.role"><small>{{ message.role === 'user' ? '我' : 'AI 学习教练' }}</small><div class="rich-copy" v-html="renderRichMarkdown(message.content)" /><WrongQuestionSourceImage v-if="message.imageId" :photo-session-id="sessionId" :wrong-question-id="snapshot.wrongQuestionId || undefined" :coaching-image-id="message.imageId" /></article>
          <section v-for="round in snapshot.dialoguePractice?.rounds || []" :key="round.id" class="question-card" aria-label="练习题卡"><div class="rich-copy" v-html="renderRichMarkdown(round.prompt)" /><WrongQuestionGeometryDiagram v-if="round.diagram" :diagram="round.diagram" /><CoachAnswerOptions v-if="round.options.length" v-model="answers[round.id]" :options="round.options" :multiple="round.multiple" :disabled="snapshot?.historicalVersion || busy || round.closed || phase !== 'practice'" /><p v-if="round.closed">{{ round.responses.length ? '已作答，反馈保留在对话中' : '已换题，未计作答' }}</p><template v-else-if="phase === 'practice'"><p v-if="!round.options.length">在下方输入答案或证明过程。</p><button type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !(round.options.length ? answers[round.id] : input.trim())" @click="answerRound(round)">提交答案</button></template></section>
          <article v-if="snapshot.reflection"><h2>我的反思</h2><div class="rich-copy" v-html="renderRichMarkdown(snapshot.reflection)" /></article>
          <article v-if="streamed" class="message"><div class="rich-copy" v-html="renderStreamingMarkdown(streamed)" /></article>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }} <button v-if="pending" type="button" :disabled="snapshot?.historicalVersion || busy" @click="retry">重试原请求</button><button type="button" :disabled="snapshot?.historicalVersion || busy" @click="load">同步进度</button></p>
        <p v-if="snapshot.dialoguePending" role="status">上次练习尚未完成。<button type="button" :disabled="snapshot?.historicalVersion || busy" @click="retryDialogue">继续处理</button><button type="button" :disabled="snapshot?.historicalVersion || busy" @click="pausePractice">暂停练习</button></p>
        <form class="composer" @submit.prevent="send">
          <div v-if="phase === 'practice'" class="practice-actions"><button v-if="!snapshot.dialoguePractice" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="act('dialogue_start', input || '请根据原题出一道变式题。')">开始练习</button><template v-else-if="snapshot.dialoguePractice.status === 'active'"><button v-if="snapshot.dialoguePractice.canContinue" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="act('dialogue_chat','请继续练习。')">继续练习</button><button type="button" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="act('dialogue_chat','给我一点提示')">给点提示</button><button v-for="label in ['简单一点','难一点','换一道']" :key="label" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="act('dialogue_adjust',label)">{{ label }}</button><button type="button" :disabled="snapshot?.historicalVersion || busy" @click="pausePractice">暂停</button></template><button v-else-if="snapshot.dialoguePractice.status === 'paused'" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="act('dialogue_resume','')">继续练习</button></div>
          <p v-if="image">已选解题图片：{{ image.name }} <button type="button" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="image=null">移除</button></p>
          <div class="input-row"><button type="button" aria-label="上传解题图片" :disabled="snapshot?.historicalVersion || busy || !!pending" @click="imageInput?.click()">＋</button><input ref="imageInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="chooseImage" /><textarea v-model="input" aria-label="给教练的消息" rows="2" maxlength="4000" :readonly="snapshot?.historicalVersion || busy || !!pending" placeholder="说说你的想法，或上传解题过程…" @keydown="keydown" /><button v-if="busy" type="button" @click="stop">停止</button><button v-else type="submit" :disabled="snapshot?.historicalVersion || !!pending || (!input.trim() && !image) || input.length > 4000">发送</button></div>
          <button v-if="phase === 'review'" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !input.trim() || input.length > 2000" @click="execute('/reflection',{reflection:input},false)">保存为反思</button>
          <p class="draft-note">已确认对话保留在原会话；未发送文字暂存于本浏览器。</p>
        </form>
      </section>
    </div>
  </main>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { createWrongQuestionStream } from '@/modules/wrong-question-stream'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { renderRichMarkdown, renderStreamingMarkdown } from '@/utils/richMarkdown'
import 'katex/dist/katex.min.css'
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import WrongQuestionGeometryDiagram from './components/WrongQuestionGeometryDiagram.vue'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
type Phase = 'guide' | 'explain' | 'practice' | 'review'
type Round = { id:string; prompt:string; options:Array<{label:string;content:string}>; multiple:boolean; closed:boolean; responses:Array<{answer:string}>; diagram?:GeometryDiagram }
type Snapshot = { historicalVersion?: boolean; sessionId:string; wrongQuestionId:number|null; version:number; phase:Phase; viewPhase?:Phase; question:{title:string;hasSourceImage:boolean}; messages:Array<{role:string;content:string;imageId?:number;requestId?:string}>; learningMap?:{content:string;diagram?:GeometryDiagram}; reflection?:string; dialoguePending?:{action:string;message:string;requestId:string;questionId?:string}; dialoguePractice?:{status:string;rounds:Round[];draftAnswer?:string;canContinue?:boolean} }
const props = defineProps<{ wrongQuestionId?:number|null; sessionId:string }>()
const route = useRoute(), router = useRouter(), wide = window.matchMedia('(min-width:900px)').matches
const returnToUpload = computed(() => typeof route.query.returnTo === 'string' && /^\/student\/photo-study\?batch=[a-zA-Z0-9-]+(?:&candidate=[a-zA-Z0-9-]+)?$/.test(route.query.returnTo))
const base = `/student/photo-study/sessions/${props.sessionId}/coaching`
const api = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/,'')
const chatStream = createWrongQuestionStream(api + base + '/action/stream'), mapStream = createWrongQuestionStream(api + base + '/map/stream')
const steps:Array<{id:Phase;label:string}> = [{id:'guide',label:'学习地图'},{id:'explain',label:'费曼（可选）'},{id:'practice',label:'变式练习'},{id:'review',label:'反思回顾'}]
const snapshot = ref<Snapshot|null>(null), input = ref(''), error = ref(''), busy = ref(false), streamed = ref(''), conflicted = ref(false)
const phase = computed(() => snapshot.value?.viewPhase || snapshot.value?.phase || 'guide')
const answers = ref<Record<string,string>>({}), image = ref<File|null>(null), imageInput = ref<HTMLInputElement|null>(null), conversation = ref<HTMLElement|null>(null)
type Intent = {path:string;body:any;stream:boolean}
const pending = ref<Intent|null>(null), draftKey = `photo-coach-draft:${props.sessionId}`, drafts:Partial<Record<Phase,string>> = {}
let disposed = false, authorized = true, generation = 0, controller:AbortController|undefined
const current = (epoch:number, sequence:number) => !disposed && sequence === generation && isSessionEpochCurrent(epoch)
function remember() { if(!authorized || disposed)return; drafts[phase.value] = input.value; try { sessionStorage.setItem(draftKey,JSON.stringify(drafts)) } catch {} }
function clearPending(){pending.value=null;conflicted.value=false;try{sessionStorage.removeItem(draftKey+':pending')}catch{}}
async function persistIntent(intent:Intent){
  const epoch=captureSessionEpoch()
  let body=intent.body, multipart=false
  if(body instanceof FormData){
    multipart=true;const fields:Record<string,unknown>={}
    for(const [key,value] of body.entries()) fields[key]=typeof value==='string'?value:{name:value.name,type:value.type,data:await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(value)})}
    body=fields
  }
  if(disposed || !authorized || !isSessionEpochCurrent(epoch))return false
  sessionStorage.setItem(draftKey+':pending',JSON.stringify({...intent,body,multipart}))
  return true
}
function restoreIntent(){
  const value=JSON.parse(sessionStorage.getItem(draftKey+':pending')||'null')
  if(!value || !['/action','/image','/reflection'].includes(value.path))return
  if(value.multipart){const form=new FormData();for(const [key,item] of Object.entries(value.body) as Array<[string,any]>){if(typeof item==='string')form.set(key,item);else{const bytes=Uint8Array.from(atob(item.data.split(',')[1]),char=>char.charCodeAt(0));form.set(key,new File([bytes],item.name,{type:item.type}))}}value.body=form;image.value=form.get('file') as File}
  pending.value={path:value.path,body:value.body,stream:value.stream===true}
}
watch(input,remember)
function apply(raw:any) {
  const value = raw.data || raw
  if(value.sessionId !== props.sessionId || (props.wrongQuestionId !== undefined && value.wrongQuestionId !== props.wrongQuestionId) || !Number.isSafeInteger(value.version) || !Array.isArray(value.messages) || !steps.some(step=>step.id===value.phase)) throw new Error('学习会话不完整，请重新进入')
  if(snapshot.value && value.version < snapshot.value.version) return
  snapshot.value = value
  for(const round of value.dialoguePractice?.rounds || []) if(round.responses.length) answers.value[round.id] = round.responses[0].answer
}
async function load() {
  const epoch=captureSessionEpoch(),sequence=generation
  try {
    const value=await request.get(base); if(!current(epoch,sequence))return; apply(value)
    if(conflicted.value && pending.value){
      const body=pending.value.body, requestId=body instanceof FormData?body.get('requestId'):body.requestId
      if(snapshot.value?.dialoguePending?.requestId!==requestId){
        if(snapshot.value?.messages.some(message=>message.role==='user'&&message.requestId===requestId)){input.value='';image.value=null;drafts[phase.value]=''}
        clearPending()
      }
    }
    if(!input.value)input.value=drafts[phase.value] || snapshot.value?.dialoguePractice?.draftAnswer || ''
    error.value=pending.value?'上次请求尚未确认，可重试原请求；已保存内容不会重复写入。':''
  }
  catch(e:any) { if(current(epoch,sequence)){if([403,404].includes(e?.response?.status))snapshot.value=null;error.value=e?.response?.data?.message || '原拍题记录暂时无法读取，请重试。'} }
}
async function execute(path:string,body:any,stream=false) {
  if (snapshot.value?.historicalVersion) return
  if(busy.value || pending.value)return
  const intent={path,body,stream}; pending.value=intent
  try{if(await persistIntent(intent))await run(intent)}catch{clearPending();error.value='本浏览器暂时无法保存重试记录，图片和文字仍保留，请释放存储空间后重试。'}
}
async function run(intent:Intent) {
  if(busy.value)return
  busy.value=true; error.value=''; streamed.value=''; remember()
  const epoch=captureSessionEpoch(),sequence=++generation, previousPhase=phase.value
  controller=new AbortController()
  try {
    const value=intent.stream
      ? await chatStream.run(async()=>intent.body,event=>{if(current(epoch,sequence)&&event.event==='delta')streamed.value+=event.value.content})
      : await request.post(base+intent.path,intent.body,{signal:controller.signal,timeout:100000,...(intent.body instanceof FormData?{headers:{'Content-Type':'multipart/form-data'}}:{})})
    if(!current(epoch,sequence))return
    apply(value); clearPending()
    if(phase.value!==previousPhase) input.value=drafts[phase.value] || ''
    else if(intent.path==='/image'||intent.path==='/reflection'||!['navigate','dialogue_pause'].includes(intent.body.action)){input.value='';image.value=null}
    remember(); await nextTick(); if(conversation.value)conversation.value.scrollTop=conversation.value.scrollHeight
  } catch(e:any) {
    if(current(epoch,sequence)){const status=e?.response?.status || e?.status;if(status===400)clearPending();else conflicted.value=status===409;error.value=e?.response?.data?.message || e?.message || '请求尚未确认，输入已保留，请重试原请求。'}
  } finally { if(current(epoch,sequence)){busy.value=false;streamed.value='';controller=undefined} }
}
async function retry(){if(pending.value)await run(pending.value)}
async function pausePractice(){
  if(busy.value)return
  busy.value=true;const epoch=captureSessionEpoch(),sequence=++generation
  controller=new AbortController()
  try{
    const value=await request.get(base,{signal:controller.signal})
    if(!current(epoch,sequence))return
    apply(value)
    // Only the owner's pause command may consume a saved, unassessed answer.
    // Keep the original request locally until the replacement receipt is durable.
    const intent:Intent={path:'/action',stream:false,body:{action:'dialogue_pause',message:snapshot.value!.dialoguePending?.message || input.value,version:snapshot.value!.version,requestId:crypto.randomUUID()}}
    if(!await persistIntent(intent) || !current(epoch,sequence))return
    pending.value=intent;busy.value=false;await run(intent)
  }catch(e:any){if(current(epoch,sequence))error.value=e?.response?.data?.message || '暂停尚未保存，原请求与输入保留，请重试。'}
  finally{if(current(epoch,sequence)){busy.value=false;controller=undefined}}
}
function act(action:string,message:string,extra:Record<string,unknown>={}) {
  if(!snapshot.value||busy.value||pending.value)return
  return execute('/action',{action,message,version:snapshot.value.version,requestId:crypto.randomUUID(),...extra},action==='chat')
}
function navigate(viewPhase:Phase){if(viewPhase!==phase.value)void act('navigate','',{viewPhase})}
function retryDialogue(){const value=snapshot.value?.dialoguePending;if(value)void execute('/action',{...value,version:snapshot.value!.version,...(value.action==='navigate'?{viewPhase:'practice'}:{})})}
function answerRound(round:Round){void act('dialogue_answer',round.options.length?answers.value[round.id]||'':input.value.trim(),{questionId:round.id})}
function chooseImage(event:Event){const input=event.target as HTMLInputElement,file=input.files?.[0];input.value='';if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2*1024*1024){error.value='请选择 2MB 以内的 JPEG、PNG 或 WebP 图片';return}image.value=file}
async function send(){
  if(!snapshot.value||snapshot.value.historicalVersion||busy.value||pending.value||input.value.length>4000)return
  if(image.value){const form=new FormData();form.set('file',image.value);form.set('message',input.value);form.set('version',String(snapshot.value.version));form.set('requestId',crypto.randomUUID());await execute('/image',form);return}
  if(input.value.trim())await act(snapshot.value.dialoguePractice?.status==='active'?'dialogue_chat':'chat',input.value.trim())
}
function keydown(event:KeyboardEvent){if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();void send()}}
async function prepareMap(){if(snapshot.value?.historicalVersion || busy.value)return;busy.value=true;const epoch=captureSessionEpoch(),sequence=++generation;try{const value=await mapStream.run(async()=>({}),event=>{if(current(epoch,sequence)&&event.event==='delta')streamed.value+=event.value.content});if(current(epoch,sequence))apply(value)}catch(e:any){if(current(epoch,sequence))error.value=e?.message||'讲解未完成，可以重试'}finally{if(current(epoch,sequence)){busy.value=false;streamed.value=''}}}
function stop(){remember();generation++;controller?.abort();chatStream.cancel();mapStream.cancel();busy.value=false;streamed.value='';error.value='已停止等待。未确认的请求与输入已保留，可同步进度或重试原请求。'}
async function back(){stop();const target=route.query.returnTo;await router.push(typeof target==='string'&&(/^\/student\/wrong-book(?:\?[^#]*)?$/.test(target) || returnToUpload.value)?target:'/student/wrong-book')}
const unsubscribe=subscribeSessionEpoch(()=>{authorized=false;stop();snapshot.value=null;clearPending();input.value='';image.value=null;for(const key of Object.keys(drafts))delete drafts[key as Phase];try{sessionStorage.removeItem(draftKey)}catch{}})
onMounted(()=>{try{Object.assign(drafts,JSON.parse(sessionStorage.getItem(draftKey)||'{}'));restoreIntent()}catch{clearPending()}void load()})
onUnmounted(()=>{remember();disposed=true;generation++;controller?.abort();chatStream.dispose();mapStream.dispose();unsubscribe()})
</script>
<style scoped>
.photo-session-coach{height:100dvh;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;padding:12px 20px;color:var(--color-text-primary)}header,nav,.input-row,.practice-actions{display:flex;gap:8px;align-items:center}header>button{flex-shrink:0}nav{flex:1}nav button{flex:1}button,textarea{font:inherit;color:inherit}button{min-height:44px;padding:8px 12px;border:1px solid var(--color-control-border);border-radius:8px;background:var(--color-bg-card);cursor:pointer}button:disabled{opacity:.5;cursor:default}button[aria-current=step]{background:var(--color-primary-bg);font-weight:700}button:focus-visible,textarea:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}.workspace{display:grid;grid-template-columns:220px minmax(0,1fr);gap:18px;min-height:0;flex:1}aside{overflow:auto}aside summary{cursor:pointer;padding:12px 0}.learning-panel{display:flex;flex-direction:column;min-height:0;min-width:0;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card)}.conversation{overflow:auto;flex:1;min-height:0;padding:20px;display:flex;flex-direction:column;gap:16px}.message{line-height:1.8}.message small{color:var(--color-text-secondary)}.message.user{padding:12px;background:var(--color-primary-bg);border-radius:10px;align-self:flex-end}.rich-copy{overflow-wrap:anywhere;min-width:0}.rich-copy :deep(.katex-display){max-width:100%;overflow:auto}.question-card{padding:16px;border:1px solid var(--color-border);border-radius:10px}.composer{padding:12px;border-top:1px solid var(--color-border)}.input-row textarea{flex:1;min-width:0;resize:vertical;padding:10px;border:1px solid var(--color-control-border);border-radius:8px;background:var(--color-bg-card)}.error{color:var(--color-danger);padding:12px}.draft-note{font-size:12px;color:var(--color-text-secondary);margin:8px 0 0}.practice-actions{flex-wrap:wrap;margin-bottom:8px}h2{font-size:17px}@media(max-width:768px){.photo-session-coach{padding:8px}header{align-items:stretch;flex-direction:column}nav{gap:2px}nav button{padding:6px 3px;font-size:12px}.workspace{display:flex;flex-direction:column;gap:8px}aside{max-height:25dvh;flex-shrink:0}.learning-panel{flex:1}.conversation{padding:12px}.composer{padding:8px 8px max(8px,env(safe-area-inset-bottom))}.input-row{gap:4px}.input-row button{padding:8px}}
</style>
