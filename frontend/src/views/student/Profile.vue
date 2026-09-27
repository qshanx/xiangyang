<template>
  <PageHeader v-if="!mobileViewport" title="个人中心" />
  <main class="profile-page" :class="{ 'compact-profile': mobileViewport }">
    <header v-if="accountActions" class="mobile-account-settings" aria-label="手机账号设置">
      <h1>我的</h1>
      <label v-if="authStore.availableRoles.length > 1" class="mobile-role-switch">
        <select :value="authStore.activeRole" :disabled="accountActions.switchingRole.value" aria-label="切换当前身份" @change="accountActions.switchRole">
          <option v-for="role in authStore.availableRoles" :key="role" :value="role">{{ accountActions.roleLabel(role) }}</option>
        </select>
      </label>
      <RouterLink class="mobile-notifications" to="/student/attention-center" aria-label="消息通知"><Bell aria-hidden="true" /></RouterLink>
      <p v-if="accountActions.switchingRole.value" role="status">正在切换身份，请稍候…</p>
    </header>
    <el-skeleton v-if="state.status === 'loading'" :rows="8" animated />
    <section v-else-if="state.status === 'failed'" class="state-panel" aria-live="polite">
      <p>{{ state.message }}</p>
      <el-button type="primary" plain @click="accountResource.refresh">重新加载</el-button>
    </section>
    <template v-else>
      <section class="profile-card account-card" aria-label="账户资料">
        <div class="avatar" aria-hidden="true"><UserFilled /></div>
        <div class="account-heading"><h2>{{ state.account.name }}</h2><p v-if="mobileViewport">{{ state.account.maskedPhone || '手机号未登记' }}</p><el-button class="edit-profile-button" plain type="primary" @click="profileDrawerOpen = true">编辑资料 <EditPen /></el-button></div>
        <img class="profile-leaves" src="@/assets/brand/garden-leaves.svg" alt="" />
        <dl v-if="!mobileViewport" class="account-facts">
          <div><dt>用户名</dt><dd>{{ state.account.username }}</dd></div>
          <div><dt>手机号</dt><dd>{{ state.account.maskedPhone || '未登记' }}</dd></div>
          <div><dt>注册日期</dt><dd>{{ formatDate(state.account.createdAt) }}</dd></div>
        </dl>
      </section>

      <button v-if="mobileViewport" class="profile-card compact-row enrollment-entry" type="button" aria-label="查看学籍信息" @click="enrollmentOpen = true"><strong>学籍信息</strong><span>{{ enrollmentSummary }}</span><span aria-hidden="true">›</span></button>
      <component :is="mobileViewport ? ElDrawer : 'section'" v-bind="panelProps(enrollmentOpen, '学籍信息')" :aria-labelledby="mobileViewport ? undefined : 'enrollment-title'" :class="mobileViewport ? 'mobile-profile-sheet' : 'profile-card'" @update:model-value="enrollmentOpen = $event">
        <header class="card-heading"><div><h2 v-if="!mobileViewport" id="enrollment-title">学籍信息</h2><p>由学校或管理员维护，学生端不能修改。</p></div></header>
        <div v-if="state.account.enrollment.status === 'available'" class="enrollment-grid">
          <div><span>年级</span><strong>{{ state.account.enrollment.gradeName || '暂未分配年级' }}</strong></div>
          <div><span>学校</span><strong>{{ state.account.enrollment.schoolName || '暂未登记' }}</strong></div>
          <div><span>入学日期</span><strong>{{ formatDate(state.account.enrollment.enrollmentDate) }}</strong></div>
        </div>
        <div v-else-if="state.account.enrollment.status === 'missing'" class="enrollment-state">学籍资料尚未建立，请联系老师或管理员。</div>
        <div v-else class="enrollment-state enrollment-unavailable" role="status">
          <p>学籍资料暂时不可用，请稍后重试。</p>
          <el-button plain type="primary" @click="accountResource.refresh">重新加载</el-button>
        </div>
      </component>

      <component :is="mobileViewport ? ElDrawer : 'details'" v-bind="panelProps(securityOpen, '修改密码')" :before-close="mobileViewport ? closePassword : undefined" :class="mobileViewport ? 'mobile-profile-sheet' : 'profile-card security-card'" @update:model-value="securityOpen = $event">
        <summary v-if="!mobileViewport" id="password-title">账户与安全 <span>修改密码</span></summary>
        <p class="security-note">修改密码后，当前账号在学生端和家长端的所有旧会话都会退出。</p>
        <form class="password-form" @submit.prevent="savePassword">
          <label for="old-password">原密码</label>
          <input id="old-password" v-model="oldPassword" type="password" name="current-password" autocomplete="current-password" :disabled="passwordState.status === 'saving'" />
          <label for="new-password">新密码</label>
          <input id="new-password" v-model="newPassword" type="password" name="new-password" autocomplete="new-password" minlength="8" :disabled="passwordState.status === 'saving'" aria-describedby="password-rule" />
          <p id="password-rule" class="form-hint">至少 8 位，并同时包含字母和数字。</p>
          <label for="confirm-password">确认新密码</label>
          <input id="confirm-password" v-model="confirmedPassword" type="password" name="confirm-password" autocomplete="new-password" :disabled="passwordState.status === 'saving'" :aria-describedby="passwordError ? 'password-error' : undefined" />
          <p v-if="passwordError" id="password-error" class="form-error" role="alert">{{ passwordError }}</p>
          <p v-else-if="passwordState.status === 'failed'" class="form-error" role="alert">{{ passwordState.message }}</p>
          <el-button native-type="submit" type="primary" :loading="passwordState.status === 'saving'">修改密码</el-button>
        </form>
      </component>

      <section class="profile-card learning-entry" aria-labelledby="learning-entry-title">
        <header class="card-heading"><div><h2 id="learning-entry-title">我的学习</h2></div></header>
        <nav aria-label="学习入口">
          <RouterLink to="/student/study-analysis"><TrendCharts v-if="mobileViewport" aria-hidden="true" />{{ mobileViewport ? '学习报告' : '学习画像 / 报告' }}</RouterLink>
          <RouterLink to="/student/study-records"><Clock v-if="mobileViewport" aria-hidden="true" />学习记录</RouterLink>
          <RouterLink to="/student/wrong-book"><Notebook v-if="mobileViewport" aria-hidden="true" />错题本</RouterLink>
        </nav>
      </section>
      <section v-if="mobileViewport" class="profile-card compact-settings" aria-label="账户与界面设置">
        <button type="button" class="compact-row" aria-label="修改密码" @click="securityOpen = true"><span>账户与安全</span><span>修改密码</span><span aria-hidden="true">›</span></button>
        <button type="button" class="compact-row" aria-label="选择界面风格" @click="styleOpen = true"><span>界面风格</span><span>{{ selectedThemeName }}</span><span aria-hidden="true">›</span></button>
      </section>
      <component :is="mobileViewport ? ElDrawer : 'section'" v-bind="panelProps(styleOpen, '界面风格')" :aria-labelledby="mobileViewport ? undefined : 'style-entry-title'" :class="mobileViewport ? 'mobile-profile-sheet' : 'profile-card style-entry'" @update:model-value="styleOpen = $event">
        <header v-if="!mobileViewport" class="card-heading"><div><h2 id="style-entry-title">界面风格</h2></div></header>
        <div class="style-theme-options" role="radiogroup" aria-label="学习界面风格">
          <button
            v-for="theme in studentStyleThemes"
            :key="theme.id"
            type="button"
            class="style-theme-option"
            :class="{ selected: studentStyleTheme === theme.id, [`style-theme-${theme.id}`]: true }"
            :data-theme-option="theme.id"
            :aria-checked="studentStyleTheme === theme.id"
            role="radio"
            @click="setStudentStyleTheme(theme.id)"
          >
            <span class="style-theme-preview" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="style-theme-copy"><strong>{{ theme.name }}</strong><small>{{ theme.description }}</small></span>
            <span v-if="studentStyleTheme === theme.id" class="style-theme-selected">已选</span>
          </button>
        </div>
      </component>
      <section v-if="installShortcut?.canOfferManualEntry.value" class="profile-card install-entry" aria-labelledby="install-entry-title">
        <header class="card-heading"><div><h2 id="install-entry-title">桌面快捷入口</h2><p>{{ installShortcut?.installMethod.value === 'native' ? '点击后由浏览器确认添加，之后可从桌面直接打开。' : '按浏览器步骤添加到桌面或主屏幕，之后可直接打开。' }}</p></div></header>
        <button class="install-entry-action" type="button" @click="handleInstallShortcut">{{ installShortcut?.installMethod.value === 'native' ? '添加向阳到桌面' : '查看添加步骤' }}</button>
      </section>
    </template>
    <button v-if="accountActions" class="mobile-profile-logout" type="button" @click="confirmLogout">退出登录</button>
  </main>
  <StudentProfileDrawer v-model="profileDrawerOpen" :show-account-facts="mobileViewport" @update:model-value="onProfileDrawerChange" />
  <InstallShortcutPrompt
    v-if="showInstallShortcut && installGuideMethod"
    :method="installGuideMethod"
    @dismiss="showInstallShortcut = false"
  />
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref } from 'vue'
import { accountActionsKey } from '@/layout/account-actions'
import { UserFilled, EditPen, Bell, TrendCharts, Clock, Notebook } from '@element-plus/icons-vue'
import { ElDrawer, ElMessageBox } from 'element-plus'
import StudentProfileDrawer from '@/components/StudentProfileDrawer.vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { changeStudentAccountPassword, getStudentAccount, updateStudentDisplayName } from '@/api/student'
import { createStudentAccountResource } from '@/modules/student-account'
import { useAuthStore } from '@/stores/auth'
import InstallShortcutPrompt from '@/components/InstallShortcutPrompt.vue'
import { installShortcut } from '@/modules/install-shortcut'
import { useStudentStyleTheme } from '@/modules/student-style-theme'

