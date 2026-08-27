<template>
  <main class="parent-dashboard">
    <el-skeleton v-if="loading" :rows="8" animated />

    <div v-else-if="error" class="state-panel state-error">
      <h2>学习数据暂时没有加载出来</h2>
      <p>{{ error }}</p>
      <el-button type="primary" @click="load">重新加载</el-button>
    </div>

    <div v-else-if="children.length === 0" class="state-panel">
      <h2>还没有绑定孩子</h2>
      <p>完成家长与学生账号绑定后，这里会显示任务、测评和知识点状态。</p>
    </div>

    <template v-else-if="overview">
      <!-- ═══ 家书式 HERO ═══ -->
      <header class="p-hero">
        <div class="p-hero-head">
          <span class="kicker">学习家书 · 近 30 天测评 + 未来 7 天任务</span>
          <label class="child-switcher">
            <span>当前孩子</span>
            <el-select v-model="selectedChildId" @change="loadOverview">
              <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
            </el-select>
          </label>
        </div>
        <h1>{{ overview.child.name }}最近<br><em>学得怎么样？</em></h1>
        <p class="lead">{{ overview.child.gradeName || '未设置年级' }} · 数据来自孩子的学习事实，不依据学习时长或在线时间。</p>
        <div class="p-stats">
          <div>
            <div class="p-stat-k">待完成任务</div>
            <div class="p-stat-v p-stat-sun">{{ overview.summary.pendingTasks }}</div>
            <div class="p-stat-n">未来 7 天</div>
          </div>
          <div>
            <div class="p-stat-k">已完成任务</div>
            <div class="p-stat-v">{{ overview.summary.completedTasks }}</div>
            <div class="p-stat-n p-stat-up">稳步推进中</div>
          </div>
          <div>
            <div class="p-stat-k">近 30 天微测</div>
            <div class="p-stat-v">{{ overview.summary.recentMicroAssessments }}</div>
            <div class="p-stat-n">次测评记录</div>
          </div>
          <div>
            <div class="p-stat-k">初步掌握知识点</div>
            <div class="p-stat-v p-stat-green">{{ overview.summary.initialMasteryCount }}</div>
            <div class="p-stat-n">个知识点</div>
          </div>
        </div>
      </header>

      <div class="content-grid">
        <section class="surface task-section">
          <div class="section-heading">
            <div><h3>接下来要做什么</h3><p>任务由学习结果自动生成，也可以由学生自己完成。</p></div>
            <el-button plain size="small" @click="openAgreementDialog">和孩子约定一个时间</el-button>
          </div>

          <div v-if="overview.tasks.length" class="task-list">
            <article v-for="task in overview.tasks" :key="task.id" class="task-row">
              <div class="task-date">
                <strong>{{ dayNumber(task.taskDate) }}</strong>
                <span>{{ monthLabel(task.taskDate) }}</span>
              </div>
              <div class="task-copy">
                <h4>{{ task.title }}</h4>
                <p>{{ task.description || '按计划完成本次学习任务。' }}</p>
              </div>
              <div class="task-action">
                <el-tag :type="task.status === 'completed' ? 'success' : 'warning'" effect="plain">
                  {{ task.status === 'completed' ? '已完成' : '待完成' }}
                </el-tag>
                <el-button v-if="task.status !== 'completed'" plain @click="openReminder(task)">提醒一次</el-button>
              </div>
            </article>
          </div>
          <div v-else class="inline-empty">未来 7 天没有待办任务，先让孩子按自己的节奏学习。</div>
        </section>

        <aside class="surface weak-section">
          <div class="section-heading">
            <div><h3>需要关注的知识点</h3><p>依据微测结果，不依据学习时长或手机在线时间。</p></div>
          </div>
          <div v-if="overview.weakKnowledgePoints.length" class="weak-list">
            <article v-for="point in overview.weakKnowledgePoints" :key="point.id">
              <div><h4>{{ point.name }}</h4><p>{{ point.chapterTitle || '当前章节' }}</p></div>
              <div class="weak-score"><strong>{{ point.latestScore }}</strong><span>最近得分</span></div>
            </article>
          </div>
          <div v-else class="inline-empty">近期没有重复出现的薄弱知识点。</div>
          <p class="privacy-note">{{ overview.privacyBoundary }}</p>
        </aside>
      </div>
    </template>

    <el-dialog v-model="agreementVisible" title="和孩子约定一个学习时间" width="520px">
      <div class="reminder-form">
        <p class="helper" style="margin: 0">从孩子当前真实的学习候选中选择一件，约定经孩子确认后才生效。</p>
        <div v-if="candidatesLoading" class="inline-empty">候选加载中…</div>
        <div v-else-if="candidates.length === 0" class="inline-empty">孩子今天暂时没有可约定的学习候选。</div>
        <label v-else>
          <span>选择要做的事</span>
          <el-radio-group v-model="agreementItemRef" class="candidate-list">
            <label v-for="candidate in candidates" :key="candidate.itemRef" class="candidate-row">
              <el-radio :value="candidate.itemRef">
                <span class="candidate-title">{{ candidate.title }}</span>
                <span class="candidate-desc">{{ candidate.description || '按计划完成。' }}</span>
              </el-radio>
            </label>
          </el-radio-group>
        </label>
        <label>
          <span>约定时间</span>
          <el-date-picker v-model="agreementAt" type="datetime" placeholder="选择时间" style="width: 100%" />
        </label>
      </div>
      <template #footer>
        <el-button @click="agreementVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="proposing"
          :disabled="!agreementItemRef || !agreementAt"
          @click="submitAgreement"
        >发出约定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reminderVisible" title="发送一次学习提醒" width="480px">
      <div v-if="activeTask" class="reminder-form">
        <p class="reminder-task">关联任务：{{ activeTask.title }}</p>
        <label>
          <span>提醒方式</span>
          <el-radio-group v-model="reminder.shortcut">
            <el-radio-button value="start_now">现在开始</el-radio-button>
            <el-radio-button value="need_help">需要帮助吗</el-radio-button>
            <el-radio-button value="talk_tonight">今晚聊聊</el-radio-button>
          </el-radio-group>
        </label>
        <label>
          <span>补充一句话（可选，最多 100 字）</span>
          <el-input v-model="reminder.message" type="textarea" :rows="3" maxlength="100" show-word-limit />
        </label>
        <p class="helper">同一个任务当天只提醒一次，提醒不会进入孩子的 AI 私密问答。</p>
      </div>
      <template #footer>
        <el-button @click="reminderVisible = false">取消</el-button>
        <el-button type="primary" :loading="sending" @click="submitReminder">发送提醒</el-button>
      </template>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getChildLearningOverview, getParentChildren, sendTaskReminder } from '@/api/parent'
