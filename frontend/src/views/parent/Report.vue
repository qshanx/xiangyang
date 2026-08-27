<template>
  <div class="parent-report-page">
    <header class="page-header">
      <div>
        <h2>📊 学习报告</h2>
        <p>{{ isSharedSelf ? '只展示本人的学习摘要，不展示私密对话或单题答案。' : '只展示已授权学习者的学习画像，不展示私密对话或单题答案。' }}</p>
      </div>
      <button class="text-button" type="button" @click="refreshBoundLearners">刷新学习信息</button>
    </header>

    <div v-if="boundLearnerState.status === 'loading'" class="state-card">正在读取学习信息…</div>
    <div v-else-if="boundLearnerState.status === 'failed'" class="state-card state-card-error">
      <p>暂时无法读取学习信息，请稍后重试。</p>
      <button class="primary-button" type="button" @click="refreshBoundLearners">重试</button>
    </div>
    <div v-else-if="boundLearnerState.result.learners.length === 0" class="state-card">
      当前没有可展示的学习报告。
    </div>

    <template v-else>
      <section v-if="presentation?.canSelectLearner" class="child-picker" aria-label="选择学习者">
        <label for="report-child">查看学习者</label>
        <select id="report-child" :value="selectedChildId ?? ''" @change="selectChild">
          <option
            v-for="child in boundLearnerState.result.learners"
            :key="child.learnerRef"
            :value="learnerId(child.learnerRef)"
          >
            {{ child.displayName }}
          </option>
        </select>
      </section>

      <section class="report-card">
        <div class="report-card-header">
          <div>
            <h3>{{ isSharedSelf ? '我的学习画像' : `${selectedChild?.displayName || '学习者'}的学习画像` }}</h3>
            <p>学习状态依据已记录的作答、订正和思路阐述更新。</p>
          </div>
          <button class="text-button" type="button" @click="refreshInsight">刷新画像</button>
        </div>

        <div v-if="insightState.status === 'loading'" class="insight-state">正在更新学习画像…</div>
        <div v-else-if="insightState.status === 'failed'" class="insight-state insight-state-error">
          <p>学习画像暂时不可用，不会展示推测结果。</p>
          <button class="primary-button" type="button" @click="refreshInsight">重试</button>
        </div>
        <LearningInsightCard v-else :state="insightState" />
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import {
  createBoundLearningLearnerListResource,
  createLearningInsightPageResource,
  describeBoundLearnerPresentation,
} from '@/modules/learning-insight'

const selectedChildId = ref<number | null>(null)
const {
  state: boundLearnerState,
  refresh: refreshBoundLearners,
} = createBoundLearningLearnerListResource(
  () => learningInsightHttpAdapter.listBoundLearners(),
)
const {
  state: insightState,
  refresh: refreshInsight,
} = createLearningInsightPageResource(() => {
  if (selectedChildId.value === null) {
    return Promise.reject(new Error('parent_report_child_not_selected'))
  }
  return learningInsightHttpAdapter.read({ role: 'parent', learnerId: selectedChildId.value })
})

const selectedChild = computed(() => {
  if (boundLearnerState.value.status !== 'loaded') return null
  return boundLearnerState.value.result.learners.find(
    child => learnerId(child.learnerRef) === selectedChildId.value,
  ) ?? null
})

const presentation = computed(() => {
  if (boundLearnerState.value.status !== 'loaded') return null
  return describeBoundLearnerPresentation(boundLearnerState.value.result.learners)
})

const isSharedSelf = computed(() => presentation.value?.kind === 'shared_self')

watch(boundLearnerState, state => {
  if (state.status !== 'loaded') return
  const availableIds = state.result.learners.map(child => learnerId(child.learnerRef))
  if (!availableIds.includes(selectedChildId.value ?? 0)) {
    selectedChildId.value = availableIds[0] ?? null
  }
  if (selectedChildId.value !== null) refreshInsight()
})

function selectChild(event: Event) {
  const learnerIdValue = Number((event.target as HTMLSelectElement).value)
  if (!Number.isSafeInteger(learnerIdValue) || learnerIdValue <= 0) return
  selectedChildId.value = learnerIdValue
  refreshInsight()
}

function learnerId(learnerRef: string): number {
  return Number(learnerRef.slice('student:'.length))
}

onMounted(refreshBoundLearners)
</script>

<style scoped>
.parent-report-page { max-width: 840px; }
.page-header, .report-card-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.page-header { margin-bottom: 20px; }
.page-header h2, .report-card-header h3 { margin: 0; color: var(--color-text-primary); }
.page-header p, .report-card-header p { margin: 6px 0 0; color: var(--color-text-secondary); font-size: 14px; line-height: 1.6; }
.state-card, .report-card, .child-picker { background: var(--color-bg-card); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.state-card { padding: 28px; color: var(--color-text-secondary); text-align: center; }
.state-card-error, .insight-state-error { color: #c45656; }
.child-picker { display: flex; align-items: center; gap: 12px; padding: 16px; margin-bottom: 16px; }
.child-picker label { color: var(--color-text-secondary); font-size: 14px; }
.child-picker select { min-width: 180px; padding: 8px 10px; border: 1px solid var(--color-border); border-radius: var(--radius-md); color: var(--color-text-primary); background: var(--color-bg-card); }
.report-card { padding: 20px; }
.report-card-header { margin-bottom: 18px; }
.insight-state { padding: 20px 0; color: var(--color-text-secondary); text-align: center; }
.text-button, .primary-button { border: none; border-radius: var(--radius-md); cursor: pointer; font-size: 13px; }
.text-button { padding: 7px 10px; background: transparent; color: var(--color-primary); }
.primary-button { margin-top: 8px; padding: 8px 16px; color: #fff; background: var(--color-primary); }
@media (max-width: 560px) {
  .page-header, .report-card-header { flex-direction: column; }
  .child-picker { align-items: stretch; flex-direction: column; }
  .child-picker select { min-width: 0; width: 100%; }
}
</style>