const router = useRouter()
const authStore = useAuthStore()
const accountActions = inject(accountActionsKey, null)
const mobileQuery = window.matchMedia('(max-width: 768px)')
const mobileViewport = ref(mobileQuery.matches)
function updateViewport() { mobileViewport.value = mobileQuery.matches }
const enrollmentOpen = ref(false), securityOpen = ref(false), styleOpen = ref(false)
function panelProps(open: boolean, title: string) {
  return mobileViewport.value ? { modelValue: open, title, direction: 'btt', size: 'auto', destroyOnClose: true } : {}
}
const accountResource = createStudentAccountResource({
  read: getStudentAccount,
  updateDisplayName: updateStudentDisplayName,
  changePassword: changeStudentAccountPassword,
})
const state = computed(() => accountResource.state.value)
const passwordState = computed(() => accountResource.passwordState.value)
const oldPassword = ref('')
const newPassword = ref('')
const confirmedPassword = ref('')
const passwordError = ref('')
const showInstallShortcut = ref(false)
const { studentStyleTheme, studentStyleThemes, setStudentStyleTheme } = useStudentStyleTheme()
const selectedThemeName = computed(() => studentStyleThemes.find(theme => theme.id === studentStyleTheme.value)?.name)
const enrollmentSummary = computed(() => {
  if (state.value.status !== 'loaded') return ''
  const enrollment = state.value.account.enrollment
  if (enrollment.status === 'missing') return '尚未建立'
  if (enrollment.status === 'unavailable') return '暂时不可用'
  return `${enrollment.gradeName || '未分配年级'} · ${enrollment.schoolName || '未登记学校'}`
})
async function closePassword(done: () => void) {
  if (passwordState.value.status === 'saving') return
  if (oldPassword.value || newPassword.value || confirmedPassword.value) {
    try { await ElMessageBox.confirm('关闭将放弃尚未提交的密码修改。', '放弃修改？', { confirmButtonText: '放弃修改', cancelButtonText: '继续编辑' }) } catch { return }
  }
  oldPassword.value = ''; newPassword.value = ''; confirmedPassword.value = ''; passwordError.value = ''
  done()
}
async function confirmLogout() {
  try { await ElMessageBox.confirm('确定退出当前账号？', '退出登录', { confirmButtonText: '退出登录', cancelButtonText: '取消' }) } catch { return }
  accountActions?.logout()
}
const installGuideMethod = computed<'ios-guide' | 'mac-safari-guide' | null>(() => {
  const method = installShortcut?.installMethod.value
  return method === 'ios-guide' || method === 'mac-safari-guide' ? method : null
})

