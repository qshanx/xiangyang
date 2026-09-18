<template>
  <PageHeader title="我的" description="查看账户资料与学籍信息，管理账户安全。" />
  <main class="profile-page">
    <el-skeleton v-if="state.status === 'loading'" :rows="8" animated />
    <section v-else-if="state.status === 'failed'" class="state-panel" aria-live="polite">
      <p>{{ state.message }}</p>
      <el-button type="primary" plain @click="accountResource.refresh">重新加载</el-button>
    </section>
    <template v-else>
      <section class="profile-card account-card" aria-label="账户资料">
        <div class="avatar" aria-hidden="true">👤</div>
        <div class="account-heading"><h2>{{ state.account.name }}</h2><p>学生账户</p></div>
        <dl class="account-facts">
          <div><dt>用户名</dt><dd>{{ state.account.username }}</dd></div>
          <div><dt>手机号</dt><dd>{{ state.account.maskedPhone || '未登记' }}</dd></div>
          <div><dt>注册日期</dt><dd>{{ formatDate(state.account.createdAt) }}</dd></div>
        </dl>
      </section>

      <section class="profile-card" aria-labelledby="display-name-title">
        <header class="card-heading"><div><h2 id="display-name-title">显示姓名</h2><p>修改后，使用同一账号的家长端也会显示新姓名。</p></div></header>
        <form class="single-field-form" @submit.prevent="saveDisplayName">
          <label for="student-display-name">显示姓名</label>
          <div class="field-action">
            <input id="student-display-name" v-model="displayName" name="displayName" autocomplete="name" maxlength="100" :disabled="displayNameState.status === 'saving'" :aria-describedby="displayNameState.status === 'failed' ? 'display-name-error' : undefined" />
            <el-button native-type="submit" type="primary" :loading="displayNameState.status === 'saving'">保存</el-button>
          </div>
          <p v-if="displayNameState.status === 'failed'" id="display-name-error" class="form-error" role="alert">{{ displayNameState.message }}</p>
          <p v-else-if="displayNameState.status === 'succeeded'" class="form-success" role="status">{{ displayNameState.message }}</p>
        </form>
      </section>

      <section class="profile-card" aria-labelledby="enrollment-title">
        <header class="card-heading"><div><h2 id="enrollment-title">学籍信息</h2><p>由学校或管理员维护，学生端不能修改。</p></div></header>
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
      </section>

      <section class="profile-card" aria-labelledby="password-title">
        <header class="card-heading"><div><h2 id="password-title">账户安全</h2><p>修改密码后，当前账号在学生端和家长端的所有旧会话都会退出。</p></div></header>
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
      </section>

      <section class="profile-card learning-entry" aria-labelledby="learning-entry-title">
        <header class="card-heading"><div><h2 id="learning-entry-title">学习入口</h2><p>查看权威学习页面，不在账户页重复计算学习数据。</p></div></header>
        <nav aria-label="学习入口">
          <RouterLink to="/student/study-analysis">学习画像 / 报告</RouterLink>
          <RouterLink to="/student/study-records">学习记录</RouterLink>
          <RouterLink to="/student/wrong-book">错题本</RouterLink>
        </nav>
      </section>
      <section v-if="installShortcut?.canOfferManualEntry.value" class="profile-card install-entry" aria-labelledby="install-entry-title">
        <header class="card-heading"><div><h2 id="install-entry-title">桌面快捷入口</h2><p>将向阳添加到桌面或主屏幕，之后可直接打开。</p></div></header>
        <button class="install-entry-action" type="button" @click="showInstallShortcut = true">添加向阳到桌面</button>
      </section>
    </template>
  </main>
  <InstallShortcutPrompt
    v-if="showInstallShortcut && installShortcut?.installMethod.value"
    :method="installShortcut.installMethod.value"
    @install="handleManualInstall"
    @dismiss="showInstallShortcut = false"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { changeStudentAccountPassword, getStudentAccount, updateStudentDisplayName } from '@/api/student'
import { createStudentAccountResource } from '@/modules/student-account'
import { useAuthStore } from '@/stores/auth'
import InstallShortcutPrompt from '@/components/InstallShortcutPrompt.vue'
import { installShortcut } from '@/modules/install-shortcut'

