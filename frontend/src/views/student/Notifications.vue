<template>
  <div class="notifications-page">
    <PageHeader title="待回应" description="集中查看需要处理的学习提醒、报告与已处理事项。" />
    <div class="tabs" role="tablist" aria-label="待办分类">
      <button v-for="item in tabs" :key="item.value" type="button" :class="{ active: tab === item.value }" @click="selectTab(item.value)">{{ item.label }}</button>
    </div>
    <section v-if="state.status === 'loading'" class="state" aria-busy="true">正在加载待办。</section>
    <section v-else-if="state.status === 'failed'" class="state" role="status">待办暂时无法加载。<button type="button" @click="load">重试</button></section>
    <template v-else-if="state.status === 'loaded'">
      <section v-for="group in groups" :key="group.key" class="section">
        <header><h2>{{ group.label }}</h2><span>{{ group.page.count }} 条</span></header>
        <p v-if="group.page.items.length === 0" class="empty">暂无此类事项。</p>
        <article v-for="item in group.page.items" :key="item.itemRef" class="card">
          <p>{{ sourceLabel(item.source) }}</p><h3>{{ item.title }}</h3><time>{{ formatDate(item.occurredAt) }}</time>
        </article>
        <button v-if="group.page.nextCursor" class="more" type="button" @click="loadMore(group.source, group.page.nextCursor)">加载更多</button>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import { getStudentAttentionCenter } from '@/api/student'
import { createStudentAttentionCenterResource, type AttentionTab } from '@/modules/student-attention-center'

const tab = ref<AttentionTab>('requires_response')
const attention = createStudentAttentionCenterResource(getStudentAttentionCenter)
const state = attention.state
const tabs: Array<{ value: AttentionTab; label: string }> = [{ value: 'requires_response', label: '待回应' }, { value: 'unread', label: '未读' }, { value: 'resolved', label: '已处理' }]
const groups = computed(() => {
  if (state.value.status !== 'loaded') return []
  const sources = state.value.data.sources
  return [
    { key: 'familyAgreements', source: 'family_agreements' as const, label: '家庭约定', page: sources.familyAgreements },
    { key: 'collaboration', source: 'collaboration' as const, label: '协作提醒', page: sources.collaboration },
    { key: 'periodicReports', source: 'periodic_reports' as const, label: '周期报告', page: sources.periodicReports },
    { key: 'parentSupport', source: 'parent_support' as const, label: '家庭支持', page: sources.parentSupport },
  ]
})
async function load() {
  attention.refresh(tab.value)
}
function selectTab(value: AttentionTab) { if (tab.value !== value) { tab.value = value; void load() } }
function loadMore(source: 'family_agreements' | 'collaboration' | 'periodic_reports' | 'parent_support', cursor: string) { attention.loadMore(tab.value, source, cursor) }
function sourceLabel(source: 'family_agreement' | 'collaboration_reminder' | 'periodic_summary' | 'parent_support') { return ({ family_agreement: '家庭约定', collaboration_reminder: '协作提醒', periodic_summary: '周期报告', parent_support: '家庭支持' })[source] }
function formatDate(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }) }
onMounted(() => { void load() })
onUnmounted(() => attention.dispose())
</script>

<style scoped>
.notifications-page { max-width: 960px; }
.tabs { display: flex; gap: var(--space-sm); margin-bottom: var(--space-lg); }
.tabs button, .state button { border: 1px solid var(--color-border-light); border-radius: var(--radius-button); background: var(--color-bg-card); color: var(--color-text-primary); cursor: pointer; padding: 8px 16px; }
.tabs .active { background: var(--color-primary); border-color: var(--color-primary); color: #fff; }
.state, .section { border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); padding: var(--space-lg); }
.section + .section { margin-top: var(--space-lg); }
.section header { display: flex; justify-content: space-between; align-items: baseline; color: var(--color-text-secondary); }
.section h2, .card h3 { color: var(--color-text-primary); margin: 0; }
.empty, .card p, .card time { color: var(--color-text-secondary); }
.card { border-top: 1px solid var(--color-border-light); margin-top: var(--space-md); padding-top: var(--space-md); }
.card p { font-size: var(--font-size-sm); margin: 0 0 var(--space-xs); }
.card time { display: block; font-size: var(--font-size-sm); margin-top: var(--space-xs); }
.more { margin-top: var(--space-md); border: 0; border-radius: var(--radius-button); background: var(--color-primary); color: #fff; cursor: pointer; padding: 8px 16px; }
</style>
