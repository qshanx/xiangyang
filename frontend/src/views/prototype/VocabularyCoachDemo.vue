<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import logo from '@/assets/brand/logo-mark.png'

const words = [
  { word: 'apple', ipa: '/ˈæp.əl/', meaning: '苹果', direction: '中文', sentence: 'An apple a day.', translation: '每天一个苹果。', explanation: 'apple 就是苹果。想象早餐桌上那个红苹果，把声音和画面一起记住。', answers: ['苹果', '苹果水果'] },
  { word: 'friend', ipa: '/frend/', meaning: '朋友', direction: '英文', sentence: 'You are my friend.', translation: '你是我的朋友。', explanation: 'friend 是朋友。注意中间的 ie，读音像 /e/，写的时候别漏掉 i。', answers: ['friend'] },
  { word: 'beautiful', ipa: '/ˈbjuː.tɪ.fəl/', meaning: '美丽的', direction: '中文', sentence: 'What a beautiful day!', translation: '多么美好的一天！', explanation: 'beautiful 可以形容美丽的人和风景，也能形容美好的事物，比如今天的好天气。', answers: ['美丽', '美丽的', '漂亮', '漂亮的', '美好的'] },
]
const index = ref(0)
const current = computed(() => words[index.value]!)
const draft = ref('')
const submitted = ref(false)
const answer = ref('')
const correct = ref(false)
const helped = ref(false)
const tip = ref('')
const finished = ref(false)
const settings = ref(false)
const mobileMenu = ref(false)
const playing = ref(false)
const audioNotice = ref('')
const thread = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const results = ref<{ word: string; correct: boolean; helped: boolean }[]>([])
const progress = computed(() => finished.value ? 100 : index.value / words.length * 100)
async function scroll() { await nextTick(); thread.value?.scrollTo({ top: thread.value.scrollHeight, behavior: 'smooth' }) }
function submit() {
  if (submitted.value || finished.value || !draft.value.trim()) return
  answer.value = draft.value.trim()
  correct.value = current.value.answers.includes(answer.value.toLowerCase().replace(/[。.!！\s]/g, ''))
  submitted.value = true
  draft.value = ''
  void scroll()
}
function reveal() { if (submitted.value) return; answer.value = '还没想起来，带我学一下'; correct.value = false; submitted.value = true; helped.value = true; void scroll() }
function hint() { helped.value = true; tip.value = current.value.direction === '英文' ? '首字母是 f，一共 6 个字母。想想最常一起玩的那个人。' : '想一想这个词在生活里出现的画面。先试着回答，再看讲解。'; void scroll() }
function advance() {
  results.value.push({ word: current.value.word, correct: correct.value, helped: helped.value })
  if (index.value === words.length - 1) finished.value = true
  else { index.value++; submitted.value = false; helped.value = false; tip.value = ''; answer.value = ''; draft.value = '' }
  void scroll(); void nextTick(() => input.value?.focus())
}
function restart() { index.value = 0; submitted.value = false; finished.value = false; results.value = []; helped.value = false; tip.value = ''; draft.value = ''; answer.value = ''; settings.value = false; mobileMenu.value = false }
function speak(text: string) {
  if (!('speechSynthesis' in window)) { audioNotice.value = '当前浏览器不支持朗读，请用 Chrome 或 Safari 体验。'; return }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'; utterance.rate = 0.85
  const voice = window.speechSynthesis.getVoices().find(v => v.lang === 'en-US')
  if (voice) utterance.voice = voice
  utterance.onstart = () => { playing.value = true; audioNotice.value = '正在朗读…' }
  utterance.onend = () => { playing.value = false; audioNotice.value = '' }
  utterance.onerror = () => { playing.value = false; audioNotice.value = '朗读暂不可用，请检查设备语音设置。' }
  window.speechSynthesis.speak(utterance)
}
onBeforeUnmount(() => { if ('speechSynthesis' in window) window.speechSynthesis.cancel() })
</script>

