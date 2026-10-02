<template><PhotoSessionCoach :key="sessionId" :session-id="sessionId" /></template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PhotoSessionCoach from './PhotoSessionCoach.vue'
const route = useRoute()
const sessionId = computed(() => String(route.params.sessionId))
</script>
