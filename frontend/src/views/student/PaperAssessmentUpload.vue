<template>
  <div class="paper-upload-page">
    <button class="back-button mobile-back-icon" aria-label="返回课时" type="button" @click="router.push(`/student/lesson/${lessonId}`)">返回课时</button>
    <PageHeader title="上传试卷识别" description="支持 PDF、JPEG、PNG、WebP，最多 10MB。上传后请核对候选并选 3 题，不会自动批改整份试卷。" />

    <section class="upload-card">
      <label class="file-picker" for="paper-file">
        <span>选择试卷文件</span>
        <input id="paper-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" :disabled="state.status === 'uploading'" @change="onFileChange" />
      </label>
      <p v-if="selectedFile" class="file-name">已选择：{{ selectedFile.name }}</p>
      <button class="upload-button" type="button" :disabled="!selectedFile || state.status === 'uploading'" @click="submit">
        {{ state.status === 'uploading' ? '上传并识别中' : '上传并识别' }}
      </button>
      <p v-if="state.status === 'failed'" class="upload-error" role="status">{{ state.message }}</p>
    </section>

  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { uploadStudentPaperAssessment } from '@/api/student'
import { createStudentPaperAssessmentUploadResource } from '@/modules/student-paper-assessment-upload'

const route = useRoute()
const router = useRouter()
const lessonId = Number(route.params.id)
const selectedFile = ref<File | null>(null)
const invalidLesson = !Number.isSafeInteger(lessonId) || lessonId < 1
const upload = createStudentPaperAssessmentUploadResource(lessonId, uploadStudentPaperAssessment)
const state = computed(() => invalidLesson ? { status: 'failed' as const, message: '课时参数无效，请返回课程后重试。' } : upload.state.value)

function onFileChange(event: Event) {
  selectedFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

function submit() {
  if (selectedFile.value && !invalidLesson) upload.upload(selectedFile.value)
}

watch(() => state.value, value => {
  if (value.status === 'prepared') router.replace(`/student/paper-assessments/${attemptId(value.preparation.attemptRef)}`)
})

function attemptId(attemptRef: string) {
  return Number(attemptRef.slice('paper-assessment:'.length))
}

onUnmounted(() => upload.dispose())
</script>

<style scoped>
.paper-upload-page { max-width: 860px; }
.back-button, .upload-button { min-height: 38px; border-radius: var(--radius-button); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); cursor: pointer; }
.back-button { border: 1px solid var(--color-border); background: var(--color-bg-card); color: var(--color-text-regular); padding: 8px 14px; margin-bottom: var(--space-lg); }.upload-card { border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); box-shadow: var(--shadow-sm); padding: var(--space-xl); }
.file-picker { display: grid; gap: var(--space-sm); color: var(--color-text-primary); font-weight: var(--font-weight-semibold); }.file-picker input { max-width: 100%; color: var(--color-text-regular); font-weight: var(--font-weight-normal); }.file-name { color: var(--color-text-secondary); line-height: 1.6; }.upload-button { margin-top: var(--space-lg); border: 0; background: var(--color-primary); color: #fff; padding: 9px 18px; }.upload-button:disabled { cursor: wait; opacity: .62; }.upload-error { margin: var(--space-md) 0 0; color: var(--color-danger); } @media (max-width: 640px) { .upload-card { padding: var(--space-md); }.upload-button { width: 100%; } }
</style>
