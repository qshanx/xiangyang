<template>
  <div v-if="desktop" class="class-navigation">
    <RouterLink class="class-back" to="/student/profile"><ArrowLeft aria-hidden="true" />个人中心</RouterLink>
  </div>
  <StudentPageHeader title="我的教学班" class="classes-page">
    <section v-if="showEmpty" class="card class-section class-empty" aria-labelledby="empty-classes-title">
      <svg aria-hidden="true" viewBox="0 0 160 104" width="160" height="104" fill="none">
        <ellipse cx="80" cy="94" rx="72" ry="6" fill="var(--color-secondary-bg)" />
        <circle cx="122" cy="28" r="18" fill="var(--color-primary-light)" opacity=".55" />
        <g stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M8 92h144M19 92V73m122 19V73" />
          <path d="M19 83c-17 0-7-30 0-30s17 30 0 30Zm122 0c-18 0-8-34 0-34s18 34 0 34Z" fill="var(--color-secondary-bg)" />
          <path d="M33 92V46h94v46Z" fill="var(--color-secondary-bg)" />
          <path d="M28 48l6-10h92l6 10Z" fill="var(--color-secondary-light)" />
          <path d="M80 24V5l16 5-16 6" fill="var(--color-primary)" />
          <path d="M58 92V42l22-19 22 19v50Z" fill="var(--color-bg-card)" />
          <path d="M54 44l26-22 26 22" stroke-width="3" />
          <circle cx="80" cy="48" r="8" /><path d="M80 43v5l4 2" />
          <path d="M71 92V71a9 9 0 0 1 18 0v21Zm9 0V72" fill="var(--color-primary-light)" />
          <path d="M41 57h9v9h-9zm0 16h9v9h-9zm69-16h9v9h-9zm0 16h9v9h-9z" fill="var(--color-secondary-bg)" />
        </g>
      </svg>
      <h2 id="empty-classes-title">你还没有加入教学班</h2>
      <p>输入老师分享的邀请码，加入后就能在这里查看班级和教师任务。</p>
      <RouterLink class="class-join" to="/student/join-class"><Plus aria-hidden="true" />加入教学班</RouterLink>
      <p v-if="membershipNotice" role="status">{{ membershipNotice }}</p>
    </section>
    <section v-else class="card class-section" aria-labelledby="active-classes-title">
      <div :class="{ 'section-heading': desktop }">
        <h2 id="active-classes-title">当前班级</h2>
        <RouterLink v-if="desktop" class="class-join" to="/student/join-class"><Plus aria-hidden="true" />加入教学班</RouterLink>
      </div>
      <el-skeleton v-if="classState.status === 'loading'" :rows="2" animated />
      <div v-else-if="classState.status === 'failed'" role="alert">
        <p>教学班暂时无法加载。</p>
        <el-button @click="loadClasses">重试</el-button>
      </div>
      <p v-else-if="classState.items.length === 0" class="empty">你目前没有加入教学班。</p>
      <ul v-else class="class-list">
        <li v-for="item in classState.items" :key="item.id" data-testid="student-teaching-class">
          <div>
            <strong>{{ item.name }}</strong>
            <p>{{ item.gradeName }} · {{ item.teacherName }}</p>
          </div>
          <el-button plain type="danger" :loading="leavingId === item.id" :disabled="leavingId !== null && leavingId !== item.id" @click="leaveClass(item)">退出教学班</el-button>
        </li>
      </ul>
      <p v-if="membershipError" role="alert">{{ membershipError }}</p>
      <p v-if="membershipNotice" role="status">{{ membershipNotice }}</p>
    </section>

    <section v-if="!showEmpty" class="card class-section" aria-labelledby="class-task-title">
      <div class="section-heading">
        <h2 id="class-task-title">教师任务</h2>
        <el-button v-if="taskState.status === 'ready'" plain :disabled="loadingMore" @click="loadTasks()">刷新任务</el-button>
      </div>
      <el-skeleton v-if="taskState.status === 'loading'" :rows="2" animated />
      <div v-else-if="taskState.status === 'failed'" role="alert">
        <p>教师任务暂时无法加载。</p>
        <el-button @click="loadTasks()">重试</el-button>
      </div>
      <p v-else-if="taskState.items.length === 0" class="empty">你还没有收到教学班任务。</p>
      <template v-else>
        <ul class="class-list">
          <li v-for="task in taskState.items" :key="task.taskId" data-testid="student-class-task">
            <div>
              <strong>{{ task.title }}</strong>
              <p><time :datetime="task.scheduledFor">{{ formatDate(task.scheduledFor) }}</time> · {{ taskLabels[task.status] }}</p>
            </div>
            <el-button v-if="task.status === 'pending' && task.canContinue !== false" type="primary" @click="enterTask(task.taskId)">继续学习</el-button>
          </li>
        </ul>
        <el-button v-if="taskState.nextBeforeId !== null" :loading="loadingMore" @click="loadTasks(taskState.nextBeforeId)">查看更多任务</el-button>
        <p v-if="taskPageError" role="alert">更多任务暂时无法加载，请重试。</p>
      </template>
    </section>
  </StudentPageHeader>
