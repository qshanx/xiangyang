<template>
  <LessonReading v-if="route.query.view === 'content'" />
  <CourseCoach v-else />
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import CourseCoach from './CourseCoach.vue'
import LessonReading from './LessonReading.vue'
const route = useRoute()
</script>
