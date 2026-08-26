<template>
<div class="teacher-page">
  <PageHeader title="AI模型管理" description="管理AI模型、API密钥与连通状态" />

    <!-- 搜索栏 -->
    <el-card class="search-bar">
      <el-form :inline="true">
        <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="名称/显示名称/提供商" clearable @keyup.enter="fetchData" /></el-form-item>
        <el-form-item label="状态"><el-select v-model="search.status" clearable placeholder="全部" @change="fetchData"><el-option label="启用" value="active" /><el-option label="禁用" value="inactive" /></el-select></el-form-item>
        <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
      </el-form>
    </el-card>

    <div class="action-bar"><el-button type="primary" @click="openDialog()">+ 新增AI模型</el-button></div>

    <!-- ═══ 模型列表 — 操作列固定右侧 ═══ -->
    <el-card>
      <el-table ref="tableRef" :data="list" v-loading="loading || sortingLoading" row-key="id" border stripe style="width:100%">
        <!-- 顺序 — 拖拽手柄 + 序号 -->
        <el-table-column label="顺序" width="80" align="center">
          <template #default="{ row, $index }">
            <div class="drag-cell">
              <span class="drag-handle" title="拖拽调整顺序">☰</span>
              <span class="drag-num">{{ $index + 1 }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="显示名称" width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ row.displayLabel }}</template>
        </el-table-column>
        <el-table-column label="提供商" width="100" show-overflow-tooltip>
          <template #default="{ row }"><span class="no-wrap">{{ row.provider }}</span></template>
        </el-table-column>
        <el-table-column label="模型编码" width="150" show-overflow-tooltip>
          <template #default="{ row }"><span class="no-wrap mono-text">{{ row.modelCode }}</span></template>
        </el-table-column>
        <el-table-column label="用途标签" width="130" align="center">
          <template #default="{ row }">
            <el-tooltip v-if="row.usageTag && row.usageTag.length > 8" :content="row.usageTag" placement="top">
              <el-tag size="small" effect="plain" class="usage-tag">{{ row.usageTag.substring(0, 6) + '…' }}</el-tag>
            </el-tooltip>
            <el-tag v-else-if="row.usageTag" size="small" effect="plain" class="usage-tag">{{ row.usageTag }}</el-tag>
            <span v-else class="no-val">-</span>
          </template>
        </el-table-column>
        <el-table-column label="Key" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.hasKey ? 'success' : 'info'" size="small" effect="plain">{{ row.hasKey ? '已配置' : '未配置' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="Key 指纹" width="120" align="center">
          <template #default="{ row }">
            <el-tooltip v-if="row.hasKey && row.keyFingerprint" :content="row.keyFingerprint" placement="top">
              <span class="no-wrap fingerprint-text">{{ row.keyFingerprint }}</span>
            </el-tooltip>
            <span v-else class="no-val no-wrap">-</span>
          </template>
        </el-table-column>
        <el-table-column label="连通" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.connectionStatus === 0" type="info" size="small" effect="plain">未测试</el-tag>
            <el-tag v-else-if="row.connectionStatus === 1" type="success" size="small">成功</el-tag>
            <el-tag v-else-if="row.connectionStatus === 2" type="danger" size="small">失败</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最后测试" width="130" align="center">
          <template #default="{ row }">
            <span v-if="row.lastTestedAt" class="no-wrap tested-time">{{ formatShortTime(row.lastTestedAt) }}</span>
            <span v-else class="no-val">-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="70" align="center">
          <template #default="{ row }">
            <el-tag :type="row.isActive ? 'success' : 'danger'" size="small">{{ row.isActive ? '启用' : '禁用' }}</el-tag>
          </template>
        </el-table-column>
        <!-- ═══ 操作列固定右侧 ═══ -->
        <el-table-column label="操作" width="190" align="center">
          <template #default="{ row }">
            <div class="action-cell">
              <el-button type="primary" link size="small" @click="openDialog(row)">编辑</el-button>
              <el-tooltip :content="!row.hasKey ? '请先配置 API Key' : ''" :disabled="row.hasKey" placement="top">
                <span><el-button link size="small" :disabled="!row.hasKey" :style="!row.hasKey ? 'pointer-events:none;color:#DFEECB' : 'color:#7CB518'" @click="handleTestConnection(row)">测试</el-button></span>
              </el-tooltip>
              <el-button :type="row.isActive ? 'warning' : 'success'" link size="small" @click="handleToggle(row)">{{ row.isActive ? '禁用' : '启用' }}</el-button>
              <el-popconfirm title="确认永久删除此模型？" confirm-button-text="确认" cancel-button-text="取消" @confirm="handleHardDelete(row)">
                <template #reference>
                  <el-button type="danger" link size="small">删除</el-button>
                </template>
              </el-popconfirm>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination v-model:page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
    </el-card>

    <!-- ═══ 新增/编辑弹窗 ═══ -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑AI模型' : '新增AI模型'" width="640px" :close-on-click-modal="false" class="model-dialog">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <!-- 基础信息 -->
        <div class="form-section-title">基础信息</div>
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" placeholder="如 deepseek-chat" /></el-form-item>
        <el-form-item label="显示名称"><el-input v-model="form.displayName" placeholder="如 DeepSeek 教学版，留空默认使用名称" /></el-form-item>
        <el-form-item label="提供商" prop="provider">
          <el-select v-model="form.provider" placeholder="选择提供商" filterable style="width:100%" @change="onProviderChange">
            <el-option v-for="p in providerList" :key="p.value" :value="p.value" :label="p.label" />
          </el-select>
        </el-form-item>
        <el-form-item label="模型编码" prop="modelCode">
          <div class="model-code-wrap">
            <el-select v-model="form.modelCode" :placeholder="providerModelPlaceholder" filterable allow-create clearable style="width:100%" :loading="modelsLoading">
              <!-- 错误提示 -->
              <el-option v-if="modelsLoadError" value="__error__" label="⚠️ 无法获取官方列表，已使用内置推荐" disabled style="color:var(--color-text-secondary);font-size:12px" />
              <!-- 分组的官方模型 -->
              <template v-if="providerModelsWithGroup.length > 0 && modelsSource === 'official'">
                <el-option-group v-for="grp in providerModelsWithGroup" :key="grp.group" :label="grp.label">
                  <el-option v-for="m in grp.models" :key="m.value" :value="m.value" :label="m.label">
                    <span style="float:left">{{ m.label }}</span>
                    <span style="float:right;font-size:11px;margin-left:8px">
                      <el-tag v-for="t in m.tags" :key="t" size="small" :type="tagType(t)" style="margin-left:4px">{{ t }}</el-tag>
                    </span>
                  </el-option>
                </el-option-group>
              </template>
              <!-- 平铺的本地/推荐列表 -->
              <template v-else>
                <el-option v-for="m in providerModels" :key="m.value" :value="m.value" :label="m.label" />
              </template>
              <el-option v-if="providerModels.length > 0 && modelsSource === 'official'" value="__official_tag__" label="━━ 来自官方模型列表 ━━" disabled style="color:var(--color-text-secondary);font-size:12px" />
              <el-option v-if="providerModels.length > 0 && modelsSource === 'registry'" value="__registry_tag__" label="━━ 来自内置推荐列表 ━━" disabled style="color:var(--color-text-secondary);font-size:12px" />
            </el-select>
            <el-button v-if="form.provider && form.provider !== 'custom'" size="small" :loading="refreshingModels" @click="refreshProviderModels" style="flex-shrink:0;margin-left:6px">🔄 刷新模型列表</el-button>
          </div>
          <div v-if="modelsSyncedAt" class="model-sync-hint">上次同步：{{ modelsSyncedAt }}</div>
        </el-form-item>
        <el-form-item label="用途标签"><el-select v-model="form.usageTag" clearable placeholder="选择或手填" allow-create filterable style="width:100%"><el-option label="默认问答" value="默认问答" /><el-option label="高质量推理" value="高质量推理" /><el-option label="低成本问答" value="低成本问答" /><el-option label="语音陪练" value="语音陪练" /><el-option label="后台内容生成" value="后台内容生成" /><el-option label="备用模型" value="备用模型" /></el-select></el-form-item>
        <el-form-item label="学生端可见">
          <el-switch v-model="form.allowStudentSelect" :active-value="1" :inactive-value="0" />
          <span class="form-hint" style="margin-left:8px">{{ form.allowStudentSelect ? '此模型将出现在学生端老师选择器' : '不出现在学生端（需开启后学生才可用）' }}</span>
        </el-form-item>

        <!-- API Key -->
        <div class="form-section-title">API 密钥</div>
        <el-form-item label="API Key">
          <template v-if="form.provider === 'ollama'">
            <div class="form-hint">Ollama 使用本机服务，不需要 API Key。</div>
          </template>
          <template v-else-if="isEdit && editHasKey">
            <div class="key-status-row">
              <span class="key-status-label">已配置</span>
              <span class="key-fingerprint">当前指纹：{{ editKeyFingerprint }}</span>
            </div>
            <el-input v-model="form.apiKey" type="password" show-password placeholder="已配置，留空则不修改" class="api-key-input" />
          </template>
          <template v-else-if="isEdit && !editHasKey">
            <div class="key-status-row"><span class="key-status-label key-status-unset">未配置</span></div>
            <el-input v-model="form.apiKey" type="password" show-password placeholder="请输入 API Key" class="api-key-input" />
          </template>
          <template v-else>
            <el-input v-model="form.apiKey" type="password" show-password placeholder="请输入 API Key" />
          </template>
        </el-form-item>
        <el-form-item label="API 地址"><el-input v-model="form.apiBaseUrl" placeholder="https://api.deepseek.com/v1" /></el-form-item>

        <!-- 高级配置 — 可折叠 -->
        <div class="form-section-title collapsible" @click="showAdvanced = !showAdvanced">
          <span>高级配置</span>
          <span class="collapse-icon">{{ showAdvanced ? '▲' : '▼' }}</span>
        </div>
        <template v-if="showAdvanced">
          <el-row :gutter="16">
            <el-col :span="8">
              <el-form-item label="温度"><el-input-number v-model="form.temperature" :min="0" :max="2" :step="0.1" :precision="1" size="small" style="width:100%" /></el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="Top P"><el-input-number v-model="form.topP" :min="0" :max="1" :step="0.05" :precision="2" size="small" style="width:100%" /></el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="超时(ms)"><el-input-number v-model="form.timeoutMs" :min="1000" :max="120000" :step="1000" size="small" style="width:100%" /></el-form-item>
            </el-col>
          </el-row>
          <el-form-item label="Max Tokens"><el-input-number v-model="form.maxTokens" :min="1" :max="999999" /></el-form-item>
          <el-form-item label="设为默认模型"><el-switch v-model="form.isDefault" :active-value="1" :inactive-value="0" /> <span class="form-hint">{{ form.isDefault ? '此模型为默认模型' : '取消默认' }}</span></el-form-item>
          <el-form-item label="降级模型">
            <el-select v-model="form.fallbackModelId" clearable placeholder="选择降级模型" style="width:100%">
              <el-option v-for="am in activeModels" :key="am.id" :value="am.id" :disabled="am.id === editingId" :label="am.displayLabel + ' (' + am.provider + ')'" />
            </el-select>
            <span class="form-hint">连接失败时自动降级到此模型</span>
          </el-form-item>
          <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" /></el-form-item>
          <el-form-item label="状态" v-if="isEdit"><el-switch v-model="form.isActive" :active-value="1" :inactive-value="0" /></el-form-item>
          <el-form-item label="系统提示词">
            <el-input v-model="form.systemPrompt" type="textarea" :rows="3" placeholder="可选。此提示词仅管理员可见，不出现在学生端" />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible=false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确认</el-button>
      </template>
    </el-dialog>

    <!-- ═══ 测试连接结果弹窗 ═══ -->
    <el-dialog v-model="testResultVisible" title="测试连接结果" width="620px" :close-on-click-modal="false">
      <div v-if="testResult" class="test-result-body">
        <div class="test-status-banner" :class="testResult.success ? 'test-success' : 'test-fail'">
          <span class="test-icon">{{ testResult.success ? '✅' : '❌' }}</span>
          <span class="test-status-text">{{ testResult.success ? '连接成功' : '连接失败' }}</span>
        </div>

        <el-descriptions :column="1" border class="test-details">
          <el-descriptions-item label="提供商">{{ testResult.provider }}</el-descriptions-item>
          <el-descriptions-item label="模型编码">{{ testResult.modelCode }}</el-descriptions-item>
          <el-descriptions-item label="请求地址">{{ testResult.finalRequestUrl }}</el-descriptions-item>
          <el-descriptions-item label="延迟" v-if="testResult.latencyMs !== undefined">{{ testResult.latencyMs }} ms</el-descriptions-item>
          <el-descriptions-item label="状态码" v-if="testResult.statusCode !== undefined">{{ testResult.statusCode }}</el-descriptions-item>
          <el-descriptions-item label="消息">{{ testResult.message || testResult.error }}</el-descriptions-item>
          <el-descriptions-item label="响应内容" v-if="testResult.responseBody">
            <pre class="response-body-text">{{ testResult.responseBody }}</pre>
          </el-descriptions-item>
        </el-descriptions>
      </div>
      <template #footer>
        <el-button type="primary" @click="testResultVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, reactive, computed, onMounted, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'
