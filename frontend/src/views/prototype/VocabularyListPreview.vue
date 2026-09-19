<!-- Local interaction prototype: sample vocabulary only; no business API calls. -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

type Word = { en: string; zh: string; ipa: string }
const units: { name: string; words: Word[] }[] = [
  { name: 'Unit 1', words: [
    { en: 'hold', zh: '拿着；握住', ipa: '/həʊld/' },
    { en: 'hold on', zh: '别挂断；稍等', ipa: '/həʊld ɒn/' },
    { en: 'voice', zh: '声音', ipa: '/vɔɪs/' },
    { en: 'programme', zh: '节目', ipa: '/ˈprəʊɡræm/' },
    { en: 'darling', zh: '亲爱的', ipa: '/ˈdɑːlɪŋ/' },
    { en: 'somebody', zh: '某人', ipa: '/ˈsʌmbədi/' },
    { en: 'could', zh: '可以；能', ipa: '/kʊd/' },
    { en: 'message', zh: '留言；信息', ipa: '/ˈmesɪdʒ/' },
  ] },
  { name: 'Unit 2', words: [
    { en: 'country', zh: '国家', ipa: '/ˈkʌntri/' },
    { en: 'language', zh: '语言', ipa: '/ˈlæŋɡwɪdʒ/' },
    { en: 'travel', zh: '旅行', ipa: '/ˈtrævl/' },
    { en: 'world', zh: '世界', ipa: '/wɜːld/' },
  ] },
  { name: 'Unit 3', words: [
    { en: 'school', zh: '学校', ipa: '/skuːl/' },
    { en: 'classroom', zh: '教室', ipa: '/ˈklɑːsruːm/' },
    { en: 'library', zh: '图书馆', ipa: '/ˈlaɪbrəri/' },
  ] },
]
const unit = ref(0)
const words = computed(() => units[unit.value].words)
const viewed = ref(new Set(['hold', 'hold on', 'voice']))
const currentViewed = computed(() => units[0].words.filter(w => viewed.value.has(w.en)).length)
const mode = ref<'list' | 'review' | 'study' | 'done'>('list')
const reviewDone = ref(false)
const position = ref(0)
const reverse = ref(false)
const answer = ref('')
const feedback = ref<'correct' | 'incorrect' | null>(null)
const notice = ref('')
const attempts = ref<{ word: string; answer: string; correct: boolean; direction: string; mode: string }[]>([])
const currentWord = computed(() => units[0].words[position.value])
const actionLabel = computed(() => !reviewDone.value ? '继续学习' : currentViewed.value < 8 ? '继续预览' : '开始背诵')
function confirmPreview(word: string) { viewed.value = new Set([...viewed.value, word]) }
function begin() {
  notice.value = ''
  unit.value = 0
  if (!reviewDone.value) { mode.value = 'review'; return }
  if (currentViewed.value < 8) { unit.value = 0; notice.value = '看过的单词，点一下「已预览」。'; return }
  mode.value = 'study'
}
function submit() {
  if (!answer.value.trim() || feedback.value) return
  const expected = reverse.value ? [currentWord.value.en] : currentWord.value.zh.split('；')
  const correct = expected.includes(answer.value.trim().toLowerCase())
  feedback.value = correct ? 'correct' : 'incorrect'
  attempts.value.push({ word: currentWord.value.en, answer: answer.value, correct, direction: reverse.value ? '中文写英文' : '英文写中文', mode: mode.value })
}
function advance() {
  if (mode.value === 'study' && feedback.value !== 'correct') { feedback.value = null; answer.value = ''; return }
  feedback.value = null; answer.value = ''
  if (mode.value === 'review') {
    position.value++
    if (position.value === 3) { reviewDone.value = true; position.value = 0; mode.value = 'list'; unit.value = 0; notice.value = '本轮复习结束，继续看看新词。' }
  } else if (!reverse.value) reverse.value = true
  else { reverse.value = false; position.value++; if (position.value === 8) { position.value = 0; mode.value = 'done' } }
}
function speak(word: string) {
  if (!('speechSynthesis' in window)) { notice.value = '当前设备暂不支持朗读。'; return }
  window.speechSynthesis.cancel()
  const speech = new SpeechSynthesisUtterance(word)
  speech.lang = 'en-GB'; speech.rate = .85
  const voice = window.speechSynthesis.getVoices().find(v => v.lang === 'en-GB')
  if (voice) speech.voice = voice
  speech.onerror = () => { notice.value = '设备朗读暂不可用，请稍后再试。' }
  notice.value = 'Demo 使用设备朗读。'
  window.speechSynthesis.speak(speech)
}
onBeforeUnmount(() => { if ('speechSynthesis' in window) window.speechSynthesis.cancel() })
</script>

