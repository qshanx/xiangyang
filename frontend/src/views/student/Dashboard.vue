<template>
  <div class="student-dashboard" v-loading="loading">
    <div v-if="error" class="error-state">
      <p>{{ error }}</p>
      <el-button type="primary" @click="loadDashboard">重新加载</el-button>
    </div>

    <TodayLearningSection
      v-else-if="data"
      :plan="todayPlan"
      :plan-status="todayPlanState.status"
      :starting-item-ref="startingItemRef"
      :today-study-minutes="data.today?.studyMinutes ?? 0"
      @start="startPlanItem"
      @refresh="refreshTodayPlan"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getStudentDashboard } from '@/api/student'
import { learningPlanHttpAdapter, newIdempotencyKey } from '@/api/learning-plan'
import TodayLearningSection from '@/components/TodayLearningSection.vue'
import { createTodayPlanResource, type TodayPlanItem } from '@/modules/learning-plan'

const router = useRouter()
const loading = ref(true)
const error = ref('')
const data = ref<any>(null)
const startingItemRef = ref<string | null>(null)
const {
  state: todayPlanState,
  refresh: refreshTodayPlan,
} = createTodayPlanResource(() => learningPlanHttpAdapter.readTodayPlan())
const todayPlan = computed(() => (
  todayPlanState.value.status === 'loaded' ? todayPlanState.value.plan : null
))

async function loadDashboard() {
  loading.value = true
  error.value = ''
  try {
    const response = await getStudentDashboard()
    data.value = response.data ?? response
  } catch (cause: any) {
    if (cause?.response?.status === 401) return
    error.value = '加载学习数据失败'
    ElMessage.error('加载学习数据失败')
  }
  loading.value = false
}

async function startPlanItem(item: TodayPlanItem) {
  if (startingItemRef.value) return
  startingItemRef.value = item.itemRef
  try {
    if (item.action.kind === 'enter_task') {
      enterPlanTarget(item.action.target, item.taskRef)
      return
    }
    if (item.action.kind !== 'commit_plan_item' || item.taskRef) throw new Error('today_plan_unknown_action')
    const committed = await learningPlanHttpAdapter.commitPlanItem(item.itemRef, newIdempotencyKey('plan-item-commit'))
    enterPlanTarget(item.action.target, committed.taskRef)
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '提交学习计划失败，请稍后重试')
  } finally {
    startingItemRef.value = null
  }
}

function enterPlanTarget(target: TodayPlanItem['action']['target'], planTaskRef?: string) {
  if (target.kind === 'teacher_task' || target.kind === 'spaced_retest') {
    router.push({ path: '/student/ai-teacher', query: { taskRef: target.taskRef, from: 'today' } })
    return
  }
  if (target.kind === 'reinforcement_practice') {
    if (!planTaskRef) throw new Error('reinforcement_plan_task_missing')
    router.push({ path: `/student/answer-workspace/targeted_practice/${planTaskRef}`, query: { from: 'today' } })
    return
  }
  if (target.kind === 'course_lesson') {
    const lessonId = target.lessonRef.replace(/^lesson:/, '')
    router.push({ path: `/student/lesson/${lessonId}`, query: { from: 'today', ...(planTaskRef ? { planTaskRef } : {}) } })
    return
  }
  throw new Error('today_plan_unknown_target')
}

onMounted(() => {
  void loadDashboard()
  void refreshTodayPlan()
})
</script>

<style scoped>
.student-dashboard { max-width:1200px; min-width:0; }
.error-state { padding:80px 20px; text-align:center; }
.error-state p { margin-bottom:16px; color:var(--color-danger); }
</style>
