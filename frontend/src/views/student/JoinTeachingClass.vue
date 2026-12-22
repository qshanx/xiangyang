<template>
  <StudentPageHeader title="加入教学班" description="输入老师分享的邀请码，核对班级后确认加入。">
    <RouterLink class="back-to-classes" to="/student/my-classes">返回我的教学班</RouterLink>
    <form class="card join-card" @submit.prevent="preview">
      <label for="teaching-class-invite-code">邀请码</label>
      <div class="code-row">
        <el-input
          ref="inviteInput"
          id="teaching-class-invite-code"
          v-model="entry"
          autocomplete="off"
          autocapitalize="characters"
          :spellcheck="false"
          :maxlength="40"
          :disabled="joining"
          placeholder="输入或粘贴 20 位邀请码"
        />
        <el-button type="primary" native-type="submit" :loading="previewing" :disabled="joining">
          查看班级
        </el-button>
      </div>
      <p v-if="error" class="invitation-error" role="alert" data-testid="join-class-error">{{ error }}</p>
    </form>

    <section
      v-if="invitation"
      class="card join-card"
      data-testid="join-class-preview"
      aria-labelledby="join-class-name"
      aria-live="polite"
    >
      <h2 id="join-class-name">{{ invitation.name }}</h2>
      <dl class="class-info">
        <div><dt>年级</dt><dd>{{ invitation.gradeName }}</dd></div>
        <div><dt>老师</dt><dd>{{ invitation.teacherName }}</dd></div>
      </dl>
      <p v-if="invitation.joined" class="joined" role="status" data-testid="join-class-success">
        {{ joinedNow ? '已加入该教学班' : '你已在这个教学班' }}
      </p>
      <el-button v-else type="primary" :loading="joining" data-testid="join-class-confirm" @click="confirm">
        确认加入
      </el-button>
    </section>
  </StudentPageHeader>
</template>

<script setup lang="ts">
import { isAxiosError } from 'axios'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { joinTeachingClassInvite, previewTeachingClassInvite, type TeachingClassInvitation } from '@/api/teaching-class-invite'
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import {
  normalizeTeachingClassInvite,
  readTeachingClassInviteHash,
  takePendingTeachingClassInvite,
} from '@/modules/teaching-class-invitation'

const route = useRoute()
const router = useRouter()
const entry = ref(takePendingTeachingClassInvite() ?? '')
const inviteInput = ref<{ focus(): void }>()
onMounted(() => {
  if (window.matchMedia('(min-width: 769px)').matches && !entry.value) inviteInput.value?.focus()
})
const invitation = ref<TeachingClassInvitation | null>(null)
const previewing = ref(false)
const joining = ref(false)
const joinedNow = ref(false)
const error = ref('')
let run = 0

function clearResult() {
  ++run
  invitation.value = null
  previewing.value = false
  joining.value = false
  joinedNow.value = false
  error.value = ''
}

watch(entry, clearResult, { flush: 'sync' })

watch(() => route.hash, (hash) => {
  if (route.name !== 'StudentJoinTeachingClass') return
  const code = readTeachingClassInviteHash(hash)
  if (!code) return
  entry.value = code
  void router.replace({ path: route.path, query: route.query, hash: '' })
}, { immediate: true })

const unsubscribe = subscribeSessionEpoch(() => {
  entry.value = ''
  clearResult()
})
onUnmounted(() => {
  ++run
  unsubscribe()
})

const inviteUnavailable = '邀请码无效或已失效，请向老师确认。'

async function preview() {
  if (previewing.value || joining.value) return
  const code = normalizeTeachingClassInvite(entry.value)
  invitation.value = null
  joinedNow.value = false
  if (!code) {
    error.value = '请输入完整的 20 位邀请码。'
    return
  }

  const currentRun = ++run
  const epoch = captureSessionEpoch()
  const isCurrent = () => currentRun === run && isSessionEpochCurrent(epoch)
  previewing.value = true
  error.value = ''
  try {
    const result = await previewTeachingClassInvite(code)
    if (isCurrent()) invitation.value = result
  } catch (cause) {
    if (isCurrent()) error.value = isAxiosError(cause) && cause.response?.status === 404
      ? inviteUnavailable
      : '暂时无法查看班级，请重试。'
  } finally {
    if (isCurrent()) previewing.value = false
  }
}

async function confirm() {
  const code = normalizeTeachingClassInvite(entry.value)
  const selected = invitation.value
  if (!code || !selected || selected.joined || joining.value) return

  const currentRun = ++run
  const epoch = captureSessionEpoch()
  const isCurrent = () => currentRun === run && isSessionEpochCurrent(epoch)
  joining.value = true
  error.value = ''
  try {
    const result = await joinTeachingClassInvite(code, selected.classId)
    if (isCurrent()) {
      invitation.value = result
      joinedNow.value = true
    }
  } catch (cause) {
    if (!isCurrent()) return
    if (isAxiosError(cause) && cause.response?.status === 404) {
      invitation.value = null
      error.value = inviteUnavailable
    } else {
      error.value = '暂时无法加入班级，请重试。'
    }
  } finally {
    if (isCurrent()) joining.value = false
  }
}
</script>

<style scoped>
.back-to-classes { display: none; }
@media (min-width: 769px) {
  .back-to-classes { display: inline-flex; margin-bottom: 16px; color: var(--color-secondary-dark); font-size: 14px; }
  .card.join-card { color: var(--color-text-primary); border: 1px solid var(--color-border); box-shadow: none; border-radius: 14px; }
  .join-card .el-button { min-height: 40px; }
  .join-card :deep(.el-input__wrapper) { min-height: 40px; }
  .join-card :deep(.el-input__inner) { color: var(--color-text-primary); letter-spacing: .06em; }
  .class-info dd, .join-card label { color: var(--color-text-primary); }
}
.join-card {
  max-width: 600px;
  padding: 24px;
  margin-bottom: 16px;
}

.join-card label {
  display: block;
  margin-bottom: 8px;
  font-weight: var(--font-weight-bold);
}

.code-row {
  display: flex;
  gap: 12px;
}

.join-card h2 {
  margin: 0;
  font-size: 20px;
}

.class-info div {
  display: flex;
  gap: 16px;
  margin: 8px 0;
}

.class-info dt { color: var(--color-text-secondary); }
.class-info dd { margin: 0; }
.invitation-error { color: var(--color-danger); margin-bottom: 0; }
.joined { color: var(--color-success); margin-bottom: 0; }

@media (max-width: 480px) {
  .join-card { padding: 16px; }
  .code-row { flex-direction: column; }
}
</style>