import Sortable from 'sortablejs'

// ─── 列表 ───
const list = ref<any[]>([])
const loading = ref(false)
const sortingLoading = ref(false)
const tableRef = ref<any>(null)
const p = reactive({ page: 1, pageSize: 10, total: 0 })
const search = reactive({ keyword: '', status: '' })
const activeModels = ref<any[]>([])

// ─── 提供商 & 模型列表 ───
const providerList = ref<{ value: string; label: string }[]>([])
const providerModels = ref<{ value: string; label: string }[]>([])
const modelsLoading = ref(false)
const modelsLoadError = ref(false)
const modelsSource = ref<'official' | 'registry' | ''>('')
const refreshingModels = ref(false)
const modelsSyncedAt = ref('')

/** OpenAI 官方模型按分组展示 */
const GROUP_LABELS: Record<string, string> = {
  'gpt-latest': '🤖 GPT 最新聊天模型',
  'gpt-classic': '📚 GPT 经典模型',
  'reasoning': '🧠 推理模型 (o-series)',
  'realtime': '⚡ Realtime 模型',
  'audio': '🎤 音频/语音模型',
  'search': '🔍 搜索模型',
  'codex': '💻 Codex 代码模型',
  'other': '📦 其他',
}
const providerModelsWithGroup = computed(() => {
  if (!providerModels.value.length || !(providerModels.value[0] as any).group) return []
  const groups = new Map<string, { value: string; label: string; tags?: string[] }[]>()
  for (const m of providerModels.value) {
    const mm = m as any
    const g = mm.group || 'other'
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push(m)
  }
  return [...groups.entries()].map(([group, models]) => ({
    group,
    label: GROUP_LABELS[group] || group,
    models,
  }))
})
function tagType(tag: string): string {
  const m: Record<string, string> = { '聊天': '', '推理': 'warning', '视觉': 'success', '代码': 'info', '搜索': '', '音频': 'warning', '语音': 'warning', '实时对话': 'danger' }
  return m[tag] || 'info'
}

