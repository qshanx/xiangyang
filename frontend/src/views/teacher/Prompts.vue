<template>
<div class="teacher-page">
  <PageHeader title="指令库管理" description="统一维护教学指令，AI 教练按孩子的学习需求选择使用" />

    <el-card class="search-bar">
      <el-form :inline="true">
        <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="指令名称" clearable @keyup.enter="fetchData" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="search.status" clearable placeholder="全部" @change="fetchData">
            <el-option label="已发布" value="active" /><el-option label="草稿" value="inactive" /><el-option label="已停用" value="archived" />
          </el-select>
        </el-form-item>
        <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
      </el-form>
    </el-card>
    <div class="action-bar" v-if="canConfigure"><el-button type="primary" @click="openCreate">+ 新建指令</el-button></div>
    <el-card>
      <el-table :data="list" v-loading="loading" border stripe style="width:100%">
        <el-table-column prop="id" label="ID" width="60" align="center" />
        <el-table-column prop="name" label="指令名称" min-width="160" />
        <el-table-column label="用途" width="125"><template #default="{row}">{{ row.coachEnabled ? (row.requiresKnowledgeBase ? 'AI 教练 · 教材' : 'AI 教练 · 通用') : '知识库指令' }}</template></el-table-column>
        <el-table-column prop="description" label="适用场景" min-width="160" show-overflow-tooltip />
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
          <template #default="{row}"><el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">{{ row.status === 1 ? '已发布' : row.status === 2 ? '已停用' : '草稿' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="教学提示词" min-width="200" show-overflow-tooltip>
          <template #default="{row}">"{{ (row.systemPrompt || '').substring(0, 60) }}..."</template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="170" />
        <el-table-column label="操作" width="160" fixed="right" v-if="canConfigure" align="center">
          <template #default="{row}">
            <el-button type="primary" link size="small" @click="openEdit(row)">编辑</el-button>
            <el-button type="danger" link size="small" :disabled="row.status === 2" @click="handleDelete(row)">停用</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination v-model:page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑指令' : '新建指令'" width="min(680px, 94vw)" append-to-body class="coach-instruction-dialog">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="指令名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="供 AI 教练选择"><el-switch v-model="form.coachEnabled" /></el-form-item>
        <template v-if="form.coachEnabled">
          <el-form-item label="适用场景" prop="description">
            <el-input v-model="form.description" type="textarea" :rows="2" maxlength="1000" placeholder="说明什么学习需求应使用此指令，例如：记忆英语单词、拼写练习和词义复习" />
          </el-form-item>
          <el-form-item label="学习资料">
            <el-radio-group v-model="form.requiresKnowledgeBase" @change="form.knowledgeBaseIds = []">
              <el-radio :value="false">通用学习，无需教材</el-radio><el-radio :value="true">教材学习，需要资料</el-radio>
            </el-radio-group>
          </el-form-item>
        </template>
        <el-form-item v-if="!form.coachEnabled || form.requiresKnowledgeBase" label="生效知识库">
          <el-select v-model="form.knowledgeBaseIds" multiple filterable placeholder="选择生效知识库" style="width:100%">
            <el-option
              v-for="kb in availableKBs"
              :key="kb.id"
              :value="kb.id"
              :label="kb.name + ' (' + (kb.subject || '-') + ' - ' + (kb.grade || '-') + ')'"
              :disabled="!form.coachEnabled && !kb.selectable"
            >
              <span>{{ kb.name }}</span>
              <span v-if="!form.coachEnabled && !kb.selectable" class="kb-occupied-hint">—— 已被「{{ kb.currentDefaultInstructionName }}」占用</span>
              <span v-if="kb.selectable && kb.occupied" class="kb-occupied-hint">—— 当前指令已绑定</span>
            </el-option>
          </el-select>
          <p style="font-size:11px;color:var(--color-text-secondary);margin-top:4px">{{ form.coachEnabled ? '可选。留空表示适用于学生已获授权的教材；选择后仅适用于这些知识库。' : '可多选。已被其他指令占用的知识库不可选。' }}</p>
        </el-form-item>
        <el-form-item label="教学提示词" prop="systemPrompt">
          <el-input v-model="form.systemPrompt" type="textarea" :rows="8" maxlength="30000" placeholder="填写教练如何引导、提问、反馈和结束本次学习" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status"><el-radio :value="0">草稿</el-radio><el-radio :value="1">已发布</el-radio><el-radio :value="2">已停用</el-radio></el-radio-group>
        </el-form-item>
        <p class="publish-hint">发布后供所有孩子使用。编辑发布会生成新版本，正在进行的学习继续使用已选版本；停用会停止使用该指令。</p>
        <el-button v-if="!isEdit" text @click="fillMathCoachTemplate">使用数学学习教练默认模板</el-button>
        <el-button v-if="!isEdit" text @click="fillVocabularyExample">填入背单词示例</el-button>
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
import { ref, reactive, computed, onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'

const auth = useAuthStore()
const canConfigure = computed(() => auth.activeRole === 'admin_super')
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
const form = reactive({ name: '', description: '', systemPrompt: '', knowledgeBaseIds: [] as number[], coachEnabled: true, requiresKnowledgeBase: false, status: 0 })
const rules: any = { name: [{ required: true, message: '请输入指令名称' }], systemPrompt: [{ required: true, message: '请输入教学提示词' }] }

function fillVocabularyExample() {
  Object.assign(form, { name: '背单词教练', description: '用于记忆英语单词、拼写练习、词义辨析和复习学生提供的词表。', coachEnabled: true, requiresKnowledgeBase: false, knowledgeBaseIds: [], status: 0,
    systemPrompt: '先询问学生要学习的词表和已有基础。每次只带学一个单词，结合简短例句解释词义，再让学生回忆词义或拼写，等待回答后再继续。答错时给一个提示，鼓励再次作答。将本次答错的词穿插复习，结束时总结本次表现并建议复习。没有词表时先询问范围，不要一次倾倒整份讲解，也不要声称已经永久掌握。' })
}

async function fillMathCoachTemplate() {
  try {
    const r = await request.get('/prompt-admin/coach-default-template')
    const template = r.data
    Object.assign(form, {
      name: template.name,
      description: template.description,
      systemPrompt: template.systemPrompt,
      coachEnabled: template.coachEnabled,
      requiresKnowledgeBase: template.requiresKnowledgeBase,
      knowledgeBaseIds: [],
      status: template.status,
    })
  } catch {
    ElMessage.error('默认模板暂时无法加载，请稍后重试')
  }
}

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
  Object.assign(form, { name: '', description: '', systemPrompt: '', knowledgeBaseIds: [], coachEnabled: true, requiresKnowledgeBase: false, status: 0 })
  dialogVisible.value = true
  loadAvailableKBs()
}

