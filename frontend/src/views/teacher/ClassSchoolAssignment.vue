<template>
  <section v-if="canManage" class="class-school" aria-label="归属学校">
    <strong>归属学校</strong>
    <span v-if="binding.status === 'loading'" role="status">正在读取…</span>
    <template v-else-if="binding.status === 'failed'">
      <span role="alert">暂时无法读取学校归属</span>
      <ElButton link type="primary" @click="loadBinding">重试</ElButton>
    </template>
    <template v-else>
      <span data-testid="class-school-current">{{ schoolDisplay(binding.school) }}</span>
      <ElButton link type="primary" data-testid="class-school-open" @click="openEditor">设置归属学校</ElButton>
    </template>

    <ElDialog
      v-if="editorOpen"
      v-model="editorOpen"
      title="设置归属学校"
      width="min(500px, calc(100vw - 32px))"
      :close-on-click-modal="false"
      :close-on-press-escape="!saving"
      :show-close="!saving"
    >
      <form class="class-school-search" @submit.prevent="searchSchools">
        <ElInput
          v-model="schoolSearch"
          aria-label="按名称或编码搜索学校"
          placeholder="按名称或编码搜索学校"
          maxlength="100"
          clearable
          :disabled="saving"
          data-testid="class-school-search"
        />
        <ElButton native-type="submit" :disabled="saving" data-testid="class-school-search-submit">搜索</ElButton>
      </form>

      <p v-if="schoolOptionsError" role="alert">暂时无法读取学校列表</p>
      <p v-else-if="!schoolOptions" role="status">正在读取学校…</p>
      <template v-else>
        <p v-if="!schoolOptions.items.length">本页没有匹配的启用学校</p>
        <ul v-else class="class-school-options" aria-label="可选学校">
          <li v-for="school in schoolOptions.items" :key="school.id">
            <ElButton
              :type="selectedSchool?.id === school.id ? 'primary' : 'default'"
              :aria-pressed="selectedSchool?.id === school.id"
              :data-testid="'class-school-option-' + school.id"
              :disabled="saving"
              @click="selectedSchool = school"
            >{{ schoolDisplay(school) }}</ElButton>
          </li>
        </ul>
        <nav v-if="schoolOptions.page > 1 || schoolOptions.hasMore" class="class-school-pages" aria-label="学校分页">
          <ElButton :disabled="saving || schoolOptions.page <= 1" @click="loadOptions(schoolOptions.page - 1)">上一页</ElButton>
          <span>第 {{ schoolOptions.page }} 页</span>
          <ElButton :disabled="saving || !schoolOptions.hasMore" @click="loadOptions(schoolOptions.page + 1)">下一页</ElButton>
        </nav>
      </template>

      <p aria-live="polite">本次保存：{{ schoolDisplay(selectedSchool) }}</p>
      <ElButton v-if="selectedSchool" link type="primary" :disabled="saving" data-testid="class-school-clear" @click="selectedSchool = null">设为未归属</ElButton>
      <p v-if="saveError" role="alert">{{ saveError }}</p>
      <template #footer>
        <ElButton :disabled="saving" @click="editorOpen = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" data-testid="class-school-save" @click="saveBinding">保存归属</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<script setup lang="ts">