/** 供应商默认 API 地址（从后端动态获取） */
const providerEndpoints = ref<Record<string, string>>({})

const providerModelPlaceholder = computed(() => {
  if (!form.provider || form.provider === 'custom') return '手动输入模型编码'
  if (modelsLoading.value) return '加载中...'
  if (providerModels.value.length > 0) return '选择或输入模型编码'
  return '手动输入模型编码'
})

onMounted(() => { fetchData(); fetchActiveModels(); fetchProviders(); fetchProviderEndpoints() })

async function fetchProviderEndpoints() {
  try {
    const res = await request.get('/ai-models/provider-endpoints')
    providerEndpoints.value = res.data || {}
  } catch { /* 非关键，用户可手动填写 */ }
}

async function fetchProviders() {
  try {
    const res = await request.get('/ai-models/providers')
    providerList.value = res.data || []
  } catch { /* 非关键 */ }
}

async function fetchProviderModels(provider: string) {
  if (!provider || provider === 'custom') {
    providerModels.value = []
    modelsSource.value = ''
    modelsSyncedAt.value = ''
    return
  }
  modelsLoading.value = true
  modelsLoadError.value = false
  try {
    const aiModelId = isEdit.value ? editingId.value : undefined
    const res = await request.get(`/ai-models/providers/${provider}/models`, {
      params: aiModelId ? { aiModelId } : {},
    })
    const data = res.data || {}
    providerModels.value = data.models || []
    modelsSource.value = data.source || 'registry'
    modelsSyncedAt.value = data.syncedAt || ''
  } catch {
    providerModels.value = []
    modelsSource.value = 'registry'
    modelsLoadError.value = true
    modelsSyncedAt.value = ''
  } finally {
    modelsLoading.value = false
  }
}