const profileDrawerOpen = ref(false)
function onProfileDrawerChange(open: boolean) { if (!open) void accountResource.refresh() }

async function savePassword() {
  passwordError.value = ''
  if (newPassword.value !== confirmedPassword.value) {
    passwordError.value = '两次输入的新密码不一致。'
    return
  }
  if (!await accountResource.changePassword(oldPassword.value, newPassword.value)) return
  oldPassword.value = ''
  newPassword.value = ''
  confirmedPassword.value = ''
  accountResource.clear()
  authStore.logout()
  await router.replace('/login')
}

async function handleInstallShortcut() {
  const controller = installShortcut
  const method = controller?.installMethod.value
  if (method === 'native' && controller) {
    await controller.requestNativeInstall()
    return
  }
  showInstallShortcut.value = method === 'ios-guide' || method === 'mac-safari-guide'
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString('zh-CN') : '暂未登记'
}

onMounted(() => { mobileQuery.addEventListener('change', updateViewport); void accountResource.refresh() })
onUnmounted(() => { mobileQuery.removeEventListener('change', updateViewport); accountResource.dispose() })
</script>

<style scoped>
.profile-page { display: grid; max-width: 820px; gap: 18px; }.profile-card, .state-panel { padding: 28px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-panel p { margin-top: 0; color: var(--color-text-secondary); }.account-card { display: grid; grid-template-columns: auto 1fr; gap: 18px; align-items: center; }.avatar { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: var(--color-primary-bg); font-size: 30px; }.account-heading h2, .card-heading h2 { margin: 0; color: var(--color-text-primary); }.account-heading p, .card-heading p, .form-hint, .enrollment-grid span { color: var(--color-text-secondary); }.account-heading p, .card-heading p { margin: 6px 0 0; font-size: 14px; }.account-facts { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin: 6px 0 0; padding-top: 18px; border-top: 1px solid var(--color-border-light); }.account-facts div, .enrollment-grid div { min-width: 0; }.account-facts dt, .enrollment-grid strong { display: block; margin: 6px 0 0; overflow-wrap: anywhere; color: var(--color-text-primary); font-size: 14px; }.account-facts dt, .enrollment-grid span { display: block; font-size: 12px; }.card-heading { margin-bottom: 18px; }.single-field-form, .password-form { display: grid; gap: 8px; max-width: 520px; }.single-field-form label, .password-form label { color: var(--color-text-primary); font-size: 14px; font-weight: 600; }.field-action { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; }.field-action input, .password-form input { width: 100%; min-height: 40px; padding: 8px 10px; box-sizing: border-box; color: var(--color-text-primary); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; }.form-hint, .form-error, .form-success { margin: 0; font-size: 13px; }.form-error { color: var(--color-danger); }.form-success { color: var(--color-success); }.enrollment-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }.enrollment-state { color: var(--color-text-secondary); }.enrollment-unavailable { display: flex; align-items: center; justify-content: space-between; gap: 16px; }.enrollment-unavailable p { margin: 0; }.learning-entry nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }.learning-entry a { padding: 14px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); color: var(--color-primary); text-align: center; text-decoration: none; }.learning-entry a:hover, .learning-entry a:focus-visible { background: var(--color-primary-bg); }.install-entry { display: flex; align-items: center; justify-content: space-between; gap: 16px; }.install-entry .card-heading { margin: 0; }.install-entry-action { flex: 0 0 auto; padding: 8px 0; border: 0; background: transparent; color: var(--color-primary); font: inherit; font-weight: 700; cursor: pointer; }.install-entry-action:hover, .install-entry-action:focus-visible { text-decoration: underline; }@media (max-width: 640px) { .profile-card, .state-panel { padding: 20px; }.account-facts, .enrollment-grid, .learning-entry nav { grid-template-columns: minmax(0, 1fr); }.field-action { grid-template-columns: minmax(0, 1fr); }.field-action :deep(.el-button) { width: 100%; }.enrollment-unavailable, .install-entry { align-items: flex-start; flex-direction: column; } }

