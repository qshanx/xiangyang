<template>
  <div class="role-selector" role="group" aria-label="选择登录身份">
    <button v-for="role in roles" :key="role.key" type="button" class="role-card"
      :class="{ 'role-active': modelValue === role.key }" :aria-pressed="modelValue === role.key"
      :disabled="disabled" @click="emit('update:modelValue', role.key)">
      <AuthRoleArt :role="role.key" />
      <span class="role-label">{{ role.label }}</span>
      <span v-if="modelValue === role.key" class="role-check" aria-hidden="true">✓</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { UserRole } from '@/types'
import AuthRoleArt from './AuthRoleArt.vue'
defineProps<{ modelValue: UserRole; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: UserRole] }>()
const roles: { key: UserRole; label: string }[] = [
  { key: 'student', label: '我是学生' },
  { key: 'parent', label: '我是家长' },
  { key: 'teacher', label: '我是教师' },
]
</script>

<style scoped>
.role-selector { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 16px; width: 100%; }
.role-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; position: relative; padding: 15px 8px 17px; background: #fff; border: 1px solid #e7ebf1; border-radius: 20px; color: #0b3375; box-shadow: 0 6px 16px #17345c07; transition: border-color .2s, box-shadow .2s, transform .2s; }
.role-card:hover:not(:disabled) { transform: translateY(-2px); border-color: #ffb569; box-shadow: 0 8px 20px #ef912015; }.role-card:focus-visible { outline: 3px solid #147df2; outline-offset: 3px; }
.role-active { border-color: #ff9000; background: #fff9f1; color: #e66b00; }.role-check { position: absolute; right: 9px; top: 6px; font-size: 13px; color: #ed7a00; }.role-label { font-size: 17px; font-weight: 600; }.role-card:disabled { cursor: wait; }
@media (max-width: 640px) { .role-selector { gap: 10px; }.role-card { --role-art-size: 65px; padding: 12px 4px 13px; border-radius: 16px; }.role-label { font-size: 14px; } }
@media (prefers-reduced-motion: reduce) { .role-card { transition: none; } }
</style>
