<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import AppMainLayout from '@/layout/AppMainLayout.vue'
import AiTeacher from '@/views/student/AiTeacher.vue'
import VocabularyCards from './VocabularyCoachHomeDemo.vue'
import request from '@/api/request'

// This public DEV-only preview mounts the actual coach. No preview operation
// may reach a business API, including existing upload/project controls.
const originalAdapter = request.defaults.adapter
const previewAdapter = async () => { throw new Error('前端预览未连接业务服务') }
request.defaults.adapter = previewAdapter
onBeforeUnmount(() => { if (request.defaults.adapter === previewAdapter) request.defaults.adapter = originalAdapter })
</script>

<template>
  <AppMainLayout data-student-meadow user-name="同学" brand-subtitle="学生端 · 家庭自主" avatar-variant="sun" focus-mode hide-navigation class="book-blue-coach">
    <AiTeacher vocabulary-demo-preview><template #vocabularyDemo><VocabularyCards embedded /></template></AiTeacher>
  </AppMainLayout>
</template>
