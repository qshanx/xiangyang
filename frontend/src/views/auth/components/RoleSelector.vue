<template>
  <div>
    <div class="role-selector">
      <div
        v-for="role in roles"
        :key="role.key"
        class="role-card"
        :class="{ 'role-active': modelValue === role.key }"
        @click="emit('update:modelValue', role.key)"
      >
        <span class="role-icon" v-html="role.icon"></span>
        <span class="role-label">{{ role.label }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { UserRole } from '@/types'

defineProps<{ modelValue: UserRole }>()
const emit = defineEmits<{ 'update:modelValue': [value: UserRole] }>()

const roles: { key: UserRole; label: string; icon: string }[] = [
  {
    key: 'student',
    label: '学生',
    icon: '<svg viewBox="0 0 40 40" width="24" height="24" fill="none"><circle cx="20" cy="14" r="6" fill="currentColor"/><path d="M10 32c0-5.523 4.477-10 10-10s10 4.477 10 10" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16 14l4-3 4 3" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>',
  },
  {
    key: 'parent',
    label: '家长',
    icon: '<svg viewBox="0 0 40 40" width="24" height="24" fill="none"><circle cx="14" cy="12" r="4" fill="currentColor"/><circle cx="26" cy="12" r="4" fill="currentColor"/><circle cx="20" cy="28" r="4" fill="currentColor"/><path d="M14 16v8m12-8v8" stroke="currentColor" stroke-width="1.5"/><path d="M10 26c0-5.523 4.477-10 10-10s10 4.477 10 10" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>',
  },
  {
    key: 'teacher',
    label: '教师',
    icon: '<svg viewBox="0 0 40 40" width="24" height="24" fill="none"><rect x="14" y="8" width="12" height="14" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M12 22h16v2H12z" fill="currentColor"/><path d="M20 24v6M16 30h8" stroke="currentColor" stroke-width="1.5"/></svg>',
  },
]
</script>

<style scoped>
.role-selector {
  display: flex;
  gap: var(--space-sm);
  margin-bottom: var(--space-sm);
  width: 100%;
}

.role-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 8px;
  background: var(--color-bg-card);
  border: 1.5px solid var(--color-border-light);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.role-card:hover {
  border-color: var(--color-primary);
  transform: translateY(-1px);
}

.role-active {
  background: var(--color-primary) !important;
  border-color: var(--color-primary) !important;
  color: var(--color-text-inverse);
}

.role-icon {
  font-size: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
}

.role-label {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}
</style>
