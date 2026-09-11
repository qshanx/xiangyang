<template>
  <span class="role-art" :class="`role-art-${role}`" aria-hidden="true"></span>
</template>

<script setup lang="ts">
import type { UserRole } from '@/types'
defineProps<{ role: UserRole }>()
</script>

<style scoped>
.role-art { display: block; width: var(--role-art-size, 86px); height: var(--role-art-size, 86px); background: url('@/assets/brand/auth-roles-v2.png') no-repeat; background-size: 300% 100%; }
.role-art-student { background-position: left center; }
.role-art-parent { background-position: center; }
.role-art-teacher { background-position: right center; }
</style>