import { isAxiosError } from 'axios'
import { ElButton, ElDialog, ElInput } from 'element-plus'
import { onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { useAuthStore } from '@/stores/auth'

type School = { id: number; name: string; code: string; status: number }
type SchoolPage = { items: School[]; page: number; hasMore: boolean }
type SchoolBinding = { school: School | null }
type BindingRead = { status: 'loading' } | { status: 'failed' } | ({ status: 'ready' } & SchoolBinding)

const props = defineProps<{ classId: number }>()
const auth = useAuthStore()
const canManage = ref(false)
const binding = ref<BindingRead>({ status: 'loading' })
const editorOpen = ref(false)
const saving = ref(false)
const saveError = ref('')
const selectedSchool = ref<School | null>(null)
const schoolSearch = ref('')
const schoolOptions = ref<SchoolPage | null>(null)
const schoolOptionsError = ref(false)
let appliedSchoolSearch = ''
let optionsRead = 0
let disposed = false

function schoolDisplay(school: School | null) {
  if (!school) return '未归属'
  return school.name + '（' + school.code + (school.status === 1 ? '' : '，已停用') + '）'
}

function sessionCheck() {
  const epoch = captureSessionEpoch()
  return () => !disposed && canManage.value && auth.activeRole === 'admin_super' && isSessionEpochCurrent(epoch)
}

function unwrap<T>(response: T | { data: T }): T {
  return response && typeof response === 'object' && 'data' in response ? response.data : response
}

async function loadBinding() {
  const current = sessionCheck()
  if (!current()) return
  binding.value = { status: 'loading' }
  try {
    const result = unwrap<SchoolBinding>(await request.get(`/classes/${props.classId}/school`))
    if (current()) binding.value = { status: 'ready', school: result.school }
  } catch {
    if (current()) binding.value = { status: 'failed' }
  }
}

function openEditor() {
  if (!sessionCheck()() || binding.value.status !== 'ready') return
  selectedSchool.value = binding.value.school
  saveError.value = ''
  schoolSearch.value = ''
  editorOpen.value = true
  searchSchools()
}

function searchSchools() {
  appliedSchoolSearch = schoolSearch.value.trim()
  void loadOptions(1)
}

async function loadOptions(page: number) {
  const currentSession = sessionCheck()
  const sequence = ++optionsRead
  const current = () => currentSession() && editorOpen.value && sequence === optionsRead
  if (!current()) return
  schoolOptions.value = null
  schoolOptionsError.value = false
  try {
    const result = unwrap<SchoolPage>(await request.get('/admin/school-organization/schools', {
      params: { query: appliedSchoolSearch, page },
    }))
    if (current()) schoolOptions.value = { ...result, items: result.items.filter(school => school.status === 1) }
  } catch {
    if (current()) schoolOptionsError.value = true
  }
}

async function saveBinding() {
  const current = sessionCheck()
  if (!current() || !editorOpen.value || saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    const result = unwrap<SchoolBinding>(await request.put(`/classes/${props.classId}/school`, {
      schoolId: selectedSchool.value?.id ?? null,
    }))
    if (!current()) return
    binding.value = { status: 'ready', school: result.school }
    editorOpen.value = false
  } catch (error) {
    if (current()) {
      const message: unknown = isAxiosError(error) ? error.response?.data?.message : null
      saveError.value = typeof message === 'string' ? message : '暂时无法保存归属，请重试'
    }
  } finally {
    if (current()) saving.value = false
  }
}

function resetSession() {
  canManage.value = auth.activeRole === 'admin_super' && isSessionEpochCurrent(captureSessionEpoch())
  binding.value = { status: 'loading' }
  editorOpen.value = false
  saving.value = false
  selectedSchool.value = null
  schoolOptions.value = null
  saveError.value = ''
  if (canManage.value) void loadBinding()
}

const unsubscribe = subscribeSessionEpoch(resetSession)
onMounted(resetSession)
onUnmounted(() => {
  disposed = true
  unsubscribe()
})
</script>

<style scoped>
.class-school,
.class-school-search,
.class-school-pages {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.class-school {
  margin-top: 16px;
}
.class-school-search {
  flex-wrap: nowrap;
}
.class-school-options {
  display: grid;
  gap: 6px;
  list-style: none;
  margin: 12px 0;
  padding: 0;
  max-height: 240px;
  overflow: auto;
}
.class-school-options :deep(.el-button) {
  max-width: 100%;
  height: auto;
  min-height: var(--el-component-size);
  white-space: normal;
  text-align: left;
  overflow-wrap: anywhere;
}
</style>
