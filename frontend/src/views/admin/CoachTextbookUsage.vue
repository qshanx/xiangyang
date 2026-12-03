<template>
  <el-dialog :model-value="true" class="coach-textbook-usage" title="教材使用状态" width="min(1160px, 96vw)" @close="emit('close')">
    <div class="toolbar"><span>近 7 天按答复轮次去重。单册检索按已记录的调用统计，多册引用按保存的同版 PDF 页归属；「未记录」表示证据不足。</span><el-button :loading="loading" @click="load">刷新</el-button></div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table v-else :data="items" v-loading="loading" empty-text="没有获准查看的教材">
      <el-table-column label="教材" min-width="155"><template #default="{row}"><strong>{{ row.name }}</strong><div>{{ [row.grade,row.subject,row.edition].filter(Boolean).join(' · ') }}</div></template></el-table-column>
      <el-table-column label="加工与学生可用性" min-width="140"><template #default="{row}">{{ textbookStageLabel(row.lastJob) }}<div>{{ row.published ? '教材库已发布' : '教材库未发布' }}</div><div>{{ row.studentUsable ? '有权学生可选 · ' + modes[row.indexMode] : '学生暂不可选' }}</div></template></el-table-column>
      <el-table-column label="就绪版本" min-width="118"><template #default="{row}">{{ row.readyVersions.map((v: Version) => v.documentId + ' · v' + v.generation).join('，') || '暂无' }}</template></el-table-column>
      <el-table-column label="版本分块 / 向量" min-width="108"><template #default="{row}">{{ row.chunks }} / {{ row.vectors }}<div v-if="row.legacyChunks">旧索引 {{ row.legacyChunks }} 块</div></template></el-table-column>
      <el-table-column label="检索 / 引用轮次" min-width="115"><template #default="{row}">{{ row.retrievedRounds ?? '未记录' }} / {{ row.citedRounds ?? '未记录' }}</template></el-table-column>
      <el-table-column label="最近失败" min-width="135"><template #default="{row}"><template v-if="row.lastFailure">{{ reasons[row.lastFailure.reason] || row.lastFailure.reason }}<div>{{ new Date(row.lastFailure.at).toLocaleString() }}</div></template><span v-else>无已记录失败</span></template></el-table-column>
    </el-table>
    <el-pagination v-if="total > pageSize" v-model:current-page="page" :page-size="pageSize" :total="total" layout="prev,pager,next,total" @current-change="load" />
  </el-dialog>
</template>
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import request from '@/api/request'
import { textbookStageLabel } from '@/modules/textbook-processing'
type Version = { documentId: number; generation: number }
const modes: Record<string,string> = { versioned_vector: '版本向量', versioned_lexical: '版本词法', legacy: '旧索引', mixed: '混合索引' }
type Row = { kbId: number; name: string; grade?: string; subject?: string; edition?: string; published: boolean;
  studentUsable: boolean; indexMode: string;
  lastJob: { stage: string; status: string } | null; readyVersions: Version[]; chunks: number; vectors: number; legacyChunks: number;
  retrievedRounds: number | null; citedRounds: number | null; lastFailure: {reason: string; at: string} | null }
const emit = defineEmits<{ close: [] }>()
const items = ref<Row[]>([]), page = ref(1), total = ref(0), pageSize = 20
const loading = ref(false), error = ref('')
const reasons: Record<string, string> = { not_ready: '教材未就绪', retrieval_failed: '检索失败', scope_invalid: '教材范围无效',
  access_denied: '教材访问受限', original_page_unverified: '原页未核实', sources_filtered: '引用未通过校验',
  sources_unresolved: '来源未定位', no_relevant_content: '未命中相关正文', answer_failed: '生成答复失败', answer_stopped: '答复中止',
  PROCESSING_FAILED: '加工失败' }
let controller: AbortController | undefined
async function load() {
  controller?.abort()
  const current = controller = new AbortController()
  loading.value = true
  error.value = ''
  try {
    const response: any = await request.get('/knowledge-admin/coach-textbooks/usage', { params: { page: page.value, pageSize }, signal: current.signal })
    if (current.signal.aborted) return
    const result = response?.data ?? response
    items.value = result.items
    total.value = result.total
  } catch {
    if (!current.signal.aborted) { error.value = '无法读取教材使用状态，请核对当前角色与查看权限。'; items.value = []; total.value = 0 }
  } finally { if (!current.signal.aborted) loading.value = false }
}
onMounted(load)
onBeforeUnmount(() => controller?.abort())
</script>
<style scoped>.toolbar { display:flex; justify-content:space-between; align-items:center; gap:1rem; margin-bottom:1rem }.el-pagination { margin-top:1rem }</style>
