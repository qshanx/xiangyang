<template>
  <div class="classes-page">
    <!-- ─── List View ─── -->
    <template v-if="!detailClass">
      <el-card class="search-bar">
        <el-form :inline="true">
          <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="班级名称" clearable @keyup.enter="fetchData" style="width:160px" /></el-form-item>
          <el-form-item label="年级"><el-select v-model="search.gradeId" clearable placeholder="全部" @change="fetchData" style="width:140px"><el-option v-for="g in gradeOptions" :key="g.id" :label="g.name" :value="g.id" /></el-select></el-form-item>
          <el-form-item label="状态"><el-select v-model="search.status" clearable placeholder="全部" @change="fetchData" style="width:120px"><el-option label="启用" value="active" /><el-option label="禁用" value="inactive" /></el-select></el-form-item>
          <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
        </el-form>
      <div class="action-bar"><el-button type="primary" @click="openCreateDialog">+ 新建班级</el-button></div>
      </el-card>
      <el-card>
        <el-table :data="list" v-loading="loading" border stripe style="width:100%">
          <el-table-column prop="id" label="ID" width="60" align="center" />
          <el-table-column prop="name" label="班级名称" width="160" />
          <el-table-column prop="gradeName" label="年级" width="100" align="center" />
          <el-table-column prop="schoolYear" label="学年" width="100" align="center" />
          <el-table-column label="学生数" width="80" align="center"><template #default="{ row }">{{ row.studentCount }}</template></el-table-column>
          <el-table-column label="状态" width="80" align="center">
            <template #default="{ row }"><el-tag :type="row.status ? 'success' : 'danger'" size="small">{{ row.status ? '启用' : '禁用' }}</el-tag></template>
          </el-table-column>
          <el-table-column label="创建时间" width="100" align="center"><template #default="{ row }">{{ formatDate(row.createdAt) }}</template></el-table-column>
          <el-table-column label="操作" width="200" align="center" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link size="small" @click="openDetail(row)">查看</el-button>
              <el-button type="primary" link size="small" @click="openEditDialog(row)">编辑</el-button>
              <el-button v-if="row.status" type="danger" link size="small" @click="handleDisable(row)">禁用</el-button>
              <el-button v-else type="success" link size="small" @click="handleEnable(row)">启用</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-model:current-page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
      </el-card>
    </template>

    <!-- ─── Detail View ─── -->
    <template v-else>
      <div class="detail-page">
        <div class="detail-topbar">
          <button class="back-btn" @click="closeDetail">← 返回班级列表</button>
          <div class="detail-actions">
            <el-button type="primary" size="small" @click="openEditDialog(detailClass)">编辑</el-button>
            <el-tag v-if="detailClass.status" type="success">启用</el-tag>
            <el-tag v-else type="danger">禁用</el-tag>
            <span class="student-count">👥 {{ detailClass.studentCount }} 名学生</span>
          </div>
        </div>

        <el-card class="detail-info-card">
          <div class="detail-header">
            <div class="dh-icon">{{ (detailClass.name || '班')[0] }}</div>
            <div class="dh-body">
              
              <p>{{ [detailClass.gradeName, detailClass.schoolYear].filter(Boolean).join(' · ') }}</p>
              <p v-if="detailClass.description" class="dh-desc">{{ detailClass.description }}</p>
            </div>
          </div>
          <ClassSchoolAssignment :key="detailClass.id" :class-id="detailClass.id" />
        </el-card>

        <div class="student-section">
          <div class="student-toolbar">
            <h3>👥 学生列表（{{ detailClass.students.length }}）</h3>
            <el-button size="small" type="primary" @click="showAddStudent = true">+ 添加学生</el-button>
          </div>
          <el-card v-if="detailClass.students.length > 0" class="student-table-card">
            <el-table :data="detailClass.students" border stripe style="width:100%">
              <el-table-column type="index" label="#" width="50" align="center" />
              <el-table-column prop="name" label="姓名" min-width="140" />
              <el-table-column prop="username" label="用户名" width="140" />
              <el-table-column label="加入时间" width="100" align="center"><template #default="{ row }">{{ formatDate(row.joinedAt) }}</template></el-table-column>
              <el-table-column label="操作" width="100" align="center">
                <template #default="{ row }">
                  <el-button type="danger" link size="small" @click="handleRemoveStudent(row)">移除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
          <div v-else class="empty-students">
            <p>暂无学生，点击上方按钮添加</p>
          </div>
        </div>

        <div class="teacher-section">
          <div class="student-toolbar">
            <h3>👩‍🏫 任课老师（{{ boundTeachers.length }}）</h3>
            <el-button size="small" type="primary" @click="openTeacherDialog">+ 分配老师</el-button>
          </div>
          <el-card v-if="boundTeachers.length" class="student-table-card">
            <el-table :data="boundTeachers" border stripe style="width:100%">
              <el-table-column prop="displayName" label="姓名" min-width="140" />
              <el-table-column prop="username" label="账号" min-width="140" />
              <el-table-column label="身份" width="120"><template #default="{ row }">{{ row.role === 'head_teacher' ? '班主任' : `任课老师${row.subjectName ? ` · ${row.subjectName}` : ''}` }}</template></el-table-column>
              <el-table-column label="分配时间" width="180"><template #default="{ row }">{{ formatDate(row.assignedAt) }}</template></el-table-column>
              <el-table-column label="操作" width="100" align="center"><template #default="{ row }"><el-button type="danger" link size="small" @click="removeTeacher(row)">移除</el-button></template></el-table-column>
            </el-table>
          </el-card>
          <div v-else class="empty-students"><p>尚未分配任课老师。分配后，老师才会在教师端看到这个班级并能发布任务。</p></div>
        </div>
      </div>
    </template>

    <!-- ─── Create/Edit Dialog ─── -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑班级' : '新建班级'" width="500px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="班级名称" prop="name"><el-input v-model="form.name" maxlength="100" /></el-form-item>
        <el-form-item label="年级" prop="gradeId"><el-select v-model="form.gradeId" style="width:100%"><el-option v-for="g in gradeOptions" :key="g.id" :label="g.name" :value="g.id" /></el-select></el-form-item>
        <el-form-item label="学年"><el-input v-model="form.schoolYear" maxlength="20" placeholder="如 2026" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="500" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确认</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="teacherDialogVisible" title="分配任课老师" width="500px" :close-on-click-modal="false">
      <el-form label-width="90px">
        <el-form-item label="教师"><el-select v-model="teacherForm.teacherId" filterable placeholder="选择教师账号" style="width:100%"><el-option v-for="teacher in teacherCandidates" :key="teacher.id" :label="`${teacher.displayName}（${teacher.username}）`" :value="teacher.id" /></el-select></el-form-item>
        <el-form-item label="身份"><el-radio-group v-model="teacherForm.role"><el-radio-button label="head_teacher">班主任</el-radio-button><el-radio-button label="subject">任课老师</el-radio-button></el-radio-group></el-form-item>
        <el-form-item v-if="teacherForm.role === 'subject'" label="学科"><el-select v-model="teacherForm.subjectId" placeholder="选择学科" style="width:100%"><el-option v-for="subject in subjectCandidates" :key="subject.id" :label="subject.name" :value="subject.id" /></el-select></el-form-item>
      </el-form>
      <template #footer><el-button @click="teacherDialogVisible=false">取消</el-button><el-button type="primary" :loading="teacherSaving" @click="saveTeacher">确认分配</el-button></template>
    </el-dialog>

    <!-- ─── Add Student Dialog ─── -->
    <el-dialog v-model="showAddStudent" title="添加学生" width="600px" :close-on-click-modal="false">
      <div class="add-student-search">
        <el-input v-model="studentSearch.keyword" placeholder="搜索学生姓名或用户名" clearable @keyup.enter="searchStudents">
          <template #append><el-button @click="searchStudents">搜索</el-button></template>
        </el-input>
      </div>
      <el-table :data="searchResults" v-loading="searching" border stripe style="width:100%;margin-top:12px" max-height="360">
        <el-table-column prop="id" label="ID" width="60" align="center" />
        <el-table-column prop="name" label="姓名" width="140" />
        <el-table-column prop="username" label="用户名" width="140" />
        <el-table-column label="操作" width="100" align="center">
          <template #default="{ row }">
            <el-button v-if="!isInClass(row.id)" type="primary" size="small" @click="addSingleStudent(row)">添加</el-button>
            <el-tag v-else type="info" size="small">已在班</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <p v-if="searchResults.length === 0 && !searching" class="search-hint">请输入姓名或用户名搜索学生</p>
      <template #footer>
        <el-button @click="showAddStudent = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'