<template>
  <section class="word-workspace">
    <div class="word-content">
      <header class="book-heading"><h1>七年级上册英语</h1><span>鲁教版 · 五四学制</span></header>

      <template v-if="mode === 'list'">
        <div class="word-toolbar">
          <nav class="unit-tabs" aria-label="选择单元">
            <button v-for="(item, i) in units" :key="item.name" :class="{ selected: unit === i }" :aria-pressed="unit === i" @click="unit = i; notice = ''">{{ item.name }}</button>
          </nav>
          <span class="preview-count">{{ words.filter(w => viewed.has(w.en)).length }} / {{ words.length }} 已预览</span>
        </div>
        <div class="vocab-list" aria-label="单词清单">
          <div class="column-head" aria-hidden="true"><span>单词 / 发音</span><span>中文释义</span><span>预览</span></div>
          <article v-for="word in words" :key="word.en" class="vocab-row">
            <div class="pronunciation"><div><b>{{ word.en }}</b><small>{{ word.ipa }}</small></div><button class="listen" :aria-label="'朗读 ' + word.en" @click="speak(word.en)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg></button></div>
            <span class="meaning">{{ word.zh }}</span>
            <button class="view-word" :class="{ checked: viewed.has(word.en) }" :disabled="viewed.has(word.en)" @click="confirmPreview(word.en)"><span aria-hidden="true">{{ viewed.has(word.en) ? '✓' : '○' }}</span> {{ viewed.has(word.en) ? '已预览' : '看过了' }}</button>
          </article>
        </div>
        <footer class="study-footer"><span>{{ unit !== 0 ? '当前学习到 Unit 1，可先浏览其他单元' : !reviewDone ? '先复习 3 词，再学新词' : currentViewed < 8 ? '看完本组单词，就可以开始背诵' : '本组单词已预览完' }}</span><button class="primary" @click="begin">{{ unit !== 0 ? '继续学习 Unit 1' : actionLabel }} <span aria-hidden="true">→</span></button></footer>
      </template>

      <section v-else-if="mode === 'done'" class="practice complete"><span class="complete-mark">✓</span><h2>这一组，学完了</h2><p>8 个词已完成双向作答，之后记得继续复习。</p><button class="primary" @click="mode = 'list'">返回词表</button></section>
      <section v-else class="practice">
        <div class="practice-caption"><button @click="mode = 'list'">‹ 返回词表</button><span>{{ mode === 'review' ? '复习' : '背诵' }} {{ position + 1 }} / {{ mode === 'review' ? 3 : 8 }}</span></div>
        <h2>{{ reverse ? currentWord.zh : currentWord.en }}</h2>
        <form @submit.prevent="submit"><label for="word-answer">{{ reverse ? '写出英文单词' : '写出中文释义' }}</label><input id="word-answer" v-model="answer" :disabled="Boolean(feedback)" autocomplete="off" /><button v-if="!feedback" class="primary" :disabled="!answer.trim()">确认</button></form>
        <div v-if="feedback" class="answer-feedback" aria-live="polite"><b>{{ feedback === 'correct' ? '答对了' : '再记一记' }}</b><p>{{ currentWord.en }} · {{ currentWord.zh }}</p><button class="primary" @click="advance">{{ mode === 'study' && feedback !== 'correct' ? '再试一次' : '继续' }}</button></div>
      </section>
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
      <p class="sample-note">交互示例 · 仅展示部分词条，单元划分和进度为演示数据</p>
    </div>
  </section>
</template>

