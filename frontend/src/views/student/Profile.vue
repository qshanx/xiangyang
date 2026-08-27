<template>
<PageHeader title="个人中心" description="管理个人资料与账号信息" />
  <div class="profile-page">
    <div class="profile-layout">
      <div class="profile-card">
        <div class="avatar-section">
          <div class="avatar-circle">👤</div>
          <h2 class="student-name">{{ profile.name }}</h2>
          <span class="student-role">学生</span>
          <div class="student-stats">
            <div class="sstat"><span class="sstat-num">{{ streakDays }}</span><span class="sstat-label">学习天数</span></div>
            <div class="sstat"><span class="sstat-num">{{ completedLessons }}</span><span class="sstat-label">完成课时</span></div>
            <div class="sstat"><span class="sstat-num">{{ wrongCount }}</span><span class="sstat-label">待复习</span></div>
          </div>
        </div>
        <div class="account-info">
          <h4>账号信息</h4>
          <div class="info-row"><span class="info-label">用户名</span><span class="info-value">{{ profile.username }}</span></div>
          <div class="info-row"><span class="info-label">手机号</span><span class="info-value">{{ maskedPhone }}</span></div>
          <div class="info-row"><span class="info-label">注册时间</span><span class="info-value">{{ profile.createdAt?.slice(0, 10) }}</span></div>
        </div>
      </div>

      <div class="profile-editor">
        <div class="editor-section">
          <h3>📋 个人资料</h3>
          <div class="form-row">
            <div class="form-group"><label>姓名</label><input v-model="editForm.name" class="form-input" /></div>
            <div class="form-group">
              <label>年级</label>
              <div class="form-readonly">{{ currentGradeName || '未分配年级' }}</div>
              <span class="form-hint">年级由老师/管理员统一维护，如需调整请联系老师</span>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>学校</label><input v-model="editForm.school" class="form-input" placeholder="输入学校名称" /></div>
            <div class="form-group">
              <label>学习目标</label>
              <input v-model="editForm.learningGoal" class="form-input" :placeholder="editForm.learningGoal ? '输入学习目标' : '未设置'" />
            </div>
          </div>
        </div>

        <div class="editor-section">
          <h3>🔒 安全设置</h3>
          <div class="password-row">
            <button class="change-pwd-btn" @click="showPwdDialog = true">修改密码</button>
            <span class="pwd-hint">建议定期修改密码以保障账号安全</span>
          </div>
        </div>

        <div class="editor-actions">
          <button class="save-btn" @click="handleSave" :disabled="saving">💾 {{ saving ? '保存中...' : '保存修改' }}</button>
        </div>
      </div>
    </div>

    <!-- 修改密码弹窗 -->
    <div v-if="showPwdDialog" class="dialog-overlay" @click.self="showPwdDialog = false">
      <div class="dialog-card">
        <h3>🔒 修改密码</h3>
        <div v-if="pwdError" class="form-error">⚠️ {{ pwdError }}</div>
        <div v-if="pwdSuccess" class="form-success" style="background:#F0F7E4;color:#5E9A0E;padding:10px;border-radius:8px;margin-bottom:12px">✅ 密码修改成功！请重新登录</div>
        <div class="form-group"><label>当前密码</label><input type="password" v-model="pwdForm.oldPassword" class="form-input" placeholder="输入当前密码" /></div>
        <div class="form-group"><label>新密码</label><input type="password" v-model="pwdForm.newPassword" class="form-input" placeholder="至少8位，包含字母和数字" /></div>
        <div class="form-group"><label>确认新密码</label><input type="password" v-model="pwdForm.confirmPassword" class="form-input" placeholder="再次输入新密码" /></div>
        <div class="dialog-actions">
          <button class="save-btn" @click="handleChangePassword" :disabled="pwdLoading">{{ pwdLoading ? '处理中...' : '确认修改' }}</button>
          <button class="logout-btn" @click="showPwdDialog = false">取消</button>
        </div>
      </div>
    </div>

    <div v-if="toastVisible" class="toast" :class="toastType">{{ toastMessage }}</div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getStudentProfile, updateStudentProfile, changePassword, getGrades, getStudentDashboard, getStudyAnalysis, getWrongQuestions } from '@/api/student'
import { toWrongQuestionView } from '@/modules/wrong-question-correction'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const router = useRouter()

const grades = ref<{ id: number; name: string }[]>([])
const currentGradeId = ref<number | null>(null)
const currentGradeName = computed(() => {
  if (!currentGradeId.value) return null
  const g = grades.value.find(g => g.id === currentGradeId.value)
  return g?.name || null
})
async function loadGrades() {
  try { const res = await getGrades(); grades.value = res?.data || res || [] } catch { grades.value = [] }
}

