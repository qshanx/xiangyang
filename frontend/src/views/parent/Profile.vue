<template>
  <main class="profile-page">
    <header><h2>个人中心</h2><p>查看当前家长账户的基础信息。</p></header>
    <el-skeleton v-if="state.status === 'loading'" :rows="4" animated />
    <section v-else-if="state.status === 'failed'" class="state-panel"><p>账户信息暂不可用。</p><el-button plain type="primary" @click="accountResource.refresh">重新加载</el-button></section>
    <section v-else class="account-card" aria-label="家长账户信息">
      <div class="account-avatar" aria-hidden="true">家长</div>
      <div class="account-main"><h3>{{ state.account.name }}</h3><p>当前角色：家长</p></div>
      <dl>
        <div><dt>手机号</dt><dd>{{ state.account.phone || '暂未绑定' }}</dd></div>
        <div><dt>账户创建时间</dt><dd>{{ formatTime(state.account.createdAt) }}</dd></div>
      </dl>
    </section>
    <section class="relation-card" aria-label="孩子关系摘要">
      <header><h3>孩子管理</h3><p>查看当前账号已授权的孩子关系。</p></header>
      <el-skeleton v-if="relationState.status === 'loading'" :rows="3" animated />
      <div v-else-if="relationState.status === 'failed'" class="relation-state"><p>孩子关系暂不可用。</p><el-button plain type="primary" @click="relationResource.refresh">重新加载</el-button></div>
      <div v-else-if="relationState.management.mode === 'shared_self'" class="relation-state">当前为共享账号使用，不存在独立亲子授权。</div>
      <div v-else-if="relationState.management.relations.length === 0" class="relation-state">当前没有已授权的孩子关系。</div>
      <ul v-else class="relation-list">
        <li v-for="(relation, index) in relationState.management.relations" :key="`${relation.displayName}-${index}`">
          <strong>{{ relation.displayName }}</strong><span>{{ relationLabel(relation.relationshipLabel) }}</span>
        </li>
      </ul>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { getParentGuardianRelations, getParentSelfAccount } from '@/api/parent'
import { createParentGuardianRelationResource, type ParentGuardianRelation } from '@/modules/parent-guardian-relations'
import { createParentSelfAccountResource } from '@/modules/parent-self-account'

const accountResource = createParentSelfAccountResource(signal => getParentSelfAccount(signal))
const state = computed(() => accountResource.state.value)
const relationResource = createParentGuardianRelationResource(signal => getParentGuardianRelations(signal))
const relationState = computed(() => relationResource.state.value)
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
const relationLabel = (label: ParentGuardianRelation['relationshipLabel']) => ({ father: '父亲', mother: '母亲', guardian: '监护人', other: '其他关系' } as const)[label || 'guardian']

onMounted(() => { accountResource.refresh(); relationResource.refresh() })
onUnmounted(() => { accountResource.dispose(); relationResource.dispose() })
</script>

<style scoped>
.profile-page { max-width: 760px; }.profile-page > header { margin-bottom: 24px; }.profile-page h2, .account-main h3, .relation-card h3 { margin: 0; color: var(--color-text-primary); }.profile-page > header p, .account-main p, dt, .relation-card header p, .relation-list span { color: var(--color-text-secondary); }.account-card, .state-panel, .relation-card { padding: 28px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.account-card { display: grid; grid-template-columns: auto 1fr; gap: 18px; align-items: center; }.account-avatar { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: var(--color-primary-bg); color: var(--color-primary-dark); font-size: 14px; font-weight: 700; }.account-main p { margin: 7px 0 0; font-size: 14px; }.account-card dl { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 6px 0 0; padding-top: 18px; border-top: 1px solid var(--color-border-light); }.account-card dl div { min-width: 0; }.account-card dt { font-size: 12px; }.account-card dd { margin: 6px 0 0; color: var(--color-text-primary); font-size: 14px; overflow-wrap: anywhere; }.state-panel p { margin-top: 0; color: var(--color-text-secondary); }.relation-card { margin-top: 18px; }.relation-card header { margin-bottom: 18px; }.relation-card header p { margin: 6px 0 0; font-size: 14px; }.relation-list { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }.relation-list li { display: flex; justify-content: space-between; gap: 18px; padding: 16px 0; border-top: 1px solid var(--color-border-light); }.relation-list span { font-size: 14px; }.relation-state { padding: 12px 0; color: var(--color-text-secondary); }.relation-state p { margin-top: 0; }@media (max-width: 600px) { .account-card, .relation-card { padding: 22px; }.account-card dl { grid-template-columns: 1fr; }.relation-list li { align-items: flex-start; flex-direction: column; gap: 5px; } }
</style>
