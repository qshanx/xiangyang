<template>
  <StudentPageHeader title="我的教学班">
    <section class="card class-section" aria-labelledby="active-classes-title">
      <h2 id="active-classes-title">当前班级</h2>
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

    <section class="card class-section" aria-labelledby="class-task-title">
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
import { onBeforeUnmount, onMounted, ref } from 'vue'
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
  void loadClasses()
  void loadTasks()
})
onBeforeUnmount(() => {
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
@media (max-width: 520px) {
  .class-section { padding: 16px; }
  .class-list li { flex-wrap: wrap; }
}
</style>
