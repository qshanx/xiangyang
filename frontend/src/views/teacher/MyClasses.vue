<template>
  <main class="my-classes-page">

    <section class="card toolbar">
      <p>新建班级后，你会自动成为班主任；学生加入后即可向全班派发任务。</p>
      <el-button type="primary" @click="createDialog = true">新建班级</el-button>
    </section>

    <section v-if="loading" class="card state-card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="classes.length === 0" class="card state-card">
      <h2>还没有班级</h2>
      <p>先新建一个班级，再搜索并加入已有学生。</p>
    </section>
    <template v-else>
      <nav class="class-tabs" aria-label="选择我的班级">
        <button v-for="item in classes" :key="item.id" :class="{ active: item.id === selectedId }" @click="selectedId = item.id">{{ item.name }} · {{ item.students.length }} 人</button>
      </nav>
      <section v-if="selectedClass" class="card class-detail">
        <div class="heading">
          <div><p class="eyebrow">{{ selectedClass.gradeName }}</p><h2>{{ selectedClass.name }}</h2></div>
          <div class="class-actions">
            <el-button v-if="selectedClass.canInvite" data-testid="class-invite-open" @click="openInvitation">
              共享邀请码
            </el-button>
            <el-button type="primary" @click="goToTasks">进入班级任务</el-button>
          </div>
        </div>
        <div class="roster">
          <div class="section-heading"><h3>班级学生（{{ selectedClass.students.length }}）</h3></div>
          <p v-if="selectedClass.students.length === 0" class="empty">还没有学生，请在下方直接加入。</p>
          <ul v-else class="student-list">
            <li v-for="student in selectedClass.students" :key="student.id" data-testid="teaching-class-roster-row">
              <div><strong>{{ student.name }}</strong><span>{{ student.username }}</span></div>
              <el-button
                v-if="selectedClass.canRemove"
                plain type="danger" size="small"
                :loading="removingStudent === student.id"
                :disabled="removingStudent !== null && removingStudent !== student.id"
                @click="removeStudent(student)"
              >移除学生</el-button>
            </li>
          </ul>
        </div>
        <div class="invite">
          <h3>加入已有学生</h3>
          <div class="search-row"><el-input v-model.trim="keyword" placeholder="输入学生姓名或用户名" @keyup.enter="searchStudents" /><el-button @click="searchStudents">搜索</el-button></div>
          <p v-if="searching" class="empty">正在搜索…</p>
          <p v-else-if="searched && candidates.length === 0" class="empty">没有找到可加入的学生。</p>
          <ul v-else class="student-list candidates"><li v-for="student in candidates" :key="student.id"><div><strong>{{ student.name }}</strong><span>{{ student.username }}</span></div><el-button size="small" :disabled="isInClass(student.id)" @click="addStudent(student.id)">{{ isInClass(student.id) ? '已在班' : '加入班级' }}</el-button></li></ul>
        </div>
      </section>
    </template>

    <el-dialog v-model="invitationDialog" title="共享邀请码" class="class-invite-dialog" width="min(420px, calc(100vw - 32px))">
      <p v-if="invitationLoading" role="status">正在加载邀请码…</p>
      <template v-else-if="invitationCode">
        <p class="invite-class-name">{{ selectedClass?.name }}</p>
        <p>学生可在「加入教学班」输入邀请码，也可用手机相机扫码后确认加入。</p>
        <div class="invite-code-row">
          <code data-testid="class-invite-code">{{ invitationCode }}</code>
          <el-button data-testid="class-invite-copy" @click="copyInvitation">复制</el-button>
        </div>
        <img v-if="invitationQr" :src="invitationQr" alt="加入教学班二维码" width="224" height="224" data-testid="class-invite-qr" />
      </template>
      <p v-if="invitationError" role="alert">{{ invitationError }}</p>
    </el-dialog>

    <el-dialog v-model="createDialog" title="新建班级" width="420px" :close-on-click-modal="false">
      <el-form label-position="top"><el-form-item label="班级名称" required><el-input v-model.trim="form.name" placeholder="例如：三年级一班" /></el-form-item><el-form-item label="年级" required><el-select v-model="form.gradeId" placeholder="选择年级" style="width:100%"><el-option v-for="grade in grades" :key="grade.id" :label="grade.name" :value="grade.id" /></el-select></el-form-item></el-form>
      <template #footer><el-button @click="createDialog = false">取消</el-button><el-button type="primary" :loading="creating" @click="createClass">创建并开始拉学生</el-button></template>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'
