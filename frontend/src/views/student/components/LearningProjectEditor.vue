<template>
  <el-dialog class="student-garden-drawer" :model-value="true" :title="focus === 'instruction' ? '整个项目的指令' : project ? '项目设置' : '创建学习项目'" width="min(560px, 92vw)" :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="false" @opened="focusEditor" @close="$emit('close')">
    <template #header="{ titleId }"><div class="editor-heading"><h2 :id="titleId">{{focus === 'instruction' ? '整个项目的指令' : project ? '项目设置' : '创建学习项目'}}</h2><button type="button" :aria-label="focus === 'instruction' ? '关闭项目指令' : project ? '关闭项目设置' : '关闭创建项目'" :disabled="saving" @click="$emit('close')">×</button></div></template>
    <form @submit.prevent="save">
      <label v-if="focus !== 'instruction'">项目名称<input ref="nameInput" v-model="name" maxlength="80" required placeholder="例如：期末复习" :disabled="saving" /></label>
      <template v-if="project">
        <template v-if="focus !== 'instruction'">
        <label>选择教材<input v-model="search" placeholder="搜索教材、学科或年级" /></label>
        <select v-model="subject" aria-label="按学科筛选教材"><option value="">全部学科</option><option v-for="s in subjects" :key="s">{{s}}</option></select>
        <div class="books"><label v-for="b in filtered" :key="b.id"><input v-model="kbIds" type="checkbox" :value="b.id" :disabled="saving" />{{b.name}}</label></div>
        <p v-if="!filtered.length">没有匹配教材。</p>
        <label v-for="id in kbIds.filter(id=>!materials.some(b=>b.id===id))" :key="id"><input v-model="kbIds" type="checkbox" :value="id" />教材已不可用（{{id}}），请取消选择</label>
        </template>
        <template v-if="focus === 'instruction'">
        <p>{{ project.name }} · 项目默认指令</p>
        <label for="project-instruction">AI 教练指令（选填）<textarea id="project-instruction" ref="instructionInput" v-model="requirements" rows="5" maxlength="2000" :disabled="saving" aria-describedby="project-instruction-help" placeholder="例如：每次先让我说出思路；答错时只给一个提示，不直接公布答案。" /></label>
        <p id="project-instruction-help" class="hint">用来约定本项目的讲解方式。教材范围、答题和学习流程仍以系统规则为准；保存后用于本项目之后新建的对话。</p>
        </template>
        <p v-else class="hint">项目指令请从对话底部的“指令”入口设置。</p>
      </template><p v-else class="hint">先起个名字，教材和学习要求可以稍后添加。</p>
      <p v-if="error" role="alert">{{error}}</p>
      <footer><button type="button" :disabled="saving" @click="$emit('close')">取消</button><button type="submit" :disabled="saving||!name.trim()">{{saving?'正在保存…':project?'保存':'创建项目'}}</button></footer>
    </form>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { learningProjectsApi, type LearningProject } from '@/api/learning-projects'
const props = defineProps<{ project: LearningProject | null; materials: any[]; focus?: 'instruction' }>()
const emit = defineEmits<{ close: []; saved: [LearningProject] }>()
const nameInput = ref<HTMLInputElement>()
const instructionInput = ref<HTMLTextAreaElement>()
const name=ref(props.project?.name||''), requirements=ref(props.project?.requirements||''), kbIds=ref<number[]>([...(props.project?.kbIds||[])])
const search=ref(''), subject=ref(''), saving=ref(false), error=ref('')
const subjects=computed(()=>[...new Set(props.materials.map(b=>b.subjectName))].filter(Boolean))
const filtered=computed(()=>props.materials.filter(b=>(!subject.value||b.subjectName===subject.value)&&`${b.name} ${b.gradeName} ${b.subjectName}`.includes(search.value.trim())))
let key=crypto.randomUUID(), previousName=name.value
function focusEditor() { (props.focus === 'instruction' ? instructionInput.value : nameInput.value)?.focus() }
async function save(){
  if(saving.value||!name.value.trim())return
  if(previousName!==name.value){ key=crypto.randomUUID(); previousName=name.value }
  saving.value=true;error.value=''
  try{const res=props.project?await learningProjectsApi.update({...props.project,name:name.value,kbIds:kbIds.value,requirements:requirements.value}):await learningProjectsApi.create(name.value,key);emit('saved',res.data)}
  catch(e:any){error.value=e.response?.data?.message||'保存失败，请重试。'}finally{saving.value=false}
}
</script>
<style scoped>
.editor-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.editor-heading h2{margin:0;font-size:18px}.editor-heading button{min-width:40px;min-height:40px;padding:4px;background:transparent;color:var(--color-primary-dark);font-size:24px;border:0}
label{display:block;margin:12px 0;color:var(--color-text-primary)}input:not([type=checkbox]),textarea,select{display:block;width:100%;box-sizing:border-box;margin-top:6px;border:1px solid var(--color-border);border-radius:8px;padding:10px;font:inherit}input[type=checkbox]{margin-right:10px;accent-color:var(--color-primary)}.books{max-height:220px;overflow:auto}.books label{padding:10px;border:1px solid var(--color-border);border-radius:8px}.hint{color:var(--color-text-secondary);font-size:13px}footer{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}button{padding:10px 18px;border:1px solid var(--color-border);border-radius:8px;cursor:pointer}button[type=submit]{background:var(--color-primary);color:white}button:disabled{opacity:.6;cursor:default}
</style>
<style scoped>
.editor-heading button { color:var(--color-primary-dark); }
label { color:var(--color-text-primary); }
input[type=checkbox] { accent-color:var(--color-primary); }
input:not([type=checkbox]), textarea, select, .books label, button { border-color:var(--color-border); }
.hint { color:var(--color-text-secondary); }
button[type=submit] { background:var(--color-primary); }
:is(button, input, textarea, select):focus-visible { outline:2px solid var(--color-primary); outline-offset:2px; }
</style>
