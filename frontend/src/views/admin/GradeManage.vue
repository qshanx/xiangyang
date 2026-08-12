<template>
<div class="teacher-page">
  <PageHeader title="年级管理" description="管理年级信息和学生年级归属" />

    <div class="left-panel">
      <div class="panel-header">
        <h3>📚 年级列表</h3>
        <el-button type="primary" size="small" @click="openDialog()">+ 新增</el-button>
      </div>
      <div class="grade-list" v-loading="loading">
        <div v-for="g in list" :key="g.id" class="grade-item" :class="{active: selectedGrade?.id === g.id}" @click="selectGrade(g)">
          <div class="gi-top">
            <span class="gi-name">{{ g.name }}</span>
            <span class="gi-count">{{ g.studentCount || 0 }}人</span>
          </div>
          <div class="gi-meta">
            <span>{{ g.code }}</span>
            <el-tag :type="g.isActive ? 'success' : 'danger'" size="small">{{ g.isActive ? '启用' : '禁用' }}</el-tag>
          </div>
          <div class="gi-actions">
            <el-button link size="small" @click.stop="openDialog(g)">编辑</el-button>
            <el-button link size="small" :type="g.isActive ? 'warning' : 'success'" @click.stop="handleToggle(g)">{{ g.isActive ? '禁用' : '启用' }}</el-button>
            <el-popconfirm title="确认永久删除此年级？" @confirm.stop="handleDelete(g)">
              <template #reference><el-button link type="danger" size="small" @click.stop>删除</el-button></template>
            </el-popconfirm>
          </div>
        </div>
        <div v-if="list.length === 0" class="empty-minor">暂无年级数据</div>
      </div>
    </div>

    <div class="right-panel">
      <template v-if="selectedGrade">
        <div class="panel-header">
          <h3>🎯 当前年级：{{ selectedGrade.name }}</h3>
          <span class="student-count-label">学生人数：{{ selectedGrade.studentCount || 0 }}人</span>
        </div>

        <div class="student-toolbar">
          <el-input v-model="studentSearch" placeholder="搜索学生姓名/用户名/手机号" clearable style="width:300px" />
          <div style="margin-left:auto;display:flex;gap:8px">
            <span v-if="selectedStudentIds.length > 0" style="line-height:32px;font-size:13px;color:var(--color-text-secondary)">已选 {{ selectedStudentIds.length }} 人</span>
            <el-button type="primary" size="small" @click="openAddDialog">+ 添加学生</el-button>
            <el-button type="danger" size="small" :disabled="selectedStudentIds.length === 0" @click="batchRemoveStudents">移出年级</el-button>
          </div>
        </div>

        <div class="student-list" v-loading="studentLoading">
          <div v-if="filteredGradeStudents.length === 0" class="empty-minor">该年级暂无学生，点击「+ 添加学生」添加</div>
          <div v-for="s in filteredGradeStudents" :key="s.id" class="student-item" :style="{background: selectedStudentIds.includes(s.id) ? '#ECF5FF' : 'transparent'}">
            <el-checkbox v-model="s._checked" @change="onStudentCheck(s)" />
            <div class="si-info">
              <span class="si-name">{{ s.name }}</span>
              <span class="si-username">{{ s.username }}</span>
              <span v-if="s.phone" class="si-phone">{{ s.phone }}</span>
            </div>
            <span class="si-grade" v-if="s.currentGradeName">当前：{{ s.currentGradeName }}</span>
            <el-tag type="success" size="small">已在本年级</el-tag>
          </div>
        </div>
      </template>
      <div v-else class="empty-minor" style="height:100%;display:flex;align-items:center;justify-content:center;font-size:16px">
        请从左侧选择一个年级
      </div>
    </div>

    <!-- Add Student Dialog -->
    <el-dialog v-model="showAddDialog" :title="'添加学生到 ' + selectedGrade?.name" width="600px" :close-on-click-modal="false">
      <div style="margin-bottom:12px">
        <el-input v-model="addStudentSearch" placeholder="搜索姓名/用户名/手机号" clearable style="width:300px" />
        <span style="margin-left:12px;font-size:13px;color:var(--color-text-secondary)">共 {{ availableStudents.length }} 名可添加学生，已选 {{ addSelectedIds.length }} 人</span>
      </div>
      <div v-if="filteredAvailableStudents.length === 0" class="empty-minor">全部学生已在本年级</div>
      <div v-else style="max-height:400px;overflow-y:auto;border:1px solid var(--color-border-light);border-radius:6px">
        <div v-for="s in filteredAvailableStudents" :key="'add-'+s.id" class="student-item" :style="{background: addSelectedIds.includes(s.id) ? '#ECF5FF' : 'transparent'}">
          <el-checkbox :checked="addSelectedIds.includes(s.id)" @change="toggleAddStudent(s.id)" />
          <div class="si-info">
            <span class="si-name">{{ s.name }}</span>
            <span class="si-username">{{ s.username }}</span>
            <span v-if="s.phone" class="si-phone">{{ s.phone }}</span>
          </div>
          <span class="si-grade" v-if="s.currentGradeId">当前：{{ s.currentGradeName || '其他年级' }}</span>
          <span v-else class="si-grade">未分配年级</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="showAddDialog=false">取消</el-button>
        <el-button type="primary" @click="confirmAddStudents" :loading="studentSaving">添加 {{ addSelectedIds.length }} 名学生</el-button>
      </template>
    </el-dialog>

    <!-- Create/Edit Dialog (unchanged) -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑年级' : '新增年级'" width="420px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="编码" prop="code"><el-input v-model="form.code" :disabled="isEdit" /></el-form-item>
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" /></el-form-item>
        <el-form-item label="状态" v-if="isEdit"><el-switch v-model="form.isActive" :active-value="1" :inactive-value="0" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialogVisible=false">取消</el-button><el-button type="primary" @click="handleSubmit">确认</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'

