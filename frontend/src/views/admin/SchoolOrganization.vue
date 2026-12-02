<template>
  <div v-if="canManage" class="school-organization">
    <PageHeader title="学校与任职" />

    <div class="organization-grid">
      <section class="organization-panel" aria-labelledby="school-list-heading">
        <div class="panel-heading">
          <h2 id="school-list-heading">学校档案</h2>
          <ElButton type="primary" data-testid="add-school" @click="openSchoolEditor()">新增学校</ElButton>
        </div>
        <form class="search-form" @submit.prevent="searchSchools">
          <ElInput
            v-model="schoolSearch"
            aria-label="搜索学校"
            placeholder="搜索学校名称或编码"
            maxlength="100"
            clearable
            data-testid="school-search"
          />
          <ElButton native-type="submit" data-testid="school-search-submit">搜索</ElButton>
        </form>
        <p v-if="schoolListLoading" class="state-message" role="status">正在读取学校…</p>
        <div v-else-if="schoolListError" class="state-error" role="alert">
          {{ schoolListError }}
          <ElButton link type="primary" @click="loadSchools(schoolPage)">重试</ElButton>
        </div>
        <template v-else>
          <p v-if="!schools.length" class="state-message">{{ appliedSchoolSearch ? '没有匹配的学校。' : '暂无学校档案。' }}</p>
          <ul v-else class="school-list" aria-label="学校列表">
            <li v-for="school in schools" :key="school.id">
              <button
                type="button"
                class="school-option"
                :aria-pressed="selectedSchool?.id === school.id"
                data-testid="school-option"
                @click="selectSchool(school)"
              >
                <span class="school-identity"><strong>{{ school.name }}</strong><small>{{ school.code }}</small></span>
                <ElTag size="small" :type="school.status === 1 ? 'success' : 'info'">{{ school.status === 1 ? '启用' : '停用' }}</ElTag>
              </button>
            </li>
          </ul>
          <nav v-if="schoolPage > 1 || moreSchools" class="pagination" aria-label="学校分页">
            <ElButton :disabled="schoolPage <= 1" @click="loadSchools(schoolPage - 1, true)">上一页</ElButton>
            <span>第 {{ schoolPage }} 页</span>
            <ElButton :disabled="!moreSchools" @click="loadSchools(schoolPage + 1, true)">下一页</ElButton>
          </nav>
        </template>
      </section>

      <section class="organization-panel" aria-labelledby="appointment-heading">
        <template v-if="selectedSchool">
          <div class="panel-heading school-heading">
            <div>
              <h2 id="appointment-heading">{{ selectedSchool.name }}<span> · 教师任职</span></h2>
              <p>{{ selectedSchool.code }} · {{ selectedSchool.status === 1 ? '启用' : '停用' }}</p>
            </div>
            <div class="heading-actions">
              <ElButton data-testid="edit-school" @click="openSchoolEditor(selectedSchool)">编辑学校</ElButton>
              <ElButton
                type="primary"
                :disabled="selectedSchool.status !== 1 || appointmentSaving"
                data-testid="add-appointment"
                @click="openAppointmentEditor()"
              >任命教师</ElButton>
            </div>
          </div>

          <p v-if="appointmentNotice" class="state-message" role="status">{{ appointmentNotice }}</p>
          <p v-if="appointmentWriteError && !appointmentEditorOpen" class="state-error" role="alert">{{ appointmentWriteError }}</p>
          <div v-if="appointmentEditorOpen" class="appointment-editor" aria-labelledby="appointment-editor-heading">
            <h3 id="appointment-editor-heading">{{ appointmentEditorTitle }}</h3>
            <form class="search-form" @submit.prevent="loadTeachers()">
              <ElInput
                v-model="teacherSearch"
                aria-label="搜索教师"
                placeholder="搜索教师姓名或账号"
                maxlength="100"
                clearable
                data-testid="teacher-search"
              />
              <ElButton native-type="submit" :disabled="appointmentSaving" data-testid="teacher-search-submit">搜索教师</ElButton>
            </form>
            <p v-if="teacherListLoading" class="state-message" role="status">正在查找教师…</p>
            <div v-else-if="teacherListError" class="state-error" role="alert">
              {{ teacherListError }}
              <ElButton link type="primary" @click="loadTeachers()">重试</ElButton>
            </div>
            <p v-else-if="!teachers.length" class="state-message">没有匹配的启用教师。</p>
            <form class="appointment-form" @submit.prevent="appointTeacher">
              <label>
                教师
                <select v-model="teacherId" data-testid="teacher-select" :disabled="teacherListLoading || appointmentSaving" required>
                  <option value="" disabled>请选择教师</option>
                  <option v-for="teacher in teachers" :key="teacher.id" :value="String(teacher.id)">
                    {{ teacher.displayName }}（{{ teacher.username }}）
                  </option>
                </select>
              </label>
              <label>
                任职角色
                <select v-model="appointmentRole" data-testid="appointment-role" :disabled="appointmentSaving">
                  <option value="teacher">教师</option>
                  <option value="school_admin">学校管理员</option>
                </select>
              </label>
              <div class="editor-actions">
                <ElButton :disabled="appointmentSaving" @click="closeAppointmentEditor">取消</ElButton>
                <ElButton
                  type="primary"
                  native-type="submit"
                  :loading="appointmentSaving"
                  :disabled="!teacherId || teacherListLoading"
                  data-testid="save-appointment"
                >保存任命</ElButton>
              </div>
            </form>
            <p v-if="appointmentWriteError" class="state-error" role="alert">{{ appointmentWriteError }}</p>
          </div>

          <p v-if="appointmentListLoading" class="state-message" role="status">正在读取教师任职…</p>
          <div v-else-if="appointmentListError" class="state-error" role="alert">
            {{ appointmentListError }}
            <ElButton link type="primary" @click="loadAppointments(appointmentPage)">重试</ElButton>
          </div>
          <template v-else>
            <p v-if="!appointments.length" class="state-message">该校暂无教师任职记录。</p>
            <div v-else class="appointment-table">
              <table aria-label="教师任职列表">
                <thead><tr><th scope="col">教师</th><th scope="col">任职角色</th><th scope="col">状态</th><th scope="col">操作</th></tr></thead>
                <tbody>
                  <tr v-for="appointment in appointments" :key="appointment.teacherId" data-testid="appointment-row">
                    <td><strong>{{ appointment.teacher.displayName }}</strong><small>{{ appointment.teacher.username }}</small></td>
                    <td>{{ appointment.role === 'school_admin' ? '学校管理员' : '教师' }}</td>
                    <td><ElTag size="small" :type="appointment.status === 1 ? 'success' : 'info'">{{ appointment.status === 1 ? '在职' : '离职' }}</ElTag></td>
                    <td>
                      <ElButton
                        v-if="appointment.status === 1"
                        link
                        type="danger"
                        :disabled="appointmentSaving || appointmentEditorOpen"
                        data-testid="leave-appointment"
                        @click="leaveSchool(appointment)"
                      >办理离职</ElButton>
                      <ElButton
                        v-else
                        link
                        type="primary"
                        :disabled="selectedSchool.status !== 1 || appointmentSaving"
                        data-testid="restore-appointment"
                        @click="openAppointmentEditor(appointment)"
                      >恢复任职</ElButton>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <nav v-if="appointmentPage > 1 || moreAppointments" class="pagination" aria-label="任职分页">
              <ElButton :disabled="appointmentPage <= 1" @click="loadAppointments(appointmentPage - 1)">上一页</ElButton>
              <span>第 {{ appointmentPage }} 页</span>
              <ElButton :disabled="!moreAppointments" @click="loadAppointments(appointmentPage + 1)">下一页</ElButton>
            </nav>
          </template>
        </template>
        <template v-else>
          <h2 id="appointment-heading">教师任职</h2>
          <p class="state-message">请选择学校，查看教师任职记录。</p>
        </template>
      </section>
    </div>

    <ElDialog
      v-if="schoolEditorOpen"
      v-model="schoolEditorOpen"
      :title="editingSchoolId === null ? '新增学校' : '编辑学校'"
      :close-on-click-modal="false"
      :close-on-press-escape="!schoolSaving"
      :show-close="!schoolSaving"
      width="min(470px, calc(100vw - 32px))"
    >
      <form class="school-editor" @submit.prevent="saveSchool">
        <label>
          学校名称
          <ElInput v-model="schoolName" aria-label="学校名称" maxlength="100" required :disabled="schoolSaving" data-testid="school-name" />
        </label>
        <label>
          学校编码
          <ElInput v-model="schoolCode" aria-label="学校编码" maxlength="50" required :disabled="schoolSaving" data-testid="school-code" />
        </label>
        <label v-if="editingSchoolId !== null">
          学校状态
          <select v-model="schoolStatus" data-testid="school-status" :disabled="schoolSaving">
            <option :value="1">启用</option>
            <option :value="0">停用</option>
          </select>
        </label>
        <p v-if="schoolWriteError" class="state-error" role="alert">{{ schoolWriteError }}</p>
        <div class="editor-actions">
          <ElButton :disabled="schoolSaving" @click="schoolEditorOpen = false">取消</ElButton>
          <ElButton type="primary" native-type="submit" :loading="schoolSaving" data-testid="save-school">保存学校</ElButton>
        </div>
      </form>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
