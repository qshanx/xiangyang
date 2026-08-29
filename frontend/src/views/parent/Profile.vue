<template>
  <main class="profile-page">
    <header><h2>个人中心</h2><p>管理当前家长账户资料与账户安全。</p></header>
    <el-skeleton v-if="state.status === 'loading'" :rows="6" animated />
    <section v-else-if="state.status === 'failed'" class="state-panel"><p>{{ state.message }}</p><el-button plain type="primary" @click="accountResource.refresh">重新加载</el-button></section>
    <template v-else>
      <section class="account-card" aria-label="家长账户信息">
        <div class="account-avatar" aria-hidden="true">家长</div><div class="account-main"><h3>{{ state.account.name }}</h3><p>当前角色：家长</p></div>
        <dl><div><dt>账户创建时间</dt><dd>{{ formatTime(state.account.createdAt) }}</dd></div></dl>
      </section>
      <section class="form-card" aria-labelledby="profile-edit-title">
        <header><h3 id="profile-edit-title">账户资料</h3><p>每次保存只更新当前字段。</p></header>
        <form @submit.prevent="saveName"><label for="parent-name">姓名</label><div class="field-action"><input id="parent-name" v-model="name" autocomplete="name" :disabled="nameState.status === 'saving'" /><el-button native-type="submit" type="primary" :loading="nameState.status === 'saving'">保存姓名</el-button></div><p v-if="nameState.status !== 'idle'" :class="nameState.status === 'failed' ? 'form-error' : 'form-success'" role="status">{{ nameState.message }}</p></form>
        <form @submit.prevent="savePhone"><label for="parent-phone">手机号</label><div class="field-action"><input id="parent-phone" v-model="phone" inputmode="tel" autocomplete="tel" :disabled="phoneState.status === 'saving'" /><el-button native-type="submit" type="primary" :loading="phoneState.status === 'saving'">保存手机号</el-button></div><p v-if="phoneState.status !== 'idle'" :class="phoneState.status === 'failed' ? 'form-error' : 'form-success'" role="status">{{ phoneState.message }}</p></form>
      </section>
      <section class="form-card" aria-labelledby="password-title">
        <header><h3 id="password-title">账户安全</h3><p>修改密码后，当前账号的所有旧会话都会退出。</p></header>
        <form @submit.prevent="savePassword"><label for="old-password">原密码</label><input id="old-password" v-model="oldPassword" type="password" autocomplete="current-password" :disabled="passwordState.status === 'saving'" /><label for="new-password">新密码</label><input id="new-password" v-model="newPassword" type="password" autocomplete="new-password" minlength="8" :disabled="passwordState.status === 'saving'" /><label for="confirm-password">确认新密码</label><input id="confirm-password" v-model="confirmedPassword" type="password" autocomplete="new-password" :disabled="passwordState.status === 'saving'" /><p v-if="passwordError" class="form-error" role="alert">{{ passwordError }}</p><p v-else-if="passwordState.status !== 'idle'" :class="passwordState.status === 'failed' ? 'form-error' : 'form-success'" role="status">{{ passwordState.message }}</p><el-button native-type="submit" type="primary" :loading="passwordState.status === 'saving'">修改密码</el-button></form>
      </section>
    </template>
    <section class="relation-card" aria-label="孩子关系摘要">
      <header><h3>孩子管理</h3><p>查看当前账号已授权的孩子关系。</p></header>
      <el-skeleton v-if="relationState.status === 'loading'" :rows="3" animated />
      <div v-else-if="relationState.status === 'failed'" class="relation-state"><p>孩子关系暂不可用。</p><el-button plain type="primary" @click="relationResource.refresh">重新加载</el-button></div>
      <div v-else-if="relationState.management.mode === 'shared_self'" class="relation-state">当前为共享账号使用，不存在独立亲子授权。</div>
      <div v-else-if="relationState.management.relations.length === 0" class="relation-state">当前没有已授权的孩子关系。</div>
      <ul v-else class="relation-list"><li v-for="(relation, index) in relationState.management.relations" :key="`${relation.displayName}-${index}`"><strong>{{ relation.displayName }}</strong><span>{{ relationLabel(relation.relationshipLabel) }}</span></li></ul>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { changeParentAccountPassword, getParentGuardianRelations, getParentSelfAccount, updateParentSelfAccount } from '@/api/parent'