import ClassSchoolAssignment from './ClassSchoolAssignment.vue'

// ─── State ───
const list = ref<any[]>([])
const loading = ref(false)
const p = reactive({ page: 1, pageSize: 10, total: 0 })
const search = reactive({ keyword: '', gradeId: undefined as number | undefined, status: '' })

const gradeOptions = ref<any[]>([])

// Detail
const detailClass = ref<any>(null)

// Dialog
const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref<any>(null)
const form = reactive({ name: '', gradeId: undefined as number | undefined, schoolYear: '', description: '' })
const rules = { name: [{ required: true, message: '请输入班级名称' }], gradeId: [{ required: true, message: '请选择年级' }] }
let editingId: number | null = null

// Add student
const showAddStudent = ref(false)
const studentSearch = reactive({ keyword: '' })
const searchResults = ref<any[]>([])
const searching = ref(false)
const boundTeachers = ref<any[]>([])
const teacherCandidates = ref<any[]>([])
const subjectCandidates = ref<any[]>([])
const teacherDialogVisible = ref(false)
const teacherSaving = ref(false)
const teacherForm = reactive({ teacherId: null as number | null, role: 'head_teacher' as 'head_teacher' | 'subject', subjectId: null as number | null })

// ─── Helpers ───
function formatDate(d: string | Date) {
  if (!d) return '—'
  const dt = typeof d === 'string' ? new Date(d) : d
  return dt.toISOString().slice(0, 10)
}