<template>
  <main class="vocab-demo">
    <aside class="sidebar" :class="{ mobile: mobileMenu }">
      <div class="brand"><img :src="logo" alt="向阳学力" /><strong>向阳学力</strong><button class="mobile-close" @click="mobileMenu = false" aria-label="关闭菜单">×</button></div>
      <div class="nav-label">学习空间</div>
      <button class="nav-item" @click="settings = true; mobileMenu = false"><span>▦</span> 今日学习 <small>3</small></button>
      <button class="nav-item selected" @click="mobileMenu = false"><span>✧</span> AI 学习教练</button>
      <div class="history-head">最近的学习<button @click="restart" aria-label="重新开始体验">＋</button></div>
      <button class="session" @click="mobileMenu = false"><span class="session-dot"></span><div><b>每天一点，记住单词</b><small>英语 · 单词练习</small></div></button>
      <div class="side-note">从一个问题开始，<br />每天多懂一点。</div>
      <div class="profile"><span>小</span><div><b>小满同学</b><small>学习体验账号</small></div><span class="profile-sun">☀</span></div>
    </aside>
    <section class="chat">
      <header class="chat-header"><button class="menu" @click="mobileMenu = true" aria-label="打开菜单">☰</button><div><h1>AI 学习教练 <span>/</span> 单词练习</h1><p><i></i> 单词教练 · 陪你听懂、记住、用出来</p></div><button class="more" @click="settings = true" aria-label="学习设置">•••</button></header>
      <div class="lesson-bar"><div><span class="book-icon">Aa</span><span><b>日常英语 · 身边的人与事</b><small>示例词单 · 双向练习</small></span></div><span class="lesson-count">{{ finished ? 3 : index }} / 3 完成</span></div>
      <div class="progress"><i :style="{ width: progress + '%' }"></i></div>
      <div class="thread" ref="thread">
        <div class="thread-inner">
          <p class="time-label">今天 · 一小段专注的时间</p>
          <div class="message"><span class="avatar">✧</span><div class="message-content"><small class="sender">单词教练</small><div class="bubble intro">我们先练 3 个词。看清题目，试着回忆；遇到不会的，我陪你一起记。<span>点小喇叭，可以听单词怎么读。</span></div></div></div>
          <template v-if="!finished">
            <div class="message exercise"><span class="avatar">✧</span><div class="message-content"><small class="sender">{{ index === 0 ? '先复习一个熟悉的词' : '换个方向，试试看' }}</small>
              <article class="word-card"><div class="card-top"><span>{{ current.direction === '中文' ? '看英文 · 写中文' : '看中文 · 写英文' }}</span><small>{{ index + 1 }} / 3</small></div><div class="word-face"><h2>{{ current.direction === '中文' ? current.word : current.meaning }}</h2><div v-if="current.direction === '中文'" class="phonetic">{{ current.ipa }} <button @click="speak(current.word)" :aria-label="'播放 ' + current.word + ' 的发音'" class="sound"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M11 5 6 9H3v6h3l5 4V5Z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14"/></svg></button></div><p>{{ current.direction === '中文' ? '这个词是什么意思？' : '用英文写出这个词。' }}</p></div><footer>先自己想一想，答案会在作答后出现。</footer></article>
            </div></div>
            <div v-if="tip" class="message"><span class="avatar">✧</span><div class="bubble">{{ tip }}</div></div>
            <template v-if="submitted">
              <div class="user-message"><div>{{ answer }}</div><span class="user-avatar">小</span></div>
              <div class="message"><span class="avatar">✧</span><div class="message-content"><div class="bubble feedback"><b :class="{ missed: !correct }">{{ correct ? (helped ? '有提示也没关系，再慢慢练熟。' : '答对了，记得不错！') : '没关系，我们一起记住它。' }}</b><p>{{ current.explanation }}</p><div class="example"><div>{{ current.sentence }} <button class="inline-audio" @click="speak(current.sentence)" aria-label="播放例句">听例句 ↗</button></div><small>{{ current.translation }}</small></div><div class="answer-word"><strong>{{ current.word }}</strong><span>{{ current.ipa }} · {{ current.meaning }}</span><button @click="speak(current.word)" aria-label="再听单词">再听一遍</button></div></div><p class="schedule">◷ {{ correct && !helped ? '下次复习：明天' : '稍后再练：10 分钟后' }} <span>· 演示安排</span></p><button class="continue" @click="advance">{{ index === 2 ? '完成本次练习' : '继续，下一个词' }} <span>→</span></button></div></div>
            </template>
          </template>
          <div v-else class="message"><span class="avatar">✧</span><div class="message-content"><article class="completion"><span class="complete-mark">✓</span><h2>今天又多记住了一点。</h2><p>这 3 个词都练过了，给自己一个小小的肯定。</p><div class="result" v-for="r in results" :key="r.word"><b>{{ r.word }}</b><span>{{ r.correct && !r.helped ? '独立答对 · 明天复习' : '继续巩固 · 10 分钟后' }}</span></div><p class="demo-disclaimer">这是界面体验，复习安排尚未写入真实学习记录。</p><button class="continue" @click="restart">再体验一次 →</button></article></div></div>
        </div>
      </div>
      <footer class="composer-wrap"><div class="composer-inner"><div v-if="!submitted && !finished" class="suggestions"><button @click="hint">给我一点提示</button><button @click="reveal">还没想起来</button></div><form class="composer" @submit.prevent="submit"><input ref="input" v-model="draft" :disabled="submitted || finished" maxlength="120" :placeholder="finished ? '这次练习完成了' : submitted ? '看完讲解，点击继续' : '输入你的答案…'" aria-label="输入你的答案"/><button type="submit" :disabled="!draft.trim() || submitted || finished" aria-label="发送答案">↑</button></form><div class="footnote"><span role="status">{{ audioNotice || '交互 Demo · 示例讲解 · 发音使用设备语音合成' }}</span><span class="enter-note">Enter 发送</span></div></div></footer>
    </section>
    <div v-if="settings" class="modal-backdrop" @click.self="settings = false"><section class="settings" role="dialog" aria-modal="true" aria-label="本次学习"><button class="close" @click="settings = false" aria-label="关闭设置">×</button><span class="eyebrow">本次学习</span><h2>每天一点，记住单词</h2><p>日常英语 · 身边的人与事</p><dl><div><dt>本次内容</dt><dd>3 个示例词</dd></div><div><dt>练习方式</dt><dd>中英双向交替</dd></div><div><dt>复习节奏</dt><dd>先复习，再学新词</dd></div></dl><p class="demo-disclaimer">本页用于体验 AI 教练里的背词流程。正式词书、上传和真实 AI 服务尚未接入。</p><button class="continue" @click="settings = false">回到学习 →</button></section></div>
  </main>