async function refreshProviderModels() {
  if (!form.provider || form.provider === 'custom') return
  refreshingModels.value = true
  try {
    const res = await request.post(`/ai-models/providers/${form.provider}/refresh-models`)
    const data = res.data || {}
    providerModels.value = data.models || []
    modelsSource.value = data.source || 'registry'
    modelsSyncedAt.value = data.syncedAt || ''
    ElMessage.success(data.message || '模型列表已刷新')
  } catch (e: any) {
    ElMessage.warning('刷新失败，已保留当前模型列表')
    fetchProviderModels(form.provider)
  } finally {
    refreshingModels.value = false
  }
}

function onProviderChange() {
  form.modelCode = ''
  // 新增模式或 apiBaseUrl 为空时自动填充默认地址
  if (!isEdit.value || !form.apiBaseUrl) {
    form.apiBaseUrl = providerEndpoints.value[form.provider] || ''
  }
  fetchProviderModels(form.provider)
}

async function fetchData() {
  loading.value = true
  try {
    const res = await request.get('/ai-models', { params: { ...p, ...search } })
    list.value = res.data.list
    p.total = res.data.total
    await nextTick()
    initSortable()
  } finally { loading.value = false }
}

// ─── SortableJS 拖拽排序 ───
let sortableInstance: Sortable | null = null