// ─── State ───
const list = ref<any[]>([])
const loading = ref(false)
const selectedGrade = ref<any>(null)
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<any>(null)
const form = reactive({ code: '', name: '', sortOrder: 0, isActive: 1 })
const rules = { code: [{ required: true, message: '请输入编码' }], name: [{ required: true, message: '请输入名称' }] }

// Student panel
const studentLoading = ref(false)
const gradeStudents = ref<any[]>([])
const selectedStudentIds = ref<number[]>([])
const studentSearch = ref('')

// Add dialog
const showAddDialog = ref(false)
const studentSaving = ref(false)
const availableStudents = ref<any[]>([])
const addStudentSearch = ref('')
const addSelectedIds = ref<number[]>([])

// ─── Computed ───
const filteredGradeStudents = computed(() => {
  const kw = studentSearch.value.trim().toLowerCase()
  if (!kw) return gradeStudents.value
  return gradeStudents.value.filter((s: any) =>
    s.name.toLowerCase().includes(kw) ||
    (s.username && s.username.toLowerCase().includes(kw)) ||
    (s.phone && s.phone.includes(kw))
  )
})

const filteredAvailableStudents = computed(() => {
  const kw = addStudentSearch.value.trim().toLowerCase()
  if (!kw) return availableStudents.value
  return availableStudents.value.filter((s: any) =>
    s.name.toLowerCase().includes(kw) ||
    (s.username && s.username.toLowerCase().includes(kw)) ||
    (s.phone && s.phone.includes(kw))
  )
})

// ─── Grade List ───
onMounted(() => fetchData())

async function fetchData() {
  loading.value = true
  try {
    const res: any = await request.get('/grades', { params: { pageSize: 50 } })
    const d = res.data || res
    list.value = d.list || []
  } catch {}
  loading.value = false
}

async function selectGrade(g: any) {
  selectedGrade.value = g
  selectedStudentIds.value = []
  studentSearch.value = ''
  await loadGradeStudents()
}

async function loadGradeStudents() {
  if (!selectedGrade.value?.id) return
  studentLoading.value = true
  try {
    const res: any = await request.get('/grades/' + selectedGrade.value.id + '/students')
    const d = res.data || res
    const raw = Array.isArray(d) ? d : d.list || d.data || []
    gradeStudents.value = raw.map((s: any) => ({
      ...s,
      _checked: false,
    }))
    // Update the student count
    selectedGrade.value.studentCount = raw.length
  } catch { gradeStudents.value = [] }
  studentLoading.value = false
}

function onStudentCheck(s: any) {
  if (s._checked) {
    if (!selectedStudentIds.value.includes(s.id)) selectedStudentIds.value.push(s.id)
  } else {
    const idx = selectedStudentIds.value.indexOf(s.id)
    if (idx >= 0) selectedStudentIds.value.splice(idx, 1)
  }
}

// ─── Add/Remove Students ───
async function openAddDialog() {
  showAddDialog.value = true
  addSelectedIds.value = []
  addStudentSearch.value = ''
  if (!selectedGrade.value?.id) return
  try {
    const res: any = await request.get('/grades/' + selectedGrade.value.id + '/available-students')
    const d = res.data || res
    availableStudents.value = Array.isArray(d) ? d : d.list || d.data || []
  } catch { availableStudents.value = [] }
}

