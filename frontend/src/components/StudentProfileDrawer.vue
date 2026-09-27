<template>
  <el-drawer :class="['student-garden-drawer', `student-style-${studentStyleTheme}`]" :model-value="modelValue" title="个人资料" direction="rtl" size="min(440px, 100%)" :with-header="true" @close="$emit('update:modelValue', false)">
    <div class="profile-drawer">
      <el-skeleton v-if="state.status === 'loading'" :rows="8" animated />
      <section v-else-if="state.status === 'failed'" class="drawer-state" role="status"><p>{{ state.message }}</p><button type="button" @click="resource.refresh">重新加载</button></section>
      <template v-else>
        <section class="profile-section avatar-section" aria-labelledby="avatar-title">
          <div class="current-avatar" :class="`avatar-${selectedAvatar}`" aria-hidden="true">{{ avatarGlyph(selectedAvatar) }}</div>
          <div><h2 id="avatar-title">选择你的头像</h2><p>选中的头像会随学生账号同步。</p></div>
          <div class="avatar-options" role="radiogroup" aria-label="头像选择">
            <button v-for="option in avatarOptions" :key="option.id" type="button" class="avatar-option" :class="{ selected: selectedAvatar === option.id }" :aria-checked="selectedAvatar === option.id" role="radio" @click="selectedAvatar = option.id">{{ option.glyph }}</button>
          </div>
        </section>
        <section class="profile-section" aria-labelledby="basic-title">
          <h2 id="basic-title">基本信息</h2>
          <label for="drawer-name">昵称<input id="drawer-name" v-model="displayName" maxlength="100" :disabled="saving" /></label>
          <div class="info-grid">
            <div v-if="showAccountFacts"><span>用户名</span><strong>{{ state.account.username }}</strong></div>
            <div v-if="showAccountFacts"><span>注册日期</span><strong>{{ new Date(state.account.createdAt).toLocaleDateString('zh-CN') }}</strong></div>
            <div><span>年级</span><strong>{{ gradeName }}</strong></div>
            <div><span>学校</span><strong>{{ schoolName }}</strong></div>
            <div><span>联系方式</span><strong>{{ state.account.maskedPhone || '未登记' }}</strong></div>
          </div>
          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        </section>
        <section class="profile-section institution" aria-labelledby="institution-title"><h2 id="institution-title">所属机构</h2><p>{{ schoolName === '暂未登记' ? '暂未加入机构，请联系老师或管理员。' : schoolName }}</p></section>
      </template>
    </div>
    <template #footer><div class="drawer-footer"><button type="button" class="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">取消</button><button type="button" class="primary" :disabled="saving || state.status !== 'loaded'" @click="save">{{ saving ? '保存中…' : '保存' }}</button></div></template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { getStudentAccount, updateStudentAvatarPreset, updateStudentDisplayName } from '@/api/student'
import { createStudentAccountResource, type StudentAvatarPreset } from '@/modules/student-account'
import { useStudentStyleTheme } from '@/modules/student-style-theme'