import { createParentGuardianRelationResource, type ParentGuardianRelation } from '@/modules/parent-guardian-relations'
import { createParentSelfAccountResource } from '@/modules/parent-self-account'
import { useAuthStore } from '@/stores/auth'

const router = useRouter(); const authStore = useAuthStore()
const accountResource = createParentSelfAccountResource({ read: getParentSelfAccount, update: updateParentSelfAccount, changePassword: changeParentAccountPassword })
const state = computed(() => accountResource.state.value); const nameState = computed(() => accountResource.nameState.value); const phoneState = computed(() => accountResource.phoneState.value); const passwordState = computed(() => accountResource.passwordState.value)
const relationResource = createParentGuardianRelationResource(signal => getParentGuardianRelations(signal)); const relationState = computed(() => relationResource.state.value)
const name = ref(''); const phone = ref(''); const oldPassword = ref(''); const newPassword = ref(''); const confirmedPassword = ref(''); const passwordError = ref('')
watch(state, current => { if (current.status === 'loaded') { if (nameState.value.status !== 'saving') name.value = current.account.name; if (phoneState.value.status !== 'saving') phone.value = current.account.phone || '' } }, { immediate: true })
const saveName = () => accountResource.updateName(name.value)
const savePhone = () => accountResource.updatePhone(phone.value)
async function savePassword() { passwordError.value = ''; if (newPassword.value !== confirmedPassword.value) { passwordError.value = '两次输入的新密码不一致。'; return }; if (!await accountResource.changePassword(oldPassword.value, newPassword.value)) return; oldPassword.value = ''; newPassword.value = ''; confirmedPassword.value = ''; accountResource.clear(); authStore.logout(); await router.replace('/login') }
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
const relationLabel = (label: ParentGuardianRelation['relationshipLabel']) => ({ father: '父亲', mother: '母亲', guardian: '监护人', other: '其他关系' } as const)[label || 'guardian']
onMounted(() => { accountResource.refresh(); relationResource.refresh() }); onUnmounted(() => { accountResource.dispose(); relationResource.dispose() })
</script>

<style scoped>
.profile-page { display:grid; max-width:760px; gap:18px; }.profile-page > header h2, h3 { margin:0; color:var(--color-text-primary); }.profile-page > header p, header p, dt, .relation-list span, .relation-state { color:var(--color-text-secondary); }.profile-page > header p, header p { margin:6px 0 0; font-size:14px; }.account-card, .form-card, .state-panel, .relation-card { padding:28px; background:var(--color-bg-card); border:1px solid var(--color-border-light); border-radius:14px; }.account-card { display:grid; grid-template-columns:auto 1fr; gap:18px; align-items:center; }.account-avatar { display:grid; place-items:center; width:64px; height:64px; border-radius:50%; background:var(--color-primary-bg); color:var(--color-primary-dark); font-weight:700; }.account-main p { margin:7px 0 0; color:var(--color-text-secondary); }.account-card dl { grid-column:1 / -1; margin:6px 0 0; padding-top:18px; border-top:1px solid var(--color-border-light); }.account-card dd { margin:6px 0 0; color:var(--color-text-primary); }.form-card { display:grid; gap:20px; }.form-card form { display:grid; gap:8px; max-width:520px; }.form-card label { font-size:14px; font-weight:600; color:var(--color-text-primary); }.form-card input { box-sizing:border-box; width:100%; min-height:40px; padding:8px 10px; border:1px solid var(--color-border); border-radius:var(--radius-md); }.field-action { display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:10px; }.form-error, .form-success { margin:0; font-size:13px; }.form-error { color:var(--color-danger); }.form-success { color:var(--color-success); }.relation-card header { margin-bottom:18px; }.relation-list { display:grid; margin:0; padding:0; list-style:none; }.relation-list li { display:flex; justify-content:space-between; gap:18px; padding:16px 0; border-top:1px solid var(--color-border-light); }.relation-state p { margin-top:0; }@media (max-width:600px) { .account-card, .form-card, .state-panel, .relation-card { padding:20px; }.field-action { grid-template-columns:minmax(0, 1fr); }.field-action :deep(.el-button), .form-card :deep(.el-button) { width:100%; } }
</style>