const profile = reactive({ name: '', username: '', phone: '', createdAt: '' })
const editForm = reactive({ name: '', school: '', learningGoal: '' })
const saving = ref(false)
const showPwdDialog = ref(false)
const pwdForm = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
const pwdLoading = ref(false)
const pwdError = ref('')
const pwdSuccess = ref(false)
const toastVisible = ref(false)
const toastType = ref<'success' | 'error'>('success')
const toastMessage = ref('')

// 三项学习统计分别来自后端权威投影：学习天数=Dashboard summary、完成课时=学习分析 stats、待复习=错题本未订正数。
// 任一来源失败或响应形状不合法时保持 '—'，不用假数据兜底（失败关闭）。
const stats = reactive<{ streakDays: number | null; completedLessons: number | null; wrongCount: number | null }>({
  streakDays: null,
  completedLessons: null,
  wrongCount: null,
})
const streakDays = computed(() => stats.streakDays ?? '—')
const completedLessons = computed(() => stats.completedLessons ?? '—')
const wrongCount = computed(() => stats.wrongCount ?? '—')

async function loadStats() {
  stats.streakDays = null
  stats.completedLessons = null
  stats.wrongCount = null
  const [dashboard, analysis, wrongQuestions] = await Promise.allSettled([
    getStudentDashboard(),
    getStudyAnalysis(),
    getWrongQuestions(),
  ])
  if (dashboard.status === 'fulfilled') {
    const body = dashboard.value as unknown as { summary?: { streakDays?: unknown } }
    const v = body.summary?.streakDays
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) stats.streakDays = v
  }
  if (analysis.status === 'fulfilled') {
    const body = analysis.value as unknown as { stats?: { lessonCount?: unknown } }
    const v = body.stats?.lessonCount
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) stats.completedLessons = v
  }
  if (wrongQuestions.status === 'fulfilled') {
    const items = wrongQuestions.value
    if (Array.isArray(items)) {
      try {
        stats.wrongCount = items.map(toWrongQuestionView).filter(w => !w.isResolved).length
      } catch { /* 响应形状不合法，保持 '—' */ }
    }
  }
}

const maskedPhone = computed(() => {
  const p = profile.phone
  return p ? p.slice(0, 3) + '****' + p.slice(-4) : ''
})

function showToast(msg: string, type: 'success' | 'error' = 'success') {
  toastMessage.value = msg; toastType.value = type; toastVisible.value = true
  setTimeout(() => { toastVisible.value = false }, 2500)
}

async function loadProfile() {
  try {
    const res = await getStudentProfile()
    const d = res.data
    profile.name = d.name; profile.username = d.username; profile.phone = d.phone; profile.createdAt = d.createdAt
    currentGradeId.value = d.grade || null
    editForm.name = d.name || ''; editForm.school = d.school || ''; editForm.learningGoal = d.learningGoal || ''
  } catch { /* keep defaults */ }
}

async function handleSave() {
  saving.value = true
  try {
    // 年级不可由学生修改，从 payload 中移除
    const payload: any = { name: editForm.name }
    if (editForm.school !== undefined) payload.school = editForm.school
    if (editForm.learningGoal !== undefined) payload.learningGoal = editForm.learningGoal
    await updateStudentProfile(payload)
    profile.name = editForm.name
    showToast('✅ 资料保存成功！')
  } catch { showToast('❌ 保存失败，请重试', 'error') }
  saving.value = false
}

async function handleChangePassword() {
  pwdError.value = ''; pwdSuccess.value = false
  if (!pwdForm.oldPassword || !pwdForm.newPassword || !pwdForm.confirmPassword) { pwdError.value = '请填写完整'; return }
  if (pwdForm.newPassword.length < 8) { pwdError.value = '新密码至少8位'; return }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) { pwdError.value = '两次密码不一致'; return }

  pwdLoading.value = true
  try {
    await changePassword({ oldPassword: pwdForm.oldPassword, newPassword: pwdForm.newPassword })
    pwdSuccess.value = true
    pwdForm.oldPassword = ''; pwdForm.newPassword = ''; pwdForm.confirmPassword = ''
    // 2秒后自动登出，跳转到登录页
    setTimeout(() => {
      authStore.logout()
      router.push('/login')
    }, 2000)
  } catch (e: any) {
    pwdError.value = e?.response?.data?.message || '密码修改失败，请检查原密码是否正确'
    pwdLoading.value = false
  }
}

