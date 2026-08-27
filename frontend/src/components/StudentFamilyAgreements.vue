<template>
<section v-if="visible" class="family-agreements">
  <div class="section-header">
    <h3 class="section-title">家庭约定</h3>
    <span class="section-note">和家人约定好的学习安排</span>
  </div>

  <div v-if="state.status === 'loading'" class="agreement-empty">约定加载中…</div>
  <div v-else-if="state.status === 'failed'" class="agreement-empty">
    约定暂时没有加载出来
    <button type="button" class="agreement-retry" @click="refresh">重试</button>
  </div>

  <div v-else class="agreement-list">
    <article
      v-for="agreement in state.agreements"
      :key="agreement.agreementRef"
      class="agreement-card"
      :class="`agreement-${agreement.status}`"
    >
      <div class="agreement-main">
        <div class="agreement-title">{{ agreement.title }}</div>
        <p class="agreement-meta">
          提议时间：{{ formatInstant(agreement.proposedFor) }}
          <template v-if="agreement.confirmedFor"> · 约定到：{{ formatInstant(agreement.confirmedFor) }}</template>
        </p>
        <p v-if="agreement.status === 'invalidated'" class="agreement-hint">
          这个安排已失效，请家长重新选择学习事项和时间。
        </p>
        <p v-else-if="agreement.status === 'rejected'" class="agreement-hint">已婉拒这次安排。</p>
        <p v-else-if="agreement.status === 'confirmed'" class="agreement-hint agreement-hint-ok">
          已确认，到时候按计划开始。
        </p>
      </div>

      <div v-if="agreement.status === 'proposed'" class="agreement-actions">
        <button
          type="button"
          class="agreement-btn agreement-btn-primary"
          :disabled="responding === agreement.agreementRef"
          @click="respond(agreement, 'confirm')"
        >确认</button>
        <button
          type="button"
          class="agreement-btn"
          :disabled="responding === agreement.agreementRef"
          @click="openReschedule(agreement)"
        >改个时间</button>
        <button
          type="button"
          class="agreement-btn agreement-btn-ghost"
          :disabled="responding === agreement.agreementRef"
          @click="respond(agreement, 'reject')"
        >暂不安排</button>
      </div>
    </article>
  </div>

  <el-dialog v-model="rescheduleVisible" title="改个时间" width="420px">
    <el-date-picker
      v-model="rescheduleAt"
      type="datetime"
      placeholder="选择新的时间"
      style="width: 100%"
    />
    <template #footer>
      <el-button @click="rescheduleVisible = false">取消</el-button>
      <el-button type="primary" :loading="responding !== null" @click="submitReschedule">确定</el-button>
    </template>
  </el-dialog>
</section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { learningPlanHttpAdapter, newIdempotencyKey } from '@/api/learning-plan'
import {
  createFamilyAgreementsResource,
  type FamilyAgreementDecision,
  type FamilyAgreementView,
} from '@/modules/learning-plan'

const { state, refresh } = createFamilyAgreementsResource(
  () => learningPlanHttpAdapter.listFamilyAgreements(),
)
const responding = ref<string | null>(null)
const rescheduleVisible = ref(false)
const rescheduleAt = ref<Date | null>(null)
const activeAgreement = ref<FamilyAgreementView | null>(null)

// 没有约定记录时整块隐藏，不占首屏
const visible = computed(() => state.value.status !== 'loaded' || state.value.agreements.length > 0)

function formatInstant(value: string): string {
  const date = new Date(value)
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

async function respond(agreement: FamilyAgreementView, decision: FamilyAgreementDecision, scheduledFor?: string) {
  responding.value = agreement.agreementRef
  try {
    await learningPlanHttpAdapter.respondFamilyAgreement(
      agreement.agreementRef,
      decision,
      newIdempotencyKey('family-agreement-respond'),
      scheduledFor,
    )
    ElMessage.success(decision === 'confirm' ? '已确认这次安排' : decision === 'reject' ? '已告诉家长暂不安排' : '已改到新的时间')
    refresh()
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '操作失败，请稍后重试')
  } finally {
    responding.value = null
  }
}

function openReschedule(agreement: FamilyAgreementView) {
  activeAgreement.value = agreement
  rescheduleAt.value = new Date(agreement.proposedFor)
  rescheduleVisible.value = true
}

async function submitReschedule() {
  if (!activeAgreement.value || !rescheduleAt.value) return
  const scheduledFor = rescheduleAt.value.toISOString()
  rescheduleVisible.value = false
  await respond(activeAgreement.value, 'reschedule', scheduledFor)
  activeAgreement.value = null
}

onMounted(refresh)
</script>

<style scoped>
.family-agreements { margin-top: 4px; }
.section-header { display: flex; align-items: baseline; gap: 12px; margin: 26px 0 16px; }
.section-title { font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); color: var(--color-brand-ink); margin: 0; display: flex; align-items: center; }
.section-title::before { content: "🤝"; margin-right: 8px; font-size: 15px; }
.section-note { font-size: 12px; color: var(--color-text-placeholder); }
.agreement-empty { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 20px; color: var(--color-text-regular); font-size: 14px; }
.agreement-retry { margin-left: 10px; border: 1.5px solid var(--color-border); border-radius: 10px; background: #fff; padding: 4px 14px; font-size: 13px; cursor: pointer; }
.agreement-list { display: flex; flex-direction: column; gap: 12px; }
.agreement-card { display: flex; align-items: center; gap: var(--space-lg); background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: 16px; padding: 18px 24px; }
.agreement-proposed { border-color: rgba(255,149,0,.35); }
.agreement-invalidated, .agreement-rejected { opacity: .75; }
.agreement-main { flex: 1; min-width: 0; }
.agreement-title { font-size: 15px; font-weight: 700; color: var(--color-text-primary); }
.agreement-meta { margin: 4px 0 0; color: var(--color-text-regular); font-size: 12px; }
.agreement-hint { margin: 6px 0 0; font-size: 12px; color: var(--color-text-placeholder); }
.agreement-hint-ok { color: var(--color-secondary-dark); }
.agreement-actions { display: flex; gap: 10px; flex-shrink: 0; }
.agreement-btn { border: 1.5px solid var(--color-border); border-radius: 12px; background: #fff; color: var(--color-text-primary); cursor: pointer; font-size: 13px; font-weight: 700; padding: 8px 16px; }
.agreement-btn:disabled { cursor: wait; opacity: .65; }
.agreement-btn-primary { border: 0; background: linear-gradient(135deg, #8CC63F, var(--color-secondary-dark)); color: #fff; box-shadow: 0 8px 20px rgba(124,181,24,.3); }
.agreement-btn-ghost { color: var(--color-text-placeholder); }
@media (max-width: 768px) { .agreement-card { align-items: flex-start; flex-direction: column; gap: var(--space-sm); } }
</style>
