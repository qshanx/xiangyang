<template>
  <transition name="feedback-fade">
    <div v-if="visible" class="growth-feedback-overlay" @click.self="close">
      <div class="growth-feedback-card">
        <div class="gf-header">
          <span class="gf-icon">🎉</span>
          <span class="gf-title">本次学习完成</span>
        </div>

        <div class="gf-summary">
          <span class="gf-label">你完成了</span>
          <span class="gf-task">{{ subject }} · {{ task }}</span>
        </div>

        <div class="gf-changes" v-if="changes.length > 0">
          <div v-for="c in changes" :key="c.label" class="gf-change-row">
            <span class="gfc-label">{{ c.label }}</span>
            <span class="gfc-arrow">→</span>
            <span class="gfc-val" :class="c.up ? 'gf-up' : 'gf-down'">{{ c.text }}</span>
          </div>
        </div>

        <div class="gf-next" v-if="nextSuggestion">
          <span class="gf-next-label">{{ nextSuggestion }}</span>
        </div>

        <div class="gf-hint" v-if="hasEstimation">
          本次贡献为基于当前学习数据的估算，不代表真实分数立即变化
        </div>

        <div class="gf-actions">
          <button v-if="nextAction" class="gf-btn gf-btn-primary" @click="nextAction()">{{ nextBtnText }}</button>
          <button class="gf-btn gf-btn-secondary" @click="goReport">查看成长档案</button>
          <button class="gf-btn gf-btn-tertiary" @click="close">继续</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import request from '@/api/request'

const router = useRouter()

const props = defineProps<{
  visible: boolean
  subject: string
  task: string
  taskType: 'practice' | 'lesson' | 'review'
  sourceId?: number
  correctCount?: number
  totalCount?: number
  mastered?: boolean
}>()

const emit = defineEmits<{ close: [] }>()

function close() { emit('close') }
function goReport() { close(); router.push('/student/report') }

const accuracy = computed(() => {
  if (props.totalCount && props.totalCount > 0) {
    return Math.round((props.correctCount || 0) / props.totalCount * 100)
  }
  return null
})

const hasEstimation = computed(() => props.taskType !== 'review' || !props.mastered)

const changes = computed(() => {
  const list: { label: string; text: string; up: boolean }[] = []

  if (props.taskType === 'practice' && accuracy.value !== null) {
    list.push({ label: '本次正确率', text: accuracy.value + '%', up: accuracy.value >= 60 })
    const est = accuracy.value >= 80 ? '+3' : accuracy.value >= 60 ? '+2' : '+1'
    list.push({ label: '成长指数贡献', text: est + '（估算）', up: true })
    if (accuracy.value >= 60) {
      list.push({ label: '学科能力', text: '预计提升（估算）', up: true })
    }
    list.push({ label: '今日任务', text: '已完成', up: true })
  }

  if (props.taskType === 'review') {
    if (props.mastered) {
      list.push({ label: '错题掌握', text: '已掌握', up: true })
    } else {
      list.push({ label: '错题复习', text: '完成一次复习', up: true })
    }
    list.push({ label: '风险等级', text: '预计下降（估算）', up: true })
    list.push({ label: '今日任务', text: '已完成', up: true })
  }

  if (props.taskType === 'lesson') {
    list.push({ label: '课时学习', text: '已完成', up: true })
    list.push({ label: '连续学习', text: '+1 天（估算）', up: true })
    list.push({ label: '成长指数贡献', text: '+1（估算）', up: true })
    list.push({ label: '今日任务', text: '已完成', up: true })
  }

  return list
})

const nextSuggestion = computed(() => {
  if (props.taskType === 'practice') {
    if (accuracy.value !== null && accuracy.value < 60) {
      return '建议继续巩固当前知识点，连续练习有助于提升正确率。'
    }
    return '正确率表现不错，建议去错题本巩固已学知识点。'
  }
  if (props.taskType === 'review') {
    return '建议继续完成其他待复习错题，或进入练习中心保持学习节奏。'
  }
  return '建议进入练习中心完成一次练习，巩固本节课内容。'
})

const nextBtnText = computed(() => {
  if (props.taskType === 'practice') {
    return accuracy.value !== null && accuracy.value < 60 ? '继续练习' : '去错题本巩固'
  }
  if (props.taskType === 'review') return '继续复习错题'
  return '去练习中心'
})

