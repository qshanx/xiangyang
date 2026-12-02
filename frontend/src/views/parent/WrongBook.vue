<template>
  <main class="wrong-book">
    <header><div><h2>📕 错题概览</h2></div><button @click="refresh">刷新</button></header>
    <section v-if="childrenState.status === 'loading'" class="state">正在读取可查看孩子…</section>
    <section v-else-if="childrenState.status === 'failed'" class="state">暂无可查看孩子。<button @click="refresh">重试</button></section>
    <section v-else-if="childrenState.result.learners.length === 0" class="state">暂无可查看孩子</section>
    <template v-else>
      <nav v-if="presentation?.canSelectLearner" class="children"><button v-for="child in childrenState.result.learners" :key="child.learnerRef" :class="{active: learnerId(child.learnerRef) === selectedId}" @click="selectedId = learnerId(child.learnerRef)">{{ child.displayName }}</button></nav>
      <section v-if="summaryState.status === 'loading'" class="state">正在读取错题摘要…</section>
      <section v-else-if="summaryState.status !== 'loaded' || summaryState.result?.freshness === 'unavailable'" class="state">数据暂不可用。<button @click="summary.refresh">重试</button></section>
      <template v-else-if="summaryState.result.subjects.length === 0"><section class="state">没有错题</section></template>
      <template v-else><p class="hint">{{ summaryState.result.child.displayName }} · 错题摘要</p><nav class="subjects" aria-label="选择学科"><button v-for="subject in summaryState.result.subjects" :key="subject.subject" :class="{active: subject.subject === selectedSubject}" @click="selectedSubject = subject.subject">{{ subject.subject }}</button></nav><article v-if="activeSubject" class="subject"><h3>{{ activeSubject.subject }}</h3><p>待订正 {{ activeSubject.pendingCorrection }} · 已订正 {{ activeSubject.corrected }} · 未分类 {{ activeSubject.unclassifiedWrong }}</p><div class="points"><div v-for="point in activeSubject.knowledgePoints" :key="point.name" class="point"><strong>{{ point.name }}</strong><span>待订正 {{ point.pendingCorrection }} · 已订正 {{ point.corrected }}</span></div></div></article></template>
      <p v-if="presentation?.kind === 'shared_self'" class="shared"><button @click="goStudent">去学生端复习</button></p><p v-else class="shared">请与孩子在学生端复习。</p>
    </template>
  </main>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { useAuthStore } from '@/stores/auth'
import { isSessionEpochCurrent } from '@/modules/auth-session'
import { createBoundLearningLearnerListResource, createGuardianWrongQuestionSummaryResource, describeBoundLearnerPresentation } from '@/modules/learning-insight'
const router = useRouter(); const auth = useAuthStore(); const selectedId = ref<number | null>(null); const selectedSubject = ref('')
const children = createBoundLearningLearnerListResource(() => learningInsightHttpAdapter.listBoundLearners())
const childrenState = children.state
const presentation = computed(() => children.state.value.status === 'loaded' ? describeBoundLearnerPresentation(children.state.value.result.learners) : null)
const learnerId = (ref: string) => Number(ref.slice('student:'.length))
const summary = createGuardianWrongQuestionSummaryResource(() => { const child = children.state.value.status === 'loaded' ? children.state.value.result.learners.find(item => learnerId(item.learnerRef) === selectedId.value) : null; return child && selectedId.value ? learningInsightHttpAdapter.readGuardianWrongQuestionSummary(selectedId.value, child.displayName) : Promise.reject(new Error('no_child')) })
const summaryState = summary.state
watch(presentation, value => { selectedId.value = value?.kind === 'shared_self' ? learnerId(value.learnerRef) : children.state.value.status === 'loaded' ? learnerId(children.state.value.result.learners[0]?.learnerRef || '') : null }, { immediate: true })
watch(selectedId, () => { summary.invalidate(); if (selectedId.value) summary.refresh() })
watch(() => auth.activeRole, role => { if (role !== 'parent') summary.invalidate() })
watch(summaryState, value => { if (value.status === 'loaded' && value.result.freshness === 'current' && !value.result.subjects.some(subject => subject.subject === selectedSubject.value)) selectedSubject.value = value.result.subjects[0]?.subject || '' })
const activeSubject = computed(() => summaryState.value.status === 'loaded' && summaryState.value.result.freshness === 'current' ? summaryState.value.result.subjects.find(subject => subject.subject === selectedSubject.value) : null)
function refresh() { summary.invalidate(); children.refresh(); if (selectedId.value) summary.refresh() }
async function goStudent() {
  summary.invalidate()
  try {
    const switched = await auth.switchActiveRole('student')
    if (switched?.activeRole === 'student' && isSessionEpochCurrent(switched.epoch)) {
      await router.push('/student/wrong-book')
    }
  } catch {
    // The store handles failures from the current transition.
  }
}
onMounted(() => { children.refresh() })
onBeforeUnmount(() => summary.dispose())
</script>
<style scoped>.wrong-book{max-width:960px;margin:auto;padding:24px}.wrong-book header{display:flex;justify-content:space-between;gap:16px;align-items:start}.wrong-book h2{margin:0}.wrong-book p{color:var(--color-text-secondary)}button{border:1px solid var(--color-border);border-radius:8px;background:#fff;padding:8px 12px;cursor:pointer}.state,.subject{background:#fff;border:1px solid var(--color-border);border-radius:12px;padding:18px;margin-top:16px}.children,.subjects{display:flex;gap:8px;margin-top:16px;overflow:auto}.children .active,.subjects .active{background:var(--color-primary);color:#fff}.hint,.shared{margin-top:16px}.subject h3{margin:0}.points{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.point{padding:12px;background:#f8faf5;border-radius:8px;display:grid;gap:5px}.point span{font-size:13px;color:var(--color-text-secondary)}@media(max-width:390px){.wrong-book{padding:16px}.wrong-book header{display:block}.wrong-book header button{margin-top:12px}.points{grid-template-columns:1fr}}</style>