function toggleAddStudent(id: number) {
  const idx = addSelectedIds.value.indexOf(id)
  if (idx >= 0) addSelectedIds.value.splice(idx, 1)
  else addSelectedIds.value.push(id)
}

async function confirmAddStudents() {
  if (addSelectedIds.value.length === 0) { ElMessage.warning('请选择学生'); return }
  studentSaving.value = true
  try {
    await request.post('/grades/' + selectedGrade.value.id + '/students', { studentIds: addSelectedIds.value })
    ElMessage.success('已添加 ' + addSelectedIds.value.length + ' 名学生')
    showAddDialog.value = false
    await loadGradeStudents()
    await fetchData() // Refresh grade list for student count
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '添加失败') }
  studentSaving.value = false
}

async function batchRemoveStudents() {
  if (selectedStudentIds.value.length === 0) return
  try {
    await ElMessageBox.confirm('确定将 ' + selectedStudentIds.value.length + ' 名学生移出「' + selectedGrade.value.name + '」？', '确认移出', { confirmButtonText: '确定移出', cancelButtonText: '取消', type: 'warning' })
    await request.post('/grades/' + selectedGrade.value.id + '/students/remove', { studentIds: selectedStudentIds.value })
    ElMessage.success('已移出 ' + selectedStudentIds.value.length + ' 名学生')
    selectedStudentIds.value = []
    await loadGradeStudents()
    await fetchData()
  } catch (e: any) {
    if (e?.toString?.()?.includes('cancel')) return
    ElMessage.error(e?.response?.data?.message || '移出失败')
  }
}

// ─── CRUD (unchanged logic) ───
function openDialog(row?: any) {
  isEdit.value = !!row; dialogVisible.value = true
  if (row) { form.code = row.code; form.name = row.name; form.sortOrder = row.sortOrder; form.isActive = row.isActive }
  else { form.code = ''; form.name = ''; form.sortOrder = 0; form.isActive = 1 }
}

async function handleSubmit() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (isEdit.value) {
    await request.put('/grades/' + list.value.find((x: any) => x.code === form.code)?.id, form)
    ElMessage.success('修改成功')
  } else {
    await request.post('/grades', form)
    ElMessage.success('创建成功')
  }
  dialogVisible.value = false; await fetchData()
  if (selectedGrade.value) await selectGrade(selectedGrade.value)
}

async function handleToggle(row: any) {
  if (row.isActive) {
    await request.delete('/grades/' + row.id); ElMessage.success('已禁用')
  } else {
    await request.put('/grades/' + row.id, { isActive: 1 }); ElMessage.success('已启用')
  }
  await fetchData()
}

async function handleDelete(row: any) {
  try {
    await request.delete('/grades/' + row.id + '/hard')
    ElMessage.success('已永久删除')
    if (selectedGrade.value?.id === row.id) selectedGrade.value = null
    await fetchData()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '删除失败')
  }
}
</script>

<style scoped>
.grade-manage-page {
  display: flex;
  gap: 16px;
  min-height: 600px;
}
.left-panel {
  width: 340px;
  flex-shrink: 0;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  padding: 16px;
  display: flex;
  flex-direction: column;
}
.right-panel {
  flex: 1;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  padding: 16px;
  display: flex;
  flex-direction: column;
}
.panel-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-border-light);
}
.panel-header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.student-count-label {
  font-size: 13px;
  color: var(--color-text-secondary);
}
.grade-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.grade-item {
  padding: 10px 12px;
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all 0.15s;
}
.grade-item:hover { border-color: var(--color-primary); }
.grade-item.active { border-color: var(--color-primary); background: #ECF5FF; }
.gi-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.gi-name { font-weight: 600; font-size: 14px; }
.gi-count { font-size: 12px; color: var(--color-text-secondary); }
.gi-meta { display: flex; gap: 8px; font-size: 12px; color: var(--color-text-secondary); margin-bottom: 4px; }
.gi-actions { display: flex; gap: 4px; font-size: 12px; }
.student-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.student-list {
  flex: 1;
  overflow-y: auto;
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-md);
}
.student-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--color-border-light);
  cursor: pointer;
  transition: all 0.15s;
}
.student-item:hover { background: #F5F7FA; }
.si-info { display: flex; gap: 8px; flex: 1; align-items: center; }
.si-name { font-weight: 500; font-size: 14px; }
.si-username { font-size: 12px; color: var(--color-text-secondary); }
.si-phone { font-size: 12px; color: var(--color-text-secondary); }
.si-grade { font-size: 12px; color: var(--color-text-secondary); margin-right: 8px; }
.empty-minor { text-align: center; padding: 40px; color: var(--color-text-secondary); font-size: 13px; }
</style>