import { learningPlanHttpAdapter, newIdempotencyKey } from '@/api/learning-plan'
import type { GuardianActionCandidate } from '@/modules/learning-plan'

const loading = ref(true)
const error = ref('')
const children = ref<any[]>([])
const selectedChildId = ref<number>()
const overview = ref<any>(null)
const reminderVisible = ref(false)
const activeTask = ref<any>(null)
const sending = ref(false)
const reminder = reactive({ shortcut: 'start_now' as 'start_now' | 'need_help' | 'talk_tonight', message: '' })
const agreementVisible = ref(false)
const candidates = ref<GuardianActionCandidate[]>([])
const candidatesLoading = ref(false)
const agreementItemRef = ref('')
const agreementAt = ref<Date | null>(null)
const proposing = ref(false)

function payload<T>(response: any): T { return (response?.data || response) as T }
function date(value: string) { return new Date(value) }
function dayNumber(value: string) { return String(date(value).getDate()).padStart(2, '0') }
function monthLabel(value: string) { return `${date(value).getMonth() + 1}月` }

async function load() {
  loading.value = true
  error.value = ''
  try {
    children.value = payload<any[]>(await getParentChildren())
    if (children.value.length) {
      selectedChildId.value ||= children.value[0].id
      await loadOverview()
    }
  } catch (cause: any) {
    error.value = cause?.response?.data?.message || '请稍后再试。'
  } finally {
    loading.value = false
  }
}

