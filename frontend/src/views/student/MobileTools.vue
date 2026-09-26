<template>
  <main class="mobile-tools-page">
    <section class="primary-tools" aria-label="常用工具">
      <button class="camera-dock" type="button" @click="openCameraEntry"><strong>拍错题</strong><Camera aria-hidden="true" /></button>
      <button type="button" @click="router.push('/student/test-center')"><strong>测试中心</strong><Reading aria-hidden="true" /></button>
    </section>

    <section aria-labelledby="learning-entry-title">
      <h2 id="learning-entry-title" class="sr-only">学习工具</h2>
      <div class="entry-grid">
        <button type="button" @click="router.push('/student/learn')"><Collection aria-hidden="true" /><strong>我的课程</strong></button>
        <button type="button" @click="router.push('/student/ai-teacher/vocabulary')"><Reading aria-hidden="true" /><strong>词汇学习</strong></button>
        <button type="button" @click="router.push('/student/dashboard#today-learning')"><Calendar aria-hidden="true" /><strong>今日安排</strong></button>
      </div>
      <router-link v-if="hasTrialConversation" class="today-link" to="/?tab=chat">继续体验对话 →</router-link>
    </section>

    <input ref="cameraInput" type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="拍照或选择错题图片" @change="selectPhoto" />
    <WrongQuestionUploadDialog :open="uploadOpen" :initial-file="photo" @close="uploadOpen = false" @confirmed="onConfirmed" />
  </main>
</template>

<script setup lang="ts">
import { Camera, Collection, Reading, Calendar } from '@element-plus/icons-vue'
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
.mobile-tools-page { display: grid; gap: 28px; max-width: 760px; margin: 0 auto; padding-bottom: 24px; }
.today-link { display:flex; align-items:center; min-height:44px; margin-top:12px; color:#326f5c; text-decoration:none; }
.entry-grid button:focus-visible { outline:3px solid #3d806a; outline-offset:3px; }
@media (min-width: 769px) { .mobile-tools-page { display: none; } }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.primary-tools { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.primary-tools button { position:static; display:flex; flex-direction:column; align-items:flex-start; justify-content:space-between; gap:18px; min-height:174px; margin:0; padding:22px 18px; border:0; border-radius:26px; background:#e1f2e9; box-shadow:none; color:#253630; font:inherit; text-align:left; cursor:pointer; }
.primary-tools button:nth-child(2) { background:#edf3e5; }
.primary-tools strong { font-size:21px; }
.primary-tools svg { align-self:flex-end; width:52px; height:52px; color:#72a88e; }
.entry-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
.entry-grid button { display:flex; flex-direction:column; justify-content:center; align-items:center; gap:14px; min-height:100px; padding:12px 0; border:0; border-radius:16px; background:transparent; color:#253630; font:inherit; text-align:center; cursor:pointer; }
.entry-grid svg { width:27px; height:27px; color:#568d75; }
.entry-grid strong { font-size:14px; font-weight:500; }
.primary-tools button:focus-visible { outline:3px solid #3d806a; outline-offset:3px; }
.primary-tools button:active,.entry-grid button:active { background:#d4e9dc; }
</style>