function initSortable() {
  if (sortableInstance) {
    sortableInstance.destroy()
    sortableInstance = null
  }
  const el = tableRef.value?.$el?.querySelector('.el-table__body-wrapper tbody')
  if (!el || list.value.length === 0) return
  sortableInstance = new Sortable(el, {
    handle: '.drag-handle',
    animation: 200,
    ghostClass: 'drag-ghost',
    chosenClass: 'drag-chosen',
    dragClass: 'drag-dragging',
    onStart: () => { document.body.style.cursor = 'grabbing' },
    onEnd: async (evt: any) => {
      document.body.style.cursor = ''
      if (evt.oldIndex === evt.newIndex) return
      const newList = [...list.value]
      const [moved] = newList.splice(evt.oldIndex, 1)
      newList.splice(evt.newIndex, 0, moved)
      const items = newList.map((item: any, index: number) => ({
        id: Number(item.id),
        sortOrder: index + 1,
      }))
      // 提交排序
      sortingLoading.value = true
      try {
        await request.put('/ai-models/sort', { items })
        ElMessage.success('排序已保存')
        await fetchData()
      } catch (err: any) {
        // 展示完整错误信息
        const resp = err?.response?.data
        let msg = resp?.message || err?.message || '排序保存失败'
        if (Array.isArray(msg)) msg = msg.join('；')
        console.error('排序保存失败，完整错误：', resp || err)
        ElMessage.error(msg)
        await fetchData()
      } finally {
        sortingLoading.value = false
      }
    },
  })
}

async function fetchActiveModels() {
  try {
    const res = await request.get('/ai-models/active')
    activeModels.value = res.data || []
  } catch { /* 非关键 */ }
}

async function handleToggle(row: any) {
  if (row.isActive) {
    await request.delete(`/ai-models/${row.id}`)
    ElMessage.success('已禁用')
  } else {
    await request.put(`/ai-models/${row.id}`, { isActive: 1 })
    ElMessage.success('已启用')
  }
  fetchData()
}

async function handleHardDelete(row: any) {
  try {
    await request.delete(`/ai-models/${row.id}/hard`)
    ElMessage.success('已永久删除')
    fetchData()
    fetchActiveModels()
  } catch (err: any) {
    const msg = err?.response?.data?.message || err?.message || '删除失败'
    ElMessage.error(msg)
  }
}

// ─── 移除旧的排序函数 — 替换为 SortableJS 拖拽 ───
// （拖拽逻辑在 fetchData 上方的 initSortable() 中)

// ─── 新增/编辑弹窗 ───
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<any>(null)
const editingId = ref(0)
const showAdvanced = ref(false)

const editHasKey = ref(false)
const editKeyFingerprint = ref('')
const originalFallbackId = ref<number | null | undefined>(undefined) // 编辑打开时的原始值，undefined=新增