</template>

<style scoped>
.vocab-demo{--green:#397b5c;display:flex;height:100dvh;min-height:500px;background:#f7f8fa;color:#263b34;font-family:Inter,-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;font-size:15px}.vocab-demo *{box-sizing:border-box}.vocab-demo button,.vocab-demo input{font:inherit}.vocab-demo button{cursor:pointer}.vocab-demo button:focus-visible,.vocab-demo input:focus-visible{outline:3px solid #87b49a;outline-offset:3px}.sidebar{width:248px;flex-shrink:0;background:#fafbf9;border-right:1px solid #e5e9e4;padding:32px 18px 18px;display:flex;flex-direction:column}.brand{display:flex;align-items:center;gap:10px;padding:0 10px 40px;font-size:20px;letter-spacing:1px}.brand img{width:35px;height:35px;object-fit:contain}.nav-label,.history-head{font-size:12px;color:#909a94;padding:0 16px;margin-bottom:13px}.nav-item{border:0;background:none;border-radius:9px;padding:14px 16px;text-align:left;display:flex;align-items:center;gap:12px;color:#64716b;margin-bottom:5px}.nav-item>span{font-size:21px}.nav-item small{margin-left:auto;background:#e9eee9;border-radius:5px;padding:0 6px}.nav-item.selected{color:var(--green);background:#e8f0e9;font-weight:600}.history-head{display:flex;justify-content:space-between;align-items:center;margin-top:37px}.history-head button{border:0;background:none;color:#85928a;font-size:20px}.session{display:flex;gap:10px;text-align:left;padding:15px;border:1px solid #e0e7df;background:white;border-radius:9px}.session-dot{width:6px;height:6px;border-radius:50%;background:#689277;margin-top:7px}.session b{font-size:13px;font-weight:500}.session small,.profile small{display:block;font-size:11px;color:#939b95;margin-top:6px}.side-note{margin-top:auto;padding:30px 15px;color:#9ba49c;line-height:1.9;font-size:13px}.profile{border-top:1px solid #e5e9e3;display:flex;gap:10px;align-items:center;padding-top:20px}.profile>span:first-child,.user-avatar{background:#e5eadf;width:34px;height:34px;display:grid;place-items:center;border-radius:10px;color:#637657;font-size:12px}.profile b{font-size:13px;font-weight:500}.profile-sun{margin-left:auto;color:#c2ab74}.chat{flex:1;min-width:0;display:flex;flex-direction:column;background:#f7f8fa}.chat-header{height:91px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:0 42px;border-bottom:1px solid #e9ede9;background:#fff}.chat-header h1{font-size:16px;font-weight:600;margin:0}.chat-header h1 span{color:#b7beb9;margin:0 10px;font-weight:400}.chat-header p{font-size:12px;color:#8d9991;margin:8px 0 0}.chat-header i{display:inline-block;width:6px;height:6px;background:#77a184;border-radius:50%;margin-right:7px}.more{border:0;background:none;letter-spacing:2px;color:#6c7a71;padding:15px}.lesson-bar{padding:17px 42px;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#fff;flex-shrink:0}.lesson-bar>div{display:flex;align-items:center;gap:12px}.book-icon{font-family:Georgia,serif;font-size:22px;background:#f0eee5;color:#8b805d;padding:8px;border-radius:9px}.lesson-bar b{font-size:13px;font-weight:500}.lesson-bar small{display:block;color:#9aa39c;font-size:11px;margin-top:5px}.lesson-count{font-size:12px;color:#8a968f;white-space:nowrap}.progress{height:2px;background:#edf0eb;flex-shrink:0}.progress i{height:100%;display:block;background:#76a68a;transition:width .3s}.thread{flex:1;overflow:auto;min-height:0;scroll-behavior:smooth}.thread-inner{max-width:800px;margin:0 auto;padding:22px 28px 34px}.time-label{text-align:center;font-size:11px;color:#a0aaa5;letter-spacing:1px;margin:0 0 25px}.message{display:flex;gap:12px;align-items:flex-start;margin-bottom:25px}.avatar{width:33px;height:33px;display:grid;place-items:center;background:#e5eee5;color:#558460;border:1px solid #d8e4d8;border-radius:10px;font-size:24px;flex-shrink:0}.message-content{min-width:0;max-width:590px;flex:1}.sender{display:block;font-size:11px;color:#949e98;margin:1px 0 8px}.bubble{background:#fff;border:1px solid #e7ebe7;padding:17px 20px;border-radius:3px 13px 13px 13px;line-height:1.85}.intro{font-size:14px}.intro span{display:block;color:#929c95;font-size:12px;margin-top:5px}.word-card{background:#fff;border:1px solid #dfe7df;border-radius:4px 15px 15px 15px;overflow:hidden;box-shadow:0 6px 22px #304f3910;max-width:480px}.card-top{display:flex;justify-content:space-between;padding:18px 22px}.card-top>span{color:#65816b;background:#eef3ed;border-radius:5px;padding:4px 8px;font-size:11px}.card-top small{font-size:11px;color:#a5ada7}.word-face{text-align:center;padding:14px 20px 27px}.word-face h2{font-size:46px;line-height:1.2;letter-spacing:-1px;margin:0 0 10px;font-weight:600;color:#243d30}.phonetic{display:flex;align-items:center;justify-content:center;gap:8px;font-size:14px;color:#839087}.sound{width:35px;height:35px;border:0;border-radius:50%;background:#edf3ed;color:#568064;display:grid;place-items:center}.sound svg{width:19px;height:19px}.word-face p{font-size:13px;color:#7e8c82;margin:21px 0 0}.word-card footer{text-align:center;background:#fbfcfa;border-top:1px solid #f0f2ee;color:#a0aaa1;padding:13px;font-size:11px}.user-message{display:flex;justify-content:flex-end;gap:12px;margin:5px 0 25px}.user-message>div{background:#dcebdc;border:1px solid #cfe0cf;padding:13px 19px;border-radius:12px 3px 12px 12px;max-width:80%;overflow-wrap:anywhere}.feedback b{color:#4c845a;font-size:15px}.feedback b.missed{color:#8d7950}.feedback p{margin:9px 0 14px;font-size:14px}.example{background:#f7f9f5;border-left:2px solid #bbd0b7;padding:10px 13px}.example small{color:#939d93;font-size:12px}.inline-audio{font-size:11px!important;border:0;background:none;color:#68886b;margin-left:6px}.answer-word{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;margin-top:15px}.answer-word span{color:#8b978d}.answer-word button{border:0;background:none;color:#52815d;font-size:12px}.schedule{font-size:12px;color:#719078;margin:12px 0}.schedule span{color:#a6ada6}.continue{padding:12px 18px;border:0;border-radius:8px;background:#397b5c;color:white;display:flex;gap:28px;align-items:center;justify-content:space-between;font-size:13px!important}.composer-wrap{padding:12px 28px 18px;flex-shrink:0;background:#f7f8fa}.composer-inner{max-width:700px;margin:auto}.suggestions{display:flex;gap:8px;margin-bottom:12px}.suggestions button{border:1px solid #dfe6df;border-radius:20px;background:#fff;padding:7px 13px;color:#7e8a80;font-size:12px}.composer{display:flex;align-items:center;background:#fff;border:1px solid #dce4dd;box-shadow:0 3px 14px #334e3b06;border-radius:12px;padding:11px 12px 11px 18px;gap:10px}.composer input{flex:1;min-width:0;background:none;border:0;outline:none;padding:7px 0;color:#344a3d}.composer input::placeholder{color:#a5ada6;font-size:14px}.composer button{width:35px;height:35px;border:0;border-radius:8px;background:#397b5c;color:white;font-size:22px}.composer button:disabled{background:#eaf0e9;color:#acbbaa;cursor:default}.footnote{display:flex;justify-content:space-between;gap:10px;color:#a7aea8;font-size:10px;margin-top:10px}.completion{background:#fff;border:1px solid #e0e8df;border-radius:13px;padding:25px}.completion h2{font-size:21px;margin:15px 0 10px}.completion p{font-size:13px;color:#8a958a;line-height:1.8}.complete-mark{display:grid;place-items:center;background:#e6f1e5;color:#5d8b59;width:40px;height:40px;border-radius:50%;font-size:23px}.result{display:flex;justify-content:space-between;gap:10px;padding:14px 0;border-bottom:1px solid #eef1eb;font-size:13px}.result span{color:#8b998c;font-size:12px}.demo-disclaimer{font-size:12px!important;color:#929c91;line-height:1.8}.modal-backdrop{position:fixed;inset:0;background:#172e2850;display:grid;place-items:center;z-index:30;padding:20px}.settings{position:relative;background:white;width:420px;max-width:100%;padding:30px;border-radius:18px}.settings h2{font-size:22px;margin:16px 0 10px}.settings>p{color:#8d988f;font-size:13px}.eyebrow{font-size:12px;color:#6c8f75}.close{position:absolute;right:18px;top:14px;background:none;border:0;font-size:25px;color:#8e998f}.settings dl>div{display:flex;justify-content:space-between;border-bottom:1px solid #eef0eb;padding:15px 0;font-size:13px}.settings dt{color:#89998b}.settings dd{margin:0}.menu,.mobile-close{display:none}@media(max-width:850px){.sidebar{width:210px;padding-left:12px;padding-right:12px}.chat-header,.lesson-bar{padding-left:25px;padding-right:25px}}@media(max-width:640px){.vocab-demo{min-height:0}.sidebar{display:none}.sidebar.mobile{display:flex;position:fixed;inset:0 auto 0 0;z-index:25;box-shadow:10px 0 40px #23392f30;width:255px}.mobile-close{display:block;border:0;background:none;margin-left:auto}.menu{display:block;background:none;border:0;margin-right:14px;color:#7b897e;font-size:17px}.chat-header{height:76px;padding:0 15px;justify-content:flex-start}.chat-header h1{font-size:14px}.chat-header p{font-size:10px}.more{margin-left:auto;padding:10px}.lesson-bar{padding:13px 17px}.lesson-bar b{font-size:12px}.thread-inner{padding:18px 14px 22px}.message{gap:9px;margin-bottom:20px}.avatar{width:29px;height:29px;font-size:21px}.bubble{padding:13px 14px}.intro{font-size:13px}.word-face h2{font-size:39px}.card-top{padding:15px}.word-face{padding-top:13px;padding-bottom:24px}.word-card footer{font-size:10px}.composer-wrap{padding:10px 14px max(14px,env(safe-area-inset-bottom))}.footnote{font-size:9px}.enter-note{display:none}.completion{padding:20px}.completion h2{font-size:19px}.result{flex-wrap:wrap}.time-label{font-size:10px}.answer-word{gap:6px}}@media(prefers-reduced-motion:reduce){.thread{scroll-behavior:auto}.progress i{transition:none}}
</style>