onMounted(() => { loadGrades(); loadProfile(); loadStats() })
</script>

<style scoped>
.profile-page { max-width: 1000px; }
.profile-layout { display: grid; grid-template-columns: 300px 1fr; gap: var(--space-xl); }
.profile-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-xl); box-shadow: var(--shadow-sm); }
.avatar-section { text-align: center; margin-bottom: var(--space-lg); }
.avatar-circle { width: 80px; height: 80px; border-radius: 50%; background: var(--color-primary-bg); display: flex; align-items: center; justify-content: center; font-size: 36px; margin: 0 auto var(--space-md); }
.student-name { font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); color: var(--color-text-primary); margin: 0 0 4px; }
.student-role { font-size: var(--font-size-xs); color: var(--color-text-secondary); background: var(--color-primary-bg); padding: 2px 12px; border-radius: 10px; }
.student-stats { display: flex; justify-content: center; gap: var(--space-xl); margin-top: var(--space-lg); padding-top: var(--space-lg); border-top: 1px solid var(--color-border-light); }
.sstat { text-align: center; }
.sstat-num { display: block; font-size: var(--font-size-lg); font-weight: var(--font-weight-bold); color: var(--color-primary); }
.sstat-label { font-size: 11px; color: var(--color-text-secondary); }
.account-info { margin-top: var(--space-lg); }
.account-info h4 { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); margin-bottom: var(--space-md); }
.info-row { display: flex; justify-content: space-between; padding: var(--space-sm) 0; font-size: var(--font-size-xs); border-bottom: 1px solid var(--color-border-light); }
.info-label { color: var(--color-text-secondary); }
.info-value { color: var(--color-text-regular); font-weight: var(--font-weight-medium); }
.profile-editor { min-width: 0; }
.editor-section { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); margin-bottom: var(--space-md); box-shadow: var(--shadow-sm); }
.editor-section h3 { font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); margin-bottom: var(--space-md); }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-md); margin-bottom: var(--space-md); }
.form-group label { display: block; font-size: var(--font-size-xs); color: var(--color-text-secondary); margin-bottom: var(--space-xs); }
.form-input { width: 100%; height: 40px; padding: 0 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); outline: none; box-sizing: border-box; }
.form-input:focus { border-color: var(--color-primary); box-shadow: 0 0 0 2px var(--color-primary-bg); }
.form-readonly { width: 100%; min-height: 40px; padding: 8px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); background: #F3FAE9; color: var(--color-text-regular); box-sizing: border-box; }
.form-hint { display: block; font-size: 11px; color: var(--color-text-secondary); margin-top: 4px; }
.password-row { display: flex; align-items: center; gap: var(--space-md); padding: var(--space-sm) 0; }
.change-pwd-btn { padding: 8px 20px; border: 1px solid var(--color-primary); border-radius: var(--radius-md); background: transparent; color: var(--color-primary); font-size: var(--font-size-sm); cursor: pointer; }
.change-pwd-btn:hover { background: var(--color-primary-bg); }
.pwd-hint { font-size: var(--font-size-xs); color: var(--color-text-placeholder); }
.editor-actions { display: flex; gap: var(--space-md); margin-top: var(--space-md); }
.save-btn { padding: 10px 28px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-button); font-size: var(--font-size-sm); cursor: pointer; }
.save-btn:hover { background: var(--color-primary-dark); }
.save-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.logout-btn { padding: 10px 28px; border: 1px solid var(--color-danger); color: var(--color-danger); border-radius: var(--radius-button); background: transparent; font-size: var(--font-size-sm); cursor: pointer; }
.logout-btn:hover { background: #FEF0F0; }
.form-error { background: var(--color-primary-bg); color: var(--color-warning); padding: 10px 14px; border-radius: var(--radius-md); font-size: var(--font-size-sm); margin-bottom: var(--space-md); }
.dialog-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 100; display: flex; align-items: center; justify-content: center; }
.dialog-card { background: #fff; border-radius: var(--radius-xl); padding: var(--space-xl); width: 420px; max-width: 90vw; }
.dialog-card h3 { margin-bottom: var(--space-lg); }
.dialog-actions { display: flex; gap: var(--space-md); margin-top: var(--space-lg); }
.toast { position: fixed; top: 20px; left: 50%; transform: translateX(-50%); z-index: 9999; padding: 12px 24px; border-radius: var(--radius-md); font-size: var(--font-size-sm); color: #fff; background: var(--color-success); box-shadow: var(--shadow-lg); }
.toast.error { background: var(--color-danger); }
</style>
