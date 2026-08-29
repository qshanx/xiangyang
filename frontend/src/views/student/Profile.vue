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
          <div class="info-row"><span class="info-label">手机号</span><span class="info-value">{{ profile.maskedPhone || '未登记' }}</span></div>
        </div>
      </div>

      <div class="profile-editor">
        <div class="editor-section" aria-live="polite">
          <h3>个人资料</h3>
          <p v-if="accountStatus === 'loading'" class="account-state">正在加载本人资料</p>
          <template v-else-if="accountStatus === 'loaded'">
            <div class="form-row">
              <div class="form-group"><span class="field-label">姓名</span><div class="form-readonly">{{ profile.name }}</div></div>
              <div class="form-group"><span class="field-label">用户名</span><div class="form-readonly">{{ profile.username }}</div></div>
            </div>
            <div class="form-row">
              <div class="form-group"><span class="field-label">年级</span><div class="form-readonly">{{ gradeText }}</div></div>
              <div class="form-group"><span class="field-label">学校</span><div class="form-readonly">{{ schoolText }}</div></div>
            </div>
            <p v-if="profile.enrollment.status === 'missing'" class="form-hint">学籍资料尚未建立，请联系老师或管理员。</p>
            <p v-else-if="profile.enrollment.status === 'unavailable'" class="form-hint">学籍资料暂时不可用，请稍后重试。</p>
            <p v-else class="form-hint">学籍资料由学校或管理员维护。</p>
          </template>
          <div v-else class="account-state account-error">资料加载失败，请稍后重试。</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, reactive, computed, onMounted } from 'vue'
import { getStudentAccount, getStudentDashboard, getStudyAnalysis, getWrongQuestions } from '@/api/student'
import { decodeStudentAccount } from '@/modules/student-account'
import { toWrongQuestionView } from '@/modules/wrong-question-correction'

const profile = reactive({
  name: '', username: '', maskedPhone: null as string | null,
  enrollment: { status: 'missing' as const } as ReturnType<typeof decodeStudentAccount>['enrollment'],
})
const accountStatus = ref<'loading' | 'loaded' | 'failed'>('loading')
const gradeText = computed(() => profile.enrollment.status === 'available' ? profile.enrollment.gradeName || '未分配年级' : profile.enrollment.status === 'missing' ? '学籍资料缺失' : '暂时不可用')
const schoolText = computed(() => profile.enrollment.status === 'available' ? profile.enrollment.schoolName || '暂未登记' : profile.enrollment.status === 'missing' ? '学籍资料缺失' : '暂时不可用')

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

async function loadProfile() {
  accountStatus.value = 'loading'
  try {
    const account = decodeStudentAccount((await getStudentAccount()).data)
    profile.name = account.name
    profile.username = account.username
    profile.maskedPhone = account.maskedPhone
    profile.enrollment = account.enrollment
    accountStatus.value = 'loaded'
  } catch { accountStatus.value = 'failed' }
}

onMounted(() => { loadProfile(); loadStats() })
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
.field-label { display: block; font-size: var(--font-size-xs); color: var(--color-text-secondary); margin-bottom: var(--space-xs); }
.form-readonly { width: 100%; min-height: 40px; padding: 8px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); background: #F3FAE9; color: var(--color-text-regular); box-sizing: border-box; }
.form-hint { display: block; font-size: 11px; color: var(--color-text-secondary); margin-top: 4px; }
.account-state { color: var(--color-text-secondary); font-size: var(--font-size-sm); margin: 0; }
.account-error { color: var(--color-danger); }
@media (max-width: 640px) {
  .profile-layout { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); }
  .profile-card, .editor-section { padding: var(--space-md); }
  .student-stats { gap: var(--space-md); }
  .form-row { grid-template-columns: minmax(0, 1fr); gap: var(--space-sm); }
  .info-row { gap: var(--space-md); }
  .info-value { overflow-wrap: anywhere; text-align: right; }
}
</style>
