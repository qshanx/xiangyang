<template>
  <div class="register-form">
    <h3 class="form-section-title">📋 一、账号信息</h3>
    <div class="form-item">
      <input v-model="form.phone" type="text" placeholder="手机号" class="form-input" maxlength="11" />
    </div>
    <div class="form-item form-item-code">
      <input v-model="form.code" type="text" placeholder="验证码" class="form-input" maxlength="6" />
      <button class="btn-code" :disabled="countdown > 0" @click="sendCode">{{ countdown > 0 ? `${countdown}s` : '获取验证码' }}</button>
    </div>
    <div class="form-item">
      <input v-model="form.password" type="password" placeholder="至少 8 位，包含字母和数字" class="form-input" />
    </div>
    <div class="form-item">
      <input v-model="form.passwordConfirm" type="password" placeholder="再次输入密码" class="form-input" />
    </div>

    <h3 class="form-section-title">📋 二、个人信息</h3>
    <div class="form-item">
      <input v-model="form.name" type="text" placeholder="请输入真实姓名" class="form-input" />
    </div>
    <div class="form-item">
      <p class="form-label">任教科目</p>
      <div class="inline-options">
        <span v-for="sub in subjects" :key="sub.id" class="option-tag" :class="{ 'option-active': form.subjectId === sub.id }" @click="form.subjectId = sub.id">{{ sub.name }}</span>
      </div>
    </div>
    <div class="form-item">
      <p class="form-label">任教年级（可多选）</p>
      <div class="grade-grid">
        <span v-for="g in grades" :key="g.id" class="grade-option" :class="{ 'grade-selected': form.gradeIds.includes(g.id) }" @click="toggleGrade(g.id)">{{ g.name }}</span>
      </div>
    </div>
    <div class="form-item">
      <input v-model="form.school" type="text" placeholder="请输入学校或机构全称" class="form-input" />
    </div>
    <div class="form-item">
      <p class="form-label">教龄</p>
      <div class="inline-options">
        <span v-for="exp in experienceOptions" :key="exp.value" class="option-tag" :class="{ 'option-active': form.experience === exp.value }" @click="form.experience = exp.value">{{ exp.label }}</span>
      </div>
    </div>

    <div class="teacher-notice">📌 提示：教师账号需要审核，请填写真实信息。审核通过后我们将短信通知您。</div>

    <div v-if="errorMsg" class="form-error"><span>⚠️</span> {{ errorMsg }}</div>

    <label class="agreement"><input type="checkbox" v-model="form.agreement" /> 我已阅读并同意《用户协议》和《隐私政策》</label>
    <button class="btn-register" :disabled="!form.agreement || loading" @click="submit">
      <span v-if="loading" class="btn-loading">☀️</span>
      <span v-else>☀️ 提交审核 · 等待审核通过</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { GRADES, SUBJECTS, EXPERIENCE_OPTIONS } from '@/config/constants'

const emit = defineEmits<{ submit: [data: any] }>()

const grades = GRADES
const subjects = SUBJECTS
const experienceOptions = EXPERIENCE_OPTIONS
const loading = ref(false)
const errorMsg = ref('')
const countdown = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

const form = reactive({
  phone: '', code: '', password: '', passwordConfirm: '', name: '',
  subjectId: 0, gradeIds: [] as number[], school: '', experience: '', agreement: false,
})

function sendCode() {
  if (form.phone.length !== 11) { errorMsg.value = '手机号好像不太对，再检查一下'; return }
  countdown.value = 60
  timer = setInterval(() => { countdown.value--; if (countdown.value <= 0 && timer) { clearInterval(timer); timer = null } }, 1000)
}

function toggleGrade(id: number) {
  const idx = form.gradeIds.indexOf(id)
  idx >= 0 ? form.gradeIds.splice(idx, 1) : form.gradeIds.push(id)
}