const form = reactive({
  name: '',
  displayName: '',
  provider: '',
  modelCode: '',
  usageTag: '',
  apiKey: '',
  apiBaseUrl: '',
  maxTokens: 4096,
  temperature: 0.3,
  topP: 1,
  timeoutMs: 15000,
  allowStudentSelect: 1,
  isDefault: 0,
  fallbackModelId: null as number | null,
  systemPrompt: '',
  sortOrder: 0,
  isActive: 1,
})

const rules: Record<string, any> = {
  name: [{ required: true, message: '请输入名称' }],
  provider: [{ required: true, message: '请输入提供商' }],
  modelCode: [{ required: true, message: '请输入模型编码' }],
}

function openDialog(row?: any) {
  isEdit.value = !!row
  dialogVisible.value = true
  showAdvanced.value = false
  if (row) {
    editingId.value = row.id
    editHasKey.value = row.hasKey
    editKeyFingerprint.value = row.keyFingerprint || '-'
    originalFallbackId.value = row.fallbackModel?.id ?? null
    Object.assign(form, {
      name: row.name,
      displayName: row.displayName || '',
      provider: row.provider,
      modelCode: row.modelCode,
      usageTag: row.usageTag || '',
      apiKey: '',
      apiBaseUrl: row.apiEndpoint || '',
      maxTokens: row.maxTokensLimit,
      temperature: row.temperature ?? 0.3,
      topP: row.topP ?? 1,
      timeoutMs: row.timeoutMs ?? 15000,
      allowStudentSelect: row.allowStudentSelect ?? 0,
      isDefault: row.isDefault ?? 0,
      fallbackModelId: row.fallbackModel?.id ?? null,
      systemPrompt: row.systemPrompt || '',
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    })
    // 编辑模式下加载对应提供商的模型列表
    if (row.provider) fetchProviderModels(row.provider)
  } else {
    editingId.value = 0
    editHasKey.value = false
    editKeyFingerprint.value = ''
    originalFallbackId.value = undefined // 新增模式
    Object.assign(form, {
      name: '', displayName: '', provider: '', modelCode: '', usageTag: '',
      apiKey: '', apiBaseUrl: '', maxTokens: 4096,
      temperature: 0.3, topP: 1, timeoutMs: 15000,
      allowStudentSelect: 1, isDefault: 0, fallbackModelId: null,
      systemPrompt: '', sortOrder: 0, isActive: 1,
    })
  }
}

