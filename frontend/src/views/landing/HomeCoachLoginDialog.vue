<template>
  <ElDialog :model-value="modelValue" title="登录向阳学力" width="min(440px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!submitting" :show-close="!submitting" destroy-on-close @closed="$emit('closed')" @update:model-value="$emit('update:modelValue', $event)">
    <p v-if="!entryOnly" class="hint">登录后进入你的学习工作台。</p>
    <RoleSelector v-model="selectedRole" :disabled="submitting" />
    <p v-if="selectedRole === 'parent'" class="parent-hint" aria-live="polite">家长请使用学生账号，以家长身份登录后查看学习报告。</p>
    <PasswordLoginForm ref="form" :role="selectedRole" @login="signIn" />
    <router-link class="register-link" :to="entryOnly ? '/register' : '/register?homeCoach=continue'">还没有账号？注册账号</router-link>
    <router-link class="admin-link" to="/admin/login">管理员登录 →</router-link>
  </ElDialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElDialog } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import type { UserRole } from '@/types'
import RoleSelector from '../auth/components/RoleSelector.vue'
import PasswordLoginForm from '../auth/components/PasswordLoginForm.vue'
const props = defineProps<{ modelValue: boolean; role: 'student' | 'teacher'; entryOnly?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; authenticated: []; closed: [] }>()
const auth = useAuthStore(), selectedRole = ref<UserRole>(props.role), submitting = ref(false)
const form = ref<InstanceType<typeof PasswordLoginForm>>()
watch(() => props.modelValue, open => { if (open) selectedRole.value = props.role })
async function signIn(params: { account: string; password: string; role: UserRole; remember: boolean }) {
  if (submitting.value) return
  submitting.value = true
  try {
    await auth.login(params)
    emit('authenticated')
    emit('update:modelValue', false)
  } catch (error: any) {
    form.value?.setError(error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED'
      ? '网络连接未完成，请稍后重试。对话仍在。'
      : error.response?.status >= 500 ? '服务暂时不可用，请稍后重试。' : '请检查手机号、密码和登录身份后重试。')
  } finally { submitting.value = false; form.value?.setLoading(false) }
}
</script>
<style scoped>
.parent-hint{margin:12px 0 0;color:#64736a;font-size:13px;line-height:1.6}.hint{margin:0 0 16px;color:#64736a;line-height:1.6}.login-form{margin-top:20px}.register-link{display:block;text-align:center;margin-top:18px;color:#397b3e;font-size:13px}
.admin-link{display:block;text-align:center;margin-top:12px;color:#617da0;font-size:12px}.admin-link:hover{color:#397b3e}
</style>
