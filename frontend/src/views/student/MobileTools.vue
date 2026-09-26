<template>
  <main class="mobile-tools-page">
    <section class="wrong-book-hero">
      <span>测试中心</span>
      <h1>测一测，查漏补缺</h1>
      <p>完成测试，看看哪里还需要练习。</p>
      <button type="button" @click="router.push('/student/test-center')">进入测试中心 →</button>
    </section>

    <section aria-labelledby="learning-entry-title">
      <h2 id="learning-entry-title">核心学习</h2>
      <div class="entry-grid">
        <button type="button" @click="router.push('/student/learn')"><Collection /><strong>我的课程</strong><small>按教材和章节学习</small></button>
        <button type="button" @click="router.push('/student/ai-teacher/vocabulary')"><Reading /><strong>词汇学习</strong><small>教材单词与复习</small></button>
      </div>
      <router-link class="today-link" to="/student/dashboard#today-learning">今日学习安排 →</router-link>
      <router-link v-if="hasTrialConversation" class="today-link" to="/?tab=chat">继续体验对话 →</router-link>
    </section>

    <button class="camera-dock" type="button" @click="openCameraEntry">
      <span><strong>拍照录入错题</strong><small>拍一张题目照片，开始学习</small></span>
      <Camera aria-hidden="true" />
    </button>
    <input ref="cameraInput" type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="拍照或选择错题图片" @change="selectPhoto" />
    <WrongQuestionUploadDialog :open="uploadOpen" :initial-file="photo" @close="uploadOpen = false" @confirmed="onConfirmed" />
  </main>
</template>

<script setup lang="ts">
import { Camera, Collection, Reading } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { ref } from 'vue'
import WrongQuestionUploadDialog from './components/WrongQuestionUploadDialog.vue'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'

const router = useRouter()
const props = defineProps<{ guest?: boolean }>()
const hasTrialConversation = sessionStorage.getItem('home-coach-has-conversation') === '1' || !!sessionStorage.getItem('home-coach-draft')
const cameraInput = ref<HTMLInputElement | null>(null)
const photo = ref<File | null>(null)
const uploadOpen = ref(false)

function openCameraEntry() {
  if (props.guest) { void router.push({ path: '/login', query: { redirect: '/student/wrong-book' } }); return }
  cameraInput.value?.click()
}
function selectPhoto(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  if (!selected) return
  photo.value = selected
  uploadOpen.value = true
  input.value = ''
}
function onConfirmed(result: { wrongQuestionId?: unknown; startCoaching?: boolean }) {
  uploadOpen.value = false
  const target = wrongQuestionCoachRoute(result.wrongQuestionId)
  void router.push(result.startCoaching !== false && target ? { ...target, state: { uploadConfirmed: true } } : '/student/wrong-book')
}
</script>

<style scoped>
.mobile-tools-page { display: grid; gap: 30px; max-width: 760px; margin: 0 auto; padding-bottom: 96px; }
.wrong-book-hero { padding: 26px; border-radius: 26px; background: linear-gradient(135deg, #d7f4ff, #c9ecfb); color: #142b38; }
.wrong-book-hero > span { display: inline-flex; padding: 5px 10px; border-radius: 9px; background: rgba(255, 255, 255, .56); color: #477080; font-size: 12px; font-weight: 700; }
.wrong-book-hero h1 { margin: 16px 0 8px; color: #142b38; font-size: clamp(26px, 5vw, 36px); line-height: 1.25; }
.wrong-book-hero p { margin: 0 0 20px; color: #4d7280; line-height: 1.6; }
.wrong-book-hero button { min-height: 46px; padding: 0 18px; border: 0; border-radius: 15px; background: #208fcb; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
h2 { margin: 0 0 14px; color: #17252b; font-size: 21px; }
.today-link { display:flex; align-items:center; min-height:44px; margin-top:12px; color:#346880; text-decoration:none; }
.entry-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.entry-grid button { display: grid; gap: 8px; min-height: 144px; padding: 18px; border: 1px solid #eef0f2; border-radius: 20px; background: #fff; color: #17252b; text-align: left; cursor: pointer; }
.entry-grid svg { width: 28px; height: 28px; color: #7d68dc; }
.entry-grid button:first-child svg { color: #2da6e3; }
.entry-grid strong { font-size: 16px; }.entry-grid small { color: #74847a; font-size: 12px; line-height: 1.4; }
.camera-dock { position: fixed; z-index: 2; right: 18px; bottom: calc(78px + env(safe-area-inset-bottom)); left: 18px; display: flex; align-items: center; justify-content: space-between; min-height: 64px; padding: 10px 12px 10px 18px; border: 1px solid #edf0f3; border-radius: 22px; background: #fff; box-shadow: 0 8px 28px rgba(30, 97, 127, .12); color: #17252b; cursor: pointer; }
.camera-dock span { display: grid; gap: 3px; text-align: left; }.camera-dock strong { font-size: 15px; }.camera-dock small { color: #7b8992; font-size: 12px; }.camera-dock svg { width: 25px; height: 25px; padding: 11px; box-sizing: content-box; border-radius: 16px; background: #2da6e3; color: #fff; }
.wrong-book-hero button:focus-visible, .entry-grid button:focus-visible, .camera-dock:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 3px; }
@media (min-width: 769px) { .mobile-tools-page { display: none; } }
</style>