// ─── Data Fetching ───
async function fetchLookups() {
  try {
    const gRes = await request.get('/courses-admin/lookups/grades')
    gradeOptions.value = (gRes as any).data || []
  } catch {}
}

async function fetchData() {
  loading.value = true
  try {
    const res: any = await request.get('/classes', { params: { ...p, ...search } })
    const d = res.data || res
    list.value = d.list || []
    p.total = d.total || 0
  } catch { list.value = []; p.total = 0 }
  loading.value = false
}

async function openDetail(row: any) {
  try {
    const res: any = await request.get('/classes/' + row.id)
    detailClass.value = res.data || res
    await loadBoundTeachers(row.id)
  } catch { ElMessage.error('加载班级详情失败') }
}

async function loadBoundTeachers(classId: number) {
  try {
    const res: any = await request.get(`/classes/${classId}/teachers`)
    boundTeachers.value = res.data || res || []
  } catch { boundTeachers.value = [] }
}

function closeDetail() {
  detailClass.value = null
  boundTeachers.value = []
  fetchData()
}

// ─── CRUD ───
function openCreateDialog() {
  isEdit.value = false
  editingId = null
  Object.assign(form, { name: '', gradeId: undefined, schoolYear: '', description: '' })
  dialogVisible.value = true
}

function openEditDialog(row: any) {
  isEdit.value = true
  editingId = row.id
  Object.assign(form, {
    name: row.name,
    gradeId: row.gradeId,
    schoolYear: row.schoolYear || '',
    description: row.description || '',
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    if (isEdit.value && editingId) {
      await request.patch('/classes/' + editingId, form)
      ElMessage.success('班级已更新')
      dialogVisible.value = false
      if (detailClass.value && detailClass.value.id === editingId) await openDetail(detailClass.value)
    } else {
      await request.post('/classes', form)
      ElMessage.success('班级已创建')
      dialogVisible.value = false
    }
    await fetchData()
  } catch (e: any) {
    ElMessage.error((e as any)?.response?.data?.message || '操作失败')
  }
  submitting.value = false
}

async function handleDisable(row: any) {
  try {
    await request.delete('/classes/' + row.id)
    ElMessage.success('班级已禁用')
    if (detailClass.value?.id === row.id) await openDetail(detailClass.value)
    await fetchData()
  } catch { ElMessage.error('禁用失败') }
}

async function handleEnable(row: any) {
  try {
    await request.patch('/classes/' + row.id, { status: 1 })
    ElMessage.success('班级已启用')
    if (detailClass.value?.id === row.id) await openDetail(detailClass.value)
    await fetchData()
  } catch { ElMessage.error('启用失败') }
}

// ─── Students ───
async function searchStudents() {
  if (!studentSearch.keyword.trim()) { ElMessage.warning('请输入搜索关键词'); return }
  searching.value = true
  try {
    const res: any = await request.get('/users', { params: { keyword: studentSearch.keyword, pageSize: 50 } })
    const data = res.data || res
    const users = data.list || []
    // 只保留学生角色 — 后端会处理，但前端也过滤一下
    searchResults.value = users.filter((u: any) => u.roles?.includes('student') || u.roleNames?.includes('student'))
  } catch { searchResults.value = [] }
  searching.value = false
}

function isInClass(userId: number): boolean {
  return detailClass.value?.students?.some((s: any) => s.id === userId) || false
}

async function addSingleStudent(user: any) {
  if (!detailClass.value || isInClass(user.id)) return
  try {
    await request.post('/classes/' + detailClass.value.id + '/students', { studentIds: [user.id] })
    ElMessage.success('已添加 ' + user.name)
    await openDetail(detailClass.value)
  } catch (e: any) {
    ElMessage.error((e as any)?.response?.data?.message || '添加失败')
  }
}

async function handleRemoveStudent(student: any) {
  try {
    await ElMessageBox.confirm('确定从班级移除「' + student.name + '」？', '确认移除', { confirmButtonText: '确认', cancelButtonText: '取消', type: 'warning' })
  } catch { return }
  if (!detailClass.value) return
  try {
    await request.delete('/classes/' + detailClass.value.id + '/students/' + student.id)
    ElMessage.success('已移除 ' + student.name)
    await openDetail(detailClass.value)
  } catch { ElMessage.error('移除失败') }
}

async function openTeacherDialog() {
  if (!detailClass.value) return
  teacherForm.teacherId = null
  teacherForm.role = 'head_teacher'
  teacherForm.subjectId = null
  try {
    const res: any = await request.get(`/classes/${detailClass.value.id}/teacher-candidates`)
    const data = res.data || res
    teacherCandidates.value = data.teachers || []
    subjectCandidates.value = data.subjects || []
    teacherDialogVisible.value = true
  } catch { ElMessage.error('教师列表暂时无法加载') }
}

async function saveTeacher() {
  if (!detailClass.value || !teacherForm.teacherId) { ElMessage.warning('请选择教师'); return }
  if (teacherForm.role === 'subject' && !teacherForm.subjectId) { ElMessage.warning('请选择学科'); return }
  teacherSaving.value = true
  try {
    await request.post(`/classes/${detailClass.value.id}/teachers`, {
      teacherId: teacherForm.teacherId,
      role: teacherForm.role,
      ...(teacherForm.role === 'subject' ? { subjectId: teacherForm.subjectId } : {}),
    })
    teacherDialogVisible.value = false
    ElMessage.success('教师已分配')
    await loadBoundTeachers(detailClass.value.id)
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '分配失败') }
  teacherSaving.value = false
}

