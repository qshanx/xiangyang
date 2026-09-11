<template>
  <form class="login-form" @submit.prevent="handleLogin">
    <div class="form-item">
      <input
        v-model="form.account"
        type="text"
        placeholder="账号或手机号"
        class="form-input"
        @focus="emit('clearError')"
      />
    </div>
    <div class="form-item">
      <input
        v-model="form.password"
        type="password"
        placeholder="密码"
        class="form-input"
        @focus="emit('clearError')"
      />
    </div>

    <div v-if="errorMsg" class="form-error" role="alert">
      <span>⚠️</span> {{ errorMsg }}
    </div>

    <button class="btn-login" type="submit" :disabled="loading">
      <span v-if="loading" class="btn-loading">☀️</span>
      <span v-else class="btn-content"><svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 4v6l4 2" stroke="currentColor" stroke-width="1.5" fill="none"/></svg> 登录</span>
    </button>

    <div class="form-options">
      <label class="remember-me">
        <input type="checkbox" v-model="form.remember" />
        记住登录状态
      </label>
      <a href="#" class="forgot-password">忘记密码？</a>
    </div>
  </form>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { UserRole } from '@/types'

const props = defineProps<{
  role: UserRole
}>()

const emit = defineEmits<{
  clearError: []
  login: [params: { account: string; password: string; role: UserRole; remember: boolean }]
}>()

const loading = ref(false)
const errorMsg = ref('')

const form = reactive({
  account: '',
  password: '',
  remember: false,
})

async function handleLogin() {
  if (!form.account || !form.password) {
    errorMsg.value = '请输入账号和密码'
    return
  }
  loading.value = true
  errorMsg.value = ''
  emit('login', {
    account: form.account,
    password: form.password,
    role: props.role,
    remember: form.remember,
  })
}

function setLoading(val: boolean) { loading.value = val }
function setError(msg: string) { errorMsg.value = msg }

defineExpose({ setLoading, setError })
</script>

<style scoped>
.login-form { width: 100%; }

.form-item { margin-bottom: var(--space-md); }

.form-input {
  width: 100%;
  height: 46px;
  padding: 0 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  background: var(--color-bg-card);
  outline: none;
  box-sizing: border-box;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.form-input:focus {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px var(--color-primary-bg);
}

.form-input::placeholder { color: var(--color-text-placeholder); }

.form-error {
  background: var(--color-primary-bg);
  color: var(--color-warning);
  padding: 10px 14px;
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  margin-bottom: var(--space-md);
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  box-sizing: border-box;
}

.btn-login {
  width: 100%;
  height: 46px;
  background: var(--color-primary);
  color: var(--color-text-inverse);
  border: none;
  border-radius: var(--radius-button);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition: all var(--transition-fast);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
}

.btn-login:hover:not(:disabled) {
  background: var(--color-primary-dark);
  transform: translateY(-2px);
  box-shadow: var(--shadow-primary);
}

.btn-login:active:not(:disabled) { transform: scale(0.97); }
.btn-login:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-content {
  display: flex;
  align-items: center;
  gap: 6px;
}

.btn-content svg {
  flex-shrink: 0;
}

.btn-loading {
  display: inline-block;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.form-options {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: var(--space-md);
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.remember-me {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.remember-me input { accent-color: var(--color-primary); }

.forgot-password {
  color: var(--color-text-secondary);
  transition: color var(--transition-fast);
}

.forgot-password:hover { color: var(--color-primary); }
</style>