function openEdit(row: any) {
  isEdit.value = true; editingId.value = row.id
  form.name = row.name; form.systemPrompt = row.systemPrompt
  form.description = row.description || ''; form.coachEnabled = row.coachEnabled === true
  form.requiresKnowledgeBase = row.requiresKnowledgeBase !== false; form.status = row.status
  form.knowledgeBaseIds = (row.kbBindings || []).map((b: any) => b.knowledgeBaseId)
  dialogVisible.value = true
  loadAvailableKBs()
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  if (form.coachEnabled && !form.description.trim()) { ElMessage.warning('请填写适用场景，帮助 AI 教练选择指令'); return }
  saving.value = true
  try {
    const payload = { ...form, knowledgeBaseIds: form.coachEnabled && !form.requiresKnowledgeBase ? [] : form.knowledgeBaseIds }
    if (isEdit.value) { await request.put(`/prompt-admin/${editingId.value}`, payload); ElMessage.success('保存成功') }
    else { await request.post('/prompt-admin', payload); ElMessage.success('创建成功') }
    dialogVisible.value = false; fetchData()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '操作失败') }
  saving.value = false
}

async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(`停用「${row.name}」后，AI 教练将停止使用它，历史版本会保留。确定停用吗？`, '提示', { type: 'warning' })
    await request.delete(`/prompt-admin/${row.id}`); ElMessage.success('指令已停用'); fetchData()
  } catch {}
}
</script>

<style scoped>
.prompt-page { max-width: 1200px; }
.search-bar { margin-bottom: 16px; }
.action-bar { margin-bottom: 16px; }
.no-val { color: var(--color-text-placeholder); }
.kb-more { font-size: 12px; color: var(--color-text-secondary); }
.kb-occupied-hint { font-size: 11px; color: #FFB400; margin-left: 4px; }
</style>

<style scoped>
.publish-hint { color: var(--color-text-secondary); font-size: 12px; line-height: 1.7; }
:global(.coach-instruction-dialog .el-dialog__body) { max-height: calc(80dvh - 140px); overflow-y: auto; }
@media (max-width: 640px) {
  :global(.coach-instruction-dialog .el-radio-group) { display: flex; flex-direction: column; align-items: flex-start; }
}
</style>