async function removeTeacher(teacher: any) {
  if (!detailClass.value) return
  try {
    await ElMessageBox.confirm(`确定移除教师「${teacher.displayName}」？该教师将立即无法查看此班级任务。`, '确认移除', { type: 'warning' })
    await request.delete(`/classes/${detailClass.value.id}/teachers/${teacher.teacherId}`)
    ElMessage.success('教师已移除')
    await loadBoundTeachers(detailClass.value.id)
  } catch {}
}

// ─── Init ───
onMounted(async () => {
  await fetchLookups()
  await fetchData()
})
</script>

<style scoped>
.classes-page {  }
.search-bar { margin-bottom: 16px; }
.action-bar { margin-bottom: 16px; }

/* Detail view */
.detail-page { max-width: 1000px; }
.detail-topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-md); flex-wrap: wrap; gap: 8px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); transition: all var(--transition-fast); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.detail-actions { display: flex; align-items: center; gap: 8px; }
.student-count { font-size: 13px; color: var(--color-text-secondary); }

.detail-info-card { margin-bottom: var(--space-lg); }
.detail-header { display: flex; gap: var(--space-lg); align-items: center; }
.dh-icon { width: 52px; height: 52px; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: bold; flex-shrink: 0; }
.dh-body h2 { margin: 0 0 2px; font-size: 18px; }
.dh-body p { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
.dh-desc { margin-top: 4px !important; font-size: 12px !important; color: var(--color-text-placeholder) !important; }

.student-section, .teacher-section { margin-bottom: var(--space-lg); }
.student-toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-md); }
.student-toolbar h3 { margin: 0; font-size: 16px; }
.student-table-card { margin-bottom: var(--space-md); }
.empty-students { text-align: center; padding: 40px; color: var(--color-text-secondary); background: var(--color-bg-card); border-radius: var(--radius-lg); }

/* Add student */
.add-student-search { display: flex; gap: 8px; }
.search-hint { text-align: center; color: var(--color-text-secondary); padding: 20px; font-size: 13px; }
</style>
