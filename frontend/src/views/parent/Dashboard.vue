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
      <header class="page-heading">
        <div>
          <h2>{{ overview.child.name }}的学习概览</h2>
          <p>{{ overview.child.gradeName || '未设置年级' }}，查看近 30 天测评和未来 7 天任务。</p>
        </div>
        <label class="child-switcher">
          <span>当前孩子</span>
          <el-select v-model="selectedChildId" @change="loadOverview">
            <el-option v-for="child in children" :key="child.id" :label="child.name" :value="child.id" />
          </el-select>
        </label>
      </header>

      <section class="summary-grid" aria-label="学习摘要">
        <article><strong>{{ overview.summary.pendingTasks }}</strong><span>待完成任务</span></article>
        <article><strong>{{ overview.summary.completedTasks }}</strong><span>已完成任务</span></article>
        <article><strong>{{ overview.summary.recentMicroAssessments }}</strong><span>近 30 天微测</span></article>
        <article><strong>{{ overview.summary.initialMasteryCount }}</strong><span>初步掌握知识点</span></article>
      </section>

      <div class="content-grid">
        <section class="surface task-section">
          <div class="section-heading">
            <div><h3>接下来要做什么</h3><p>任务由学习结果自动生成，也可以由学生自己完成。</p></div>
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

const loading = ref(true)
const error = ref('')
const children = ref<any[]>([])
const selectedChildId = ref<number>()
const overview = ref<any>(null)
const reminderVisible = ref(false)
const activeTask = ref<any>(null)
const sending = ref(false)
const reminder = reactive({ shortcut: 'start_now' as 'start_now' | 'need_help' | 'talk_tonight', message: '' })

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

onMounted(load)
</script>

<style scoped>
.parent-dashboard { max-width: 1180px; color: var(--color-text-primary); }
.page-heading { display: flex; align-items: end; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
.page-heading h2 { margin: 0; font-size: 26px; line-height: 1.25; }
.page-heading p, .section-heading p { margin: 7px 0 0; color: var(--color-text-secondary); font-size: 14px; }
.child-switcher { display: grid; gap: 7px; width: 220px; font-size: 13px; color: var(--color-text-regular); }
.summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
.summary-grid article { padding: 18px 20px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; }
.summary-grid strong { display: block; color: var(--color-primary); font-size: 28px; line-height: 1; }
.summary-grid span { display: block; margin-top: 9px; color: var(--color-text-secondary); font-size: 13px; }
.content-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(300px, .9fr); gap: 18px; align-items: start; }
.surface { background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; padding: 22px; }
.section-heading h3 { margin: 0; font-size: 18px; }
.task-list { margin-top: 18px; }
.task-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 15px; align-items: center; padding: 16px 0; border-bottom: 1px solid var(--color-border-light); }
.task-row:last-child { border-bottom: 0; padding-bottom: 0; }
.task-date { display: grid; place-items: center; min-height: 52px; background: var(--color-primary-bg); border-radius: 10px; color: var(--color-primary-dark); }
.task-date strong { font-size: 20px; line-height: 1; }.task-date span { font-size: 11px; margin-top: 3px; }
.task-copy h4, .weak-list h4 { margin: 0; font-size: 15px; }.task-copy p, .weak-list p { margin: 5px 0 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; }
.task-action { display: flex; align-items: center; gap: 9px; }
.weak-list { margin-top: 15px; }.weak-list article { display: flex; justify-content: space-between; gap: 16px; padding: 14px 0; border-bottom: 1px solid var(--color-border-light); }.weak-list article:last-child { border-bottom: 0; }
.weak-score { text-align: right; white-space: nowrap; }.weak-score strong { display: block; color: var(--color-warning); font-size: 20px; }.weak-score span { color: var(--color-text-placeholder); font-size: 11px; }
.privacy-note, .helper { margin: 18px 0 0; padding: 12px 14px; border-radius: 10px; background: var(--color-bg-page); color: var(--color-text-secondary); font-size: 12px; line-height: 1.6; }
.inline-empty { margin-top: 18px; padding: 28px 16px; text-align: center; color: var(--color-text-secondary); background: var(--color-bg-page); border-radius: 10px; }
.state-panel { max-width: 680px; padding: 40px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 12px; }.state-panel h2 { margin-top: 0; }.state-panel p { color: var(--color-text-secondary); }.state-error { border-color: var(--color-danger-light); }
.reminder-form { display: grid; gap: 20px; }.reminder-form label { display: grid; gap: 9px; font-size: 14px; color: var(--color-text-regular); }.reminder-task { margin: 0; padding: 12px 14px; background: var(--color-primary-bg); border-radius: 10px; }
@media (max-width: 900px) { .summary-grid { grid-template-columns: repeat(2, 1fr); }.content-grid { grid-template-columns: 1fr; }.page-heading { align-items: stretch; flex-direction: column; }.child-switcher { width: 100%; } }
@media (max-width: 600px) { .summary-grid { grid-template-columns: 1fr 1fr; }.task-row { grid-template-columns: 46px minmax(0, 1fr); }.task-action { grid-column: 2; justify-content: flex-start; }.surface { padding: 17px; } }
</style>
