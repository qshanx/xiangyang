<template>
  <form class="login-form" :aria-busy="loading" @submit.prevent="handleLogin" novalidate>
    <div class="form-item">
      <label for="login-account">手机号</label>
      <input id="login-account" ref="accountRef" v-model.trim="form.account" type="text" inputmode="tel"
        name="username" autocomplete="username" placeholder="手机号" class="form-input" :disabled="loading"
        :aria-invalid="!!errorMsg" :aria-describedby="errorMsg ? 'login-error' : undefined" @input="clearError" />
    </div>
    <div class="form-item">
      <label for="login-password">密码</label>
      <div class="password-field">
        <input id="login-password" ref="passwordRef" v-model="form.password" :type="showPassword ? 'text' : 'password'"
          name="password" autocomplete="current-password" placeholder="密码" class="form-input" :disabled="loading"
          :aria-invalid="!!errorMsg" :aria-describedby="errorMsg ? 'login-error' : undefined" @input="clearError" />
        <button type="button" class="password-toggle" :aria-label="showPassword ? '隐藏密码' : '显示密码'"
          :aria-pressed="showPassword" :disabled="loading" @click="showPassword = !showPassword">{{ showPassword ? '隐藏' : '显示' }}</button>
      </div>
    </div>
    <p v-if="errorMsg" id="login-error" class="form-error" role="alert">{{ errorMsg }}</p>
    <div class="form-options">
      <label class="remember-me"><input v-model="form.remember" type="checkbox" :disabled="loading" />记住登录状态</label>
      <details class="password-help"><summary>忘记密码？</summary><p>请联系你的老师或系统管理员协助重置密码。</p></details>
    </div>
    <button class="btn-login" type="submit" :disabled="loading">
      <span v-if="loading" class="btn-spinner" aria-hidden="true"></span>
      <span v-else class="btn-sun" aria-hidden="true">☀</span>
      <span>{{ loading ? '正在登录，请稍候…' : '登录 · 开启向阳之旅' }}</span>
    </button>
  </form>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import type { UserRole } from '@/types'
const props = defineProps<{ role: UserRole }>()
const emit = defineEmits<{
  clearError: []
  login: [params: { account: string; password: string; role: UserRole; remember: boolean }]
}>()
const loading = ref(false)
const errorMsg = ref('')
const showPassword = ref(false)
const accountRef = ref<HTMLInputElement | null>(null)
const passwordRef = ref<HTMLInputElement | null>(null)
const form = reactive({ account: '', password: '', remember: false })
function clearError() { errorMsg.value = ''; emit('clearError') }
watch(() => props.role, () => { clearError(); showPassword.value = false })
function handleLogin() {
  if (loading.value) return
  if (!form.account) { errorMsg.value = '请输入手机号'; accountRef.value?.focus(); return }
  if (!form.password) { errorMsg.value = '请输入密码'; passwordRef.value?.focus(); return }
  loading.value = true
  errorMsg.value = ''
  emit('login', { account: form.account, password: form.password, role: props.role, remember: form.remember })
}
function setLoading(val: boolean) { loading.value = val }
function setError(msg: string) { errorMsg.value = msg }
defineExpose({ setLoading, setError })
</script>

<style scoped>
.login-form { width: 100%; }.form-item { margin-bottom: 17px; }.form-item > label { display: block; font-size: 14px; font-weight: 600; color: #284574; margin-bottom: 7px; }
.form-input { width: 100%; height: 52px; padding: 0 17px; border: 1px solid #dce4ee; border-radius: 12px; color: #173767; background: #fff; font-size: 15px; outline: none; transition: border-color .2s, box-shadow .2s; }
.form-input:focus { border-color: #4a9afb; box-shadow: 0 0 0 3px #1e89f217; }.form-input::placeholder { color: #8793a8; }.form-input:disabled { background: #f7faff; }.form-input[aria-invalid="true"] { border-color: #d78361; }
.password-field { position: relative; }.password-field input { padding-right: 66px; }.password-toggle { position: absolute; right: 5px; top: 5px; height: 42px; padding: 0 13px; color: #3c72a6; font-size: 12px; border-radius: 8px; }.password-toggle:hover { background: #edf6ff; }
.form-error { color: #a84020; background: #fff3ee; border: 1px solid #f4dace; border-radius: 10px; padding: 10px 13px; margin-bottom: 16px; font-size: 13px; }
.form-options { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; font-size: 13px; color: #687991; margin: 2px 0 23px; }.remember-me { display: flex; align-items: center; gap: 7px; white-space: nowrap; cursor: pointer; }.remember-me input { accent-color: #ff8a0a; width: 15px; height: 15px; }
.password-help { max-width: 55%; text-align: right; }.password-help summary { cursor: pointer; list-style: none; color: #54769c; }.password-help summary::-webkit-details-marker { display: none; }.password-help p { text-align: left; background: #eef7ff; border-radius: 9px; padding: 10px 12px; margin-top: 8px; line-height: 1.7; color: #435f80; }
.btn-login { width: 100%; min-height: 55px; display: flex; align-items: center; justify-content: center; gap: 11px; color: #fff; background: linear-gradient(105deg,#ffaf18,#ff7308); border-radius: 99px; font-size: 18px; font-weight: 600; box-shadow: 0 6px 16px #ff970024; transition: transform .2s, box-shadow .2s; }.btn-login:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 10px 20px #ff970040; }.btn-login:active:not(:disabled) { transform: translateY(0); }.btn-login:disabled { cursor: wait; opacity: .8; }.btn-sun { font-size: 28px; line-height: 1; }
.btn-spinner { width: 20px; height: 20px; border: 2px solid #ffffff70; border-top-color: white; border-radius: 50%; animation: spin .8s linear infinite; }
button:focus-visible,summary:focus-visible,input[type="checkbox"]:focus-visible { outline: 3px solid #1878ed; outline-offset: 3px; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 640px) { .btn-login { font-size: 16px; }.form-options { font-size: 12px; } }
@media (prefers-reduced-motion: reduce) { .btn-spinner { animation: none; }.btn-login,.form-input { transition: none; } }
</style>