const props = defineProps<{ modelValue: boolean; showAccountFacts?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const { studentStyleTheme } = useStudentStyleTheme()
const resource = createStudentAccountResource({ read: getStudentAccount, updateDisplayName: updateStudentDisplayName, changePassword: async () => undefined })
const state = computed(() => resource.state.value)
const displayName = ref('')
const selectedAvatar = ref<StudentAvatarPreset>('sun')
const saving = ref(false)
const error = ref('')
const avatarOptions: ReadonlyArray<{ id: StudentAvatarPreset; glyph: string }> = [
  { id: 'sun', glyph: '🙂' }, { id: 'book', glyph: '📚' }, { id: 'rocket', glyph: '🚀' }, { id: 'pencil', glyph: '✏️' }, { id: 'leaf', glyph: '🌿' }, { id: 'star', glyph: '⭐' }, { id: 'planet', glyph: '🪐' }, { id: 'music', glyph: '🎵' }, { id: 'ball', glyph: '⚽' },
]
watch(() => state.value, account => { if (account.status === 'loaded') { displayName.value = account.account.name; selectedAvatar.value = account.account.avatarPreset } }, { immediate: true })
watch(() => props.modelValue, visible => { if (visible) void resource.refresh() }, { immediate: true })
onUnmounted(resource.dispose)
const gradeName = computed(() => state.value.status === 'loaded' && state.value.account.enrollment.status === 'available' ? state.value.account.enrollment.gradeName || '暂未分配年级' : '暂未登记')
const schoolName = computed(() => state.value.status === 'loaded' && state.value.account.enrollment.status === 'available' ? state.value.account.enrollment.schoolName || '暂未登记' : '暂未登记')
function avatarGlyph(id: StudentAvatarPreset) { return avatarOptions.find(option => option.id === id)?.glyph || '🙂' }
async function save() {
  if (state.value.status !== 'loaded' || saving.value) return
  const requestedName = displayName.value.trim()
  saving.value = true; error.value = ''
  try {
    if (selectedAvatar.value !== state.value.account.avatarPreset) {
      await updateStudentAvatarPreset({ schemaVersion: 1, avatarPreset: selectedAvatar.value, expectedAccountStateVersion: state.value.account.accountStateVersion })
      await resource.refresh()
    }
    if (state.value.status === 'loaded' && requestedName !== state.value.account.name) {
      const updated = await resource.updateDisplayName(requestedName)
      if (!updated) {
        error.value = resource.displayNameState.value.status === 'failed' ? resource.displayNameState.value.message : '资料保存失败，请重试。'
        return
      }
    }
    emit('update:modelValue', false)
  } catch { error.value = '资料保存失败，请重试。' }
  finally { saving.value = false }
}
</script>

<style scoped>
.profile-drawer { display:grid; gap:16px; padding:0 4px 92px; }.profile-section { padding:20px; border:1px solid var(--color-border); border-radius:16px; background:var(--color-bg-card); }.profile-section h2 { margin:0; color:var(--color-brand-blue-dark); font-size:17px; }.avatar-section { display:grid; grid-template-columns:auto minmax(0, 1fr); gap:14px; align-items:center; }.current-avatar { display:grid; width:84px; height:84px; place-items:center; border-radius:50%; border:4px solid #dceefa; background:#eaf4fa; font-size:38px; }.avatar-section p { margin:6px 0 0; color:var(--color-text-secondary); font-size:13px; }.avatar-options { grid-column:1 / -1; display:flex; flex-wrap:wrap; gap:9px; }.avatar-option { display:grid; width:42px; height:42px; place-items:center; border:2px solid transparent; border-radius:50%; background:#eef6fb; font-size:20px; cursor:pointer; }.avatar-option.selected { border-color:#17699b; box-shadow:0 0 0 3px #dceefa; }.profile-section label { display:grid; gap:7px; margin-top:16px; color:var(--color-brand-blue-dark); font-size:14px; font-weight:700; }.profile-section input { min-height:42px; box-sizing:border-box; padding:8px 11px; border:1px solid var(--color-border); border-radius:9px; background:#f5f8fb; color:var(--color-text-primary); font:inherit; }.info-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; margin-top:16px; }.info-grid div, .institution { background:#f5f8fb; }.info-grid div { min-width:0; padding:12px; border-radius:10px; }.info-grid span { display:block; color:var(--color-text-secondary); font-size:12px; }.info-grid strong { display:block; margin-top:5px; overflow-wrap:anywhere; color:var(--color-text-primary); font-size:14px; }.institution p { margin:10px 0 0; color:var(--color-text-regular); }.drawer-footer { display:flex; justify-content:flex-end; gap:10px; }.drawer-footer button, .drawer-state button { min-height:40px; padding:8px 16px; border-radius:9px; font:inherit; font-weight:700; cursor:pointer; }.secondary { border:1px solid var(--color-border); background:#fff; color:var(--color-text-regular); }.primary { border:1px solid #17699b; background:#17699b; color:#fff; }.primary:disabled, .secondary:disabled { opacity:.6; cursor:wait; }.form-error { margin:10px 0 0; color:var(--color-danger); font-size:13px; }.drawer-state { padding:24px; color:var(--color-text-secondary); }@media (max-width:520px) { .info-grid { grid-template-columns:1fr; }.profile-section { padding:16px; } }
</style>