.style-theme-options { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; }
.style-theme-option { display:grid; grid-template-columns:46px minmax(0, 1fr) auto; gap:12px; align-items:center; min-height:82px; padding:12px; border:1px solid var(--color-border-light); border-radius:var(--radius-md); background:var(--color-bg-card); color:var(--color-text-primary); font:inherit; text-align:left; cursor:pointer; }
.style-theme-option:hover { border-color:var(--color-primary-light); background:var(--color-primary-bg); }
.style-theme-option:focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:3px; }
.style-theme-option.selected { border-color:var(--color-primary); background:var(--color-primary-bg); }
.style-theme-preview { display:grid; grid-template-columns:repeat(2, 1fr); grid-template-rows:repeat(2, 1fr); gap:3px; width:46px; height:46px; padding:5px; box-sizing:border-box; border-radius:10px; background:#eff5ec; }
.style-theme-preview i { display:block; border-radius:3px; background:#397b3e; }
.style-theme-preview i:first-child { grid-row:1 / -1; background:#285b31; }
.style-theme-smart-blue .style-theme-preview { background:#eaf3ff; }
.style-theme-smart-blue .style-theme-preview i { background:#1565c0; }
.style-theme-smart-blue .style-theme-preview i:first-child { background:#0d47a1; }
.style-theme-copy { min-width:0; }
.style-theme-copy strong, .style-theme-copy small { display:block; }
.style-theme-copy strong { font-size:14px; }
.style-theme-copy small { margin-top:4px; color:var(--color-text-secondary); font-size:12px; line-height:1.45; }
.style-theme-selected { color:var(--color-primary); font-size:12px; font-weight:700; white-space:nowrap; }

@media (max-width: 640px) { .style-theme-options { grid-template-columns:minmax(0, 1fr); } }
.mobile-account-settings, .mobile-profile-logout { display:none; }
@media (max-width:768px) {
  .profile-page.compact-profile { gap:12px; width:100%; min-width:0; }
  .compact-profile .profile-card { padding:16px; border:0; border-radius:16px; box-shadow:none; }
  .mobile-account-settings { display:flex; align-items:center; flex-wrap:wrap; gap:8px; min-height:48px; }
  .mobile-account-settings h1 { flex:1; margin:0; font-size:24px; }
  .mobile-account-settings p { flex-basis:100%; margin:0; font-size:13px; }
  .mobile-role-switch select { min-height:44px; max-width:120px; padding:0 8px; border:1px solid var(--color-border-light); border-radius:12px; background:var(--color-bg-card); color:var(--color-text-primary); font:inherit; }
  .mobile-notifications { display:grid; place-items:center; width:44px; height:44px; color:var(--color-text-primary); }
  .mobile-notifications svg { width:24px; height:24px; }
  .compact-profile .account-card { grid-template-columns:48px minmax(0, 1fr); gap:12px; background:var(--color-bg-card); }
  .compact-profile .avatar { width:48px; height:48px; border:0; box-shadow:none; background:var(--color-secondary-bg); }
  .compact-profile .avatar svg { width:28px; }
  .compact-profile .account-heading { display:grid; grid-template-columns:minmax(0, 1fr) auto; align-items:center; column-gap:8px; min-width:0; }
  .compact-profile .account-heading h2 { font-size:20px; overflow-wrap:anywhere; }
  .compact-profile .account-heading p { grid-column:1; margin:4px 0 0; font-size:12px; overflow-wrap:anywhere; }
  .compact-profile .edit-profile-button { grid-column:2; grid-row:1 / 3; min-height:44px; margin:0; padding:0; border:0; box-shadow:none; background:transparent; color:var(--color-text-secondary); font-size:13px; }
  .compact-profile .edit-profile-button svg, .compact-profile .profile-leaves { display:none; }
  .compact-profile .compact-row { display:grid; grid-template-columns:auto minmax(0, 1fr) auto; align-items:center; gap:8px; min-height:52px; width:100%; text-align:left; font:inherit; color:var(--color-text-primary); cursor:pointer; }
  .compact-row > span:nth-child(2) { text-align:right; font-size:13px; color:var(--color-text-secondary); min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .compact-profile .enrollment-entry { padding:8px 16px; }
  .compact-profile .enrollment-entry strong { font-weight:500; }
  .compact-profile .card-heading { margin:0 0 12px; }
  .compact-profile .card-heading h2 { font-size:16px; }
  .compact-profile .learning-entry nav { grid-template-columns:repeat(3, minmax(0, 1fr)); gap:4px; }
  .compact-profile .learning-entry a { display:grid; justify-items:center; align-content:center; gap:8px; min-height:64px; padding:4px 0; border:0; background:transparent; text-align:center; font-size:13px; }
  .compact-profile .learning-entry svg { width:26px; height:26px; }
  .compact-profile .compact-settings { padding:0 16px; }
  .compact-settings button { padding:8px 0; border:0; background:transparent; }
  .compact-settings button + button { border-top:1px solid var(--color-border-light); }
  .mobile-profile-logout { display:block; min-height:44px; width:100%; padding:8px; border:0; background:transparent; color:var(--color-danger); font:inherit; cursor:pointer; }
  .compact-profile .install-entry { padding:8px 16px; gap:0; flex-direction:row; align-items:center; }
  .compact-profile .install-entry .card-heading { margin:0; }
  .compact-profile .install-entry .card-heading p { display:none; }
  .compact-profile .install-entry-action { min-height:44px; font-size:13px; }
  .compact-profile :is(button, a, select):focus-visible { outline:2px solid var(--color-focus-ring); outline-offset:2px; }
  .mobile-profile-sheet { max-height:85dvh; border-radius:18px 18px 0 0; }
  .mobile-profile-sheet :deep(.el-drawer__header) { margin:0; padding:16px; }
  .mobile-profile-sheet :deep(.el-drawer__close-btn) { min-width:44px; min-height:44px; }
  .mobile-profile-sheet :deep(.el-drawer__body) { padding:0 16px calc(16px + env(safe-area-inset-bottom)); overflow:auto; }
  .mobile-profile-sheet .enrollment-grid { grid-template-columns:1fr; }
  .mobile-profile-sheet .enrollment-grid strong { overflow-wrap:anywhere; }
  .mobile-profile-sheet .style-theme-options { grid-template-columns:1fr; }
  .mobile-profile-sheet .password-form input { min-height:44px; font-size:16px; }
}
</style>
