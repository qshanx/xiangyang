<template>
  <main class="vocabulary-coach">
    <header class="vocabulary-header">
      <div>
        <router-link class="back" to="/student/ai-teacher">← 返回 AI 教练</router-link>
        <h1>词汇学习</h1>
        <p>先完成到期复习，再学习当前课时的新词。</p>
      </div>
      <button v-if="scope" class="pause" type="button" @click="togglePause">{{ paused ? '继续学习' : '暂停学习' }}</button>
    </header>

    <section v-if="loading" class="vocabulary-card state">正在准备你的词汇学习…</section>
    <section v-else-if="error" class="vocabulary-card state"><p>{{ error }}</p><button type="button" @click="() => load()">重新加载</button></section>
    <section v-else-if="scopes.length === 0" class="vocabulary-card state">管理员还没有发布可学习的英音词库。</section>
    <section v-else class="vocabulary-card">
      <label class="scope-label">教材范围
        <select v-model="scopeKey" @change="selectScope">
          <option v-for="item in scopes" :key="scopeId(item)" :value="scopeId(item)">{{ item.grade }} · {{ item.edition }} · {{ item.volume }}</option>
        </select>
      </label>
      <label class="lesson-label">选择课时
        <select v-model="lessonCode" @change="selectLesson">
          <option v-for="lesson in scope?.lessons || []" :key="lesson.code" :value="lesson.code" :disabled="lesson.locked">{{ lesson.title }}{{ lesson.locked ? '（完成上一单元后解锁）' : '' }}</option>
        </select>
      </label>

      <template v-if="card?.status === 'ready'">
        <div class="card-meta"><span>{{ card.mode === 'review' ? '优先复习' : '当前课时首学' }}</span><span>{{ card.lesson.title }}</span></div>
        <div class="word-area">
          <strong>{{ card.prompt }}</strong>
          <span v-if="card.direction === 'english_to_chinese'" class="ipa">{{ card.ipa }}</span>
          <button v-if="card.direction === 'english_to_chinese' && card.audioRef" class="sound" type="button" @click="playAudio">听英音</button>
          <audio ref="audio" :src="card.audioRef" preload="none" />
        </div>
        <form class="answer-form" @submit.prevent="submit">
          <label>{{ card.direction === 'english_to_chinese' ? '写出中文释义' : '根据中文写出英文单词' }}</label>
          <input v-model="answer" :placeholder="card.direction === 'english_to_chinese' ? '输入中文释义' : '输入英文单词'" autocomplete="off" autofocus />
          <button type="submit" :disabled="!answer.trim() || submitting">{{ submitting ? '判定中…' : '提交答案' }}</button>
        </form>
        <section v-if="result" class="result" :class="result.verdict">
          <strong>{{ verdictLabel(result.verdict) }}</strong><span>正确答案：{{ result.correctAnswer }}</span>
          <button v-if="result.verdict !== 'correct'" type="button" @click="retry">马上再试一次</button>
          <button type="button" @click="advance">下一词</button>
        </section>
        <div class="audio-feedback"><span>读音听起来对吗？</span><button type="button" @click="rate('satisfied')">满意</button><button type="button" @click="rate('unsatisfied')">不满意</button></div>
      </template>
      <p v-else class="state">{{ card?.message || '暂时没有学习内容。' }}</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { vocabularyApi, type VocabularyScope } from '@/api/student'

const scopes = ref<VocabularyScope[]>([])
const scopeKey = ref('')
const lessonCode = ref('')
const card = ref<any>()
const answer = ref('')
const result = ref<any>()
const loading = ref(true)
const error = ref('')
const submitting = ref(false)
const retrying = ref(false)
const paused = ref(false)
const audio = ref<HTMLAudioElement>()
const scope = computed(() => scopes.value.find(item => scopeId(item) === scopeKey.value))
const scopeId = (item: VocabularyScope) => `${item.grade}|${item.edition}|${item.volume}`
const selectedScope = () => scope.value && ({ grade: scope.value.grade, edition: scope.value.edition, volume: scope.value.volume, ...(lessonCode.value ? { unitCode: lessonCode.value } : {}) })

