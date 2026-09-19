<template>
  <div class="report-page">
    <div v-if="isOffline" class="offline-banner" role="status">当前网络已断开，部分数据可能无法显示。</div>
    <PageHeader title="我的成长档案" description="记录每一次进步，看见更好的自己。" />
    <nav class="garden-report-nav" aria-label="成长档案导航"><span aria-current="page">学习概况</span><router-link to="/student/study-analysis">能力与趋势</router-link><router-link to="/student/study-records">学习记录</router-link></nav>
    <StudentLearningOverview />
    <section v-if="periodicNotificationState.status === 'loading'" class="notification-card" aria-busy="true">正在检查新的周期报告。</section>
    <section v-else-if="periodicNotificationState.status === 'failed'" class="notification-card notification-error" role="status"><span>周期报告提醒暂时无法加载。</span><button type="button" class="text-button" @click="periodicNotifications.refresh">重新加载</button></section>
    <section v-else-if="latestPeriodicNotification" class="notification-card" :aria-busy="periodicNotificationState.markingRef === latestPeriodicNotification.notificationRef"><div><h2>有新的{{ latestPeriodicNotification.type === 'week' ? '周' : '月' }}报</h2><p>{{ formatPeriod(latestPeriodicNotification.localStart, latestPeriodicNotification.localEnd) }}</p><p v-if="periodicNotificationState.actionError" class="action-error" role="status">确认未完成，请重试。</p></div><button type="button" class="primary-button" :disabled="periodicNotificationState.markingRef === latestPeriodicNotification.notificationRef" @click="periodicNotifications.markLatestRead">{{ periodicNotificationState.markingRef === latestPeriodicNotification.notificationRef ? '处理中' : '确认已读' }}</button></section>
    <section class="report-section" aria-labelledby="current-insight-title"><div class="section-heading"><div><h2 id="current-insight-title">当前学习状态</h2><p>只显示已授权的学习画像。</p></div><button v-if="insightState.status === 'failed'" type="button" class="text-button" @click="learningInsight.refresh">重新加载</button></div><LearningInsightCard :state="insightState" /></section>
    <section class="report-section" aria-labelledby="summary-history-title"><div class="section-heading"><div><h2 id="summary-history-title">历史周期报告</h2><p>仅显示已经生成的周期总结。</p></div><button v-if="historyState.status === 'failed'" type="button" class="text-button" @click="reloadHistory">重新加载</button></div><div class="summary-tabs" role="group" aria-label="选择周期报告类型"><button v-for="type in summaryTypes" :key="type.value" type="button" class="summary-tab" :class="{ active: selectedSummaryType === type.value }" :aria-pressed="selectedSummaryType === type.value" @click="selectSummaryType(type.value)">{{ type.label }}</button></div><div v-if="historyState.status === 'loading'" class="history-state" aria-busy="true">正在加载历史周期报告。</div><div v-else-if="historyState.status === 'failed'" class="history-state" role="status">历史周期报告暂时无法加载。</div><div v-else-if="historyState.items.length === 0" class="history-state">暂无已生成的{{ summaryTypeLabel(historyState.type) }}报告。</div><ol v-else class="summary-list"><li v-for="summary in historyState.items" :key="summary.summaryRef" class="summary-card"><div><h3>{{ summaryTypeLabel(summary.type) }}报告</h3><p>{{ formatPeriod(summary.localStart, summary.localEnd) }}</p></div><dl><div><dt>生成时间</dt><dd>{{ formatInstant(summary.generatedAt) }}</dd></div><div><dt>版本</dt><dd>第 {{ summary.revision }} 版</dd></div><div><dt>状态</dt><dd>{{ summary.status === 'completed' ? '已生成' : '信息积累中' }}</dd></div></dl></li></ol></section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import StudentLearningOverview from '@/components/StudentLearningOverview.vue'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import { getPeriodicSummaryNotifications, markPeriodicSummaryNotificationRead } from '@/api/student'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createLearningInsightPageResource } from '@/modules/learning-insight'
import { createStudentPeriodicLearningSummaryHistoryResource, type PeriodicLearningSummaryType } from '@/modules/student-periodic-learning-summaries'
import {
  createStudentPeriodicSummaryNotificationResource,
  latestUnreadNotification,
} from '@/modules/student-periodic-summary-notifications'

