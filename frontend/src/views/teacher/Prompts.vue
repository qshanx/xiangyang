<template>
<div class="teacher-page">
  <PageHeader title="指令库管理" description="管理AI对话指令和知识库绑定提示词" />

    <el-card class="search-bar">
      <el-form :inline="true">
        <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="指令名称" clearable @keyup.enter="fetchData" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="search.status" clearable placeholder="全部" @change="fetchData">
            <el-option label="已发布" value="active" /><el-option label="草稿" value="inactive" />
          </el-select>
        </el-form-item>
        <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
      </el-form>
    </el-card>
    <div class="action-bar"><el-button type="primary" @click="openCreate">+ 新建指令</el-button></div>
    <el-card>
      <el-table :data="list" v-loading="loading" border stripe style="width:100%">
        <el-table-column prop="id" label="ID" width="60" align="center" />
        <el-table-column prop="name" label="指令名称" min-width="160" />
        <el-table-column label="绑定知识库" width="200">
          <template #default="{row}">
            <span v-if="row.kbBindings && row.kbBindings.length > 0">
              <template v-for="(b, i) in row.kbBindings.slice(0, 2)" :key="b.id">
                <span v-if="i > 0">、</span>{{ b.knowledgeBase?.name }}
              </template>
              <span v-if="row.kbBindings.length > 2" class="kb-more">等{{ row.kbBindings.length }}个</span>
            </span>
            <span v-else class="no-val">-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="{row}"><el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">{{ row.status === 1 ? '已发布' : '草稿' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="System Prompt" min-width="200" show-overflow-tooltip>
          <template #default="{row}">"{{ (row.systemPrompt || '').substring(0, 60) }}..."</template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="170" />
        <el-table-column label="操作" width="200" align="center">
          <template #default="{row}">
            <el-button type="primary" link size="small" @click="openEdit(row)">编辑</el-button>
            <el-button type="danger" link size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination v-model:page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑指令' : '新建指令'" width="680px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="指令名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="生效知识库">
          <el-select v-model="form.knowledgeBaseIds" multiple filterable placeholder="选择生效知识库" style="width:100%">
            <el-option
              v-for="kb in availableKBs"
              :key="kb.id"
              :value="kb.id"
              :label="kb.name + ' (' + (kb.subject || '-') + ' - ' + (kb.grade || '-') + ')'"
              :disabled="!kb.selectable"
            >
              <span>{{ kb.name }}</span>
              <span v-if="!kb.selectable" class="kb-occupied-hint">—— 已被「{{ kb.currentDefaultInstructionName }}」占用</span>
              <span v-if="kb.selectable && kb.occupied" class="kb-occupied-hint">—— 当前指令已绑定</span>
            </el-option>
          </el-select>
          <p style="font-size:11px;color:var(--color-text-secondary);margin-top:4px">可多选。已被其他指令占用的知识库不可选。</p>
        </el-form-item>
        <el-form-item label="System Prompt" prop="systemPrompt">
          <el-input v-model="form.systemPrompt" type="textarea" :rows="8" placeholder="输入系统指令，定义 AI 助教的行为和回答风格" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="saving">{{ isEdit ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'

const list = ref<any[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const isEdit = ref(false)
const saving = ref(false)
const formRef = ref<any>(null)
const editingId = ref(0)
const availableKBs = ref<any[]>([])
const p = reactive({ page: 1, pageSize: 10, total: 0 })
const search = reactive({ keyword: '', status: '' })
const form = reactive({ name: '', systemPrompt: '', knowledgeBaseIds: [] as number[] })
const rules: any = { name: [{ required: true, message: '请输入指令名称' }], systemPrompt: [{ required: true, message: '请输入 System Prompt' }] }

onMounted(() => { fetchData() })

async function loadAvailableKBs() {
  try {
    const params: any = {}
    if (isEdit.value) params.instructionId = editingId.value
    const r = await request.get('/knowledge-admin/available-for-instruction', { params })
    availableKBs.value = r.data || []
  } catch { availableKBs.value = [] }
}

async function fetchData() {
  loading.value = true
  try {
    const r = await request.get('/prompt-admin', { params: { ...p, ...search } })
    list.value = r.data.list; p.total = r.data.total
  } finally { loading.value = false }
}

function openCreate() {
  isEdit.value = false; editingId.value = 0
  form.name = ''; form.systemPrompt = ''; form.knowledgeBaseIds = []
  dialogVisible.value = true
  loadAvailableKBs()
}

function openEdit(row: any) {
  console.debug("[PROMPT_EDIT_DEBUG] editingId=", row.id, "name=", row.name, "kbBindings=", row.kbBindings);
  isEdit.value = true; editingId.value = row.id
  form.name = row.name; form.systemPrompt = row.systemPrompt
  form.knowledgeBaseIds = (row.kbBindings || []).map((b: any) => b.knowledgeBaseId)
  dialogVisible.value = true
  loadAvailableKBs()
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return; saving.value = true
  try {
    const payload: any = { name: form.name, systemPrompt: form.systemPrompt, knowledgeBaseIds: form.knowledgeBaseIds }
    if (isEdit.value) { console.debug("[PROMPT_EDIT_DEBUG] PUT /prompt-admin/"+editingId.value, JSON.stringify(payload)); await request.put(`/prompt-admin/${editingId.value}`, payload); ElMessage.success('保存成功') }
    else { await request.post('/prompt-admin', payload); ElMessage.success('创建成功') }
    dialogVisible.value = false; fetchData()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '操作失败') }
  saving.value = false
}

async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(`确定删除指令「${row.name}」吗？`, '提示', { type: 'warning' })
    await request.delete(`/prompt-admin/${row.id}`); ElMessage.success('删除成功'); fetchData()
  } catch {}
}
</script>

<style scoped>
.prompt-page { max-width: 1200px; }
.search-bar { margin-bottom: 16px; }
.action-bar { margin-bottom: 16px; }
.no-val { color: var(--color-text-placeholder); }
.kb-more { font-size: 12px; color: var(--color-text-secondary); }
.kb-occupied-hint { font-size: 11px; color: #e6a23c; margin-left: 4px; }
</style>
