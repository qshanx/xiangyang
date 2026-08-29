<template>
  <div class="paper-upload-page">
    <button class="back-button" type="button" @click="router.push(`/student/lesson/${lessonId}`)">返回课时</button>
    <PageHeader title="上传试卷识别" description="支持 PDF、JPEG、PNG、WebP，最多 10MB。首版仅显示识别候选，不会自动批改整份试卷。" />

    <section v-if="state.status !== 'prepared'" class="upload-card">
      <label class="file-picker" for="paper-file">
        <span>选择试卷文件</span>
        <input id="paper-file" ref="fileInput" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" :disabled="state.status === 'uploading'" @change="onFileChange" />
      </label>
      <p v-if="selectedFile" class="file-name">已选择：{{ selectedFile.name }}</p>
      <button class="upload-button" type="button" :disabled="!selectedFile || state.status === 'uploading'" @click="submit">
        {{ state.status === 'uploading' ? '上传并识别中' : '上传并识别' }}
      </button>
      <p v-if="state.status === 'failed'" class="upload-error" role="status">{{ state.message }}</p>
    </section>

    <section v-else class="result-card" aria-labelledby="candidates-title">
      <div class="result-heading">
        <div>
          <p class="eyebrow">识别完成</p>
          <h2 id="candidates-title">识别到 {{ state.preparation.ocr.candidates.length }} 条候选</h2>
        </div>
        <button class="secondary-button" type="button" @click="startOver">重新上传</button>
      </div>
      <p class="scope-note">当前演示仅展示识别结果。题目匹配和确认批改将在后续安全流程中开放。</p>
      <p v-if="state.preparation.ocr.candidates.length === 0" class="empty-state">没有识别到可用题目，请上传更清晰的试卷。</p>
      <ol v-else class="candidate-list">
        <li v-for="(candidate, index) in state.preparation.ocr.candidates" :key="`${index}-${candidate.text}`">
          <span class="candidate-index">候选 {{ index + 1 }}</span>
          <span v-if="candidate.page" class="candidate-page">第 {{ candidate.page }} 页</span>
          <p>{{ candidate.text }}</p>
        </li>
      </ol>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { uploadStudentPaperAssessment } from '@/api/student'
import { createStudentPaperAssessmentUploadResource } from '@/modules/student-paper-assessment-upload'

const route = useRoute()
const router = useRouter()
const lessonId = Number(route.params.id)
const selectedFile = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const invalidLesson = !Number.isSafeInteger(lessonId) || lessonId < 1
const upload = createStudentPaperAssessmentUploadResource(lessonId, uploadStudentPaperAssessment)
const state = computed(() => invalidLesson ? { status: 'failed' as const, message: '课时参数无效，请返回课程后重试。' } : upload.state.value)

function onFileChange(event: Event) {
  selectedFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

function submit() {
  if (selectedFile.value && !invalidLesson) upload.upload(selectedFile.value)
}

function startOver() {
  selectedFile.value = null
  if (fileInput.value) fileInput.value.value = ''
  upload.reset()
}

onUnmounted(() => upload.dispose())
</script>

<style scoped>
.paper-upload-page { max-width: 860px; }
.back-button, .secondary-button, .upload-button { min-height: 38px; border-radius: var(--radius-button); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); cursor: pointer; }
.back-button, .secondary-button { border: 1px solid var(--color-border); background: var(--color-bg-card); color: var(--color-text-regular); padding: 8px 14px; }
.back-button { margin-bottom: var(--space-lg); }.upload-card, .result-card { border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); box-shadow: var(--shadow-sm); padding: var(--space-xl); }
.file-picker { display: grid; gap: var(--space-sm); color: var(--color-text-primary); font-weight: var(--font-weight-semibold); }.file-picker input { max-width: 100%; color: var(--color-text-regular); font-weight: var(--font-weight-normal); }.file-name, .scope-note, .empty-state { color: var(--color-text-secondary); line-height: 1.6; }.upload-button { margin-top: var(--space-lg); border: 0; background: var(--color-primary); color: #fff; padding: 9px 18px; }.upload-button:disabled { cursor: wait; opacity: .62; }.upload-error { margin: var(--space-md) 0 0; color: var(--color-danger); }.result-heading { display: flex; justify-content: space-between; gap: var(--space-md); align-items: flex-start; }.eyebrow { color: var(--color-primary-dark); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); margin: 0 0 var(--space-xs); }.result-heading h2 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-xl); }.scope-note { margin: var(--space-lg) 0; }.candidate-list { display: grid; gap: var(--space-md); list-style: none; margin: 0; padding: 0; }.candidate-list li { padding: var(--space-md); border-radius: var(--radius-md); background: var(--color-bg-secondary); overflow-wrap: anywhere; }.candidate-index, .candidate-page { display: inline-block; font-size: var(--font-size-xs); font-weight: var(--font-weight-semibold); }.candidate-index { color: var(--color-primary-dark); }.candidate-page { margin-left: var(--space-sm); color: var(--color-text-secondary); }.candidate-list p { margin: var(--space-sm) 0 0; color: var(--color-text-regular); line-height: 1.65; white-space: pre-wrap; }
@media (max-width: 640px) { .upload-card, .result-card { padding: var(--space-md); }.result-heading { align-items: stretch; flex-direction: column; }.secondary-button, .upload-button { width: 100%; } }
</style>