</template>

<script setup lang="ts">
import { ElMessageBox } from 'element-plus'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeft, Plus } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import {
  leaveTeachingClass,
  listStudentClassTasks,
  listStudentTeachingClasses,
  type StudentClassTask,
  type StudentTeachingClass,
} from '@/api/teaching-class-membership'
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'

type ListState<T> = { status: 'loading' } | { status: 'failed' } | ({ status: 'ready' } & T)

const router = useRouter()
const classState = ref<ListState<{ items: StudentTeachingClass[] }>>({ status: 'loading' })
const taskState = ref<ListState<{ items: StudentClassTask[]; nextBeforeId: number | null }>>({ status: 'loading' })
const desktopQuery = window.matchMedia('(min-width: 769px)')
const desktop = ref(desktopQuery.matches)
function updateViewport() { desktop.value = desktopQuery.matches }
const showEmpty = computed(() => desktop.value
  && classState.value.status === 'ready' && classState.value.items.length === 0
  && taskState.value.status === 'ready' && taskState.value.items.length === 0)
const leavingId = ref<number | null>(null)
const loadingMore = ref(false)
const taskPageError = ref(false)
const membershipError = ref('')
const membershipNotice = ref('')
const taskLabels: Record<StudentClassTask['status'], string> = {
  pending: '待完成',
  completed: '已完成',
  closed: '已由教师关闭',
}
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' })
let classRun = 0
let taskRun = 0
let active = true

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : '日期暂不可用'
}

async function loadClasses() {
  const epoch = captureSessionEpoch()
  const run = ++classRun
  const current = () => run === classRun && isSessionEpochCurrent(epoch)
  classState.value = { status: 'loading' }
  try {
    const classes = await listStudentTeachingClasses()
    if (current()) classState.value = { status: 'ready', items: classes }
  } catch {
    if (current()) classState.value = { status: 'failed' }
  }
}

async function loadTasks(beforeId?: number) {
  if (loadingMore.value) return
  const previous = taskState.value
  if (beforeId !== undefined && (previous.status !== 'ready' || previous.nextBeforeId !== beforeId)) return
  const epoch = captureSessionEpoch()
  const run = ++taskRun
  const current = () => run === taskRun && isSessionEpochCurrent(epoch)
  if (beforeId === undefined) taskState.value = { status: 'loading' }
  else loadingMore.value = true
  taskPageError.value = false
  try {
    const result = await listStudentClassTasks(beforeId)
    if (current()) {
      taskState.value = {
        status: 'ready',
        items: beforeId !== undefined && previous.status === 'ready' ? [...previous.items, ...result.tasks] : result.tasks,
        nextBeforeId: result.nextBeforeId,
      }
    }
  } catch {
    if (current()) {
      if (beforeId === undefined) taskState.value = { status: 'failed' }
      else taskPageError.value = true
    }
  } finally {
    if (current()) loadingMore.value = false
  }
}