function validate(): boolean {
  if (form.phone.length !== 11) { errorMsg.value = '手机号好像不太对，再检查一下'; return false }
  if (form.password.length < 8) { errorMsg.value = '密码需要至少 8 位，再检查一下'; return false }
  if (form.password !== form.passwordConfirm) { errorMsg.value = '两次输入的密码不一致，再确认一下'; return false }
  if (!form.name) { errorMsg.value = '请输入姓名'; return false }
  return true
}

function submit() {
  if (!validate()) return
  loading.value = true
  emit('submit', { ...form, role: 'teacher' })
}

function setLoading(val: boolean) { loading.value = val }
function setError(msg: string) { errorMsg.value = msg }
defineExpose({ setLoading, setError })
</script>

<style scoped>
.register-form { width: 100%; }
.form-section-title { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); margin-bottom: var(--space-md); margin-top: var(--space-lg); padding-bottom: var(--space-xs); border-bottom: 1px solid var(--color-border-light); }
.form-item { margin-bottom: var(--space-md); }
.form-label { font-size: var(--font-size-sm); color: var(--color-text-regular); margin-bottom: var(--space-sm); }
.form-input { width: 100%; height: 46px; padding: 0 14px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); color: var(--color-text-primary); background: var(--color-bg-card); outline: none; transition: border-color var(--transition-fast), box-shadow var(--transition-fast); }
.form-input:focus { border-color: var(--color-primary); box-shadow: 0 0 0 2px var(--color-primary-bg); }
.form-input::placeholder { color: var(--color-text-placeholder); }
.form-item-code { display: flex; gap: var(--space-sm); }
.form-item-code .form-input { flex: 1; }
.btn-code { flex-shrink: 0; height: 46px; padding: 0 16px; background: var(--color-primary-bg); color: var(--color-primary); border: 1px solid var(--color-primary); border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; transition: all var(--transition-fast); white-space: nowrap; }
.btn-code:hover:not(:disabled) { background: var(--color-primary); color: var(--color-text-inverse); }
.btn-code:disabled { opacity: 0.5; cursor: not-allowed; }
.inline-options { display: flex; gap: var(--space-sm); flex-wrap: wrap; }
.option-tag { padding: 8px 20px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); color: var(--color-text-regular); cursor: pointer; transition: all var(--transition-fast); }
.option-tag:hover { border-color: var(--color-primary); color: var(--color-primary); }
.option-active { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-text-inverse); }
.grade-grid { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
.grade-option { padding: 8px 18px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); color: var(--color-text-regular); cursor: pointer; transition: all var(--transition-fast); }
.grade-option:hover { border-color: var(--color-primary); color: var(--color-primary); }
.grade-selected { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-text-inverse); }
.teacher-notice { background: var(--color-primary-bg); padding: 12px 14px; border-radius: var(--radius-md); font-size: var(--font-size-sm); color: var(--color-text-regular); margin-bottom: var(--space-md); }
.form-error { background: var(--color-primary-bg); color: var(--color-warning); padding: 10px 14px; border-radius: var(--radius-md); font-size: var(--font-size-sm); margin-bottom: var(--space-md); display: flex; align-items: center; gap: var(--space-sm); }
.agreement { display: flex; align-items: center; gap: 6px; font-size: var(--font-size-sm); color: var(--color-text-secondary); cursor: pointer; margin-bottom: var(--space-md); }
.agreement input { accent-color: var(--color-primary); }
.btn-register { width: 100%; height: 46px; background: var(--color-primary); color: var(--color-text-inverse); border-radius: var(--radius-button); font-size: var(--font-size-md); cursor: pointer; transition: all var(--transition-fast); display: flex; align-items: center; justify-content: center; }
.btn-register:hover:not(:disabled) { background: var(--color-primary-dark); transform: translateY(-2px); box-shadow: var(--shadow-primary); }
.btn-register:active:not(:disabled) { transform: scale(0.97); }
.btn-register:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-loading { display: inline-block; animation: spin 1s linear infinite; }
@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
</style>
