<template>
  <main class="test-page student-tests"><PreviewNotice />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="status && !attempt" role="status">{{ status }}</p>
    <section v-if="servicePending" class="empty-state"><h2>测试中心正在接入</h2><p>老师派发测试后，会在这里显示。</p></section>
    <section v-else-if="error && !attempt" class="empty-state"><button :disabled="busy" @click="run(load)">重新加载测试</button></section>
    <template v-else-if="!attempt">
      <div class="list-toolbar"><nav class="tabs" aria-label="测试状态"><button v-for="f in filters" :key="f.id" :class="{active:filter===f.id}" :aria-pressed="filter===f.id" @click="filter=f.id">{{ f.label }} <span class="tab-count">{{ tasks.filter(t=>taskGroup(t)===f.id).length }}</span></button></nav></div>
      <p v-if="busy" class="loading-state" role="status">正在加载测试…</p>
      <section class="paper-library" aria-label="我的测试">
        <div v-if="!visible.length && !busy" class="empty-state"><h2>{{ filter==='open'?'暂时没有待完成的测试':filter==='submitted'?'没有待复核的测试':'还没有已完成的测试' }}</h2><p>{{ filter==='open'?'老师派发后，会在这里显示。':filter==='submitted'?'交卷后，在这里等待老师复核。':'老师公布成绩后，可以在这里查看结果。' }}</p></div>
        <article v-for="t in visible" :key="t.id" class="paper-row student-test-row"><div class="paper-identity"><h2>{{ t.title }}</h2><p>{{ t.deadline ? '截止 '+date(t.deadline) : '不限截止时间' }}<span v-if="t.state==='published'"> · 总分 {{ t.totalCenti/100 }}</span></p></div><span class="badge" :class="{pending:t.state==='submitted'||needsCorrection(t)}">{{ label(t) }}</span><button :disabled="busy" @click="open(t.id)">{{ t.state==='published'?'查看结果':t.state==='submitted'?'查看提交':expired(t)?'查看已保存答案':t.state==='answering'?'继续作答':'进入测试' }} <span aria-hidden="true">→</span></button></article>
      </section>
    </template>
    <template v-else>
      <section class="toolbar answer-toolbar"><button class="mobile-back-icon" aria-label="返回测试列表" :disabled="busy || saving || correctionSaving !== null" @click="back">返回测试列表</button><div class="attempt-heading"><h2>{{ attempt.snapshot.title }}</h2><span>{{ attempt.deadline?'截止 '+date(attempt.deadline):'不限截止时间' }}</span></div><span class="badge" :class="{pending:needsCorrection(attempt)}">{{ label(attempt) }}</span><strong v-if="attempt.state==='published'">总分 {{ attempt.totalCenti/100 }}</strong><div v-if="editable" class="answer-actions"><button :disabled="busy || saving || !dirty" @click="save">保存答案</button><button class="primary" :disabled="busy || saving" @click="submit">{{ busy ? '正在交卷…' : '交卷' }}</button></div></section>
      <div class="answer-progress"><span>{{ attempt.state==='published'?'共 '+attempt.snapshot.questions.length+' 题':'已答 '+answeredCount+' / '+attempt.snapshot.questions.length+' 题' }}</span><span class="save-state" role="status">{{ saving ? '正在保存…' : status || (editable ? '答案自动保存' : '') }}</span><nav aria-label="定位题目"><button v-for="(q,i) in attempt.snapshot.questions" :key="q.id" :class="{answered:hasAnswer(q.id)}" :aria-label="'第 '+(i+1)+' 题，'+(hasAnswer(q.id)?'已作答':'未作答')" @click="locateQuestion(i)">{{ i+1 }}</button></nav></div>
      <p v-if="expired(attempt) && !['submitted','published'].includes(attempt.state)" class="warning">测试已截止，已填写的答案保留。老师延期后可以继续作答。</p>
      <p v-if="attempt.state==='submitted'" class="hint submitted-message">已提交，待老师复核。复核完成后才能查看成绩和解析。</p>
      <article v-for="(q,index) in attempt.snapshot.questions" :id="'test-question-'+index" :key="q.id" class="question" tabindex="-1"><header><h2>第 {{ index+1 }} 题 <small v-if="q.number">（{{ q.number }}）</small></h2><span>{{ q.maxCenti/100 }} 分</span></header><div v-html="rich(q.material)" /><div v-html="rich(q.stem)" /><PrivateAsset v-for="id in q.imageIds" :key="id" :id="id" role="student" />
        <template v-if="q.type==='single'||q.type==='boolean'"><label v-for="o in q.options" :key="o.label" class="answer-option" :class="{chosen:answer(q.id).text===o.label}"><input type="radio" :name="q.id" :value="o.label" v-model="answer(q.id).text" :disabled="!editable||busy" @change="changed" /><span>{{ o.label }}.</span><span class="option-content" v-html="rich(o.content)" /></label></template>
        <template v-else-if="q.type==='multiple'"><label v-for="o in q.options" :key="o.label" class="answer-option" :class="{chosen:answer(q.id).text.split(',').includes(o.label)}"><input type="checkbox" :checked="answer(q.id).text.split(',').includes(o.label)" :disabled="!editable||busy" @change="toggle(q.id,o.label,($event.target as HTMLInputElement).checked)" /><span>{{ o.label }}.</span><span class="option-content" v-html="rich(o.content)" /></label></template>
        <label v-else>我的答案<textarea v-model="answer(q.id).text" :rows="q.type==='written'?5:2" :disabled="!editable||busy" @input="changed" /></label>
        <template v-if="q.type==='written'"><label v-if="editable" class="handwritten-upload">补充手写照片（可选）<input type="file" multiple accept="image/png,image/jpeg,image/webp" :disabled="busy" @change="upload(q.id,$event)" /></label><div v-for="id in answer(q.id).imageIds" :key="id"><PrivateAsset :id="id" role="student" /><button v-if="editable" @click="answer(q.id).imageIds=answer(q.id).imageIds.filter((i:string)=>i!==id);changed()">移除这张照片</button></div></template>
        <section v-if="attempt.state==='published'" class="result">
          <h3>得分 {{ grade(q.id)?.earnedCenti/100 }} / {{ q.maxCenti/100 }}</h3>
          <p><b>正确答案</b></p><div v-html="rich(q.answer)" />
          <p><b>解析</b></p><div v-html="rich(q.analysis)" />
          <p><b>老师评语</b></p><div v-html="rich(grade(q.id)?.comment||'')" />
          <p v-if="testCenterPreviewEnabled && grade(q.id)?.earnedCenti<q.maxCenti" class="hint">错题收录预览 · 正式使用时同步到错题本</p>
          <template v-else-if="grade(q.id)?.earnedCenti<q.maxCenti">
            <p>已收录到 <router-link to="/student/wrong-book">错题本</router-link></p>
            <p>
              <router-link class="test-center-question-coach-link" :to="{ name: 'StudentTestCenterQuestionCoach', params: { attemptId: attempt.id, questionId: q.id } }">
                AI 教练讲解
              </router-link>
            </p>
          </template>
          <section v-if="!testCenterPreviewEnabled && (correctionFor(q.id)?.wrongQuestionId || correctionFor(q.id)?.status === 'correct' || correctionFor(q.id)?.status === 'incorrect')" class="test-correction" :aria-labelledby="'test-correction-title-'+q.id">
            <h4 :id="'test-correction-title-'+q.id">本次测试订正</h4>
            <p v-if="correctionFor(q.id)?.status === 'correct'" role="status">本次订正通过</p>
            <p v-else-if="correctionFor(q.id)?.status === 'incorrect'" role="status">本次订正未通过</p>
            <form v-if="correctionFor(q.id)?.wrongQuestionId && correctionFor(q.id)?.status !== 'correct'" @submit.prevent="submitCorrection(q.id)">
              <label>订正答案
                <textarea v-model="correctionAnswers[q.id]" :rows="q.type === 'written' ? 3 : 2" :disabled="correctionSaving !== null" />
              </label>
              <p v-if="q.type === 'multiple'" class="hint">用逗号分隔选项字母</p>
              <p v-else-if="q.type === 'single' || q.type === 'boolean'" class="hint">填写选项字母</p>
              <p v-if="correctionErrors[q.id]" class="error" role="alert">{{ correctionErrors[q.id] }}</p>
              <button class="primary" type="submit" :disabled="correctionSaving !== null || !correctionAnswers[q.id]?.trim()">{{ correctionSaving === q.id ? '正在提交…' : '提交订正' }}</button>
            </form>
          </section>
        </section>
      </article>
    </template>
  </main>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import request, { submitTestCenterCorrection, type TestCenterCorrection } from '@/api/test-center'
