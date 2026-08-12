<template>
  <div class="login-form">
    <div class="form-item">
      <input
        v-model="phone"
        type="text"
        placeholder="手机号"
        class="form-input"
        maxlength="11"
        @focus="emit('clearError')"
      />
    </div>
    <div class="form-item form-item-code">
      <input
        v-model="code"
        type="text"
        placeholder="验证码"
        class="form-input"
        maxlength="6"
        @focus="emit('clearError')"
      />
      <button class="btn-code" :disabled="countdown > 0" @click="sendCode">
        {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
      </button>
    </div>

    <div v-if="errorMsg" class="form-error">
      <span>⚠️</span> {{ errorMsg }}
    </div>

    <button class="btn-login" :disabled="loading" @click="handleLogin">
      <span v-if="loading" class="btn-loading">☀️</span>
      <span v-else>☀️ 登录 · 开始今天的向阳成长</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { UserRole } from '@/types'

const props = defineProps<{
  role: UserRole
}>()

const emit = defineEmits<{
  clearError: []
  login: [params: { phone: string; code: string; role: UserRole }]
}>()

const phone = ref('')
const code = ref('')
const loading = ref(false)
const errorMsg = ref('')
const countdown = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

function sendCode() {
  if (!phone.value || phone.value.length !== 11) {
    errorMsg.value = '手机号好像不太对，再检查一下'
    return
  }
  countdown.value = 60
  timer = setInterval(() => {
    countdown.value--
    if (countdown.value <= 0 && timer) {
      clearInterval(timer)
      timer = null
    }
  }, 1000)
}

async function handleLogin() {
  if (!phone.value || !code.value) {
    errorMsg.value = '手机号和验证码需要再确认一下'
    return
  }
  loading.value = true
  errorMsg.value = ''
  emit('login', { phone: phone.value, code: code.value, role: props.role })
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
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.form-input:focus {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px var(--color-primary-bg);
}

.form-input::placeholder { color: var(--color-text-placeholder); }

.form-item-code { display: flex; gap: var(--space-sm); }
.form-item-code .form-input { flex: 1; }

.btn-code {
  flex-shrink: 0;
  height: 46px;
  padding: 0 16px;
  background: var(--color-primary-bg);
  color: var(--color-primary);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
  white-space: nowrap;
}

.btn-code:hover:not(:disabled) {
  background: var(--color-primary);
  color: var(--color-text-inverse);
}

.btn-code:disabled { opacity: 0.5; cursor: not-allowed; }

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
}

.btn-login {
  width: 100%;
  height: 46px;
  background: var(--color-primary);
  color: var(--color-text-inverse);
  border-radius: var(--radius-button);
  font-size: var(--font-size-md);
  cursor: pointer;
  transition: all var(--transition-fast);
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-login:hover:not(:disabled) {
  background: var(--color-primary-dark);
  transform: translateY(-2px);
  box-shadow: var(--shadow-primary);
}

.btn-login:active:not(:disabled) { transform: scale(0.97); }
.btn-login:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-loading {
  display: inline-block;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
