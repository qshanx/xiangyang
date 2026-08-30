<template>
  <main class="reminder-page">
    <PageHeader title="学习协作提醒" description="选择已授权孩子和当前学习任务，发出提醒后可在同一时间线查看学生回执。" />

    <section class="reminder-composer">
      <div class="section-intro">
        <span class="eyebrow">FAMILY · 协作提醒</span>
        <div>
          <h2>给孩子一个清晰的下一步</h2>
          <p>提醒只会发送给已授权孩子，并与当前学习任务关联。</p>
        </div>
      </div>
      <el-form label-position="top" @submit.prevent="send">
        <div class="form-grid">
          <el-form-item label="孩子 ID"><el-input-number v-model="childId" :min="1" /></el-form-item>
          <el-form-item label="学习任务 ID"><el-input-number v-model="taskId" :min="1" /></el-form-item>
        </div>
        <el-form-item label="提醒类型">
          <el-radio-group v-model="reminderType">
            <el-radio-button label="start">开始</el-radio-button>
            <el-radio-button label="complete">完成</el-radio-button>
            <el-radio-button label="need_help">需要协助</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="提醒内容"><el-input v-model.trim="body" maxlength="300" show-word-limit type="textarea" /></el-form-item>
        <p v-if="error" class="error">操作未完成，请确认孩子、任务与授权后重试。</p>
        <div class="composer-actions">
          <el-button native-type="submit" type="primary" :disabled="!ready" :loading="sending">发送提醒</el-button>
          <el-button :disabled="!childId" @click="load">查看回执</el-button>
        </div>
      </el-form>
    </section>

    <section v-if="items.length" class="timeline" aria-label="协作提醒回执">
      <div class="section-heading">
        <div>
          <span class="eyebrow">RECEIPTS · 回执时间线</span>
          <h2>孩子的回应</h2>
        </div>
        <span class="timeline-count">{{ items.length }} 条</span>
      </div>
      <article v-for="(item, index) in items" :key="index" class="timeline-card">
        <span class="timeline-dot" aria-hidden="true"></span>
        <div class="timeline-copy">
          <p class="task-meta">{{ item.taskTitle }} · {{ type(item.reminderType) }}</p>
          <strong>{{ item.receipt ? '学生已回执：' + receipt(item.receipt) : '等待学生回执' }}</strong>
          <time>{{ time(item.repliedAt || item.sentAt) }}</time>
        </div>
        <span class="status-pill" :class="{ 'is-pending': !item.receipt }">{{ item.receipt ? '已回应' : '待回应' }}</span>
      </article>
    </section>
  </main>
</template>
<script setup lang="ts">
import{computed,ref}from'vue';import PageHeader from '@/components/PageHeader.vue';import{getParentCollaborationTimeline,sendParentCollaborationReminder,type CollaborationTimelineItem}from '@/api/collaboration-reminders';const childId=ref<number|undefined>();const taskId=ref<number|undefined>();const body=ref('');const reminderType=ref<'start'|'complete'|'need_help'>('start');const items=ref<CollaborationTimelineItem[]>([]);const sending=ref(false);const error=ref(false);const ready=computed(()=>!!childId.value&&!!taskId.value&&body.value.length>0);async function load(){if(!childId.value)return;error.value=false;try{items.value=await getParentCollaborationTimeline(childId.value)}catch{error.value=true}}async function send(){if(!ready.value||!childId.value||!taskId.value)return;sending.value=true;error.value=false;try{await sendParentCollaborationReminder(childId.value,taskId.value,{reminderType:reminderType.value,body:body.value});body.value='';await load()}catch{error.value=true}finally{sending.value=false}}const type=(v:string)=>({start:'开始提醒',complete:'完成提醒',need_help:'需要协助'}as Record<string,string>)[v];const receipt=(v:string)=>({acknowledged:'知道了',starting_now:'马上开始',need_help:'需要帮助'}as Record<string,string>)[v];const time=(v:string)=>new Date(v).toLocaleString('zh-CN',{hour12:false})
</script>
<style scoped>
.reminder-page { max-width: 860px; }
.reminder-composer, .timeline { border: 1px solid #dcebc9; border-radius: 18px; background: var(--color-bg-card); box-shadow: 0 10px 28px rgba(71, 113, 31, .06); }
.reminder-composer { margin-top: 24px; padding: 28px; background: linear-gradient(135deg, #fffdf7 0%, #f6fbed 100%); }
.section-intro, .section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.section-intro { margin-bottom: 20px; }
.section-intro h2, .section-heading h2 { margin: 5px 0 0; color: #456c20; font-size: 21px; }
.section-intro p { margin: 7px 0 0; color: var(--color-text-secondary); line-height: 1.65; }
.eyebrow { color: #75a043; font-size: 11px; font-weight: 800; letter-spacing: .1em; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.reminder-composer :deep(.el-input-number) { width: 100%; }
.reminder-composer :deep(.el-textarea__inner) { min-height: 102px; border-color: #d6e8bd; background: rgba(255, 255, 255, .86); }
.reminder-composer :deep(.el-radio-button__inner) { border-color: #d6e8bd; color: #5a7e41; }
.error { margin: 2px 0 14px; color: var(--color-danger); }
.composer-actions { display: flex; gap: 10px; }
.timeline { display: grid; gap: 0; margin-top: 20px; padding: 24px 28px 8px; }
.section-heading { margin-bottom: 12px; }
.timeline-count, .status-pill { flex: none; border-radius: 999px; font-size: 12px; font-weight: 700; }
.timeline-count { padding: 6px 10px; background: #eff8df; color: #639425; }
.timeline-card { position: relative; display: flex; align-items: flex-start; gap: 14px; padding: 19px 0 19px 8px; border-top: 1px solid #e4efd7; }
.timeline-dot { width: 10px; height: 10px; margin-top: 7px; border: 3px solid #f3fae9; border-radius: 50%; background: #76aa37; box-shadow: 0 0 0 1px #b9d997; }
.timeline-copy { min-width: 0; flex: 1; }
.task-meta, .timeline-copy time { display: block; margin: 0; color: var(--color-text-secondary); font-size: 13px; }
.timeline-copy strong { display: block; margin-top: 5px; color: var(--color-text-primary); font-size: 15px; }
.timeline-copy time { margin-top: 7px; }
.status-pill { padding: 6px 9px; background: #eff8df; color: #639425; }
.status-pill.is-pending { background: #fff4df; color: #c47712; }
@media (max-width: 600px) { .reminder-composer, .timeline { padding: 20px; border-radius: 14px; }.form-grid { grid-template-columns: 1fr; gap: 0; }.section-intro { display: block; }.section-intro > .eyebrow { display: inline-block; margin-bottom: 8px; }.composer-actions { display: grid; grid-template-columns: 1fr; }.timeline { padding-bottom: 4px; }.timeline-card { gap: 10px; padding-left: 0; }.status-pill { margin-left: 6px; white-space: nowrap; } }
</style>