import PreviewNotice from '@/components/test-center/PreviewNotice.vue'
import { testCenterPreviewEnabled } from '@/modules/test-center-preview'
import PrivateAsset from '@/components/test-center/PrivateAsset.vue'
import { renderRichMarkdown as rich } from '@/utils/richMarkdown'
import 'katex/dist/katex.min.css'
const base='/student/test-center',route=useRoute(),router=useRouter()
const tasks=ref<any[]>([]),attempt=ref<any>(null),answers=ref<any[]>([]),busy=ref(false),saving=ref(false),error=ref(''),status=ref(''),servicePending=ref(false),dirty=ref(false),filter=ref('open'),now=ref(Date.now())
const correctionAnswers = ref<Record<string, string>>({})
const correctionErrors = ref<Record<string, string>>({})
const correctionSaving = ref<string | null>(null)
const correctionIntents = new Map<string, { answer: string; key: string; accepted: boolean }>()
let correctionRequest: AbortController | undefined
const filters=[{id:'open',label:'待完成'},{id:'submitted',label:'待复核'},{id:'published',label:'已完成'}]
type TaskStatus = { state: string; correctionState?: 'completed' | 'pending' }
function needsCorrection(task: TaskStatus) {
  return task.state === 'published' && task.correctionState === 'pending'
}
function taskGroup(task: TaskStatus) {
  return needsCorrection(task) || ['assigned', 'answering'].includes(task.state) ? 'open' : task.state
}
const visible = computed(() => tasks.value.filter(task => taskGroup(task) === filter.value))
const editable=computed(()=>attempt.value&&['assigned','answering'].includes(attempt.value.state)&&!expired(attempt.value))
const answeredCount=computed(()=>answers.value.filter(a=>a.text.trim() || a.imageIds.length).length)
function hasAnswer(id:string){const a=answer(id);return !!(a?.text.trim() || a?.imageIds.length)}
function locateQuestion(index:number){const el=document.getElementById('test-question-'+index);el?.scrollIntoView({block:'start',behavior:'instant'});el?.focus({preventScroll:true})}
let timer:ReturnType<typeof setTimeout>|undefined,clock:ReturnType<typeof setInterval>|undefined,savePromise:Promise<void>|null=null,changeVersion=0
const date=(v:string)=>new Date(v).toLocaleString('zh-CN')
function expired(t:any){return t.deadline && new Date(t.deadline).getTime()<=now.value}
function label(t:any){return needsCorrection(t)?'待订正':t.state==='published'?'已完成':t.state==='submitted'?'待老师复核':expired(t)?'已截止 · 未完成':t.state==='answering'?'作答中':'待完成'}
async function run(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';try{await fn()}catch(e:any){if(!testCenterPreviewEnabled&&e.response?.status===404){servicePending.value=true;status.value='测试中心正在接入，老师派发测试后会在这里显示。'}else error.value=e.response?.data?.message||e.message||'操作失败，请重试'}finally{busy.value=false}}
async function load(){tasks.value=await request.get(base+'/tasks') as any}
async function openRaw(id:string){
  if(attempt.value?.id!==id){correctionAnswers.value={};correctionErrors.value={}}
  attempt.value=await request.get(base+'/attempts/'+id) as any;answers.value=attempt.value.snapshot.questions.map((q:any)=>attempt.value.answers.find((a:any)=>a.questionId===q.id)||{questionId:q.id,text:'',imageIds:[]});dirty.value=false;status.value='';if(editable.value&&attempt.value.state==='assigned'){dirty.value=true;await saveRaw()}
}
function open(id: string) {
  run(async () => {
    await openRaw(id)
    if (!testCenterPreviewEnabled && attempt.value.state === 'published') {
      const query = { ...route.query, attempt: id, question: undefined }
      await router.replace({ query })
    }
  })
}
function answer(id:string){return answers.value.find(a=>a.questionId===id)}
function grade(id:string){return attempt.value.finalGrades?.find((g:any)=>g.questionId===id)}
function correctionFor(questionId: string): TestCenterCorrection | undefined {
  return attempt.value?.corrections?.find((entry: TestCenterCorrection) => entry.questionId === questionId)
}
async function submitCorrection(questionId: string) {
  const current = attempt.value
  const correction = correctionFor(questionId)
  const text = correctionAnswers.value[questionId]?.trim()
  if (testCenterPreviewEnabled || current?.state !== 'published' || !correction?.wrongQuestionId
    || correction.status === 'correct' || !text || correctionSaving.value !== null) return

  const attemptId = current.id as string
  const intentId = `${attemptId}:${questionId}`
  let intent = correctionIntents.get(intentId)
  if (!intent || intent.answer !== text) {
    intent = { answer: text, key: crypto.randomUUID(), accepted: false }
    correctionIntents.set(intentId, intent)
  }
  const controller = new AbortController()
  correctionRequest = controller
  correctionSaving.value = questionId
  delete correctionErrors.value[questionId]
  try {
    if (!intent.accepted) {
      await submitTestCenterCorrection(correction.wrongQuestionId, {
        answer: intent.answer,
        testCenter: { attemptId, questionId },
      }, intent.key, controller.signal)
      intent.accepted = true
    }
    if (controller.signal.aborted) return
    const latest = await request.get(`${base}/attempts/${attemptId}`, { signal: controller.signal })
    if (controller.signal.aborted || attempt.value?.id !== attemptId) return
    if (latest.id !== attemptId) throw new Error('订正结果与当前测试不匹配')
    attempt.value = latest
    delete correctionAnswers.value[questionId]
    correctionIntents.delete(intentId)
  } catch (error) {
    if (controller.signal.aborted || attempt.value?.id !== attemptId) return
    const message = isAxiosError(error) ? error.response?.data?.message : undefined
    correctionErrors.value[questionId] = intent.accepted
      ? '订正已提交，暂时无法读取结果，请重试。'
      : typeof message === 'string' ? message : '暂时无法确认订正结果，请重试。'
  } finally {
    correctionRequest = undefined
    correctionSaving.value = null
  }
}
function changed(){dirty.value=true;changeVersion++;status.value='有未保存的修改';if(timer)clearTimeout(timer);timer=setTimeout(()=>{void save()},800)}
function toggle(id:string,label:string,checked:boolean){const values=answer(id).text.split(',').filter(Boolean);answer(id).text=(checked?[...new Set([...values,label])]:values.filter((v:string)=>v!==label)).join(',');changed()}
async function saveRaw(){if(savePromise){await savePromise;if(dirty.value&&editable.value)await saveRaw();return}if(!dirty.value||!editable.value)return;const version=changeVersion,payload=JSON.parse(JSON.stringify(answers.value));saving.value=true;savePromise=(async()=>{const result=await request.patch(base+'/attempts/'+attempt.value.id,{revision:attempt.value.revision,answers:payload}) as any;attempt.value.revision=result.revision;attempt.value.state=result.state;if(changeVersion===version)dirty.value=false;status.value=dirty.value?'有未保存的修改':'答案已保存'})();try{await savePromise}finally{savePromise=null;saving.value=false}}
async function save(){try{await saveRaw();error.value=''}catch(e:any){error.value=e.response?.data?.message||'保存失败，请保持页面并重试';status.value='答案尚未保存'}}
function submit(){const remaining=attempt.value.snapshot.questions.length-answeredCount.value;if(!window.confirm((remaining ? '还有 '+remaining+' 题未作答。' : '全部题目已作答。')+'交卷后不能修改或重做。确定交卷吗？'))return;run(async()=>{if(timer)clearTimeout(timer);await saveRaw();const id=attempt.value.id;await request.post(base+'/attempts/'+id+'/submit',{revision:attempt.value.revision,answers:answers.value},{timeout:600000});await openRaw(id);status.value='已提交，等待老师复核'})}
function upload(id:string,event:Event){const input=event.target as HTMLInputElement;run(async()=>{const form=new FormData();Array.from(input.files||[]).forEach(f=>form.append('files',f));const assets=await request.post(base+'/attempts/'+attempt.value.id+'/assets',form,{headers:{'Content-Type':'multipart/form-data'}}) as any;answer(id).imageIds.push(...assets.map((a:any)=>a.id));changed();await saveRaw();input.value=''})}
async function back(){
  await save();if(dirty.value&&!window.confirm('答案尚未保存，确定离开吗？'))return
  if (attempt.value?.state === 'published') filter.value = taskGroup(attempt.value)
  if (!testCenterPreviewEnabled && attempt.value?.state === 'published' && route.query.attempt === attempt.value.id) {
    const query = { ...route.query }
    delete query.attempt
    delete query.question
    await router.replace({ query })
  }
  attempt.value=null;status.value='';run(load)
}
function unload(e:BeforeUnloadEvent){if(dirty.value){e.preventDefault();e.returnValue=''}}
onBeforeRouteLeave(async()=>{await save();return !dirty.value||window.confirm('答案尚未保存，确定离开吗？')})
onMounted(() => {
  clock = setInterval(() => now.value = Date.now(), 1000)
  window.addEventListener('beforeunload', unload)
  run(async () => {
    await load()
    const { attempt: attemptId, question: questionId } = route.query
    if (typeof attemptId !== 'string') return
    await openRaw(attemptId)
    if (typeof questionId !== 'string' || attempt.value?.id !== attemptId || attempt.value.state !== 'published') return
    const index = attempt.value.snapshot.questions.findIndex((question: { id: string }) => question.id === questionId)
    if (index < 0) return
    await nextTick()
    if (route.query.attempt === attemptId && route.query.question === questionId) locateQuestion(index)
  })
})
onBeforeUnmount(()=>{if(timer)clearTimeout(timer);if(clock)clearInterval(clock);correctionRequest?.abort();window.removeEventListener('beforeunload',unload)})
</script>
<style scoped src="../../styles/test-center.css"></style>
