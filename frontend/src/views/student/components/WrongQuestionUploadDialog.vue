<template>
  <div v-if="open" class="mask" role="dialog" aria-modal="true" aria-label="上传错题">
    <section class="dialog">
      <header><h2>上传错题</h2><button type="button" @click="$emit('close')">×</button></header>
      <template v-if="!recognized">
        <p>上传清晰题图，AI 教练会识别题目、你的答案、知识点和训练建议。</p>
        <input accept="image/jpeg,image/png,image/webp" type="file" @change="select" />
        <p v-if="error" class="error">{{ error }}</p>
        <button class="primary" :disabled="!file || loading" @click="upload">{{ loading ? '正在识别…' : '开始识别' }}</button>
      </template>
      <template v-else>
        <p class="success">已生成结构化错题卡，请核对后确认入库。</p>
        <label>题目<textarea v-model="recognized.title" rows="4" /></label>
        <label>我的答案<input v-model="recognized.userAnswer" /></label>
        <dl><div><dt>题型</dt><dd>{{ recognized.type }}</dd></div><div><dt>学科</dt><dd>{{ recognized.subject || '待确认' }}</dd></div><div><dt>知识点</dt><dd>{{ recognized.knowledgePoints?.join('、') || '待确认' }}</dd></div><div><dt>难度</dt><dd>{{ ['基础', '中档', '拔高'][recognized.difficulty - 1] || '待确认' }}</dd></div><div><dt>正确答案</dt><dd>{{ recognized.correctAnswer }}</dd></div><div><dt>错因</dt><dd>{{ recognized.errorReason || '待确认' }}</dd></div></dl>
        <section><h3>补救行动</h3><p>{{ recognized.remediation || '按分步提示完成变式训练。' }}</p></section>
        <section v-if="recognized.stepHints?.length"><h3>分步提示</h3><ol><li v-for="item in recognized.stepHints" :key="item">{{ item }}</li></ol></section>
        <section><h3>完整解析</h3><p>{{ recognized.analysis }}</p></section>
        <section v-if="recognized.pitfalls?.length"><h3>易错提醒</h3><ul><li v-for="item in recognized.pitfalls" :key="item">{{ item }}</li></ul></section>
        <section><h3>训练卡 · {{ recognized.variants?.length || 0 }} 题</h3><ol><li v-for="item in recognized.variants" :key="item.title">{{ item.title }} <small>{{ item.type }}</small></li></ol></section>
        <button class="primary" :disabled="loading" @click="confirm">{{ loading ? '正在入库…' : '确认并存入错题本' }}</button>
        <p v-if="error" class="error">{{ error }}</p>
      </template>
    </section>
  </div>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import request from '@/api/request'
defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; confirmed: [value: any] }>()
const file = ref<File | null>(null); const loading = ref(false); const error = ref(''); const recognized = ref<any>(null); const draftId = ref('')
function select(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0] || null
  file.value = null
  error.value = ''
  if (!selected) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) || selected.size > 10 * 1024 * 1024) {
    error.value = '请上传不超过 10MB 的 JPEG、PNG 或 WebP 题图。'
    return
  }
  file.value = selected
}
async function upload() { if (!file.value) return; loading.value = true; error.value = ''; try { const form = new FormData(); form.append('file', file.value); const response: any = await request.post('/student/wrong-question-uploads', form, { headers: { 'Content-Type': 'multipart/form-data' } }); const payload = response.data?.data || response.data || response; if (!payload?.draftId || !payload?.recognized) throw new Error('invalid_upload_response'); draftId.value = payload.draftId; recognized.value = payload.recognized } catch (e: any) { error.value = e?.response?.data?.message || '识别失败，请换一张更清晰的题图。' } finally { loading.value = false } }
async function confirm() { if (!draftId.value || !recognized.value?.title?.trim()) return; loading.value = true; error.value = ''; try { const response: any = await request.post('/student/wrong-question-uploads/confirm', { draftId: draftId.value, title: recognized.value.title, userAnswer: recognized.value.userAnswer }); emit('confirmed', response.data?.data || response.data || response) } catch (e: any) { error.value = e?.response?.data?.message || '入库失败，请稍后重试。' } finally { loading.value = false } }
</script>
<style scoped>.mask{position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:#18231888}.dialog{width:min(680px,calc(100vw - 32px));max-height:88vh;overflow:auto;border-radius:18px;padding:24px;background:#fff;color:#284027}.dialog header{display:flex;justify-content:space-between;align-items:center}.dialog h2{margin:0}.dialog button{border:0;background:none;font-size:24px}.dialog .primary{margin-top:16px;padding:10px 18px;border-radius:9px;background:#ff9500;color:white;font-size:15px}.dialog label{display:grid;gap:7px;margin-top:12px}.dialog textarea{padding:10px}.dialog dl{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dialog dl div{padding:8px;border-radius:8px;background:#f5f9ef}.dialog dt{font-size:12px;color:#778}.dialog dd{margin:4px 0 0}.error{color:#c33}.success{color:#4e7e24}</style>