async function leaveClass(item: StudentTeachingClass) {
  if (leavingId.value !== null) return
  const epoch = captureSessionEpoch()
  const current = () => active && isSessionEpochCurrent(epoch)
  leavingId.value = item.id
  membershipNotice.value = ''
  membershipError.value = ''
  try {
    try {
      await ElMessageBox.confirm(
        `退出「${item.name}」后不会再收到这个班的新任务，已有任务和学习记录会保留。`,
        '退出教学班？', { confirmButtonText: '确认退出', cancelButtonText: '取消', type: 'warning' },
      )
    } catch { return }
    if (!current()) return
    await leaveTeachingClass(item.id)
    if (!current()) return
    membershipNotice.value = `已退出「${item.name}」。`
    await loadClasses()
  } catch {
    if (current()) membershipError.value = '退出状态暂时无法确认，请重试。'
  } finally {
    if (current()) leavingId.value = null
  }
}

function enterTask(taskId: number) {
  void router.push({ path: '/student/ai-teacher', query: { taskRef: `daily-task:${taskId}`, from: 'teaching-class' } })
}

const unsubscribe = subscribeSessionEpoch(() => {
  ++classRun
  ++taskRun
  classState.value = { status: 'loading' }
  taskState.value = { status: 'loading' }
  leavingId.value = null
  loadingMore.value = false
  membershipError.value = ''
  membershipNotice.value = ''
})

onMounted(() => {
  desktopQuery.addEventListener('change', updateViewport)
  void loadClasses()
  void loadTasks()
})
onBeforeUnmount(() => {
  desktopQuery.removeEventListener('change', updateViewport)
  active = false
  ++classRun
  ++taskRun
  unsubscribe()
})
</script>

<style scoped>
.class-section { margin-bottom: 18px; padding: 22px; }
.class-section h2 { margin: 0 0 12px; font-size: 19px; }
.section-heading, .class-list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.section-heading h2 { margin: 0; }
.section-heading { margin-bottom: 12px; }
.class-list { list-style: none; margin: 0; padding: 0; }
.class-list li { border-top: 1px solid var(--color-border-light); padding: 14px 0; }
.class-list li strong { display: block; overflow-wrap: anywhere; }
.class-list p, .empty { color: var(--color-text-secondary); margin: 6px 0 0; }
.class-section > [role='alert'] { color: var(--color-danger); }
.class-section > [role='status'] { color: var(--color-success); }
@media (min-width: 769px) {
  .class-navigation, .classes-page { max-width: 860px; margin-inline: auto; }
  .class-back, .class-join { display: flex; align-items: center; gap: 6px; color: var(--color-secondary-dark); font-size: 14px; text-decoration: none; }
  .class-back { width: fit-content; margin-bottom: 14px; min-height: 32px; }
  .class-back:hover { text-decoration: underline; }
  .class-back svg, .class-join svg { width: 16px; height: 16px; }
  .class-join { width: fit-content; min-height: 44px; padding-inline: 18px; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); font-weight: 600; }
  .class-join:hover { background: var(--color-secondary-bg); }
  .class-section { border: 1px solid var(--color-border-light); }
  .class-empty { text-align: center; padding: 40px 24px 44px; }
  .class-empty > svg { display: block; margin: 0 auto 20px; color: var(--color-secondary-dark); }
  .class-empty p { color: var(--color-text-secondary); font-size: 15px; margin: 12px 0; }
  .class-empty .class-join { margin: 24px auto 0; background: var(--color-primary); color: var(--color-text-on-bright); border-color: var(--color-primary); }
  .class-empty .class-join:hover { background: var(--color-primary-dark); }
}
@media (max-width: 520px) {
  .class-section { padding: 16px; }
  .class-list li { flex-wrap: wrap; }
}
</style>