import { isAxiosError } from 'axios'
import { ElButton, ElDialog, ElInput, ElTag } from 'element-plus'
import { onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'
import PageHeader from '@/components/PageHeader.vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { useAuthStore } from '@/stores/auth'

type RecordStatus = 0 | 1
type AppointmentRole = 'teacher' | 'school_admin'
type School = { id: number; name: string; code: string; status: RecordStatus }
type TeacherOption = { id: number; displayName: string; username: string }
type Appointment = { schoolId: number; teacherId: number; role: AppointmentRole; status: RecordStatus; teacher: TeacherOption }
type Page<T> = { items: T[]; page: number; hasMore: boolean }

const api = '/admin/school-organization'
const auth = useAuthStore()
const canManage = ref(false)
const schools = ref<School[]>([])
const schoolSearch = ref('')
const schoolPage = ref(1)
const moreSchools = ref(false)
const schoolListLoading = ref(false)
const schoolListError = ref('')
const selectedSchool = ref<School | null>(null)
const appointments = ref<Appointment[]>([])
const appointmentPage = ref(1)
const moreAppointments = ref(false)
const appointmentListLoading = ref(false)
const appointmentListError = ref('')
const appointmentNotice = ref('')
const appointmentWriteError = ref('')
const appointmentSaving = ref(false)
const appointmentEditorOpen = ref(false)
const appointmentEditorTitle = ref('任命教师')
const teacherSearch = ref('')
const teachers = ref<TeacherOption[]>([])
const teacherId = ref('')
const appointmentRole = ref<AppointmentRole>('teacher')
const teacherListLoading = ref(false)
const teacherListError = ref('')
const schoolEditorOpen = ref(false)
const editingSchoolId = ref<number | null>(null)
const schoolName = ref('')
const schoolCode = ref('')
const schoolStatus = ref<RecordStatus>(1)
const schoolSaving = ref(false)
const schoolWriteError = ref('')
const appliedSchoolSearch = ref('')
let schoolRead = 0
let appointmentRead = 0
let teacherRead = 0
let selection = 0
let disposed = false

function unwrapped<T>(response: unknown): T {
  const envelope = response as { data?: T } | null
  return (envelope?.data ?? response) as T
}

function sessionCheck() {
  const epoch = captureSessionEpoch()
  return () => !disposed && canManage.value && auth.activeRole === 'admin_super' && isSessionEpochCurrent(epoch)
}

function selectionCheck() {
  const sessionCurrent = sessionCheck()
  const selectedAtStart = selection
  return () => sessionCurrent() && selection === selectedAtStart
}

function searchSchools() {
  appliedSchoolSearch.value = schoolSearch.value.trim()
  void loadSchools(1, true)
}

async function loadSchools(page = 1, chooseFirst = false) {
  const sequence = ++schoolRead
  const currentSession = sessionCheck()
  const current = () => currentSession() && sequence === schoolRead
  if (!current()) return
  if (chooseFirst) selectSchool(null)
  schoolPage.value = page
  schoolListLoading.value = true
  schoolListError.value = ''
  try {
    const result = unwrapped<Page<School>>(await request.get(`${api}/schools`, { params: { query: appliedSchoolSearch.value, page } }))
    if (!current()) return
    schools.value = result.items
    schoolPage.value = result.page
    moreSchools.value = result.hasMore
    const refreshed = result.items.find(school => school.id === selectedSchool.value?.id)
    if (!selectedSchool.value) selectSchool(result.items[0] ?? null)
    else if (refreshed) selectSchool(refreshed)
  } catch {
    if (current()) schoolListError.value = '暂时无法读取学校档案。'
  } finally {
    if (current()) schoolListLoading.value = false
  }
}

function selectSchool(school: School | null) {
  const previousId = selectedSchool.value?.id
  selectedSchool.value = school
  if (school?.id === previousId && school) return
  selection++
  appointments.value = []
  appointmentPage.value = 1
  moreAppointments.value = false
  appointmentListLoading.value = false
  appointmentListError.value = ''
  appointmentNotice.value = ''
  appointmentSaving.value = false
  closeAppointmentEditor()
  if (school) void loadAppointments()
}

async function loadAppointments(page = 1) {
  const school = selectedSchool.value
  if (!school) return
  const sequence = ++appointmentRead
  const currentSelection = selectionCheck()
  const current = () => currentSelection() && sequence === appointmentRead
  if (!current()) return
  appointmentPage.value = page
  appointmentListLoading.value = true
  appointmentListError.value = ''
  try {
    const result = unwrapped<Page<Appointment>>(await request.get(`${api}/schools/${school.id}/appointments`, { params: { page } }))
    if (!current()) return
    appointments.value = result.items
    appointmentPage.value = result.page
    moreAppointments.value = result.hasMore
  } catch {
    if (current()) appointmentListError.value = '暂时无法读取该校的教师任职。'
  } finally {
    if (current()) appointmentListLoading.value = false
  }
}

function openSchoolEditor(school?: School | null) {
  editingSchoolId.value = school?.id ?? null
  schoolName.value = school?.name ?? ''
  schoolCode.value = school?.code ?? ''
  schoolStatus.value = school?.status ?? 1
  schoolWriteError.value = ''
  schoolEditorOpen.value = true
}

async function saveSchool() {
  const current = sessionCheck()
  if (!current() || schoolSaving.value) return
  const name = schoolName.value.trim()
  const code = schoolCode.value.trim()
  if (!name || !code) {
    schoolWriteError.value = '请填写学校名称和编码。'
    return
  }
  const id = editingSchoolId.value
  schoolSaving.value = true
  schoolWriteError.value = ''
  try {
    const response = id === null
      ? await request.post(`${api}/schools`, { name, code })
      : await request.patch(`${api}/schools/${id}`, { name, code, status: schoolStatus.value })
    if (!current()) return
    const school = unwrapped<School>(response)
    schoolEditorOpen.value = false
    selectSchool(school)
    if (school.status === 0 && !appointmentSaving.value) closeAppointmentEditor()
    void loadSchools(id === null ? 1 : schoolPage.value)
  } catch (error) {
    if (!current()) return
    schoolWriteError.value = isAxiosError(error) && error.response?.status === 409
      ? '学校编码已存在，请使用其他编码。'
      : '暂时无法保存学校，请重试。'
  } finally {
    if (current()) schoolSaving.value = false
  }
}

function openAppointmentEditor(appointment?: Appointment) {
  if (selectedSchool.value?.status !== 1 || appointmentSaving.value) return
  appointmentNotice.value = ''
  appointmentWriteError.value = ''
  appointmentEditorOpen.value = true
  appointmentEditorTitle.value = appointment ? '恢复任职' : '任命教师'
  teacherSearch.value = appointment?.teacher.username ?? ''
  teacherId.value = ''
  appointmentRole.value = appointment?.role ?? 'teacher'
  void loadTeachers(appointment?.teacherId)
}

function closeAppointmentEditor() {
  teacherRead++
  appointmentEditorOpen.value = false
  appointmentWriteError.value = ''
  teachers.value = []
  teacherId.value = ''
  teacherListLoading.value = false
  teacherListError.value = ''
}

async function loadTeachers(preferredId?: number) {
  const sequence = ++teacherRead
  const currentSelection = selectionCheck()
  const current = () => currentSelection() && sequence === teacherRead && appointmentEditorOpen.value
  if (!current()) return
  teacherListLoading.value = true
  teacherListError.value = ''
  teachers.value = []
  teacherId.value = ''
  try {
    const result = unwrapped<{ items: TeacherOption[] }>(await request.get(`${api}/teachers`, { params: { query: teacherSearch.value.trim() } }))
    if (!current()) return
    teachers.value = result.items
    if (result.items.some(teacher => teacher.id === preferredId)) teacherId.value = String(preferredId)
  } catch {
    if (current()) teacherListError.value = '暂时无法查找教师。'
  } finally {
    if (current()) teacherListLoading.value = false
  }
}

function appointTeacher() {
  if (selectedSchool.value?.status !== 1 || !teacherId.value) return
  const role = appointmentRole.value
  return writeAppointment(Number(teacherId.value), role)
}

function leaveSchool(appointment: Appointment) {
  if (appointment.schoolId !== selectedSchool.value?.id) return
  return writeAppointment(appointment.teacherId)
}

async function writeAppointment(id: number, role?: AppointmentRole) {
  const school = selectedSchool.value
  const current = selectionCheck()
  if (!school || !current() || appointmentSaving.value) return
  const path = `${api}/schools/${school.id}/appointments/${id}`
  appointmentSaving.value = true
  appointmentNotice.value = ''
  appointmentWriteError.value = ''
  try {
    if (role) await request.put(path, { role })
    else await request.post(`${path}/leave`)
    if (!current()) return
    closeAppointmentEditor()
    appointmentNotice.value = role ? '教师任职已保存。' : '教师已办理离职。'
    void loadAppointments(role ? 1 : appointmentPage.value)
  } catch (error) {
    if (!current()) return
    const status = isAxiosError(error) ? error.response?.status : undefined
    appointmentWriteError.value = role && (status === 400 || status === 404 || status === 409)
      ? '学校或教师当前无法接受任命。请确认学校和教师均已启用。'
      : '暂时无法更新教师任职，请重试。'
  } finally {
    if (current()) appointmentSaving.value = false
  }
}

function resetSession() {
  schoolRead++
  canManage.value = auth.activeRole === 'admin_super' && isSessionEpochCurrent(captureSessionEpoch())
  schools.value = []
  schoolSearch.value = ''
  appliedSchoolSearch.value = ''
  schoolPage.value = 1
  moreSchools.value = false
  schoolListLoading.value = false
  schoolListError.value = ''
  schoolEditorOpen.value = false
  schoolSaving.value = false
  editingSchoolId.value = null
  schoolName.value = ''
  schoolCode.value = ''
  schoolWriteError.value = ''
  selectSchool(null)
  if (canManage.value) void loadSchools()
}

const unsubscribe = subscribeSessionEpoch(resetSession)
onMounted(resetSession)
onUnmounted(() => {
  disposed = true
  unsubscribe()
})
</script>

<style scoped>
.school-organization { padding: 4px 0; }
.organization-grid { display: grid; grid-template-columns: minmax(260px, 320px) minmax(0, 1fr); gap: 20px; align-items: start; }
.organization-panel { min-width: 0; padding: 20px; background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); }
h2, h3 { color: var(--color-brand-ink); margin: 0; line-height: 1.45; }
h2 { font-size: 18px; }
h3 { font-size: 15px; }
.panel-heading, .heading-actions, .search-form, .editor-actions, .pagination { display: flex; gap: 10px; align-items: center; }
.panel-heading { justify-content: space-between; margin-bottom: 14px; }
.heading-actions, .search-form { flex-wrap: wrap; }
.heading-actions .el-button + .el-button, .editor-actions .el-button + .el-button { margin-left: 0; }
.search-form .el-input { width: auto; min-width: 125px; flex: 1 1 140px; }
.school-heading h2 { overflow-wrap: anywhere; }
.school-heading h2 span, .school-heading p, small { color: var(--color-text-secondary); }
.school-heading p { margin: 3px 0 0; font-size: var(--font-size-sm); }
.school-list { list-style: none; padding: 0; margin: 14px 0 0; display: grid; gap: 8px; }
.school-option { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; text-align: left; font: inherit; border: 1px solid var(--color-border); border-radius: var(--radius-button); background: var(--color-bg-card); cursor: pointer; color: var(--color-text-primary); }
.school-option[aria-pressed="true"] { border-color: var(--color-primary); background: var(--color-primary-bg); }
.school-option:hover { border-color: var(--color-primary); }
.school-option:focus-visible, select:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }
.school-identity { min-width: 0; overflow-wrap: anywhere; }
small { display: block; margin-top: 3px; font-size: 12px; }
.state-message { margin: 14px 0 0; color: var(--color-text-secondary); }
.state-error { margin: 12px 0 0; color: var(--color-danger); }
.pagination { justify-content: space-between; margin-top: 14px; color: var(--color-text-secondary); }
.appointment-editor { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 14px; margin: 14px 0; }
.appointment-editor h3 { margin-bottom: 10px; }
.appointment-form { display: flex; align-items: end; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
.appointment-form label { flex: 1 1 145px; min-width: 0; }
.appointment-form label:first-child { flex-basis: 195px; }
label { display: grid; gap: 6px; color: var(--color-text-regular); font-size: var(--font-size-sm); }
select { width: 100%; height: 32px; padding: 0 8px; color: var(--color-text-primary); font: inherit; background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-button); }
select:disabled { opacity: .65; }
.editor-actions { justify-content: flex-end; }
.school-editor { display: grid; gap: 14px; }
.appointment-table { overflow-x: auto; margin-top: 12px; }
table { width: 100%; border-collapse: collapse; font-size: var(--font-size-sm); }
th, td { padding: 10px 8px; text-align: left; border-bottom: 1px solid var(--color-border); }
th { font-weight: 600; color: var(--color-text-secondary); }
td:first-child { overflow-wrap: anywhere; }
th:not(:first-child), td:not(:first-child) { white-space: nowrap; }
@media (max-width: 1050px) {
  .organization-grid { grid-template-columns: minmax(225px, 270px) minmax(0, 1fr); }
  .school-heading { align-items: flex-start; flex-wrap: wrap; }
}
@media (max-width: 680px) {
  .organization-grid { grid-template-columns: 1fr; }
}
</style>
