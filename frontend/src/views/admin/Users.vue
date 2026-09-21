<template>
<div class="teacher-page">

    <el-card class="search-bar" :body-style="{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }">
      <el-form :inline="true" class="user-search" @submit.prevent="fetchData">
        <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="用户名/姓名/手机号" clearable /></el-form-item>
        <el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
      </el-form>
      <el-button type="primary" @click="openCreate">新增用户</el-button>
    </el-card>
    <el-card>
      <el-table :data="list" v-loading="loading" border stripe style="width:100%">
        <el-table-column prop="id" label="ID" width="60" align="center" />
        <el-table-column prop="username" label="用户名" min-width="160" show-overflow-tooltip />
        <el-table-column prop="name" label="姓名" min-width="120" show-overflow-tooltip />
        <el-table-column prop="phone" label="手机号" width="130" />
        <el-table-column label="角色" width="180">
          <template #default="{row}">
            <el-tag v-for="r in (row.roles||[])" :key="r.id" size="small" style="margin:1px">{{ r.role.displayName }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="{row}"><el-tag :type="row.status === 1 ? 'success' : row.status === 0 ? 'warning' : 'info'" size="small">{{ row.status === 1 ? '启用' : row.status === 0 ? '禁用' : '已删除' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="创建时间" width="170"><template #default="{ row }">{{ formatCreatedAt(row.createdAt) }}</template></el-table-column>
        <el-table-column label="操作" width="280" align="center">
          <template #default="{row}">
            <el-button type="primary" link size="small" @click="openEdit(row)">编辑</el-button>
            <el-button type="primary" link size="small" @click="openRoles(row)">角色</el-button>
            <el-button :type="row.status === 1 ? 'warning' : 'success'" link size="small" @click="toggleStatus(row)">{{ row.status === 1 ? '禁用' : '启用' }}</el-button>
            <el-button type="danger" link size="small" @click="handleDelete(row)" v-if="row.status !== -1">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination v-model:current-page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑用户' : '新增用户'" width="560px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="用户名" prop="username"><el-input v-model="form.username" :disabled="isEdit" /></el-form-item>
        <el-form-item label="密码" v-if="!isEdit" prop="password"><el-input v-model="form.password" type="password" /></el-form-item>
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="手机号"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="状态" v-if="isEdit"><el-switch v-model="form.status" :active-value="1" :inactive-value="0" /></el-form-item>

        <!-- 班级设置（仅学生角色） -->
        <el-form-item label="班级" v-if="isEdit && isCurrentStudent">
          <el-select v-model="form.classId" clearable placeholder="请选择班级" style="width:100%">
            <el-option v-for="c in classList" :key="c.id" :label="c.name + ' (' + c.gradeName + ')'" :value="c.id" />
          </el-select>
          <span style="font-size:11px;color:var(--color-text-secondary);margin-top:2px;display:block">班级用于课程推送和教师管理，如需调整请分配新班级</span>
        </el-form-item>

        <!-- 密码重置 -->
        <el-form-item v-if="isEdit">
          <template #label><span style="cursor:pointer" @click="showPasswordReset = !showPasswordReset">🔑 重置密码</span></template>
          <template v-if="showPasswordReset">
            <el-input v-model="form.newPassword" type="password" placeholder="新密码（至少6位）" style="margin-bottom:8px" />
            <el-input v-model="form.confirmPassword" type="password" placeholder="确认新密码" />
          </template>
          <span v-else style="font-size:12px;color:var(--color-text-secondary)">点击左侧「重置密码」展开密码设置</span>
        </el-form-item>
      </el-form>
      <template #footer><el-button @click="dialogVisible=false">取消</el-button><el-button type="primary" @click="handleSubmit" :loading="saving">确认</el-button></template>
    </el-dialog>

    <el-dialog v-model="rolesDialogVisible" title="分配角色" width="400px">
      <p style="margin-bottom:12px;font-size:13px;color:var(--color-text-regular)">为「{{ rolesUserName }}」分配角色</p>
      <el-checkbox-group v-model="selectedRoleIds">
        <el-checkbox v-for="r in allRoles" :key="r.id" :label="r.id" style="display:flex;margin-bottom:8px">{{ r.displayName }}</el-checkbox>
      </el-checkbox-group>
      <template #footer><el-button @click="rolesDialogVisible=false">取消</el-button><el-button type="primary" @click="saveRoles">保存</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'

const list = ref<any[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const isEdit = ref(false)
const saving = ref(false)
const formRef = ref<any>(null)
const p = reactive({ page: 1, pageSize: 10, total: 0 })
const search = reactive({ keyword: '' })
const form = reactive({ username: '', password: '', name: '', phone: '', status: 1, classId: null as number | null, newPassword: '', confirmPassword: '' })
const rules: any = { username: [{ required: true, message: '请输入用户名' }], name: [{ required: true, message: '请输入姓名' }] }

const rolesDialogVisible = ref(false)
const allRoles = ref<any[]>([])
const selectedRoleIds = ref<number[]>([])
const editingUserId = ref(0)
const rolesUserName = ref('')
const isCurrentStudent = ref(false)
const classList = ref<any[]>([])
const showPasswordReset = ref(false)

function formatCreatedAt(value: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(date)
}

async function loadClasses() {
  try { const r = await request.get('/classes', { params: { pageSize: 200 } }); classList.value = (r.data?.list || []).map((c: any) => ({ id: c.id, name: c.name, gradeName: c.gradeName || '' })) } catch { classList.value = [] }
}

onMounted(() => { fetchData(); loadRoles() })

async function loadRoles() {
  try { const r = await request.get('/roles'); allRoles.value = r.data || [] } catch {}
}

async function fetchData() {
  loading.value = true
  try { const r = await request.get('/users', { params: { ...p, ...search } }); list.value = r.data.list; p.total = r.data.total } finally { loading.value = false }
}

function openCreate() {
  isEdit.value = false; form.username = ''; form.password = ''; form.name = ''; form.phone = ''; form.status = 1
  form.classId = null; form.newPassword = ''; form.confirmPassword = ''
  isCurrentStudent.value = false; showPasswordReset.value = false
  dialogVisible.value = true
}
async function openEdit(row: any) {
  isEdit.value = true; editingUserId.value = row.id
  form.username = row.username; form.name = row.name; form.phone = row.phone || ''; form.status = row.status
  form.classId = null; form.newPassword = ''; form.confirmPassword = ''
  showPasswordReset.value = false
  // 判断当前用户是否为学生
  const hasStudentRole = (row.roles || []).some((r: any) => r.role?.name === 'student')
  isCurrentStudent.value = hasStudentRole
  if (hasStudentRole) {
    await loadClasses()
    // 读取当前班级
    try {
      const detail = await request.get('/users/' + row.id)
      const dd = detail.data || detail
      if (dd.classInfo) form.classId = dd.classInfo.id
    } catch {}
  }
  dialogVisible.value = true
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  // 密码验证
  if (form.newPassword || form.confirmPassword) {
    if (form.newPassword !== form.confirmPassword) { ElMessage.error('两次密码不一致'); return }
    if (form.newPassword.length < 6) { ElMessage.error('密码长度至少6位'); return }
  }
  saving.value = true
  try {
    if (isEdit.value) {
      const payload: any = { name: form.name, phone: form.phone, status: form.status }
      if (isCurrentStudent.value) payload.classId = form.classId || null
      if (form.newPassword) payload.newPassword = form.newPassword
      await request.patch(`/users/${editingUserId.value}`, payload)
      ElMessage.success('更新成功')
    } else {
      await request.post('/users', { username: form.username, password: form.password, name: form.name, phone: form.phone })
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false; fetchData()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '操作失败') }
  saving.value = false
}

async function toggleStatus(row: any) {
  const newStatus = row.status === 1 ? 0 : 1
  try { await request.patch(`/users/${row.id}`, { status: newStatus }); ElMessage.success(newStatus === 1 ? '已启用' : '已禁用'); fetchData() } catch {}
}

async function handleDelete(row: any) {
  try { await ElMessageBox.confirm(`确定删除用户「${row.name}」吗？`, '提示', { type: 'warning' }); await request.delete(`/users/${row.id}`); ElMessage.success('删除成功'); fetchData() } catch {}
}

async function openRoles(row: any) {
  editingUserId.value = row.id; rolesUserName.value = row.name
  selectedRoleIds.value = (row.roles || []).map((r: any) => r.roleId)
  rolesDialogVisible.value = true
}

async function saveRoles() {
  try { await request.post(`/users/${editingUserId.value}/roles`, { roleIds: selectedRoleIds.value }); ElMessage.success('角色分配成功'); rolesDialogVisible.value = false; fetchData() } catch (e: any) { ElMessage.error(e?.response?.data?.message || '分配失败') }
}
</script>

<style scoped>
.users-page {  }
.search-bar { margin-bottom: 16px; }
.user-search { display: flex; flex-wrap: wrap; gap: 12px; }
.user-search :deep(.el-form-item) { margin: 0; }
</style>
