<template>
  <el-dialog :model-value="open" title="新建错题本" width="min(420px, calc(100vw - 32px))" :before-close="close" :close-on-click-modal="false" append-to-body @opened="nameInput?.focus()">
    <form @submit.prevent="save">
      <label class="name-field">错题本名称<input ref="nameInput" v-model="name" aria-label="错题本名称" maxlength="24" :disabled="saving" autocomplete="off" /></label>
      <p v-if="error" data-testid="notebook-error" role="alert">{{ error }}</p>
      <div class="actions"><el-button :disabled="saving" @click="close">取消</el-button><el-button native-type="submit" type="primary" :loading="saving" data-testid="create-notebook-submit">创建</el-button></div>
    </form>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import { decodeNotebooks, type WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
const props = defineProps<{open: boolean}>()
const emit = defineEmits<{close: []; created: [WrongQuestionNotebook]}>()
const name = ref(''), error = ref(''), saving = ref(false), nameInput = ref<HTMLInputElement | null>(null)
watch(() => props.open, open => { if (open) { name.value = ''; error.value = '' } })
async function close() {
  if (saving.value) return
  if (name.value.trim()) {
    try { await ElMessageBox.confirm('放弃尚未创建的错题本？', '退出新建', {confirmButtonText:'放弃修改',cancelButtonText:'继续编辑'}) } catch { return }
  }
  emit('close')
}
async function save() {
  if (saving.value) return
  const trimmed = name.value.trim()
  if (!trimmed || trimmed.length > 24 || ['全部', '全部错题', '未分类'].includes(trimmed)) { error.value = '请输入 1–24 个字符，不能使用“全部”或“未分类”。'; return }
  const epoch = captureSessionEpoch()
  saving.value = true; error.value = ''
  try {
    const response = await request.post('/student/wrong-question-notebooks', {name:trimmed})
    if (!isSessionEpochCurrent(epoch)) return
    const book = decodeNotebooks([response.data ?? response])[0]
    emit('created', book)
  } catch (e: any) {
    if (isSessionEpochCurrent(epoch)) error.value = e?.response?.data?.message || '暂时无法确认创建结果，请重试或关闭后刷新列表核对。'
  } finally { saving.value = false }
}
</script>
<style scoped>
.name-field { display:grid; gap:10px; font-size:16px; }
input { width:100%; box-sizing:border-box; min-height:44px; border:1px solid var(--color-control-border); border-radius:var(--radius-md); padding:10px; font:inherit; color:var(--color-text-primary); background:var(--color-bg-card); }
.actions { display:flex; justify-content:flex-end; gap:12px; margin-top:24px; }
.actions button { min-height:44px; } p[role=alert] { color:var(--el-color-danger); }
</style>
