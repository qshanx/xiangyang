<template>
  <main class="vocabulary-manage">
    <p>导入一行一个词条。可填写 <code>contextHintZh</code> 作为中译英语境题的中文提示；未填写时会使用例句翻译。系统生成英音和 IPA 后，才能发布给学生。</p>
    <textarea v-model="source" aria-label="词汇 JSON 导入" spellcheck="false" />
    <details><summary>独立语境理解题（可选）</summary><p>contexts 数组随词条版本发布。每题包含 id、sense、sentence、question、options、correctIndex（从 0 开始）、explanation、source；hint 和 diagnostic 可选。sense 必须匹配已审核词义。没有题目时保留原双向学习。</p><pre>{{ contextFormat }}</pre></details>
    <div class="actions"><button type="button" @click="importEntries">导入为草稿</button><span v-if="notice">{{ notice }}</span></div>
    <section><h2>最近词条</h2><p v-if="loading">加载中…</p><table v-else><thead><tr><th>单词</th><th>课时</th><th>版本</th><th>英音</th><th>状态</th><th>操作</th></tr></thead><tbody><tr v-for="entry in entries" :key="entry.id"><td>{{ entry.word }}<small>{{ entry.meaning }}</small></td><td>{{ entry.lesson }}</td><td>v{{ entry.version }}</td><td>{{ entry.ipa || '待生成' }}</td><td>{{ entry.status }} / {{ entry.audioState }}</td><td><button v-if="entry.audioState !== 'ready'" @click="generate(entry.id)">生成英音</button><button v-else-if="entry.status !== 'published'" @click="publish(entry.id)">发布</button></td></tr></tbody></table></section>
  </main>
</template>
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import request from '@/api/request'
const entries = ref<any[]>([]); const loading = ref(true); const notice = ref('')
const contextFormat = JSON.stringify({ contexts: [{ id: '唯一题号', sense: '审核后的目标义项', sentence: '审核后的语境句', question: '题干', options: ['选项一', '选项二'], correctIndex: 0, explanation: '解释', source: '来源与位置', diagnostic: { question: '可选辨义题', options: ['义项一', '义项二'], correctIndex: 0 } }] }, null, 2)
const source = ref(`[
  {"grade":"七年级","edition":"人教版","volume":"上册","unitCode":"U1","unitTitle":"第一课时：问候","sortOrder":1,"word":"hello","meaning":"你好","example":"Hello, Lily!","exampleTranslation":"你好，莉莉！","contextHintZh":"向莉莉打招呼。","acceptedChinese":["您好"]}
]`)
async function refresh(){ loading.value=true; try { const response:any=await request.get('/vocabulary-admin/entries'); entries.value=response?.data??response } finally { loading.value=false } }
async function importEntries(){ try { const response:any=await request.post('/vocabulary-admin/entries/import',{entries:JSON.parse(source.value)}); notice.value=`已导入 ${(response?.data??response).length} 条草稿`; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '导入失败：请检查 JSON' } }
async function generate(id:string){ notice.value='正在调用英音生成服务…'; try { await request.post(`/vocabulary-admin/entries/${id}/generate-british-audio`); notice.value='英音已生成'; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '英音生成失败' } }
async function publish(id:string){ const entry=entries.value.find(item=>item.id===id); if(!window.confirm(`确认已审核「${entry?.word}」的词义、音频及 ${entry?.contexts?.length || 0} 道语境理解题？`)) return; try { await request.post(`/vocabulary-admin/entries/${id}/publish`); notice.value='已发布'; await refresh() } catch(e:any){ notice.value=e?.response?.data?.message || '发布失败' } }
onMounted(refresh)
</script>
<style scoped>
.vocabulary-manage{max-width:1120px;margin:0 auto;padding:28px;color:#1e293b}.vocabulary-manage h1{margin:0 0 8px}.vocabulary-manage>p{color:#64748b}.vocabulary-manage textarea{width:100%;min-height:220px;margin-top:16px;padding:14px;border:1px solid #cbd5e1;border-radius:12px;font:13px ui-monospace,SFMono-Regular,Menlo,monospace}.actions{display:flex;align-items:center;gap:14px;margin:12px 0 28px}.actions button,td button{border:0;border-radius:8px;padding:9px 12px;background:#0f766e;color:#fff}.actions span{color:#64748b}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0}th,td{padding:12px;text-align:left;border-bottom:1px solid #e2e8f0;font-size:14px}small{display:block;margin-top:4px;color:#64748b}@media(max-width:700px){.vocabulary-manage{padding:16px;overflow:auto}table{min-width:720px}}
</style>
