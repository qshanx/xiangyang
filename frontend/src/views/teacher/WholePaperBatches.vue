<template>
  <main class="page">
    <PageHeader title="整卷批次" description="使用已授权范围创建批次，并逐名上传待复核试卷。" />
    <section class="card" aria-label="创建整卷试卷批次">
      <h2>创建批次</h2>
      <p>仅粘贴系统返回的稳定引用；创建后按成员逐份上传试卷。</p>
      <label>班级引用<input v-model.trim="classRef" placeholder="class:…" /></label>
      <label>课程引用<input v-model.trim="courseRef" placeholder="course:…" /></label>
      <label>绑定引用<input v-model.trim="bindingRef" placeholder="course-content-binding:…" /></label>
      <label>学生引用（每行一个）<textarea v-model="learnerRefs" rows="4" placeholder="student:…" /></label>
      <el-button type="primary" :loading="state.status === 'working'" @click="create">创建整卷批次</el-button>
    </section>
    <section v-if="state.status === 'failed'" class="card error"><p>{{ state.message }}</p></section>
    <section v-else-if="state.status === 'loaded'" class="card" aria-label="整卷试卷批次进度">
      <div class="heading"><div><h2>批次进度</h2><p>{{ state.batch.total }} 名学生 · 版本 {{ state.batch.stateVersion }}</p></div><el-button plain @click="resource.refresh(state.batch.batchRef)">刷新</el-button></div>
      <p v-if="state.batch.expired" class="error">该批次已到期，不能继续上传。</p>
      <ul><li v-for="item in state.batch.items" :key="item.itemRef"><div><strong>{{ item.learnerRef }}</strong><span>{{ phase(item.phase) }}</span></div><label v-if="!item.uploaded" class="upload"><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" @change="upload(item.itemRef, $event)" /><span>选择试卷</span></label><span v-else class="done">已绑定整卷</span></li></ul>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import { createReviewedWholePaperBatch, getReviewedWholePaperBatch, uploadReviewedWholePaperBatchItem } from '@/api/teacher-paper-assessment-batches'
import { createTeacherWholePaperBatchResource } from '@/modules/teacher-whole-paper-batch'

const classRef = ref(''); const courseRef = ref(''); const bindingRef = ref(''); const learnerRefs = ref('')
const resource = createTeacherWholePaperBatchResource({ create: createReviewedWholePaperBatch, read: getReviewedWholePaperBatch, upload: uploadReviewedWholePaperBatchItem })
const state = computed(() => resource.state.value)
function create() { resource.create({ classRef: classRef.value, courseRef: courseRef.value, bindingRef: bindingRef.value, learnerRefs: learnerRefs.value.split(/\s+/).filter(Boolean) }) }
function upload(itemRef: string, event: Event) { const file = (event.target as HTMLInputElement).files?.[0]; if (file && state.value.status === 'loaded') resource.upload(state.value.batch.batchRef, itemRef, file) }
function phase(value: string) { return ({ awaiting_grant: '等待上传', grant_issued: '等待上传', asset_bound: '正在创建整卷', attempt_linked: '已绑定', abandon_pending: '待放弃', abandoned: '已放弃', expiry_pending: '待过期', expired: '已过期' } as Record<string, string>)[value] || '处理中' }
onBeforeUnmount(resource.dispose)
</script>

<style scoped>
.page { max-width: 900px; }.card { display: grid; gap: 12px; padding: 24px; border: 1px solid var(--color-border-light); border-radius: 14px; background: var(--color-bg-card); }.card + .card { margin-top: 18px; }.card h2, .card p { margin: 0; }.card p, span { color: var(--color-text-secondary); font-size: 13px; }.card label { display: grid; gap: 6px; color: var(--color-text-primary); font-size: 14px; }.card input, .card textarea { box-sizing: border-box; width: 100%; padding: 9px 10px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-page); color: var(--color-text-primary); }.heading { display: flex; justify-content: space-between; gap: 12px; align-items: center; }.error { color: var(--color-danger) !important; }.card ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }.card li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px; border-radius: 10px; background: var(--color-bg-page); }.card li strong, .card li span { display: block; }.upload { position: relative; overflow: hidden; display: inline-block !important; cursor: pointer; }.upload input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }.upload span, .done { padding: 7px 10px; border-radius: 7px; background: var(--color-primary-bg); color: var(--color-primary-dark); }.done { color: var(--color-success); } @media (max-width: 600px) { .card { padding: 18px; }.heading, .card li { align-items: flex-start; flex-direction: column; }.upload { width: 100%; text-align: center; }.upload span { display: block; } }
</style>