async function handleSubmit() {
  // 先清空上次验证状态，再执行验证
  formRef.value?.clearValidate()
  const valid = await formRef.value.validate().then(() => true).catch(() => {
    ElMessage.warning('请检查表单填写')
    return false
  })
  if (!valid) return

  const payload: any = {
    name: form.name,
    provider: form.provider,
    modelCode: form.modelCode,
    sortOrder: form.sortOrder,
    maxTokens: form.maxTokens,
    apiBaseUrl: form.apiBaseUrl || undefined,
    temperature: form.temperature,
    topP: form.topP,
    timeoutMs: form.timeoutMs,
    allowStudentSelect: form.allowStudentSelect,
    isDefault: form.isDefault,
    isActive: form.isActive,
  }
  // 可选字段仅在非空时发送
  if (form.displayName) payload.displayName = form.displayName
  if (form.apiKey) payload.apiKey = form.apiKey
  if (form.usageTag) payload.usageTag = form.usageTag
  if (form.systemPrompt) payload.systemPrompt = form.systemPrompt
  // fallbackModelId：仅当值变化时才发送（新增模式始终发送）
  if (originalFallbackId.value === undefined || form.fallbackModelId !== originalFallbackId.value) {
    payload.fallbackModelId = form.fallbackModelId
  }

  try {
    if (isEdit.value) {
      await request.put(`/ai-models/${editingId.value}`, payload)
      ElMessage.success('修改成功')
    } else {
      await request.post('/ai-models', payload)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
    fetchActiveModels()
  } catch (err: any) {
    const msg = err?.response?.data?.message || err?.message || '操作失败，请重试'
    ElMessage.error(msg)
  }
}

// ─── 测试连接 ───
const testResultVisible = ref(false)
const testResult = ref<any>(null)

async function handleTestConnection(row: any) {
  if (!row.hasKey && row.provider !== 'ollama') {
    ElMessage.warning('请先配置 API Key')
    return
  }

  const loadingMsg = ElMessage({ type: 'info', message: `正在测试 ${row.name} 的连接...`, duration: 0 })
  try {
    const res = await request.post(`/ai-models/${row.id}/test`)
    testResult.value = res.data
    testResultVisible.value = true
    fetchData()
  } catch (err: any) {
    const errMsg = err?.response?.data?.message || err?.message || '测试连接请求失败'
    ElMessage.error(errMsg)
  } finally {
    loadingMsg.close()
  }
}

// ─── 工具 ───
function formatTime(isoStr: string): string {
  if (!isoStr) return '-'
  try {
    const d = new Date(isoStr)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return isoStr }
}

function formatShortTime(isoStr: string): string {
  if (!isoStr) return '-'
  try {
    const d = new Date(isoStr)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return isoStr }
}
</script>

<style scoped>
.model-code-wrap { display: flex; align-items: center; width: 100%; }
.model-sync-hint { font-size: 11px; color: var(--color-text-placeholder); margin-top: 4px; }
</style>
<style scoped>
.manage-page { padding: 4px; }

.search-bar { margin-bottom: 16px; }
.action-bar { margin-bottom: 16px; }

/* 不换行基类 */
.no-wrap {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  display: inline-block;
  vertical-align: middle;
}
.mono-text {
  font-family: 'Menlo', 'Monaco', 'Courier New', monospace;
  font-size: 12px;
}
/* 指纹 */
.fingerprint-text {
  font-family: 'Menlo', 'Monaco', 'Courier New', monospace;
  font-size: 12px;
  color: var(--color-text-primary);
  letter-spacing: 0.2px;
}
.no-val { color: var(--color-text-placeholder); font-size: 13px; }
.tested-time { font-size: 13px; color: var(--color-text-secondary); }
.usage-tag { max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 拖拽顺序列 */
.drag-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  line-height: 1;
}
.drag-handle {
  font-size: 16px;
  color: #bbb;
  cursor: grab;
  user-select: none;
  transition: color 0.15s;
}
.drag-handle:hover {
  color: var(--color-primary);
}
.drag-num {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  min-width: 14px;
}

/* SortableJS 拖拽动画 */
.drag-ghost {
  opacity: 0.4;
  background: #E8F5FD !important;
}
.drag-chosen {
  background: #F0F7E4 !important;
}
.drag-dragging {
  box-shadow: 0 2px 12px rgba(0,0,0,0.12) !important;
  background: #fff !important;
}

/* 操作列 — 紧凑且不换行 */
.action-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  white-space: nowrap;
}
.action-cell .el-button {
  padding: 0 6px;
  font-size: 12px;
}

/* 弹窗表单分区标题 */
.form-section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  padding: 8px 0 4px;
  margin-bottom: 8px;
  border-bottom: 1px solid #EAF4DA;
}
.form-section-title.collapsible {
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  user-select: none;
}
.collapse-icon { font-size: 12px; color: var(--color-text-secondary); }

/* Key 状态 */
.key-status-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.key-status-label { font-size: 13px; color: #7CB518; font-weight: 500; }
.key-status-label.key-status-unset { color: var(--color-text-secondary); }
.key-fingerprint {
  font-size: 12px;
  color: var(--color-text-secondary);
  font-family: 'Menlo', 'Monaco', 'Courier New', monospace;
}
.api-key-input { margin-top: 4px; }

.form-hint { font-size: 12px; color: var(--color-text-placeholder); margin-left: 8px; }

/* 测试结果弹窗 */
.test-result-body { padding: 4px 0; }
.test-status-banner {
  display: flex; align-items: center; gap: 10px;
  padding: 16px 20px; border-radius: 8px; margin-bottom: 20px;
  font-size: 16px; font-weight: 600;
}
.test-status-banner.test-success { background: #F0F7E4; color: #7CB518; }
.test-status-banner.test-fail { background: #fef0f0; color: #f56c6c; }
.test-icon { font-size: 22px; }
.test-status-text { font-size: 16px; }
.response-body-text {
  max-height: 160px; overflow-y: auto;
  background: #EAF4DA; padding: 8px 12px; border-radius: 4px;
  font-size: 12px; line-height: 1.6; white-space: pre-wrap;
  word-break: break-all; margin: 0;
}

/* 保证 model-dialog 内的 el-row 间距正常 */
:deep(.model-dialog .el-row) { margin-bottom: 0; }
</style>