const isOffline = ref(false)
const selectedSummaryType = ref<PeriodicLearningSummaryType>('week')
const summaryTypes: ReadonlyArray<{ value: PeriodicLearningSummaryType; label: string }> = [
  { value: 'week', label: '周报' },
  { value: 'month', label: '月报' },
  { value: 'stage', label: '阶段总结' },
]
const learningInsight = createLearningInsightPageResource(() => learningInsightHttpAdapter.read({ role: 'student' }))
const insightState = learningInsight.state
const history = createStudentPeriodicLearningSummaryHistoryResource()
const historyState = history.state
const periodicNotifications = createStudentPeriodicSummaryNotificationResource({
  list: getPeriodicSummaryNotifications,
  markRead: markPeriodicSummaryNotificationRead,
})
const periodicNotificationState = periodicNotifications.state
const latestPeriodicNotification = computed(() => latestUnreadNotification(periodicNotificationState.value))



function selectSummaryType(type: PeriodicLearningSummaryType) {
  if (selectedSummaryType.value === type && historyState.value.status === 'loaded') return
  selectedSummaryType.value = type
  history.refresh(type)
}

function reloadHistory() { history.refresh(selectedSummaryType.value) }
function summaryTypeLabel(type: PeriodicLearningSummaryType) { return type === 'week' ? '周报' : type === 'month' ? '月报' : '阶段总结' }
function formatPeriod(localStart: string, localEnd: string) { return `${formatLocalDate(localStart)}至${formatLocalDate(localEnd)}` }
function formatLocalDate(value: string) { const [year, month, day] = value.split('-'); return `${year}年${Number(month)}月${Number(day)}日` }
function formatInstant(value: string) { return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value)) }

function onOnline() { isOffline.value = false }
function onOffline() { isOffline.value = true }

onMounted(() => {
  isOffline.value = !navigator.onLine
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  learningInsight.refresh()
  history.refresh(selectedSummaryType.value)
  periodicNotifications.refresh()
})

onUnmounted(() => {
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  history.dispose()
  periodicNotifications.dispose()
})
</script>

<style scoped>
/* ═══════════════════════════════════════════════
   页面基础
   ═══════════════════════════════════════════════ */
.report-page {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 0 24px 40px;
}

/* ═══ 离线提示条 ═══ */
.offline-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: #FFF6E0;
  border-left: 3px solid #FFB400;
  border-radius: 6px;
  font-size: 13px;
  color: var(--color-text-regular);
}
.offline-icon { font-size: 16px; }

