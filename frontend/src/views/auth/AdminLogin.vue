<template>
  <div class="admin-login-page">
    <div class="admin-login-card">
      <div class="admin-brand">
        <svg viewBox="0 0 48 48" width="48" height="48" style="color:var(--color-primary)">
          <circle cx="24" cy="24" r="20" fill="currentColor" opacity="0.15"/>
          <circle cx="24" cy="16" r="7" fill="currentColor"/>
          <path d="M10 40c0-7.732 6.268-14 14-14s14 6.268 14 14" stroke="currentColor" stroke-width="2" fill="none"/>
          <rect x="20" y="28" width="8" height="3" rx="1" fill="currentColor"/>
        </svg>
        <h1 class="admin-title">管理员登录</h1>
        <p class="admin-subtitle">向阳学力后台管理系统</p>
      </div>

      <div v-if="loginMethod === 'password'" class="login-form">
        <div class="form-item">
          <input v-model="form.account" type="text" placeholder="管理员账号" class="form-input" @focus="clearError" />
        </div>
        <div class="form-item">
          <input v-model="form.password" type="password" placeholder="密码" class="form-input" @focus="clearError" />
        </div>
        <div v-if="errorMsg" class="form-error">⚠️ {{ errorMsg }}</div>
        <button class="btn-login" :disabled="loading" @click="handleLogin">
          <span v-if="loading" class="btn-loading">
            <svg viewBox="0 0 24 24" width="20" height="20" style="animation:spin 1s linear infinite"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none" stroke-dasharray="50" stroke-dashoffset="20"/></svg>
          </span>
          <span v-else>🔐 管理员登录</span>
        </button>
      </div>

      <div class="login-footer">
        <router-link to="/login" class="back-link">← 返回用户登录</router-link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { loginErrorMessage } from '@/utils/loginError'

const router = useRouter()
const authStore = useAuthStore()

const loginMethod = ref<'password'>('password')
const loading = ref(false)
const errorMsg = ref('')
const form = reactive({ account: '', password: '' })

function clearError() { errorMsg.value = '' }

async function handleLogin() {
  if (!form.account || !form.password) { errorMsg.value = '请输入账号和密码'; return }
  loading.value = true; errorMsg.value = ''
  try {
    await authStore.login({ account: form.account, password: form.password, role: 'admin' })
    router.push('/teacher/management')
  } catch (error) {
    errorMsg.value = loginErrorMessage(error)
  } finally { loading.value = false }
}
</script>

<style scoped>
.admin-login-page { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, var(--color-bg) 0%, var(--color-primary-bg) 50%, var(--color-bg) 100%); padding: var(--space-lg); }
.admin-login-card { width: 400px; background: #fff; border-radius: var(--radius-xl); padding: var(--space-2xl) var(--space-xl); box-shadow: var(--shadow-lg); }
.admin-brand { text-align: center; margin-bottom: var(--space-xl); }
.admin-title { font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); color: var(--color-text-primary); margin-top: var(--space-md); }
.admin-subtitle { font-size: var(--font-size-sm); color: var(--color-text-secondary); margin-top: var(--space-xs); }
.login-form { width: 100%; }
.form-item { margin-bottom: var(--space-md); }
.form-input { width: 100%; height: 46px; padding: 0 14px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); outline: none; transition: border-color var(--transition-fast); }
.form-input:focus { border-color: var(--color-primary); box-shadow: 0 0 0 2px var(--color-primary-bg); }
.form-error { background: var(--color-primary-bg); color: var(--color-warning); padding: 10px 14px; border-radius: var(--radius-md); font-size: var(--font-size-sm); margin-bottom: var(--space-md); }
.btn-login { width: 100%; height: 46px; background: var(--color-primary); color: #fff; border-radius: var(--radius-button); font-size: var(--font-size-md); cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all var(--transition-fast); border: none; }
.btn-login:hover { background: var(--color-primary-dark); transform: translateY(-2px); box-shadow: var(--shadow-primary); }
.btn-login:disabled { opacity: 0.6; cursor: not-allowed; }
.btn-loading { display: flex; }
.login-footer { text-align: center; margin-top: var(--space-lg); }
.back-link { font-size: var(--font-size-sm); color: var(--color-text-secondary); transition: color var(--transition-fast); }
.back-link:hover { color: var(--color-primary); }
@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
</style>
