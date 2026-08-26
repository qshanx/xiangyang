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

        <div class="gf-actions">
          <button class="gf-btn gf-btn-primary" @click="nextAction">{{ feedback.nextButtonText }}</button>
          <button class="gf-btn gf-btn-secondary" @click="goReport">查看成长档案</button>
          <button class="gf-btn gf-btn-tertiary" @click="close">继续</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { summarizeLearningCompletion } from '@/modules/learning-completion-feedback'

const router = useRouter()

type GrowthFeedbackProps = {
  visible: boolean
  subject: string
  task: string
  /** 兼容现有调用方；展示 Module 不解释或持久化来源标识。 */
  sourceId?: number
} & (
  | { taskType: 'practice'; correctCount: number; totalCount: number }
  | { taskType: 'lesson'; correctCount?: never; totalCount?: never }
)

const props = defineProps<GrowthFeedbackProps>()

const emit = defineEmits<{ close: [] }>()

function close() { emit('close') }
function goReport() { close(); router.push('/student/report') }

const feedback = computed(() => props.taskType === 'practice'
  ? summarizeLearningCompletion({
      type: 'practice',
      correctCount: props.correctCount,
      totalCount: props.totalCount,
    })
  : summarizeLearningCompletion({ type: 'lesson' }))
const changes = computed(() => feedback.value.changes)
const nextSuggestion = computed(() => feedback.value.nextSuggestion)

function nextAction() {
  close()
  router.push(feedback.value.nextRoute)
}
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
.gf-title { font-size: 17px; font-weight: 700; color: var(--color-text-primary); }

.gf-summary { margin-bottom: 16px; }
.gf-label { font-size: 12px; color: var(--color-text-secondary); display: block; margin-bottom: 2px; }
.gf-task { font-size: 15px; font-weight: 600; color: var(--color-text-primary); }

.gf-changes { margin-bottom: 14px; }
.gf-change-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; }
.gfc-label { font-size: 13px; color: var(--color-text-secondary); width: 100px; flex-shrink: 0; }
.gfc-arrow { font-size: 12px; color: #C0C4CC; }
.gfc-val { font-size: 14px; font-weight: 600; }
.gf-up { color: #5E9A0E; }
.gf-down { color: #F56C6C; }

.gf-next { background: #E8F5FD; border-radius: 10px; padding: 10px 14px; margin-bottom: 8px; font-size: 13px; color: var(--color-text-regular); line-height: 1.5; display: block; }

.gf-actions { display: flex; gap: 8px; }
.gf-btn { flex: 1; padding: 10px 8px; border-radius: 10px; font-size: 12px; font-weight: 600; cursor: pointer; border: none; text-align: center; white-space: nowrap; }
.gf-btn-primary { background: #FF9500; color: #fff; }
.gf-btn-primary:hover { background: #FF7A00; }
.gf-btn-secondary { background: #F5F5F5; color: var(--color-text-regular); }
.gf-btn-secondary:hover { background: #EBEBEB; }
.gf-btn-tertiary { background: transparent; color: var(--color-text-secondary); border: 1px solid #E4E7ED; }
.gf-btn-tertiary:hover { background: #F5F5F5; }
</style>
