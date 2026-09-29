<template><div class="preview-shell"><TeacherTestManagement v-if="role==='teacher'"/><StudentTestCenter v-else /></div></template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import TeacherTestManagement from '@/views/teacher/TestManagement.vue'
import StudentTestCenter from '@/views/student/TestCenter.vue'
const route = useRoute()
const role = computed(() => route.query.role === 'teacher' ? 'teacher' : 'student')
</script>
<style scoped>.preview-shell{min-height:100vh;background:#f5f7f3;color:#273b31}
</style>
