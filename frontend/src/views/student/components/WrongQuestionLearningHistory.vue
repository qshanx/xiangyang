<template>
  <section class="learning-history" aria-label="完整学习过程">
    <h3>当时的完整学习过程</h3>
    <p v-if="loading" role="status">正在读取学习记录…</p>
    <div v-else-if="error" role="alert"><p>{{ error }}</p><button @click="load">重新读取记录</button></div>
    <template v-else-if="history">
      <details v-if="history.learningMap && !legacyOnly"><summary>完整学习地图</summary><div class="rich-copy" v-html="renderRichMarkdown(history.learningMap.content)" /><WrongQuestionGeometryDiagram v-if="history.learningMap.diagram" :diagram="history.learningMap.diagram" /></details>
      <p v-if="!history.learningMap && !history.messages.length && !history.practices.length">这道题还没有学习记录。</p>
      <div aria-label="历史辅导对话"><article v-for="(message, index) in history.messages" :key="index" :class="message.role"><strong>{{ message.role === 'user' ? '我' : 'AI 学习教练' }}</strong><div class="rich-copy" v-html="renderRichMarkdown(splitAiCoachMessage(message.content).markdown)" /></article></div>
      <div v-if="!legacyOnly" aria-label="历史自然对话"><article v-for="message in history.conversationMessages || []" :key="message.id" :class="message.role"><strong>{{ message.role === 'user' ? '我' : 'AI 学习教练' }}</strong><div class="rich-copy" v-html="renderRichMarkdown(splitAiCoachMessage(message.content).markdown)" /><section v-if="splitAiCoachMessage(message.content).question" aria-label="历史题卡"><div class="rich-copy" v-html="renderRichMarkdown(splitAiCoachMessage(message.content).question!.stem)" /><CoachAnswerOptions v-if="historyOptions(message.content).length" :options="historyOptions(message.content)" disabled /><p v-else>填空题 · 作答记录见后续对话</p></section><p v-if="message.status && message.status!=='complete'">{{message.status==='streaming'?'回复进行中':'回复未完成，已保留收到的内容'}}</p><WrongQuestionSourceImage v-if="message.imageId" :wrong-question-id="wrongQuestionId" :coaching-image-id="message.imageId" /></article></div>
      <section v-for="practice in history.practices" :key="practice.attempt"><h4>第 {{ practice.attempt }} 次练习</h4><article v-for="(result, index) in practice.results" :key="index"><div class="rich-copy" v-html="renderRichMarkdown(result.title || '')" /><WrongQuestionGeometryDiagram v-if="result.diagram" :diagram="result.diagram" /><p>{{ result.correct ? '答对' : '需要巩固' }} · 我的答案：{{ result.answer }}</p><details><summary>答案与解析</summary><div class="rich-copy" v-html="renderRichMarkdown('参考答案：' + result.correctAnswer + '\n\n' + result.analysis)" /></details></article></section>
      <section v-if="history.reflection"><h4>我的反思</h4><p>{{ history.reflection }}</p></section>
    </template>
  </section>
</template>
<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
import { splitAiCoachMessage } from '@/utils/aiCoachQuestion'
import WrongQuestionSourceImage from './WrongQuestionSourceImage.vue'
import WrongQuestionGeometryDiagram from './WrongQuestionGeometryDiagram.vue'
function historyOptions(content:string){const q=splitAiCoachMessage(content).question;return q?.type==='single_choice'?q.options.map(o=>({label:o.label,content:o.text})):[]}
const props = defineProps<{ wrongQuestionId: number; legacyOnly?: boolean }>()
type History = { conversationMessages?: Array<{id:string;role:string;content:string;status?:string;imageId?:number}>; wrongQuestionId: number; learningMap: { content: string; diagram?: GeometryDiagram } | null; messages: Array<{ role: string; content: string }>; practices: Array<{ attempt: number; results: Array<{ title?: string; answer: string; correct: boolean; correctAnswer: string; analysis: string; diagram?: GeometryDiagram }> }>; reflection: string }
const history = ref<History | null>(null), loading = ref(false), error = ref('')
let generation = 0, disposed = false
async function load() {
  const current = ++generation, id = props.wrongQuestionId, epoch = captureSessionEpoch()
  loading.value = true; error.value = ''; history.value = null
  try {
    const response: any = await request.get('/student/wrong-questions/' + id + '/coaching/history')
    if (disposed || current !== generation || !isSessionEpochCurrent(epoch)) return
    const value = response.data || response
    if (value.wrongQuestionId !== id || !Array.isArray(value.messages) || !Array.isArray(value.practices)) throw new Error('invalid_history')
    history.value = value
  } catch { if (!disposed && current === generation && isSessionEpochCurrent(epoch)) error.value = '学习记录暂时无法读取，请重试。' }
  finally { if (!disposed && current === generation) loading.value = false }
}
watch(() => props.wrongQuestionId, load, { immediate: true })
onUnmounted(() => { disposed = true; generation++ })
</script>
<style scoped>
.learning-history { margin-top:24px; padding-top:20px; border-top:1px solid #dfe5d8; font-size:14px; line-height:1.8; }.learning-history h3 { font-size:17px; }.learning-history article { margin:16px 0; padding:14px; border-radius:9px; background:#f7faf2; }.learning-history article.user { background:#eef4e6; }.learning-history strong { font-size:12px; color:#637f4e; }.learning-history summary { cursor:pointer; padding:8px 0; font-weight:600; }.rich-copy { overflow-wrap:anywhere; }.rich-copy :deep(img) { max-width:100%; }.rich-copy :deep(.katex-display),.rich-copy :deep(pre) { max-width:100%; overflow-x:auto; }button { font:inherit; cursor:pointer; }
</style>