import { getTeachingClassInvite } from '@/api/teaching-class-invite'
import { removeTeachingClassMember } from '@/api/teaching-class-membership'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { teachingClassJoinPath } from '@/modules/teaching-class-invitation'

type Student = { id: number; name: string; username: string }
type ClassItem = { id: number; name: string; gradeName: string; students: Student[]; canInvite?: boolean; canRemove?: boolean }

const router = useRouter()
const loading = ref(true)
const classes = ref<ClassItem[]>([])
const selectedId = ref<number | null>(null)
const grades = ref<Array<{ id: number; name: string }>>([])
const createDialog = ref(false)
const creating = ref(false)
const form = reactive({ name: '', gradeId: null as number | null })
const keyword = ref('')
const candidates = ref<Student[]>([])
const searching = ref(false)
const searched = ref(false)
const removingStudent = ref<number | null>(null)
let classesRun = 0
let active = true
const selectedClass = computed(() => classes.value.find(item => item.id === selectedId.value) ?? classes.value[0] ?? null)

const invitationDialog = ref(false)
const invitationLoading = ref(false)
const invitationCode = ref('')
const invitationQr = ref('')
const invitationError = ref('')
let invitationRun = 0

watch([() => selectedClass.value?.id, () => selectedClass.value?.canInvite], () => {
  invitationDialog.value = false
}, { flush: 'sync' })
watch(invitationDialog, (open) => {
  if (open) return
  ++invitationRun
  invitationLoading.value = false
  invitationCode.value = ''
  invitationQr.value = ''
  invitationError.value = ''
}, { flush: 'sync' })
async function openInvitation() {
  const selected = selectedClass.value
  if (!selected?.canInvite) return

  const currentRun = ++invitationRun
  const epoch = captureSessionEpoch()
  const isCurrent = () => currentRun === invitationRun && isSessionEpochCurrent(epoch)
  invitationError.value = ''
  invitationDialog.value = true
  invitationLoading.value = true
  try {
    const { code } = await getTeachingClassInvite(selected.id)
    if (!isCurrent()) return
    invitationCode.value = code
    invitationLoading.value = false
  } catch {
    if (isCurrent()) {
      invitationLoading.value = false
      invitationError.value = '暂时无法获取邀请码，请关闭后重试。'
    }
    return
  }

  try {
    const { default: QRCode } = await import('qrcode')
    if (!isCurrent()) return
    const url = new URL(teachingClassJoinPath, window.location.origin)
    url.hash = `invite=${invitationCode.value}`
    const image = await QRCode.toDataURL(url.href, { width: 224 })
    if (isCurrent()) invitationQr.value = image
  } catch {
    if (isCurrent()) invitationError.value = '二维码暂时不可用，可以分享邀请码。'
  }
}

async function copyInvitation() {
  try {
    await navigator.clipboard.writeText(invitationCode.value)
    ElMessage.success('邀请码已复制')
  } catch {
    ElMessage.warning('复制失败，请选中邀请码手动复制')
  }
}

const body = (response: any) => response?.data ?? response

async function refreshClasses(preferredId?: number) {
  const epoch = captureSessionEpoch()
  const run = ++classesRun
  const current = () => active && run === classesRun && isSessionEpochCurrent(epoch)
  loading.value = true
  try {
    const result = body(await request.get('/teacher/class-setup/classes')) as ClassItem[]
    if (!current()) return
    classes.value = result
    selectedId.value = result.some(item => item.id === preferredId) ? preferredId! : result[0]?.id ?? null
  } catch {
    if (!current()) return
    classes.value = []
    selectedId.value = null
    ElMessage.error('我的班级暂时无法加载')
  } finally {
    if (current()) loading.value = false
  }
}

async function createClass() {
  if (!form.name || !form.gradeId) { ElMessage.warning('请填写班级名称并选择年级'); return }
  creating.value = true
  try {
    const created = body(await request.post('/teacher/class-setup/classes', form)) as { id: number }
    createDialog.value = false
    form.name = ''; form.gradeId = null
    await refreshClasses(created.id)
    ElMessage.success('班级已创建，现在可以加入学生')
  } catch (error: any) { ElMessage.error(error?.response?.data?.message || '班级创建失败') }
  creating.value = false
}