const nextAction = computed<(() => void) | null>(() => {
  if (props.taskType === 'practice') {
    if (accuracy.value !== null && accuracy.value < 60) {
      return () => { close(); router.push('/student/practice') }
    }
    return () => { close(); router.push('/student/wrong-book') }
  }
  if (props.taskType === 'review') {
    return () => { close(); router.push('/student/wrong-book') }
  }
  return () => { close(); router.push('/student/practice') }
})

// 估算值
const estimatedGrowth = computed(() => {
  if (props.taskType === 'practice') {
    if (accuracy.value === null) return null
    return accuracy.value >= 80 ? 3 : accuracy.value >= 60 ? 2 : 1
  }
  if (props.taskType === 'lesson') return 1
  return null
})

const estimatedAbilityGain = computed(() => {
  if (props.taskType === 'practice' && accuracy.value !== null && accuracy.value >= 60) return 1
  return null
})

const estimatedRiskChange = computed(() => {
  if (props.taskType === 'review') return 1
  return null
})

// 防重复写入：弹窗打开时写入一次
const feedbackSubmitted = ref(false)

watch(() => props.visible, (visible) => {
  if (visible && !feedbackSubmitted.value) {
    feedbackSubmitted.value = true
    try {
      request.post('/student/task-feedback', {
        taskType: props.taskType,
        sourceId: props.sourceId || null,
        subject: props.subject,
        taskTitle: props.task,
        correctCount: props.correctCount ?? null,
        totalCount: props.totalCount ?? null,
        accuracy: accuracy.value,
        mastered: props.mastered === true ? 1 : null,
        estimatedGrowth: estimatedGrowth.value,
        estimatedAbilityGain: estimatedAbilityGain.value,
        estimatedRiskChange: estimatedRiskChange.value,
      })
    } catch { /* 写入失败不影响原流程 */ }
  }
  if (!visible) {
    feedbackSubmitted.value = false
  }
})
</script>

<style scoped>
.growth-feedback-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.35); z-index: 1000;
  display: flex; align-items: center; justify-content: center; padding: 20px;
}
.growth-feedback-card {
  background: #fff; border-radius: 20px; padding: 28px 32px; max-width: 420px; width: 100%;
  box-shadow: 0 20px 60px rgba(0,0,0,0.15); animation: gf-in 0.25s ease;
}
@keyframes gf-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
.feedback-fade-enter-active, .feedback-fade-leave-active { transition: all 0.2s; }
.feedback-fade-leave-to { opacity: 0; transform: scale(0.95); }

.gf-header { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; }
.gf-icon { font-size: 24px; }
.gf-title { font-size: 17px; font-weight: 700; color: #303133; }

.gf-summary { margin-bottom: 16px; }
.gf-label { font-size: 12px; color: #909399; display: block; margin-bottom: 2px; }
.gf-task { font-size: 15px; font-weight: 600; color: #303133; }

.gf-changes { margin-bottom: 14px; }
.gf-change-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; }
.gfc-label { font-size: 13px; color: #909399; width: 100px; flex-shrink: 0; }
.gfc-arrow { font-size: 12px; color: #C0C4CC; }
.gfc-val { font-size: 14px; font-weight: 600; }
.gf-up { color: #52B87A; }
.gf-down { color: #F56C6C; }

.gf-next { background: #F0F9FF; border-radius: 10px; padding: 10px 14px; margin-bottom: 8px; font-size: 13px; color: #606266; line-height: 1.5; display: block; }

.gf-hint { font-size: 11px; color: #C0C4CC; text-align: center; margin-bottom: 14px; line-height: 1.5; }

.gf-actions { display: flex; gap: 8px; }
.gf-btn { flex: 1; padding: 10px 8px; border-radius: 10px; font-size: 12px; font-weight: 600; cursor: pointer; border: none; text-align: center; white-space: nowrap; }
.gf-btn-primary { background: #FFB84D; color: #fff; }
.gf-btn-primary:hover { background: #E6A030; }
.gf-btn-secondary { background: #F5F5F5; color: #606266; }
.gf-btn-secondary:hover { background: #EBEBEB; }
.gf-btn-tertiary { background: transparent; color: #909399; border: 1px solid #E4E7ED; }
.gf-btn-tertiary:hover { background: #F5F5F5; }
</style>