async function loadOverview() {
  if (!selectedChildId.value) return
  overview.value = payload(await getChildLearningOverview(selectedChildId.value))
}

function openReminder(task: any) {
  activeTask.value = task
  reminder.shortcut = 'start_now'
  reminder.message = ''
  reminderVisible.value = true
}

async function submitReminder() {
  if (!selectedChildId.value || !activeTask.value) return
  sending.value = true
  try {
    await sendTaskReminder(selectedChildId.value, activeTask.value.id, reminder)
    ElMessage.success('提醒已发送，孩子可以快捷回复')
    reminderVisible.value = false
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '提醒发送失败')
  } finally {
    sending.value = false
  }
}

async function openAgreementDialog() {
  if (!selectedChildId.value) return
  agreementVisible.value = true
  agreementItemRef.value = ''
  agreementAt.value = null
  candidatesLoading.value = true
  try {
    candidates.value = await learningPlanHttpAdapter.listActionCandidates(selectedChildId.value)
  } catch {
    candidates.value = []
    ElMessage.error('学习候选暂时没有加载出来')
  } finally {
    candidatesLoading.value = false
  }
}

async function submitAgreement() {
  if (!selectedChildId.value || !agreementItemRef.value || !agreementAt.value) return
  proposing.value = true
  try {
    await learningPlanHttpAdapter.proposeFamilyAgreement(
      selectedChildId.value,
      { itemRef: agreementItemRef.value, proposedFor: agreementAt.value.toISOString() },
      newIdempotencyKey('family-agreement-propose'),
    )
    ElMessage.success('约定已发出，等孩子确认后生效')
    agreementVisible.value = false
  } catch (cause: any) {
    ElMessage.error(cause?.response?.data?.message || '约定发送失败，请稍后重试')
  } finally {
    proposing.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.parent-dashboard { max-width: 980px; color: var(--color-text-primary); }

/* ─── 家书式 HERO ─── */
.p-hero { background: linear-gradient(160deg, #F4FAE4, #FFFFFF 60%); border: 1px solid var(--color-border); border-radius: 22px; padding: 34px 38px; margin-bottom: 22px; }
.p-hero-head { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
.kicker { font-size: 12px; letter-spacing: .14em; color: var(--color-secondary-dark); font-weight: var(--font-weight-bold); }
.p-hero h1 { margin: 0; font-size: 30px; line-height: 1.4; font-weight: 900; color: var(--color-brand-ink); }
.p-hero h1 em { font-style: normal; color: var(--color-secondary-dark); }
.p-hero .lead { font-size: 14px; color: var(--color-text-regular); margin-top: 10px; }
.child-switcher { display: grid; gap: 7px; width: 200px; font-size: 13px; color: var(--color-text-regular); flex-shrink: 0; }
.p-stats { display: grid; grid-template-columns: repeat(4, 1fr); margin-top: 26px; border-top: 1px solid var(--color-border); }
.p-stats > div { padding: 18px 16px 2px; border-left: 1px solid var(--color-border); }
.p-stats > div:first-child { border-left: 0; padding-left: 0; }
.p-stat-k { font-size: 12px; color: var(--color-text-regular); }
.p-stat-v { font-size: 30px; font-weight: 800; margin-top: 8px; color: var(--color-brand-ink); font-variant-numeric: tabular-nums; line-height: 1; }
.p-stat-v.p-stat-sun { color: var(--color-primary-dark); }
.p-stat-v.p-stat-green { color: var(--color-secondary-dark); }
.p-stat-n { font-size: 12px; color: var(--color-text-secondary); margin-top: 6px; }
.p-stat-n.p-stat-up { color: var(--color-secondary-dark); font-weight: 600; }
.content-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(300px, .9fr); gap: 18px; align-items: start; }
.surface { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: 22px; }
.section-heading h3 { margin: 0; font-size: 18px; color: var(--color-brand-ink); }
.section-heading h3::before { content: "🌱"; margin-right: 8px; font-size: 15px; }
.section-heading p { margin: 7px 0 0; color: var(--color-text-secondary); font-size: 14px; }
.task-list { margin-top: 18px; }
.task-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 15px; align-items: center; padding: 16px 0; border-bottom: 1px solid var(--color-border-light); }
.task-row:last-child { border-bottom: 0; padding-bottom: 0; }
.task-date { display: grid; place-items: center; min-height: 52px; background: var(--color-primary-bg); border-radius: 12px; color: var(--color-primary-dark); }
.task-date strong { font-size: 20px; line-height: 1; }.task-date span { font-size: 11px; margin-top: 3px; }
.task-copy h4, .weak-list h4 { margin: 0; font-size: 15px; }.task-copy p, .weak-list p { margin: 5px 0 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; }
.task-action { display: flex; align-items: center; gap: 9px; }
.weak-section { border-left: 4px solid var(--color-secondary); }
.weak-list { margin-top: 15px; }.weak-list article { display: flex; justify-content: space-between; gap: 16px; padding: 14px 0; border-bottom: 1px solid var(--color-border-light); }.weak-list article:last-child { border-bottom: 0; }
.weak-score { text-align: right; white-space: nowrap; }.weak-score strong { display: block; color: var(--color-primary-dark); font-size: 20px; }.weak-score span { color: var(--color-text-placeholder); font-size: 11px; }
.privacy-note, .helper { margin: 18px 0 0; padding: 12px 14px; border-radius: 10px; background: var(--color-bg-page); color: var(--color-text-secondary); font-size: 12px; line-height: 1.6; }
.inline-empty { margin-top: 18px; padding: 28px 16px; text-align: center; color: var(--color-text-secondary); background: var(--color-bg-page); border-radius: 10px; }
.state-panel { max-width: 680px; padding: 40px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; }.state-panel h2 { margin-top: 0; }.state-panel p { color: var(--color-text-secondary); }.state-error { border-color: var(--color-danger-light); }
.reminder-form { display: grid; gap: 20px; }.reminder-form label { display: grid; gap: 9px; font-size: 14px; color: var(--color-text-regular); }.reminder-task { margin: 0; padding: 12px 14px; background: var(--color-primary-bg); border-radius: 10px; }
.candidate-list { display: grid; gap: 10px; }
.candidate-row { display: block; }
.candidate-row :deep(.el-radio) { height: auto; align-items: flex-start; padding: 10px 12px; border: 1px solid var(--color-border); border-radius: 10px; width: 100%; margin-right: 0; }
.candidate-row :deep(.el-radio__label) { display: grid; gap: 3px; }
.candidate-title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }
.candidate-desc { font-size: 12px; color: var(--color-text-secondary); }
@media (max-width: 900px) { .p-stats { grid-template-columns: repeat(2, 1fr); row-gap: 18px; }.p-stats > div:nth-child(3) { border-left: 0; padding-left: 0; }.content-grid { grid-template-columns: 1fr; }.p-hero-head { align-items: stretch; flex-direction: column; }.child-switcher { width: 100%; } }
@media (max-width: 600px) { .task-row { grid-template-columns: 46px minmax(0, 1fr); }.task-action { grid-column: 2; justify-content: flex-start; }.surface { padding: 17px; }.p-hero { padding: 24px 22px; }.p-hero h1 { font-size: 24px; } }
</style>