.report-notification {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px;
  background: #FFF6E0;
  border: 1px solid #FFE1A8;
  border-radius: 14px;
}
.report-notification-copy { min-width: 0; }
.report-notification-title,
.report-notification-text,
.report-notification-action-error { margin: 0; }
.report-notification-title { color: var(--color-text-primary); font-size: 15px; font-weight: 650; }
.report-notification-text { margin-top: 4px; color: var(--color-text-regular); font-size: 13px; }
.report-notification-action-error { margin-top: 6px; color: #B54708; font-size: 12px; }
.report-notification-button {
  flex: 0 0 auto;
  min-height: 36px;
  padding: 8px 14px;
  color: #fff;
  background: #FF9500;
  border: 1px solid #FF9500;
  border-radius: 8px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.report-notification-button:hover:not(:disabled) { background: #FF7A00; border-color: #FF7A00; }
.report-notification-button:active:not(:disabled) { transform: translateY(1px); }
.report-notification-button:focus-visible { outline: 3px solid rgba(30, 155, 224, 0.45); outline-offset: 2px; }
.report-notification-button:disabled { cursor: wait; opacity: 0.68; }
.report-notification-retry { background: #fff; color: #A85A00; border-color: #E6AA52; }
.report-notification-retry:hover { background: #FFF1D3; border-color: #D9942E; }
.report-notification-loading { align-items: flex-start; flex-direction: column; gap: 8px; }
.report-notification-skeleton { display: block; border-radius: 4px; background: #F3D899; }
.report-notification-skeleton-title { width: 142px; height: 16px; }
.report-notification-skeleton-text { width: 204px; max-width: 100%; height: 13px; }

/* ═══ 模块标题 ═══ */
.module-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0 0 16px;
}

/* ═══ 模块容器 ═══ */
.module {
  background: #fff;
  border-radius: 14px;
  padding: 20px 22px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
  transition: box-shadow 0.2s ease;
}
.module:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.08); }

.module-empty {
  text-align: center;
  padding: 24px 0;
  color: #A3B894;
  font-size: 13px;
  line-height: 1.6;
}

/* ═══════════════════════════════════════════════
   模块 1：成长概览
   ═══════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════
   成长名片 Growth Card
   ═══════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════
   成长名片 V5 — 视觉品质升级
   ═══════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════
   成长档案 V6 — 最终版
   ═══════════════════════════════════════════════ */
.report-page { --v6-o: #FF9500; --v6-g: #5E9A0E; --v6-og: #FFB400; }
.v6 {
  background:#fff; border-radius:16px; padding:24px 28px;
  box-shadow:0 2px 12px rgba(0,0,0,0.04);
  display:flex; flex-direction:column; gap:28px;
  animation:v6in 0.4s ease;
}
@keyframes v6in { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
.v6-empty { text-align:center; padding:40px; color:#A3B894; font-size:14px; }
.v6-section-title { font-size:16px; font-weight:600; color:var(--color-text-primary); margin-bottom:2px; }

/* 行1 布局 */
.v6-row1 { display:grid; grid-template-columns:220px 1fr; gap:24px; align-items:stretch; }

/* ═══ Hero 身份卡 ═══ */
.v6-hero { display:flex; flex-direction:column; gap:10px; }
.v6-hero-card {
  width:100%; padding:28px 16px 22px; border-radius:16px;
  display:flex; flex-direction:column; align-items:center; gap:4px;
  box-shadow:0 4px 24px rgba(0,0,0,0.08);
  animation:v6pop 0.5s ease 0.05s both;
}
@keyframes v6pop { from{transform:scale(0.7);opacity:0} to{transform:scale(1);opacity:1} }
.v6-hero-emoji { font-size:28px; }
.v6-hero-letter { font-size:48px; font-weight:800; line-height:1; color:#fff; text-shadow:0 2px 8px rgba(0,0,0,0.1); }
.v6-hero-name { font-size:16px; font-weight:600; color:rgba(255,255,255,0.92); margin-top:2px; }
.v6-hero-lv { font-size:11px; padding:2px 10px; border-radius:6px; background:rgba(255,255,255,0.2); color:rgba(255,255,255,0.85); margin-top:4px; }
.v6-hero-exp-bar { width:100%; height:4px; background:rgba(255,255,255,0.25); border-radius:2px; overflow:hidden; margin-top:8px; }
.v6-hero-exp-fill { height:100%; border-radius:2px; background:#fff; transition:width 0.8s ease; }
.v6-hero-exp-text { font-size:11px; color:rgba(255,255,255,0.8); margin-top:2px; }
.v6-hero-footer { text-align:center; padding:2px 0; }
.v6-hero-target { font-size:12px; color:var(--v6-og); font-weight:500; }

/* ═══ AI 聊天 ═══ */
.v6-chat {
  display:flex; flex-direction:column; gap:12px;
  padding:16px 20px; background:#F3FAE9; border:1px solid #EAF4DA;
  border-radius:14px;
}
.v6-chat-header { display:flex; align-items:center; gap:8px; }
.v6-chat-avatar { font-size:20px; }
.v6-chat-info { display:flex; flex-direction:column; gap:0; }
.v6-chat-name { font-size:15px; font-weight:600; color:var(--color-text-primary); }
.v6-chat-status { font-size:10px; color:#A3B894; }
.v6-chat-bubble {
  background:#fff; border:1px solid #DFEECB; border-radius:12px;
  border-bottom-left-radius:4px; padding:12px 16px;
  display:flex; flex-direction:column; gap:4px;
  animation:v6bub 0.35s ease both;
}
@keyframes v6bub { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
.v6-chat-msg { font-size:13px; color:var(--color-text-regular); line-height:1.7; margin:0; }
.v6-chat-actions { display:flex; gap:10px; }
.v6-btn {
  flex:1; padding:10px; border:none; border-radius:10px;
  font-size:13px; font-weight:600; cursor:pointer; transition:all 0.15s;
}
.v6-btn-primary { background:var(--v6-o); color:#fff; }
.v6-btn-primary:hover { filter:brightness(1.05); }
.v6-btn-secondary { background:#fff; color:var(--color-text-primary); border:1px solid #DFEECB; }
.v6-btn-secondary:hover { background:#F3FAE9; }

/* ═══ Quest 晋级任务 ═══ */
.v6-quests { display:flex; flex-direction:column; gap:14px; }
.v6-quest-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
.v6-quest {
  border:1px solid #EAF4DA; border-radius:12px; padding:14px 16px;
  display:flex; gap:12px; align-items:flex-start;
  transition:all 0.2s; animation:v6in 0.35s ease both;
}
.v6-quest-done { border-color:#C6E39A; background:#F0F7E4; }
.v6-quest-icon { font-size:18px; margin-top:1px; }
.v6-quest-body { flex:1; display:flex; flex-direction:column; gap:6px; }
.v6-quest-name { font-size:13px; font-weight:600; color:var(--color-text-primary); }
.v6-quest-bar-w { height:5px; background:#EAF4DA; border-radius:3px; overflow:hidden; }
.v6-quest-bar { height:100%; border-radius:3px; background:var(--v6-o); transition:width 0.6s; }
.v6-quest-done .v6-quest-bar { background:var(--v6-g); }
.v6-quest-bottom { display:flex; justify-content:space-between; align-items:center; }
.v6-quest-stat { font-size:11px; color:var(--color-text-secondary); }
.v6-quest-reward { font-size:11px; color:var(--v6-og); font-weight:600; }
.v6-quest-done .v6-quest-reward { color:var(--v6-g); }

/* 升级解锁 */
.v6-unlock-progress { height:4px; background:#F3FAE9; border-radius:2px; overflow:hidden; margin-bottom:4px; }
.v6-unlock-bar { height:100%; border-radius:2px; background:var(--v6-o); transition:width 0.6s; }
.v6-chat-today { font-size:12px; color:var(--v6-og); font-weight:500; padding:8px 12px; background:#FFF6E0; border-radius:8px; }
.v6-unlock {
  display:flex; align-items:center; gap:10px;
  padding:10px 16px; background:#FFF6E0; border:1px solid #FFE1A8; border-radius:10px;
}
.v6-unlock-icon { font-size:20px; }
.v6-unlock-body { display:flex; flex-direction:column; gap:1px; }
.v6-unlock-title { font-size:13px; color:var(--color-text-primary); }
.v6-unlock-items { font-size:11px; color:var(--color-text-secondary); }

@media(max-width:1023px){.v6-row1{grid-template-columns:1fr}.v6-hero-card{flex-direction:row;flex-wrap:wrap;padding:20px}.v6-quest-grid{grid-template-columns:1fr 1fr}}
@media(max-width:767px){.v6{padding:16px}.v6-quest-grid{grid-template-columns:1fr}.v6-chat-actions{flex-direction:column}}
/* ═══════════════════════════════════════════════
   并排行容器
   ═══════════════════════════════════════════════ */
.row-2col {
  display: grid;
  grid-template-columns: 55% 45%;
  gap: 20px;
  align-items: flex-start;
}
.row-2col-2 {
  grid-template-columns: 60% 40%;
}

/* ═══════════════════════════════════════════════
   模块 2：授权学习画像
   ═══════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════
   模块 3：成长档案
   ═══════════════════════════════════════════════ */
.module-archive { }

/* 统计摘要 */
.archive-stats { margin-bottom: 16px; }
.archive-empty-grid { margin-bottom: 16px; }

.as-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.as-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 4px;
  background: #F3FAE9;
  border-radius: 8px;
}
.as-val {
  font-size: 18px;
  font-weight: 700;
  color: var(--color-text-primary);
  line-height: 1.2;
}
.as-label {
  font-size: 11px;
  color: var(--color-text-secondary);
  margin-top: 2px;
}

/* 等级路径 */


.lp-dot.passed { background: #5E9A0E; color: #fff; }
.lp-dot.active { background: #FF9500; color: #fff; box-shadow: 0 2px 8px rgba(255,184,77,0.4); }
.lp-dot.future { background: #EAF4DA; color: #A3B894; }


.lp-conn.conn-passed { background: #5E9A0E; }

/* 成长足迹 V2.0 — 成长中心 */
.badge-center {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.bc-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bc-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.bc-section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}
.bc-section-count {
  font-size: 11px;
  color: #A3B894;
}
.bc-badge-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.bc-badge-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 6px;
  background: #F3FAE9;
  border: 1px solid #EAF4DA;
  border-radius: 10px;
  text-align: center;
}
.bc-badge-icon {
  font-size: 22px;
  line-height: 1.2;
}
.bc-badge-name {
  font-size: 11px;
  color: var(--color-text-primary);
  font-weight: 500;
  line-height: 1.3;
}
.bc-badge-date {
  font-size: 10px;
  color: #A3B894;
  line-height: 1.2;
}
.bc-date-pending {
  color: #DFEECB;
  font-style: italic;
}
.bc-badge-status {
  font-size: 10px;
  color: #5E9A0E;
  font-weight: 500;
  background: #F0F7E4;
  padding: 1px 8px;
  border-radius: 6px;
}
.bc-empty {
  text-align: center;
  padding: 20px 0;
}
.bc-empty-icon {
  font-size: 32px;
  display: block;
  margin-bottom: 8px;
}
.bc-empty-text {
  font-size: 12px;
  color: #A3B894;
  margin: 0;
}

/* 下一目标 */
.bc-next-section { }
.bc-next-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  background: #FFF6E0;
  border: 1px solid #FFE1A8;
  border-radius: 12px;
}
.bc-next-done {
  background: #F0F7E4;
  border-color: #C6E39A;
}
.bc-next-icon {
  font-size: 32px;
  flex-shrink: 0;
}
.bc-next-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.bc-next-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
}
.bc-next-progress-text {
  font-size: 12px;
  color: #FFB400;
}
.bc-next-bar-wrap {
  height: 6px;
  background: #FFF6E0;
  border-radius: 3px;
  overflow: hidden;
  margin-top: 2px;
}
.bc-next-bar {
  height: 100%;
  background: linear-gradient(90deg, #FF9500, #FFB400);
  border-radius: 3px;
  transition: width 0.4s ease;
}
.bc-next-percent {
  font-size: 11px;
  color: var(--color-text-secondary);
  text-align: right;
}

/* 成长进度条 */
.bc-progress-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.bc-progress-bar-wrap {
  flex: 1;
  height: 8px;
  background: #EAF4DA;
  border-radius: 4px;
  overflow: hidden;
}
.bc-progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #FF9500, #FFB400);
  border-radius: 4px;
  transition: width 0.6s ease;
}
.bc-progress-text {
  font-size: 13px;
  font-weight: 600;
  color: #FF9500;
  min-width: 40px;
  text-align: right;
}

/* ═══════════════════════════════════════════════
   模块 4：知识诊断
   ═══════════════════════════════════════════════ */
.module-diagnosis { min-height: 200px; }

.wp-list { display: flex; flex-direction: column; gap: 10px; }

.wp-card {
  background: #fff;
  border: 1px solid #EAF4DA;
  border-radius: 10px;
  padding: 14px 16px;
  transition: box-shadow 0.2s;
}
.wp-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.06); }

.wp-header {
  border-left: 3px solid #FF9500;
  padding-left: 10px;
  margin-bottom: 8px;
}
.wp-subject {
  font-size: 12px;
  color: var(--color-text-secondary);
  display: block;
  margin-bottom: 2px;
}
.wp-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
}
.wp-level-tag {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 500;
  background: #FFF6E0;
  color: #FFB400;
  vertical-align: middle;
}

.wp-metrics {
  display: flex;
  gap: 16px;
  margin-bottom: 8px;
}
.wp-metric {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.wp-analysis {
  font-size: 13px;
  color: var(--color-text-regular);
  line-height: 1.6;
  margin: 0 0 8px;
}

.wp-path {
  font-size: 12px;
  color: var(--color-text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.wp-path-label { color: var(--color-text-secondary); }
.wp-path-text { color: var(--color-text-regular); }

.wp-link,
.sg-link {
  color: #FF9500;
  text-decoration: none;
  font-weight: 500;
  transition: color 0.15s;
  white-space: nowrap;
}
.wp-link:hover,
.sg-link:hover { color: #FF7A00; text-decoration: underline; }

.diag-footnote {
  font-size: 11px;
  color: #A3B894;
  margin-top: 8px;
  text-align: right;
}

/* ═══════════════════════════════════════════════
   模块 5：成长建议
   ═══════════════════════════════════════════════ */
.module-suggestion { min-height: 200px; }

.sg-list { display: flex; flex-direction: column; gap: 10px; }

.sg-card {
  background: #fff;
  border: 1px solid #EAF4DA;
  border-radius: 10px;
  padding: 14px 16px;
  border-left: 3px solid #A3B894;
  transition: box-shadow 0.2s;
}
.sg-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.06); }

.sg-positive { border-left-color: #5E9A0E; }
.sg-reminder { border-left-color: #FFB400; }
.sg-info { border-left-color: var(--color-brand-blue); }

.sg-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.sg-icon { font-size: 18px; }
.sg-title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }

.sg-content {
  font-size: 13px;
  color: var(--color-text-regular);
  line-height: 1.6;
  margin: 0 0 8px;
}


/* 成长建议行动计划样式 */
.sg-section { margin-bottom: 10px; }
.sg-section:last-child { margin-bottom: 0; }
.sg-section-title {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
  margin-bottom: 4px;
  letter-spacing: 0.3px;
}
.sg-reason {
  font-size: 13px;
  color: var(--color-text-regular);
  line-height: 1.6;
  margin: 0;
}
.sg-step {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-regular);
  line-height: 1.6;
  padding: 2px 0;
}
.sg-step-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #FF9500;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.sg-expected {
  font-size: 12px;
  color: #5E9A0E;
  line-height: 1.5;
  margin: 0;
  padding: 4px 8px;
  background: #F0F7E4;
  border-radius: 6px;
}
.sg-link-row {
  margin-top: 8px;
}
.sg-path {
  font-size: 12px;
  color: var(--color-text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.sg-path-label { color: var(--color-text-secondary); }
.sg-path-text { color: var(--color-text-regular); }

.sg-source {
  font-size: 11px;
  color: #A3B894;
  font-style: italic;
}

/* ═══════════════════════════════════════════════
   Error 状态
   ═══════════════════════════════════════════════ */
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 20px;
  gap: 12px;
}
.error-icon { font-size: 48px; }
.error-text {
  font-size: 15px;
  color: var(--color-text-regular);
  margin: 0;
}
.retry-btn {
  padding: 10px 32px;
  background: #FF9500;
  color: #fff;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
}
.retry-btn:hover { background: #FF7A00; }

/* ═══════════════════════════════════════════════
   骨架屏
   ═══════════════════════════════════════════════ */
.skeleton-wrap {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.sk-card {
  background: #fff;
  border-radius: 14px;
  padding: 20px 22px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
}
.sk-row { display: flex; gap: 20px; }
.sk-row-2 { display: grid; grid-template-columns: 55% 45%; gap: 20px; }
.sk-circle {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  background: #EAF4DA;
  flex-shrink: 0;
}
.sk-col { flex: 1; display: flex; flex-direction: column; gap: 10px; }
.sk-line {
  height: 14px;
  border-radius: 4px;
  background: linear-gradient(90deg, #EAF4DA 25%, #F3FAE9 50%, #EAF4DA 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}
.sk-block {
  height: 60px;
  border-radius: 8px;
  background: linear-gradient(90deg, #EAF4DA 25%, #F3FAE9 50%, #EAF4DA 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}
.w-40 { width: 40%; }
.w-50 { width: 50%; }
.w-60 { width: 60%; }
.w-70 { width: 70%; }
.w-80 { width: 80%; }
.w-90 { width: 90%; }
.w-full { width: 100%; }

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* ═══════════════════════════════════════════════
   Pad 响应式（768px ~ 1023px）
   ═══════════════════════════════════════════════ */
@media (max-width: 1023px) {
  .report-page {
    padding: 0 20px 32px;
    gap: 16px;
  }
  .row-2col {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .row-2col-2 {
    grid-template-columns: 1fr;
  }
  .ov-row { gap: 20px; }
  
  
  .sk-row-2 { grid-template-columns: 1fr; }
}

/* ═══════════════════════════════════════════════
   Mobile 响应式（<768px）
   ═══════════════════════════════════════════════ */
@media (max-width: 767px) {
  .report-page {
    padding: 0 16px 24px;
    gap: 12px;
  }
  .ov-row {
    flex-direction: column;
    gap: 16px;
  }
  .ov-level {
    flex-direction: row;
    gap: 16px;
    min-width: auto;
  }
  .level-ring { width: 72px; height: 72px; }
  .level-letter { font-size: 28px; }
  .module { padding: 16px 14px; }
  .module-title { font-size: 15px; margin-bottom: 12px; }
  .as-grid { grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .as-val { font-size: 16px; }
  .wp-metrics { flex-direction: column; gap: 4px; }
  .sg-path, .wp-path { flex-wrap: wrap; }
  .story-text { font-size: 13px; }
  .level-path { padding: 8px 0; }
  .lp-dot { width: 24px; height: 24px; font-size: 11px; }
  .lp-conn { width: 16px; }
  .sk-row { flex-direction: column; }
  .sk-row-2 { grid-template-columns: 1fr; }
  .report-notification { align-items: flex-start; flex-direction: column; gap: 12px; }
  .report-notification-button { width: 100%; }
}

.notification-card,
.report-section {
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}
.notification-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  padding: 16px 18px;
  border: 1px solid #FFE1A8;
  background: #FFF6E0;
}
.notification-card h2,
.notification-card p { margin: 0; }
.notification-card h2 { color: var(--color-text-primary); font-size: var(--font-size-md); }
.notification-card p { margin-top: 4px; color: var(--color-text-regular); font-size: var(--font-size-sm); }
.action-error { color: var(--color-danger) !important; }
.report-section { padding: 20px 22px; background: var(--color-bg-card); }
.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-md); }
.section-heading h2 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-md); }
.section-heading p { margin: 4px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.primary-button,
.text-button,
.summary-tab { font: inherit; cursor: pointer; }
.primary-button { min-height: 36px; padding: 8px 14px; border: 1px solid var(--color-primary); border-radius: var(--radius-md); background: var(--color-primary); color: #fff; font-size: var(--font-size-sm); font-weight: 600; }
.primary-button:disabled { cursor: wait; opacity: .7; }
.text-button { min-height: 36px; padding: 6px 10px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg-card); color: var(--color-primary); font-size: var(--font-size-sm); }
.primary-button:focus-visible,
.text-button:focus-visible,
.summary-tab:focus-visible { outline: 3px solid rgba(30, 155, 224, .45); outline-offset: 2px; }
.summary-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: var(--space-md); }
.summary-tab { min-height: 36px; padding: 6px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg-card); color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.summary-tab.active { border-color: var(--color-primary); background: #F3FAE9; color: var(--color-text-primary); font-weight: 600; }
.history-state { min-height: 96px; display: grid; place-items: center; color: var(--color-text-secondary); font-size: var(--font-size-sm); text-align: center; }
.summary-list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.summary-card { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-md); padding: 16px; border: 1px solid #EAF4DA; border-radius: var(--radius-md); }
.summary-card h3 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-md); }
.summary-card > div > p { margin: 6px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.summary-card dl { display: grid; grid-template-columns: repeat(3, auto); gap: 12px; margin: 0; }
.summary-card dl div { display: grid; gap: 2px; }
.summary-card dt { color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.summary-card dd { margin: 0; color: var(--color-text-regular); font-size: var(--font-size-sm); white-space: nowrap; }
@media (max-width: 767px) {
  .report-section { padding: 16px; }
  .notification-card,
  .summary-card { align-items: stretch; flex-direction: column; }
  .primary-button { width: 100%; }
  .summary-card dl { grid-template-columns: 1fr; gap: 8px; }
  .summary-card dl div { grid-template-columns: 72px 1fr; align-items: baseline; }
}
</style>
