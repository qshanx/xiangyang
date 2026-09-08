<template>
<div class="teacher-page">
  <PageHeader title="课时固定题库" description="为每个课时的知识点生成固定题库（每知识点 4 选择 + 3 填空 + 1 简答），供学生五步学习流程使用" />

  <el-card class="search-bar">
    <el-form :inline="true">
      <el-form-item label="课程">
        <el-select v-model="courseId" filterable placeholder="选择课程" style="width:220px" @change="onCourseChange">
          <el-option v-for="course in courses" :key="course.id" :label="course.name" :value="course.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="课时">
        <el-select v-model="lessonId" filterable placeholder="选择课时" style="width:260px" :disabled="!lessons.length" @change="fetchStatus">
          <el-option v-for="lesson in lessons" :key="lesson.id" :label="lesson.label" :value="lesson.id" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button @click="fetchStatus" :disabled="!lessonId">刷新状态</el-button>
        <el-button type="primary" @click="generate" :disabled="!lessonId" :loading="generating">生成固定题库</el-button>
      </el-form-item>
    </el-form>
  </el-card>

  <el-card v-loading="loading">
    <template v-if="status">
      <div class="status-head">
        <span>课时：{{ status.lessonTitle }}</span>
        <el-tag v-if="status.ready" type="success" size="small">题库已就绪</el-tag>
        <el-tag v-else type="warning" size="small">题库待准备</el-tag>
      </div>
      <el-table :data="status.knowledgePoints" border stripe style="width:100%">
        <el-table-column prop="knowledgePointId" label="ID" width="60" align="center" />
        <el-table-column prop="name" label="知识点" min-width="160" />
        <el-table-column label="选择题" width="90" align="center"><template #default="{ row }">{{ row.available.choice }}/4</template></el-table-column>
        <el-table-column label="填空题" width="90" align="center"><template #default="{ row }">{{ row.available.fill_blank }}/3</template></el-table-column>
        <el-table-column label="简答题" width="90" align="center"><template #default="{ row }">{{ row.available.written_response }}/1</template></el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.ready" type="success" size="small">已齐备</el-tag>
            <el-tag v-else type="warning" size="small">缺 {{ row.missing.length }} 题</el-tag>
          </template>
        </el-table-column>
      </el-table>
    </template>
    <div v-else class="empty-minor">请选择课程和课时查看题库状态</div>
  </el-card>
</div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'
import PageHeader from '@/components/PageHeader.vue'

type KpStatus = {
  knowledgePointId: number
  name: string
  ready: boolean
  available: { choice: number; fill_blank: number; written_response: number }
  missing: string[]
}
type BankStatus = { lessonId: number; lessonTitle: string; ready: boolean; knowledgePoints: KpStatus[] }

const courses = ref<any[]>([])
const lessons = ref<Array<{ id: number; label: string }>>([])
const courseId = ref<number | null>(null)
const lessonId = ref<number | null>(null)
const status = ref<BankStatus | null>(null)
const loading = ref(false)
const generating = ref(false)

function idempotencyKey() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'idem-' + Date.now() + '-' + Math.random().toString(36).slice(2)
}

async function loadCourses() {
  try {
    const res: any = await request.get('/courses-admin', { params: { page: 1, pageSize: 100 } })
    const data = res.data || res
    courses.value = data.list || []
  } catch { courses.value = [] }
}

async function onCourseChange() {
  lessons.value = []
  lessonId.value = null
  status.value = null
  if (!courseId.value) return
  try {
    const res: any = await request.get('/courses-admin/' + courseId.value)
    const detail = res.data || res
    const units: any[] = detail.chapters || []
    const rows: Array<{ id: number; label: string }> = []
    for (const unit of units) {
      for (const lesson of unit.children || []) {
        if (lesson.type === 'lesson') rows.push({ id: lesson.id, label: `${unit.title} / ${lesson.title}` })
      }
    }
    lessons.value = rows
  } catch { lessons.value = [] }
}

async function fetchStatus() {
  if (!lessonId.value) return
  loading.value = true
  try {
    const res: any = await request.get(`/courses-admin/lessons/${lessonId.value}/question-bank/status`)
    status.value = (res.data || res) as BankStatus
  } catch { status.value = null }
  loading.value = false
}

async function generate() {
  if (!lessonId.value) return
  generating.value = true
  try {
    const res: any = await request.post(`/courses-admin/lessons/${lessonId.value}/question-bank/generate`, {}, { headers: { 'Idempotency-Key': idempotencyKey() } })
    const payload = res.data || res
    if (payload.ready) ElMessage.success('固定题库已生成并齐备')
    else ElMessage.warning('部分知识点生成失败或题量不足，可重试补充')
    await fetchStatus()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '生成失败')
  }
  generating.value = false
}

onMounted(loadCourses)
</script>

<style scoped>
.status-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; font-weight: 600; }
.empty-minor { color: #909399; text-align: center; padding: 32px 0; }
</style>