function currentLessonCode() { return scope.value?.lessons.find(lesson => !lesson.completed && !lesson.locked)?.code || scope.value?.lessons.find(lesson => !lesson.locked)?.code || '' }
async function load(resetLesson = false) {
  loading.value = true; error.value = ''
  try {
    const scopeResponse: any = await vocabularyApi.scopes()
    scopes.value = scopeResponse?.data ?? scopeResponse
    if (!scopeKey.value && scopes.value[0]) scopeKey.value = scopeId(scopes.value[0])
    if (resetLesson || !lessonCode.value) lessonCode.value = currentLessonCode()
    await next()
  } catch (cause: any) { error.value = cause?.response?.data?.message || '词汇学习暂时不可用' }
  finally { loading.value = false }
}
async function next(skipEntryId?: string) {
  if (!scope.value) return
  result.value = undefined; answer.value = ''; retrying.value = false
  const response: any = await vocabularyApi.next({ ...selectedScope()!, ...(skipEntryId ? { skipEntryId } : {}) })
  card.value = response?.data ?? response
}
async function selectScope() { lessonCode.value = currentLessonCode(); await next() }
async function selectLesson() { await next() }
async function advance() {
  if (result.value?.lessonFirstStudyComplete) return load(true)
  await next(result.value?.verdict === 'correct' ? undefined : card.value?.entryId)
}
async function submit() {
  if (!card.value) return
  submitting.value = true
  try {
    const response: any = await vocabularyApi.answer({ entryId: card.value.entryId, direction: card.value.direction, answer: answer.value, isRetry: retrying.value })
    result.value = response?.data ?? response
  }
  finally { submitting.value = false }
}
function retry() { result.value = undefined; answer.value = ''; retrying.value = true }
async function togglePause() {
  if (!scope.value) return
  if (paused.value) { await vocabularyApi.resume(selectedScope()!); paused.value = false; await next() }
  else { await vocabularyApi.pause(selectedScope()!); paused.value = true }
}
async function rate(rating: 'satisfied' | 'unsatisfied') {
  if (!card.value) return
  const reason = rating === 'unsatisfied' ? window.prompt('请写：发音不对、听不清/音质问题，或其他') || 'other' : undefined
  await vocabularyApi.audioFeedback({ entryId: card.value.entryId, rating, reason: rating === 'unsatisfied' ? reason === '发音不对' ? 'pronunciation_incorrect' : reason === '听不清/音质问题' ? 'audio_unclear' : 'other' : undefined, detail: rating === 'unsatisfied' ? reason : undefined })
}
function playAudio() { audio.value?.play().catch(() => undefined) }
function verdictLabel(verdict: string) { return ({ correct: '答对了', partial: '接近答案', incorrect: '再记一记', uncertain: '待确认' } as Record<string, string>)[verdict] || verdict }
onMounted(load)
</script>

<style scoped>
.vocabulary-coach{max-width:760px;margin:0 auto;padding:32px 20px 60px;color:#1e293b}.vocabulary-header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.back{color:#64748b;text-decoration:none}.vocabulary-header h1{font-size:28px;margin:12px 0 4px}.vocabulary-header p{margin:0;color:#64748b}.pause,.sound,.audio-feedback button{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:10px;padding:9px 12px}.vocabulary-card{margin-top:24px;padding:28px;border:1px solid #dbe5f0;border-radius:20px;background:#fff;box-shadow:0 8px 32px #dbeafe55}.scope-label,.lesson-label{display:grid;gap:8px;color:#475569;font-size:14px}.lesson-label{margin-top:16px}.scope-label select,.lesson-label select{padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#fff}.card-meta{display:flex;justify-content:space-between;gap:10px;margin:28px 0 8px;color:#64748b;font-size:14px}.card-meta span:first-child{color:#0f766e;font-weight:700}.word-area{text-align:center;padding:18px}.word-area strong{display:block;font-size:40px;letter-spacing:.02em}.ipa{display:block;margin:8px;color:#64748b}.answer-form button,.result button{border:0;border-radius:10px;padding:12px 18px;background:#0f766e;color:#fff;font-weight:700}.answer-form{display:grid;gap:10px;margin-top:16px}.answer-form input{font-size:17px;padding:13px;border:1px solid #94a3b8;border-radius:10px}.result{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:20px;padding:14px;border-radius:12px}.result.correct{background:#ecfdf5;color:#047857}.result.partial,.result.incorrect{background:#fff7ed;color:#9a3412}.result button{margin-left:auto;background:#334155}.audio-feedback{display:flex;align-items:center;gap:8px;margin-top:24px;color:#64748b;font-size:14px}.state{text-align:center;color:#64748b;padding:30px}.state button{margin-top:12px}.sound{margin-top:10px}@media(max-width:600px){.vocabulary-header{display:block}.pause{margin-top:16px}.vocabulary-card{padding:20px}.word-area strong{font-size:34px}.card-meta{align-items:flex-start;flex-direction:column}.audio-feedback{flex-wrap:wrap}}
</style>