const router = useRouter()
const authStore = useAuthStore()
const accountResource = createStudentAccountResource({
  read: getStudentAccount,
  updateDisplayName: updateStudentDisplayName,
  changePassword: changeStudentAccountPassword,
})
const state = computed(() => accountResource.state.value)
const displayNameState = computed(() => accountResource.displayNameState.value)
const passwordState = computed(() => accountResource.passwordState.value)
const displayName = ref('')
const oldPassword = ref('')
const newPassword = ref('')
const confirmedPassword = ref('')
const passwordError = ref('')
const showInstallShortcut = ref(false)

watch(state, (current) => {
  if (current.status === 'loaded' && displayNameState.value.status !== 'saving') displayName.value = current.account.name
}, { immediate: true })

async function saveDisplayName() {
  await accountResource.updateDisplayName(displayName.value)
}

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

async function handleManualInstall() {
  if (installShortcut?.installMethod.value === 'native') await installShortcut.requestNativeInstall()
  showInstallShortcut.value = false
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString('zh-CN') : '暂未登记'
}

onMounted(accountResource.refresh)
onUnmounted(accountResource.dispose)
</script>

<style scoped>
.profile-page { display: grid; max-width: 820px; gap: 18px; }.profile-card, .state-panel { padding: 28px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-panel p { margin-top: 0; color: var(--color-text-secondary); }.account-card { display: grid; grid-template-columns: auto 1fr; gap: 18px; align-items: center; }.avatar { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: var(--color-primary-bg); font-size: 30px; }.account-heading h2, .card-heading h2 { margin: 0; color: var(--color-text-primary); }.account-heading p, .card-heading p, .form-hint, .enrollment-grid span { color: var(--color-text-secondary); }.account-heading p, .card-heading p { margin: 6px 0 0; font-size: 14px; }.account-facts { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin: 6px 0 0; padding-top: 18px; border-top: 1px solid var(--color-border-light); }.account-facts div, .enrollment-grid div { min-width: 0; }.account-facts dt, .enrollment-grid strong { display: block; margin: 6px 0 0; overflow-wrap: anywhere; color: var(--color-text-primary); font-size: 14px; }.account-facts dt, .enrollment-grid span { display: block; font-size: 12px; }.card-heading { margin-bottom: 18px; }.single-field-form, .password-form { display: grid; gap: 8px; max-width: 520px; }.single-field-form label, .password-form label { color: var(--color-text-primary); font-size: 14px; font-weight: 600; }.field-action { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; }.field-action input, .password-form input { width: 100%; min-height: 40px; padding: 8px 10px; box-sizing: border-box; color: var(--color-text-primary); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; }.form-hint, .form-error, .form-success { margin: 0; font-size: 13px; }.form-error { color: var(--color-danger); }.form-success { color: var(--color-success); }.enrollment-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }.enrollment-state { color: var(--color-text-secondary); }.enrollment-unavailable { display: flex; align-items: center; justify-content: space-between; gap: 16px; }.enrollment-unavailable p { margin: 0; }.learning-entry nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }.learning-entry a { padding: 14px; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); color: var(--color-primary); text-align: center; text-decoration: none; }.learning-entry a:hover, .learning-entry a:focus-visible { background: var(--color-primary-bg); }.install-entry { display: flex; align-items: center; justify-content: space-between; gap: 16px; }.install-entry .card-heading { margin: 0; }.install-entry-action { flex: 0 0 auto; padding: 8px 0; border: 0; background: transparent; color: var(--color-primary); font: inherit; font-weight: 700; cursor: pointer; }.install-entry-action:hover, .install-entry-action:focus-visible { text-decoration: underline; }@media (max-width: 640px) { .profile-card, .state-panel { padding: 20px; }.account-facts, .enrollment-grid, .learning-entry nav { grid-template-columns: minmax(0, 1fr); }.field-action { grid-template-columns: minmax(0, 1fr); }.field-action :deep(.el-button) { width: 100%; }.enrollment-unavailable, .install-entry { align-items: flex-start; flex-direction: column; } }
</style>
