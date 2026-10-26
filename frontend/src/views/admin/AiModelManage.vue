<template>
<div class="teacher-page model-management">
    <el-card class="model-table-card">
      <div class="model-toolbar">
        <p class="availability-hint">共 {{ p.total }} 个模型 · 文字教练模型测试通过后才会出现在学生的 AI 教练选择列表中</p>
        <el-button v-if="canConfigure" type="primary" @click="openDialog()">+ 新增模型</el-button>
      </div>
      <p class="mobile-table-hint">左右滑动表格，查看状态和操作。</p>
      <el-table ref="tableRef" :data="list" v-loading="loading || sortingLoading" row-key="id" border stripe style="width:100%">
        <!-- 顺序 — 拖拽手柄 + 序号 -->
        <el-table-column label="顺序" width="64" align="center">
          <template #default="{ row, $index }">
            <div class="drag-cell">
              <span v-if="canConfigure" class="drag-handle" title="拖拽调整顺序">☰</span>
              <span class="drag-num">{{ $index + 1 }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="模型" min-width="260">
          <template #default="{ row }">
            <div class="model-identity">
              <div class="model-title-row">
                <span class="model-display-name">{{ row.displayLabel }}</span>
                <el-tag v-if="row.isDefault" size="small" effect="plain">默认</el-tag>
                <el-tag v-if="row.capability === 'transcription'" type="warning" size="small" effect="plain">语音转写</el-tag>
              </div>
              <span class="model-code mono-text">{{ row.provider }} / {{ row.modelCode }}</span>
              <span v-if="row.usageTag" class="model-usage">{{ row.usageTag }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="API 密钥" min-width="145">
          <template #default="{ row }">
            <div class="model-status-stack">
              <span v-if="row.capability === 'transcription'" class="status-positive">由统一网关托管</span>
              <span v-else :class="row.hasKey || row.provider === 'ollama' ? 'status-positive' : 'status-muted'">{{ row.provider === 'ollama' ? '无需密钥' : row.hasKey ? '已配置' : '未配置' }}</span>
              <span v-if="row.capability !== 'transcription' && row.hasKey && row.keyFingerprint" class="fingerprint-text">{{ row.keyFingerprint }}</span>
              <span v-else-if="row.capability !== 'transcription' && row.provider !== 'ollama'" class="status-note">编辑后填写 API Key</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="最近测试" min-width="145">
          <template #default="{ row }">
            <div class="model-status-stack">
              <span v-if="testingIds.includes(row.id)" class="status-muted" role="status">正在测试…</span>
              <span v-else :class="row.connectionStatus === 1 ? 'status-positive' : row.connectionStatus === 2 ? 'status-negative' : 'status-muted'">{{ row.connectionStatus === 1 ? '测试通过' : row.connectionStatus === 2 ? '测试失败' : '尚未测试' }}</span>
              <span v-if="row.lastTestedAt" class="tested-time" :title="formatTime(row.lastTestedAt)">{{ formatShortTime(row.lastTestedAt) }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="Agent 能力" min-width="180">
          <template #default="{ row }"><div v-if="row.capability !== 'transcription'" class="model-status-stack">
            <span v-if="agentTestingIds.includes(row.id)" class="status-muted" role="status">正在验证能力…</span>
            <template v-else-if="row.agentCapability"><span class="status-positive">教练工具与流式已验证</span><span :class="row.agentCapability.vision ? 'status-positive' : 'status-muted'">{{ row.agentCapability.vision ? '读图已验证' : '读图尚未验证' }}</span><span class="tested-time">{{ formatShortTime(row.agentCapability.verifiedAt) }}</span><span class="status-note">配置变更后需重新验证</span></template>
            <span v-else class="status-muted">尚未验证工具能力</span>
            <span v-if="row.photoAgentCapability" class="status-positive">整页拍题：读图与工具已验证</span>
            <span v-else-if="['deepseek', 'zhipu'].includes(row.provider)" class="status-muted">整页拍题尚未验证</span>
          </div><span v-else class="status-muted">不适用</span></template>
        </el-table-column>
        <el-table-column label="学生选择" min-width="145">
          <template #default="{ row }">
            <div class="model-status-stack">
              <span :class="studentAvailability(row).available ? 'status-positive' : 'status-muted'">{{ studentAvailability(row).label }}</span>
              <span class="status-note">{{ studentAvailability(row).hint }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column v-if="canConfigure" label="操作" width="190" align="center">
          <template #default="{ row }">
            <div class="action-cell">
              <el-button type="primary" link size="small" @click="openDialog(row)">编辑</el-button>
              <el-tooltip :content="row.capability === 'transcription' ? '语音转写由统一网关测试' : !canTestModel(row) ? '请先配置 API Key' : ''" :disabled="canTestModel(row)" placement="top">
                <span><el-button link size="small" :disabled="!canTestModel(row) || testingIds.includes(row.id)" @click="handleTestConnection(row)">{{ testingIds.includes(row.id) ? '测试中' : '测试' }}</el-button></span>
              </el-tooltip>
              <el-button v-if="row.capability !== 'transcription'" link size="small" :disabled="agentTestingIds.includes(row.id) || agentDisablingIds.includes(row.id)" @click="openAgentTest(row)">{{ agentTestingIds.includes(row.id) ? '验证中' : 'Agent 测试' }}</el-button>
              <el-button v-if="row.agentCapability" link size="small" :disabled="agentTestingIds.includes(row.id) || agentDisablingIds.includes(row.id)" @click="handleDisableAgent(row)">{{ agentDisablingIds.includes(row.id) ? '关闭中' : '关闭 Agent' }}</el-button>
              <el-button v-if="row.photoAgentCapability" link size="small" :disabled="agentTestingIds.includes(row.id) || agentDisablingIds.includes(row.id)" @click="handleDisableAgent(row, 'photo')">关闭整页拍题</el-button>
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
    </el-card>

    <el-dialog v-model="agentResultVisible" title="Agent 能力验证" width="min(560px, 94vw)" append-to-body :close-on-click-modal="false">
      <p>验证 {{ agentTestTarget?.displayLabel }} 的工具调用与流式回复。</p>
      <el-radio-group v-model="agentTestScope" :disabled="agentTestingIds.includes(agentTestTarget?.id)" @change="agentResult = null">
        <el-radio-button label="coach">普通教练</el-radio-button>
        <el-radio-button label="photo" :disabled="!['deepseek', 'zhipu'].includes(agentTestTarget?.provider)">拍题官方通道</el-radio-button>
      </el-radio-group>
      <p v-if="agentTestScope === 'photo'" class="form-hint">使用当前模型的官方接口，必须同时通过合成图片识别和工具往返验证。</p>
      <el-checkbox v-else v-model="agentTestVision" :disabled="agentTestingIds.includes(agentTestTarget?.id)">同时验证图片输入（使用合成示例图片）</el-checkbox>
      <el-alert v-if="agentResult" :type="agentResult.success ? 'success' : 'warning'" :title="agentResult.success ? '工具能力验证通过' : '工具能力尚未通过'" :description="agentResult.message" :closable="false" />
      <dl v-if="agentResult?.capability" class="agent-capability-details"><dt>模型别名</dt><dd>{{ agentResult.capability.alias }}</dd><dt>工具调用与流式</dt><dd>已验证</dd><dt>图像输入</dt><dd>{{ agentResult.capability.vision ? '已验证' : '未验证' }}</dd><dt>验证时间</dt><dd>{{ formatTime(agentResult.capability.verifiedAt) }}</dd></dl>
      <p class="form-hint">验证通过会保存当前配置的能力记录。修改模型、网关路由或协议后，需要重新验证；此结果不代表教学效果已验收。</p>
      <template #footer><el-button type="primary" :loading="agentTestingIds.includes(agentTestTarget?.id)" @click="handleTestAgent">{{ agentResult ? '重新验证' : '开始验证' }}</el-button></template>
    </el-dialog>

    <!-- ═══ 新增/编辑弹窗 ═══ -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑AI模型' : '新增AI模型'" width="min(680px, 94vw)" append-to-body :close-on-click-modal="false" class="model-dialog">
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
        <el-form-item :label="form.capability === 'transcription' ? '网关模型别名' : '模型编码'" prop="modelCode">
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
        <el-form-item label="模型用途">
          <el-radio-group v-model="form.capability">
            <el-radio value="chat">文字教练</el-radio>
            <el-radio value="transcription">语音转写</el-radio>
          </el-radio-group>
          <div class="form-hint">语音转写仅供长按语音输入使用，不出现在学生的文字教练选择器。</div>
        </el-form-item>
        <el-form-item label="用途标签"><el-select v-model="form.usageTag" clearable placeholder="选择或手填" allow-create filterable style="width:100%"><el-option label="默认问答" value="默认问答" /><el-option label="高质量推理" value="高质量推理" /><el-option label="低成本问答" value="低成本问答" /><el-option label="语音陪练" value="语音陪练" /><el-option label="后台内容生成" value="后台内容生成" /><el-option label="备用模型" value="备用模型" /></el-select></el-form-item>
        <el-form-item v-if="form.capability === 'chat'" label="学生端可见">
          <el-switch v-model="form.allowStudentSelect" :active-value="1" :inactive-value="0" />
          <span class="form-hint" style="margin-left:8px">{{ form.allowStudentSelect ? '此模型将出现在学生端老师选择器' : '不出现在学生端（需开启后学生才可用）' }}</span>
        </el-form-item>

        <p v-if="form.capability === 'chat'" class="form-hint">保存后点击「测试」，连接成功并开启「学生端可见」后，孩子即可选择此模型。</p>
        <p v-else class="form-hint">模型编码必须与 AI Gateway 的转写路由别名一致；密钥和上游地址由网关托管。</p>

        <!-- API Key -->
        <template v-if="form.capability === 'chat'">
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
        <el-form-item label="API 地址"><el-input v-model="form.apiBaseUrl" placeholder="自动填写完整接口地址，如 https://api.deepseek.com/v1/chat/completions" /></el-form-item>
        </template>

        <!-- 高级配置 — 可折叠 -->
        <div class="form-section-title collapsible" @click="showAdvanced = !showAdvanced">
          <span>高级配置</span>
          <span class="collapse-icon">{{ showAdvanced ? '▲' : '▼' }}</span>
        </div>
        <template v-if="showAdvanced">
          <el-row :gutter="16">
            <el-col :span="8">
              <el-form-item label="温度"><el-input-number v-model="form.temperature" :disabled="form.capability === 'transcription'" :min="0" :max="2" :step="0.1" :precision="1" size="small" style="width:100%" /></el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="Top P"><el-input-number v-model="form.topP" :disabled="form.capability === 'transcription'" :min="0" :max="1" :step="0.05" :precision="2" size="small" style="width:100%" /></el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="超时(ms)"><el-input-number v-model="form.timeoutMs" :min="1000" :max="120000" :step="1000" size="small" style="width:100%" /></el-form-item>
            </el-col>
          </el-row>
          <el-form-item v-if="form.capability === 'chat'" label="Max Tokens"><el-input-number v-model="form.maxTokens" :min="1" :max="999999" /></el-form-item>
          <el-form-item :label="form.capability === 'transcription' ? '设为默认转写模型' : '设为默认模型'"><el-switch v-model="form.isDefault" :active-value="1" :inactive-value="0" /> <span class="form-hint">{{ form.isDefault ? '此用途的默认模型' : '取消默认' }}</span></el-form-item>
          <el-form-item v-if="form.capability === 'chat'" label="降级模型">
            <el-select v-model="form.fallbackModelId" clearable placeholder="选择降级模型" style="width:100%">
              <el-option v-for="am in activeModels" :key="am.id" :value="am.id" :disabled="am.id === editingId" :label="am.displayLabel + ' (' + am.provider + ')'" />
            </el-select>
            <span class="form-hint">连接失败时自动降级到此模型</span>
          </el-form-item>
          <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" /></el-form-item>
          <el-form-item label="状态" v-if="isEdit"><el-switch v-model="form.isActive" :active-value="1" :inactive-value="0" /></el-form-item>
          <el-form-item v-if="form.capability === 'chat'" label="系统提示词">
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
    <el-dialog v-model="testResultVisible" title="测试连接结果" width="min(620px, 94vw)" append-to-body :close-on-click-modal="false">
      <div v-if="testResult" class="test-result-body">
        <div class="test-status-banner" :class="testResult.success ? 'test-success' : 'test-fail'">
          <span class="test-icon">{{ testResult.success ? '✅' : '❌' }}</span>
          <span class="test-status-text">{{ testResult.success ? '连接成功' : '连接失败' }}</span>
        </div>

        <div class="test-guidance" role="status">
          <strong>{{ testGuidance.title }}</strong>
          <p>{{ testGuidance.hint }}</p>
        </div>
        <details class="test-diagnostics">
          <summary>查看技术详情</summary>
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
        </details>
      </div>
      <template #footer>
        <el-button type="primary" @click="testResultVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'
import Sortable from 'sortablejs'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const canConfigure = computed(() => auth.activeRole === 'admin_super')

// ─── 列表 ───
const list = ref<any[]>([])
const loading = ref(false)
const sortingLoading = ref(false)
const tableRef = ref<any>(null)
const p = reactive({ total: 0 })
const activeModels = ref<any[]>([])

function canTestModel(row: any): boolean {
  if (row.capability === 'transcription') return false
  // 兼容尚未返回 canTest 字段的已部署后端。
  return row.canTest ?? Boolean(row.hasKey || row.provider === 'ollama')
}

function studentAvailability(row: any) {
  if (row.capability === 'transcription') return { available: false, label: '语音输入专用', hint: '不显示在文字教练列表' }
  if (!row.isActive) return { available: false, label: '已禁用', hint: '学生端不显示' }
  if (!row.allowStudentSelect) return { available: false, label: '未向学生开放', hint: '可在编辑中开启' }
  if (row.connectionStatus !== 1 && !canTestModel(row)) return { available: false, label: '待配置', hint: '需要先填写 API Key' }
  if (row.connectionStatus !== 1) return { available: false, label: '暂不可选', hint: row.connectionStatus === 2 ? '连接测试未通过' : '需要先测试连接' }
  return { available: true, label: '学生可选', hint: '已加入 AI 教练列表' }
}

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
    const res = await request.get('/ai-models', { params: { page: 1, pageSize: 100 } })
    list.value = res.data.list
    p.total = res.data.total
    await nextTick()
    initSortable()
  } finally { loading.value = false }
}

// ─── SortableJS 拖拽排序 ───
let sortableInstance: Sortable | null = null
onBeforeUnmount(() => {
  sortableInstance?.destroy()
  document.body.style.cursor = ''
})

function initSortable() {
  if (sortableInstance) {
    sortableInstance.destroy()
    sortableInstance = null
  }
  const el = tableRef.value?.$el?.querySelector('.el-table__body-wrapper tbody')
  if (!canConfigure.value || !el || list.value.length === 0) return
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
  capability: 'chat' as 'chat' | 'transcription',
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
      capability: row.capability || 'chat',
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
      name: '', displayName: '', provider: '', modelCode: '', usageTag: '', capability: 'chat',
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
    capability: form.capability,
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
const testingIds = ref<number[]>([])
const agentTestingIds = ref<number[]>([])
const agentDisablingIds = ref<number[]>([])
const agentResultVisible = ref(false)
const agentResult = ref<any>(null)
const agentTestTarget = ref<any>(null)
const agentTestVision = ref(false)
const agentTestScope = ref<'coach' | 'photo'>('coach')
function openAgentTest(row: any) {
  agentTestTarget.value = row
  agentTestVision.value = false
  agentTestScope.value = 'coach'
  agentResult.value = null
  agentResultVisible.value = true
}
async function handleTestAgent() {
  const row = agentTestTarget.value
  if (!row || !canConfigure.value || agentTestingIds.value.includes(row.id)) return
  agentTestingIds.value = [...agentTestingIds.value, row.id]
  agentResult.value = null
  try {
    const body = agentTestScope.value === 'photo' ? { vision: true, scope: 'photo' } : { vision: agentTestVision.value }
    const result = await request.post(`/ai-models/${row.id}/test-agent`, body, { timeout: 120000 })
    if (agentTestTarget.value?.id === row.id) agentResult.value = result.data
    await fetchData()
  } catch (error: any) {
    if (agentTestTarget.value?.id === row.id) agentResult.value = { success: false, message: error?.response?.data?.message || '验证未完成，请稍后重试。' }
  } finally { agentTestingIds.value = agentTestingIds.value.filter(id => id !== row.id) }
}
async function handleDisableAgent(row: any, scope: 'coach' | 'photo' = 'coach') {
  if (!canConfigure.value || agentTestingIds.value.includes(row.id) || agentDisablingIds.value.includes(row.id)) return
  agentDisablingIds.value = [...agentDisablingIds.value, row.id]
  try {
    await request.delete(`/ai-models/${row.id}/agent-capability`, scope === 'photo' ? { params: { scope } } : undefined)
    if (agentTestTarget.value?.id === row.id) agentResult.value = null
    await fetchData()
    ElMessage.success(scope === 'photo' ? '整页拍题工具能力已关闭，可继续人工框选。' : 'Agent 已关闭，后续回复使用普通对话；已有学习记录保留。')
  } catch (error: any) { ElMessage.error(error?.response?.data?.message || '关闭未完成，请稍后重试。') }
  finally { agentDisablingIds.value = agentDisablingIds.value.filter(id => id !== row.id) }
}
const testGuidance = computed(() => {
  const result = testResult.value
  if (result?.success) return { title: '模型接口已连通', hint: '保持模型启用，并开启「学生端可见」，即可加入 AI 教练的选择列表。' }
  let errorCode = ''
  for (const raw of [result?.responseBody, result?.message, result?.error]) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      if (parsed?.error?.code !== undefined) { errorCode = String(parsed.error.code); break }
    } catch { /* 服务商也可能返回纯文本错误。 */ }
  }
  if (errorCode === '1113') return { title: 'API 账户余额不足', hint: '请在当前 API 服务商查看可用余额或适用的资源包，确认到账后重新测试。' }
  if (result?.statusCode === 401) return { title: 'API Key 验证失败', hint: '请确认密钥有效，并且属于当前 API 地址对应的服务商，再保存重测。' }
  if (result?.statusCode === 403) return { title: '当前账户无权调用', hint: '请在服务商后台确认该密钥的模型权限和访问限制。' }
  if (result?.statusCode === 404 || errorCode === '1211') return { title: '接口或模型不存在', hint: '请核对完整 API 地址和模型编码；使用中转服务时，以中转服务提供的配置为准。' }
  if (result?.statusCode === 429) return { title: '服务商暂时拒绝了请求', hint: '请查看服务商的额度与调用频率限制，稍后重试；具体原因见下方技术详情。' }
  if (/timeout|timed out|aborted|超时/i.test(String(result?.message || result?.error || ''))) return { title: '连接等待超时', hint: '请检查 API 地址和服务商状态；必要时在高级配置中调整超时时间。' }
  return { title: '连接尚未通过', hint: '请查看下方返回详情，核对 API 地址、密钥和模型编码后重新测试。' }
})

async function handleTestConnection(row: any) {
  if (testingIds.value.includes(row.id)) return
  if (!canTestModel(row)) {
    ElMessage.warning('请先配置 API Key')
    return
  }

  testingIds.value = [...testingIds.value, row.id]
  const loadingMsg = ElMessage({ type: 'info', message: `正在测试 ${row.displayLabel || row.name} 的连接...`, duration: 0 })
  try {
    const res = await request.post(`/ai-models/${row.id}/test`)
    testResult.value = res.data
    testResultVisible.value = true
    fetchData()
  } catch (err: any) {
    const errMsg = err?.response?.data?.message || err?.message || '测试连接请求失败'
    ElMessage.error(errMsg)
  } finally {
    testingIds.value = testingIds.value.filter(id => id !== row.id)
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
:global(.model-dialog .el-dialog__body) { max-height: 70vh; overflow-y: auto; }
@media (max-width: 600px) {
  :global(.model-dialog .el-form-item) { flex-direction: column; align-items: stretch; }
  :global(.model-dialog .el-form-item__label) { justify-content: flex-start; width: auto !important; }
  :global(.model-dialog .el-form-item__content) { margin-left: 0 !important; }
}

.model-code-wrap { display: flex; align-items: center; width: 100%; }
.model-sync-hint { font-size: 11px; color: var(--color-text-placeholder); margin-top: 4px; }
</style>
<style scoped>
.model-management { min-width: 0; max-width: 100%; }

.model-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.availability-hint { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
.model-table-card { min-width: 0; }
.model-table-card :deep(.el-card__body) { padding: 16px; }
.model-table-card :deep(.el-table .cell) { padding: 4px 12px; }
.model-table-card :deep(.el-table__cell) { padding-top: 8px; padding-bottom: 8px; }
.model-identity, .model-status-stack { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.model-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.model-display-name { font-size: 15px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.model-code { color: var(--color-text-secondary); overflow-wrap: anywhere; line-height: 1.5; }
.model-usage, .status-note { font-size: 12px; line-height: 1.5; color: var(--color-text-secondary); }
.status-positive { color: #426b15; font-weight: 600; }
.status-negative { color: #b63832; font-weight: 600; }
.status-muted { color: var(--color-text-secondary); font-weight: 500; }
.mobile-table-hint { display: none; }

@media (max-width: 600px) {
  .mobile-table-hint { display: block; margin: 0 0 10px; color: var(--color-text-secondary); font-size: 12px; }
  .model-toolbar { align-items: flex-start; flex-direction: column; }
  .model-table-card :deep(.el-card__body) { padding: 10px; }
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
  overflow-wrap: anywhere;
}
.tested-time { font-size: 13px; color: var(--color-text-secondary); }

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
  background: var(--color-brand-blue-bg) !important;
}
.drag-chosen { background: var(--el-color-success-light-9) !important; }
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
  margin-left: 0;
  padding: 0 5px;
  min-height: 32px;
  font-size: 12px;
}
.action-cell .el-button--primary { color: #914600; background: none; box-shadow: none; }
.action-cell .el-button--warning { color: #815200; }
.action-cell .el-button--danger { color: #b63832; }
.action-cell .el-button--success { color: #426b15; }

/* 弹窗表单分区标题 */
.form-section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  padding: 8px 0 4px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--color-border-light);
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
.key-status-label { font-size: 13px; color: var(--color-success); font-weight: 500; }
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
.test-status-banner.test-success { background: var(--el-color-success-light-9); color: var(--color-success); }
.test-status-banner.test-fail { background: #fef0f0; color: #f56c6c; }
.test-icon { font-size: 22px; }
.test-status-text { font-size: 16px; }
.test-guidance { margin: 0 0 20px; line-height: 1.7; }
.test-guidance strong { font-size: 17px; }
.test-guidance p { margin: 6px 0 0; color: var(--color-text-secondary); }
.test-diagnostics summary { cursor: pointer; padding: 8px 0; color: var(--color-text-secondary); }
.test-diagnostics :deep(.el-descriptions__content) { overflow-wrap: anywhere; }
.test-details { margin-top: 8px; }
.response-body-text {
  max-height: 160px; overflow-y: auto;
  background: var(--color-secondary-bg); padding: 8px 12px; border-radius: 4px;
  font-size: 12px; line-height: 1.6; white-space: pre-wrap;
  word-break: break-all; margin: 0;
}

/* 保证 model-dialog 内的 el-row 间距正常 */
:deep(.model-dialog .el-row) { margin-bottom: 0; }
</style>
