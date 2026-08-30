<template>
  <div class="teacher-page">
    <PageHeader title="AI 回答质量复核" description="仅复核学生标记为有问题的 AI 回答；不会改写教材、模型或学习状态。" />
    <el-alert type="info" :closable="false" title="复核结论只关闭当前反馈版本；如需修订内容，请另行创建内容或模型质量工单。" />
    <el-card v-loading="loading" style="margin-top:16px">
      <el-empty v-if="!loading && items.length === 0" description="暂无待复核反馈" />
      <el-collapse v-else v-model="opened">
        <el-collapse-item v-for="item in items" :key="item.feedbackRef" :name="item.feedbackRef">
          <template #title><strong>{{ categoryLabel(item.category) }}</strong><span class="submitted">{{ formatTime(item.submittedAt) }}</span></template>
          <div class="feedback-detail">
            <p v-if="item.detail"><b>具体问题：</b>{{ item.detail }}</p>
            <p v-if="item.correction"><b>建议内容：</b>{{ item.correction }}</p>
            <p><b>学生问题：</b>{{ item.questionSnapshot }}</p>
            <p><b>AI 回答：</b>{{ item.answerSnapshot }}</p>
            <p class="muted">{{ item.hasAttachment ? '学生问题含附件（附件内容不会进入复核）。' : '' }}</p>
            <div><el-button type="success" @click="review(item, 'accepted')">确认存在问题</el-button><el-button @click="review(item, 'dismissed')">未确认问题</el-button></div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '@/components/PageHeader.vue'
import request from '@/api/request'

type Feedback = { feedbackRef: string; revisionRef: string; category: string; detail: string | null; correction: string | null; questionSnapshot: string; answerSnapshot: string; hasAttachment: boolean; submittedAt: string; stateVersion: number }
const items = ref<Feedback[]>([])
const opened = ref<string[]>([])
const loading = ref(false)

const categoryLabel = (value: string) => ({ ANSWER_INCORRECT: '回答不正确', CHAPTER_PAGE_WRONG: '章节或页码错误', SOURCE_WRONG: '来源错误', INCOMPLETE: '回答不完整', IRRELEVANT: '答非所问', OTHER: '其他问题' }[value] || '待复核问题')
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })
async function load() {
  loading.value = true
  try { const response: any = await request.get('/knowledge-admin/tutor-feedback'); items.value = response.items || response.data?.items || [] }
  catch { ElMessage.error('暂时无法读取待复核反馈') }
  finally { loading.value = false }
}
async function review(item: Feedback, decision: 'accepted' | 'dismissed') {
  try {
    await request.post(`/knowledge-admin/tutor-feedback/${item.feedbackRef}/review`, { revisionRef: item.revisionRef, decision, expectedStateVersion: item.stateVersion }, { headers: { 'Idempotency-Key': crypto.randomUUID() } })
    ElMessage.success(decision === 'accepted' ? '已确认质量问题' : '已标记为未确认问题')
    await load()
  } catch { ElMessage.error('复核未保存，请刷新后重试') }
}
onMounted(load)
</script>

<style scoped>
.submitted { margin-left: 12px; color: var(--el-text-color-secondary); font-size: 13px; font-weight: normal; }
.feedback-detail { white-space: pre-wrap; line-height: 1.65; }
.muted { color: var(--el-text-color-secondary); }
</style>