<style scoped>
.word-workspace{--v-ink:#293d2e;--v-muted:#71806e;--v-line:#e5eade;--v-green:#506f37;flex:1;min-height:0;overflow:auto;background:#f7f9f3;color:var(--v-ink);font:15px/1.6 "PingFang SC","Microsoft YaHei",sans-serif}
.word-workspace *{box-sizing:border-box}.word-workspace button,.word-workspace input{font:inherit}.word-workspace button{cursor:pointer;transition:background .15s}.word-workspace button:focus-visible{outline:2px solid var(--v-green);outline-offset:3px}.word-workspace button:disabled{cursor:default}
.word-content{max-width:980px;margin:0 auto;padding:28px 44px 24px}.book-heading{display:flex;align-items:center;justify-content:space-between;gap:16px}.book-heading h1{font-size:20px;font-weight:650;line-height:1.4;margin:0}.book-heading>span{color:var(--v-muted);font-size:13px}
.word-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:24px 0 16px}.preview-count{color:var(--v-muted);font-size:12px;white-space:nowrap}.unit-tabs{display:flex;gap:8px;overflow:auto}.unit-tabs button{border:0;border-radius:8px;padding:6px 16px;color:#6b7966;background:transparent;white-space:nowrap}.unit-tabs button.selected{background:#e7efdd;color:#44602f;font-weight:600}.unit-tabs button:hover{background:#edf2e5}
.vocab-list{border:1px solid var(--v-line);border-radius:12px;background:white;overflow:hidden}.column-head,.vocab-row{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr) 94px;align-items:center;gap:22px;padding:0 24px}.column-head{min-height:36px;background:#fafbf7;color:var(--v-muted);font-size:11px}.column-head>span:last-child{text-align:right}.vocab-row{min-height:69px;border-top:1px solid #edf0e8}.vocab-row:hover{background:#fcfdf9}.pronunciation{display:flex;align-items:center;gap:16px;min-width:0}.pronunciation b{display:block;font-size:18px;font-weight:550;color:#263c2b;line-height:1.4}.pronunciation small{display:block;color:#788672;font-size:12px;margin-top:2px}.listen{border:0;background:transparent;color:#7d946c;display:grid;place-items:center;width:32px;height:36px;flex-shrink:0;border-radius:50%}.listen:hover{background:#edf4e5}.listen svg{width:19px;height:19px}.meaning{color:#4d5f49;font-size:14px}.view-word{padding:8px 0;border:0;background:none;color:#596f48;font-size:12px!important;text-align:right;white-space:nowrap}.view-word>span{margin-right:3px}.view-word.checked{color:#6b8954}
.study-footer{position:sticky;bottom:0;background:#f7f9f3;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0;border-top:1px solid var(--v-line);margin-top:16px}.study-footer>span{font-size:12px;color:var(--v-muted)}.primary{border:0;background:var(--v-green);color:white;border-radius:9px;padding:11px 23px;font-weight:600!important;white-space:nowrap}.primary:hover{background:#405d2b}.primary:disabled{opacity:.5}.primary>span{margin-left:20px}.notice{color:#526943;font-size:12px;margin:12px 0 0}.sample-note{font-size:11px;color:#7a8674;margin:16px 0 0}
.practice{max-width:520px;margin:28px auto;padding:28px;background:white;border:1px solid var(--v-line);border-radius:14px}.practice-caption{display:flex;justify-content:space-between;font-size:12px;color:var(--v-muted)}.practice-caption button{padding:0;border:0;background:none;color:var(--v-green)}.practice h2{text-align:center;font-size:34px;margin:38px 0}.practice form{display:grid;gap:12px}.practice label{font-size:13px;color:var(--v-muted)}.practice input{width:100%;border:1px solid #cbd8bf;border-radius:8px;padding:11px;background:white}.answer-feedback{margin-top:18px;color:var(--v-green)}.answer-feedback .primary{width:100%}.complete{text-align:center}.complete-mark{font-size:30px;color:var(--v-green)}.complete h2{font-size:25px;margin:15px}.complete p{color:var(--v-muted)}
@media(max-width:720px){.word-content{padding:24px 20px}.book-heading{align-items:flex-start;flex-direction:column;gap:8px}.book-heading h1{font-size:19px}.column-head{display:none}.vocab-row{grid-template-columns:minmax(0,1fr) 78px;gap:4px 12px;padding:13px 16px}.vocab-row:first-child{border-top:0}.pronunciation{grid-column:1}.meaning{grid-column:1;font-size:13px}.view-word{grid-column:2;grid-row:1 / span 2}.pronunciation b{font-size:17px}.study-footer{position:sticky;bottom:0;background:#f7f9f3;padding:14px 0;flex-wrap:wrap;border-top:1px solid var(--v-line);margin-top:16px}.study-footer .primary{margin-left:auto}.sample-note{line-height:1.6}.practice{padding:20px}.word-toolbar{flex-wrap:wrap;gap:10px;margin-top:18px}.unit-tabs button{padding:7px 12px}}
@media(prefers-reduced-motion:reduce){.word-workspace button{transition:none}}
</style>
