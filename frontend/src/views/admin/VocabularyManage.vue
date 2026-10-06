<template>
  <router-link v-if="isAdmin" class="vocabulary-demo-link" to="/vocabulary-preview">查看本人词汇演示 →</router-link>

  <main class="vocabulary-manage">
    <p>导入一行一个词条。可填写 <code>contextHintZh</code> 作为中译英语境题的中文提示；未填写时会使用例句翻译。系统生成英音和 IPA 后，才能发布给学生。</p>
    <textarea v-model="source" aria-label="词汇 JSON 导入" spellcheck="false" />
    <details><summary>独立语境理解题（可选）</summary><p>contexts 数组随词条版本发布。每题包含 id、sense、sentence、question、options、correctIndex（从 0 开始）、explanation、source；hint 和 diagnostic 可选。sense 必须匹配已审核词义。没有题目时保留原双向学习。</p><pre>{{ contextFormat }}</pre></details>
    <div class="actions"><button type="button" @click="importEntries">导入为草稿</button><span v-if="notice">{{ notice }}</span></div>
    <section><h2>最近词条</h2><p class="version-note">已发布版本只读。普通修订会在下一轮学习时生效；标记内容错误会停止对应题目且不计入学生成绩。</p>
      <el-form class="entry-search" :model="filters" label-position="top" size="large" @submit.prevent="refresh">
        <el-form-item label="年级"><el-input v-model.trim="filters.grade" aria-label="查找年级" /></el-form-item>
        <el-form-item label="教材版本"><el-input v-model.trim="filters.edition" aria-label="查找教材版本" /></el-form-item>
        <el-form-item label="册别"><el-input v-model.trim="filters.volume" aria-label="查找册别" /></el-form-item>
        <el-form-item label="单元"><el-input v-model.trim="filters.unitCode" aria-label="查找单元" /></el-form-item>
        <el-form-item label="单词"><el-input v-model.trim="filters.word" aria-label="查找单词" /></el-form-item>
        <div class="entry-search-actions">
          <el-button native-type="submit" type="primary" :disabled="loading" :loading="loading">查找词条</el-button>
          <el-button native-type="button" :disabled="loading" @click="clearFilters">清空查找</el-button>
        </div>
      </el-form>
      <p v-if="loading">加载中…</p><table v-else><thead><tr><th>单词</th><th>课时</th><th>版本</th><th>英音</th><th>状态</th><th>操作</th></tr></thead><tbody><tr v-for="entry in entries" :key="entry.id"><td>{{ entry.word }}<small>{{ entry.meaning }}</small></td><td>{{ entry.lesson }}</td><td>v{{ entry.version }}{{ entry.isCurrent ? '（当前）' : '' }}</td><td>{{ entry.ipa || '待生成' }}</td><td>{{ entry.status }} / {{ entry.audioState }}</td><td><button v-if="entry.status === 'draft'" :disabled="generating === entry.id" @click="generateContent(entry)">{{ generating === entry.id ? '生成中…' : '生成提示草稿' }}</button><button v-if="entry.status === 'draft'" @click="editContent(entry)">编辑提示与选项</button><button v-if="entry.audioState !== 'ready' && entry.status === 'draft'" @click="generate(entry.id)">生成英音</button><button v-else-if="entry.status === 'draft'" @click="publish(entry.id)">发布</button><template v-else><button @click="revise(entry.id)">创建修订</button><button class="danger" @click="invalidate(entry)">内容有误</button></template></td></tr></tbody></table></section>
    <section v-if="editing"><h2>提示与四选一 · {{ editing.word }}</h2><label>审核内容 JSON<textarea v-model="contentSource" aria-label="提示与选项内容" /></label><button @click="saveContent">保存为草稿</button><button @click="editing = null">取消</button><p>第一个提示为助记，第二个为英文例句，第三个为中文释义。确认内容后再发布词条版本。</p></section>
  </main>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import request from '@/api/request'
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
const isAdmin = computed(() => ['admin_super', 'admin_authorized', 'admin_regular'].includes(auth.activeRole))
const generating = ref('')
async function generateContent(entry:any) { generating.value = entry.id; try { const response:any = await request.post(`/vocabulary-admin/entries/${entry.id}/generate-study-content`); const draft = response.data ?? response; await refresh(); editContent(draft); notice.value = 'AI 草稿已保存，请核对助记、例句和唯一正确选项后发布' } catch(e:any) { notice.value = e?.response?.data?.message || '生成失败，可手动编辑' } finally { generating.value = '' } }
const editing = ref<any>(null), contentSource = ref('')
function editContent(entry:any) { editing.value = entry; contentSource.value = JSON.stringify(entry.studyContent || { schemaVersion: 1, mnemonic: '', example: '', translation: entry.meaning, options: [entry.meaning, '', '', ''], correctIndex: 0, source: '' }, null, 2) }
async function saveContent() { try { await request.post(`/vocabulary-admin/entries/${editing.value.id}/study-content`, JSON.parse(contentSource.value)); editing.value = null; notice.value = '提示草稿已保存，审核后发布'; await refresh() } catch(e:any) { notice.value = e?.response?.data?.message || '内容格式有误' } }
const entries = ref<any[]>([]); const loading = ref(true); const notice = ref('')
const filters = ref({ grade: '', edition: '', volume: '', unitCode: '', word: '' })
const contextFormat = JSON.stringify({ contexts: [{ id: '唯一题号', sense: '审核后的目标义项', sentence: '审核后的语境句', question: '题干', options: ['选项一', '选项二'], correctIndex: 0, explanation: '解释', source: '来源与位置', diagnostic: { question: '可选辨义题', options: ['义项一', '义项二'], correctIndex: 0 } }] }, null, 2)
const source = ref(`[
  {"grade":"七年级","edition":"人教版","volume":"上册","unitCode":"U1","unitTitle":"第一课时：问候","sortOrder":1,"word":"hello","meaning":"你好","example":"Hello, Lily!","exampleTranslation":"你好，莉莉！","contextHintZh":"向莉莉打招呼。","acceptedChinese":["您好"]}
]`)
async function refresh(){ loading.value=true; try { const params=Object.fromEntries(Object.entries(filters.value).filter(([,value])=>value)); const response:any=await request.get('/vocabulary-admin/entries',{params}); entries.value=response?.data??response } catch(e:any){ entries.value=[]; notice.value=e?.response?.data?.message || '词条读取失败' } finally { loading.value=false } }
async function clearFilters(){ filters.value={grade:'',edition:'',volume:'',unitCode:'',word:''}; await refresh() }
async function importEntries(){ try { const response:any=await request.post('/vocabulary-admin/entries/import',{entries:JSON.parse(source.value)}); notice.value=`已导入 ${(response?.data??response).length} 条草稿`; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '导入失败：请检查 JSON' } }
async function generate(id:string){ notice.value='正在调用英音生成服务…'; try { await request.post(`/vocabulary-admin/entries/${id}/generate-british-audio`); notice.value='英音已生成'; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '英音生成失败' } }
async function publish(id:string){ const entry=entries.value.find(item=>item.id===id); if(!window.confirm(`确认已审核「${entry?.word}」的词义、音频、${entry?.studyContent ? '三层提示和四个选项，以及' : ''} ${entry?.contexts?.length || 0} 道语境理解题？`)) return; const reason=window.prompt('填写发布或修订原因（会保留在版本记录中）'); if(!reason?.trim()) return; try { await request.post(`/vocabulary-admin/entries/${id}/publish`,{reason}); notice.value='已发布；已开始的学习轮次保持原版本'; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '发布失败' } }
async function revise(id:string){ try { const response:any=await request.post(`/vocabulary-admin/entries/${id}/revisions`); const draft=response?.data??response; notice.value=`已创建 v${draft.version} 修订草稿；请生成或复核音频后发布`; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '创建修订失败' } }
async function invalidate(entry:any){ const direction=window.prompt('受影响方向：english_to_chinese / chinese_to_english / context；留空表示全部方向')?.trim() || undefined; if(direction && !['english_to_chinese','chinese_to_english','context'].includes(direction)){ notice.value='方向填写无效'; return } const preview:any=await request.get(`/vocabulary-admin/entries/${entry.id}/invalidation-preview`,{params:{...(direction?{direction}:{})}}).catch((e:any)=>{notice.value=e?.response?.data?.message||'无法获取影响范围'; return null}); if(!preview) return; const data=preview?.data??preview; const reason=window.prompt(`将停止 ${data.activeTaskCount} 道进行中题、排除 ${data.historicalAttemptCount} 条历史判定。请填写原因：`); if(!reason?.trim()) return; if(!window.confirm('确认标记为内容错误？学生原始作答会保留，但本次判定将不计入成绩。')) return; try { await request.post(`/vocabulary-admin/entries/${entry.id}/invalidations`,{direction,reason,idempotencyKey:crypto.randomUUID?.()||`vocab-invalid-${Date.now()}`}); notice.value='内容错误已标记；受影响题已停止，修正版可在后续轮次补练'; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '标记失败' } }
onMounted(refresh)
</script>
<style scoped>
.vocabulary-manage{max-width:1120px;margin:0 auto;padding:28px;color:#1e293b}.vocabulary-manage h1{margin:0 0 8px}.vocabulary-manage>p,.version-note{color:#64748b}.vocabulary-manage textarea{width:100%;min-height:220px;margin-top:16px;padding:14px;border:1px solid #cbd5e1;border-radius:12px;font:13px ui-monospace,SFMono-Regular,Menlo,monospace}.actions{display:flex;align-items:center;gap:14px;margin:12px 0 28px}.actions button,td button{border:0;border-radius:8px;padding:9px 12px;background:#0f766e;color:#fff;margin-right:6px}.danger{background:#b45309} .actions span{color:#64748b}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0}th,td{padding:12px;text-align:left;border-bottom:1px solid #e2e8f0;font-size:14px}small{display:block;margin-top:4px;color:#64748b}@media(max-width:700px){.vocabulary-manage{padding:16px;overflow:auto}table{min-width:720px}}
.entry-search{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0;min-width:0}
.entry-search :deep(.el-form-item){min-width:0;margin-bottom:0}
.entry-search :deep(.el-form-item__content){min-width:0}
.entry-search :deep(.el-input__wrapper){min-height:44px}
.entry-search :deep(.el-input__wrapper:focus-within),.entry-search :deep(.el-button:focus-visible){outline:2px solid var(--color-focus-ring);outline-offset:2px}
.entry-search-actions{grid-column:1/-1;display:flex;justify-content:flex-end;gap:12px}
.entry-search-actions :deep(.el-button){min-height:44px;margin:0}
@media(min-width:1200px){.entry-search{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(max-width:700px){.entry-search{grid-template-columns:minmax(0,1fr)}.entry-search-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