async function searchStudents() {
  if (!keyword.value) { ElMessage.warning('请输入学生姓名或用户名'); return }
  searching.value = true; searched.value = true
  try { candidates.value = body(await request.get('/teacher/class-setup/students', { params: { keyword: keyword.value } })) } catch { candidates.value = []; ElMessage.error('学生搜索失败') }
  searching.value = false
}

function isInClass(studentId: number) { return selectedClass.value?.students.some(student => student.id === studentId) ?? false }

async function addStudent(studentId: number) {
  if (!selectedClass.value) return
  try {
    await request.post(`/teacher/class-setup/classes/${selectedClass.value.id}/students`, { studentIds: [studentId] })
    await refreshClasses(selectedClass.value.id)
    ElMessage.success('学生已加入班级')
  } catch (error: any) { ElMessage.error(error?.response?.data?.message || '加入班级失败') }
}

async function removeStudent(student: Student) {
  const target = selectedClass.value
  if (!target?.canRemove || removingStudent.value !== null) return
  const epoch = captureSessionEpoch()
  const current = () => active && isSessionEpochCurrent(epoch)
  removingStudent.value = student.id
  try {
    try {
      await ElMessageBox.confirm(
        `从「${target.name}」移除「${student.name}」？学生已有的学习记录和任务会保留。`,
        '移除学生？', { confirmButtonText: '确认移除', cancelButtonText: '取消', type: 'warning' },
      )
    } catch { return }
    if (!current() || selectedClass.value?.id !== target.id) return
    await removeTeachingClassMember(target.id, student.id)
    if (!current()) return
    classes.value = classes.value.map(item => item.id === target.id
      ? { ...item, students: item.students.filter(member => member.id !== student.id) }
      : item)
    ElMessage.success('学生已移除')
  } catch {
    if (current()) ElMessage.error('移除状态暂时无法确认，请重试')
  } finally {
    if (current()) removingStudent.value = null
  }
}

function goToTasks() { if (selectedClass.value) void router.push(`/teacher/tasks?classId=${selectedClass.value.id}`) }

const unsubscribe = subscribeSessionEpoch(() => {
  invitationDialog.value = false
  ++classesRun
  classes.value = []
  selectedId.value = null
  candidates.value = []
  removingStudent.value = null
})

onMounted(async () => {
  const epoch = captureSessionEpoch()
  try {
    const result = body(await request.get('/teacher/class-setup/grades'))
    if (active && isSessionEpochCurrent(epoch)) grades.value = result
  } catch {
    if (active && isSessionEpochCurrent(epoch)) ElMessage.error('年级列表暂时无法加载')
  }
  if (active && isSessionEpochCurrent(epoch)) await refreshClasses()
})
onBeforeUnmount(() => {
  ++invitationRun
  active = false
  unsubscribe()
})
</script>

<style scoped>
.toolbar,.class-detail,.state-card { padding: 24px; }.toolbar,.heading,.search-row,.student-list li,.candidates li { display: flex; align-items: center; justify-content: space-between; gap: 16px; }.toolbar p,.empty,.student-list span { color: var(--color-text-secondary); margin: 0; }.state-card { text-align: center; }.class-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0; }.class-tabs button { border: 0; border-radius: var(--radius-button); background: var(--color-bg-secondary); color: var(--color-text-regular); cursor: pointer; padding: 9px 14px; }.class-tabs button.active { background: var(--gradient-green); color: #fff; }.eyebrow { color: var(--color-secondary-dark); font-size: 12px; font-weight: var(--font-weight-bold); letter-spacing: .1em; margin: 0; }.heading h2 { color: var(--color-brand-ink); margin: 4px 0 0; }.roster,.invite { border-top: 1px solid var(--color-border); margin-top: 22px; padding-top: 20px; }.section-heading h3,.invite h3 { color: var(--color-brand-ink); margin: 0 0 12px; }.student-list { list-style: none; margin: 0; padding: 0; }.student-list li { border-top: 1px solid var(--color-border-light); padding: 12px 0; }.student-list strong,.student-list span { display: block; }.search-row { max-width: 520px; margin-bottom: 8px; }@media (max-width: 640px) { .toolbar,.heading,.search-row { align-items: stretch; flex-direction: column; } }

.class-actions, .invite-code-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.class-actions .el-button + .el-button { margin-left: 0; }
.invite-class-name { color: var(--color-text-primary); font-weight: var(--font-weight-bold); }
.invite-code-row code { font-size: 16px; overflow-wrap: anywhere; }
.class-invite-dialog img { display: block; max-width: 100%; height: auto; margin: 12px auto 0; }
</style>
