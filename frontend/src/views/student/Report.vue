<template>
  <div class="report-page">
    <!-- ═══ 离线提示条 ═══ -->
    <div v-if="isOffline" class="offline-banner">
      <span class="offline-icon">📡</span>
      <span>当前网络已断开，部分数据可能无法显示</span>
    </div>

    <!-- ═══ 页面标题 ═══ -->
    <PageHeader title="成长档案" description="记录你的成长，发现你的变化" />

    <section v-if="periodicNotificationState.status === 'loading'" class="report-notification report-notification-loading" aria-busy="true" aria-label="正在加载周报提醒">
      <span class="report-notification-skeleton report-notification-skeleton-title"></span>
      <span class="report-notification-skeleton report-notification-skeleton-text"></span>
    </section>

    <section v-else-if="periodicNotificationState.status === 'failed'" class="report-notification report-notification-error" role="status">
      <div>
        <p class="report-notification-title">周报提醒暂时无法加载</p>
        <p class="report-notification-text">你可以稍后重新加载。</p>
      </div>
      <button class="report-notification-button report-notification-retry" type="button" @click="periodicNotifications.refresh">重新加载</button>
    </section>

    <section v-else-if="latestPeriodicNotification" class="report-notification" :aria-busy="periodicNotificationState.markingRef === latestPeriodicNotification.notificationRef" aria-labelledby="periodic-notification-title">
      <div class="report-notification-copy">
        <p id="periodic-notification-title" class="report-notification-title">有新的{{ latestPeriodicNotification.type === 'week' ? '周' : '月' }}报</p>
        <p class="report-notification-text">{{ formatNotificationPeriod(latestPeriodicNotification.localStart, latestPeriodicNotification.localEnd) }}</p>
        <p v-if="periodicNotificationState.actionError" class="report-notification-action-error" role="status">确认未完成，请重试。</p>
      </div>
      <button
        class="report-notification-button"
        type="button"
        :disabled="periodicNotificationState.markingRef === latestPeriodicNotification.notificationRef"
        @click="periodicNotifications.markLatestRead"
      >{{ periodicNotificationState.markingRef === latestPeriodicNotification.notificationRef ? '处理中' : '确认已读' }}</button>
    </section>

    <!-- ═══════════ Loading 骨架屏 ═══════════ -->
    <div v-if="pageState === 'loading'" class="skeleton-wrap">
      <!-- 概览骨架 -->
      <div class="sk-card sk-overview">
        <div class="sk-row">
          <div class="sk-circle"></div>
          <div class="sk-col">
            <div class="sk-line w-60"></div>
            <div class="sk-line w-80"></div>
            <div class="sk-line w-50"></div>
          </div>
          <div class="sk-col">
            <div class="sk-line w-70"></div>
            <div class="sk-line w-90"></div>
            <div class="sk-line w-60"></div>
          </div>
        </div>
        <div class="sk-line w-full" style="margin-top:12px"></div>
      </div>
      <!-- 并排行骨架 -->
      <div class="sk-row-2">
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-line w-90" v-for="i in 3" :key="'a'+i"></div></div>
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-line w-80" v-for="i in 4" :key="'b'+i"></div></div>
      </div>
      <!-- 第三行骨架 -->
      <div class="sk-row-2">
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-block" v-for="i in 2" :key="'c'+i"></div></div>
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-block" v-for="i in 2" :key="'d'+i"></div></div>
      </div>
    </div>

    <!-- ═══════════ Error 状态 ═══════════ -->
    <div v-else-if="pageState === 'error'" class="error-state">
      <span class="error-icon">⚠️</span>
      <p class="error-text">数据加载失败，请稍后重试</p>
      <button class="retry-btn" @click="loadData">重新加载</button>
    </div>

    <!-- ═══════════ 正常内容 ═══════════ -->
    <template v-else>
      <!-- ════════════════════════════════════════════ -->
      <!-- 第一屏：Hero + 聊天 + Quest（V6 最终版） -->
<section class="v6" v-if="gv">
  <!-- ═══ 第1行：Hero(30%) + AI老师聊天(70%) ═══ -->
  <div class="v6-row1">
    <!-- Hero 身份卡 -->
    <div class="v6-hero">
      <div class="v6-hero-card" :style="{ background: v6Grad }">
        <span class="v6-hero-emoji">{{ gcLevelIcon }}</span>
        <span class="v6-hero-letter" style="color:var(--color-text-primary);text-shadow:none">{{ gv.level }}</span>
        <span class="v6-hero-name" style="color:rgba(48,49,51,0.85)">{{ gcLevelBrand }}</span>
        <span class="v6-hero-lv">Lv.{{ v6Lv }}</span>
        <div class="v6-hero-exp-bar"><div class="v6-hero-exp-fill" :style="{ width: gcGrowthPercent + '%' }"></div></div>
        <span class="v6-hero-exp-text" style="color:rgba(48,49,51,0.6)">{{ gcDisplayValue }} / 100 EXP</span>
      </div>
      <div class="v6-hero-footer">
        <span v-if="gv.nextLevel" class="v6-hero-target">🎯 距 {{ gcNextLevelBrand }} 还差 {{ gv.growthToNext }} EXP</span>
      </div>
    </div>

    <!-- AI 老师聊天 -->
    <div class="v6-chat">
      <div class="v6-chat-header">
        <span class="v6-chat-avatar">🙂</span>
        <div class="v6-chat-info">
          <span class="v6-chat-name">AI 老师</span>
          <span class="v6-chat-status">刚刚在线</span>
        </div>
      </div>
      <div class="v6-chat-bubble">
        <p class="v6-chat-msg" v-for="(line, i) in v6ChatLines" :key="i">{{ line }}</p>
      </div>
      <div class="v6-chat-today">📋 今日建议：完成练习 + {{ gv?.growthToNext || 0 }} EXP 即可升级</div>
      <div class="v6-chat-actions">
        <button class="v6-btn v6-btn-primary" @click="v6OnPractice">📖 开始今日学习</button>
        <button class="v6-btn v6-btn-secondary" @click="v6OnTasks">🎯 查看成长任务</button>
      </div>
    </div>
  </div>

  <!-- ═══ 第2行：Quest 晋级任务 ═══ -->
  <div class="v6-quests">
    <div class="v6-section-title">🎯 晋级任务</div>
    <div class="v6-quest-grid">
      <div v-for="(q, i) in v6Quests" :key="i" class="v6-quest" :class="{ 'v6-quest-done': q.done }">
        <div class="v6-quest-icon">{{ q.done ? '✅' : q.icon }}</div>
        <div class="v6-quest-body">
          <div class="v6-quest-name">{{ q.name }}</div>
          <div class="v6-quest-bar-w"><div class="v6-quest-bar" :style="{ width: q.pct + '%' }"></div></div>
          <div class="v6-quest-bottom">
            <span class="v6-quest-stat">{{ q.current }}{{ q.unit }} / {{ q.target }}{{ q.unit }}</span>
            <span class="v6-quest-reward">🎁 +{{ q.reward }} EXP</span>
          </div>
        </div>
      </div>
    </div>
    <!-- 升级奖励 -->
    <div class="v6-unlock" v-if="gv.nextLevel">
      <span class="v6-unlock-icon">{{ gcLevelIcons[gv.nextLevel] || '🌿' }}</span>
      <div class="v6-unlock-body"><div class="v6-unlock-progress"><div class="v6-unlock-bar" :style="{ width: gcGrowthPercent + '%' }"></div></div>
        <span class="v6-unlock-title">升级 <strong>{{ gcNextLevelBrand }}</strong> 解锁</span>
        <span class="v6-unlock-items">✓ 新徽章 · ✓ 新特权 · ✓ 更高上限</span>
      </div>
    </div>
  </div>
</section>
<section class="v6" v-else>
  <div class="v6-empty">开始学习后，这里将展示你的成长名片。</div>
</section>

      <!-- ════════════════════════════════════════════ -->
      <!-- 第二行：授权学习画像 + 成长档案 -->
      <!-- ════════════════════════════════════════════ -->
      <div class="row-2col insight-row">
        <div class="module-insight">
          <LearningInsightCard :state="insightState" />
        </div>

        <!-- ═══ 模块三：成长档案 ═══ -->
        <section class="module module-archive">
          <h3 class="module-title">成长档案</h3>

          <!-- 统计摘要 -->
          <div v-if="hasArchiveData" class="archive-stats">
            <div class="as-grid">
              <div class="as-item">
                <span class="as-val">{{ data.archive.firstStudyDate || '--' }}</span>
                <span class="as-label">首次学习</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.totalDays || '--' }}</span>
                <span class="as-label">累计天数</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.totalQuestions || '--' }}</span>
                <span class="as-label">累计练习</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.completedLessons || '--' }}</span>
                <span class="as-label">完成课时</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.consecutiveDays || '--' }}</span>
                <span class="as-label">连续学习</span>
              </div>
            </div>
          </div>
          <div v-else class="archive-empty-grid">
            <div class="as-item" v-for="(_, i) in 5" :key="i">
              <span class="as-val">--</span>
              <span class="as-label">{{ ['首次学习','累计天数','累计练习','完成课时','连续学习'][i] }}</span>
            </div>
          </div>

          <!-- 等级路径 D→C→B→A→S -->
          <div class="level-path">
            <span v-for="(lv, i) in levelList" :key="lv" class="lp-dot"
              :class="{ active: data.overview.level === lv, passed: levelOrder.indexOf(lv) < currentLevelIdx, future: levelOrder.indexOf(lv) > currentLevelIdx }">
              {{ lv }}
            </span>
            <span v-for="(_, i) in levelList.length - 1" :key="'conn'+i" class="lp-conn"
              :class="{ 'conn-passed': i < currentLevelIdx }"></span>
          </div>

          <!-- 成长足迹 V2.0 — 成长中心 -->
          <div class="badge-center">

            <!-- 已获得徽章 -->
            <div class="bc-section">
              <div class="bc-section-header">
                <span class="bc-section-title">已获得徽章</span>
                <span class="bc-section-count">{{ earnedBadgeCount }} / {{ BADGE_TIERS.length }}</span>
              </div>
              <div v-if="hasEarnedBadges" class="bc-badge-grid">
                <div v-for="(b, i) in data.archive.badges" :key="i" class="bc-badge-card">
                  <span class="bc-badge-icon">{{ b.icon }}</span>
                  <span class="bc-badge-name">{{ b.text }}</span>
                  <span class="bc-badge-status">已获得</span>
                  <span v-if="b.achievedAt" class="bc-badge-date">{{ b.achievedAt }}</span>
                  <span v-else class="bc-badge-date bc-date-pending">获得时间待补充</span>
                </div>
              </div>
              <div v-else class="bc-empty">
                <span class="bc-empty-icon">🏆</span>
                <p class="bc-empty-text">完成学习后，这里会记录你的成长足迹。</p>
              </div>
            </div>

            <!-- 下一枚徽章 -->
            <div v-if="hasNextBadge" class="bc-section bc-next-section">
              <span class="bc-section-title">下一目标</span>
              <div class="bc-next-card">
                <span class="bc-next-icon">{{ nextBadge.icon }}</span>
                <div class="bc-next-info">
                  <span class="bc-next-name">{{ nextBadge.name }}</span>
                  <span class="bc-next-progress-text">{{ nextBadgeProgressText }}</span>
                  <div class="bc-next-bar-wrap">
                    <div class="bc-next-bar" :style="{ width: nextBadgePercent + '%' }"></div>
                  </div>
                  <span class="bc-next-percent">{{ nextBadgePercent }}%</span>
                </div>
              </div>
            </div>
            <div v-else class="bc-section bc-next-section">
              <span class="bc-section-title">下一目标</span>
              <div class="bc-next-card bc-next-done">
                <span class="bc-next-icon">🎉</span>
                <div class="bc-next-info">
                  <span class="bc-next-name">所有徽章已集齐</span>
                  <span class="bc-next-progress-text">继续保持学习，后续将推出更多徽章！</span>
                </div>
              </div>
            </div>

            <!-- 成长进度 -->
            <div class="bc-section">
              <span class="bc-section-title">成长进度</span>
              <div class="bc-progress-row">
                <div class="bc-progress-bar-wrap">
                  <div class="bc-progress-bar" :style="{ width: overallBadgePercent + '%' }"></div>
                </div>
                <span class="bc-progress-text">{{ overallBadgePercent }}%</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- ════════════════════════════════════════════ -->
      <!-- 第三行并排：知识诊断 60% + 成长建议 40%        -->
      <!-- ════════════════════════════════════════════ -->
      <div class="row-2col row-2col-2">
        <!-- ═══ 模块四：知识诊断 ═══ -->
        <section class="module module-diagnosis">
          <h3 class="module-title">知识诊断</h3>

          <div v-if="data.diagnosis.weakPoints.length > 0" class="wp-list">
            <div v-for="(wp, i) in data.diagnosis.weakPoints.slice(0, 3)" :key="i" class="wp-card">
              <div class="wp-header" :style="{ borderLeftColor: subjectColor(wp.subject) }">
                <span class="wp-subject">{{ wp.subject }}</span>
                <span class="wp-name">{{ wp.knowledgePoint }}</span>
                <span v-if="wp.diagnosisLevel === 'chapter'" class="wp-level-tag">章节级</span>
              </div>
              <div class="wp-metrics">
                <span class="wp-metric">错误次数：<strong style="color:#F56C6C">{{ wp.errorCount }} 次</strong></span>
                <span class="wp-metric">错误率：<strong style="color:#F56C6C">{{ wp.errorRate != null ? wp.errorRate + '%' : '--' }}</strong></span>
              </div>
              <p class="wp-analysis">{{ wp.analysis }}</p>
              <div class="wp-path">
                <span class="wp-path-label">建议巩固路径：</span>
                <span class="wp-path-text">{{ wp.suggestionPath }}</span>
                <router-link v-if="wp.lessonId" :to="'/student/lesson/' + wp.lessonId" class="wp-link">→ 查看对应课时</router-link>
              </div>
            </div>
            <div class="diag-footnote">基于最近 7 天学习数据分析</div>
          </div>
          <p v-else class="module-empty">目前还没有明显薄弱知识点，继续保持学习记录后，这里会自动生成诊断。</p>
        </section>

        <!-- ═══ 模块五：成长建议 ═══ -->
        <section class="module module-suggestion">
          <h3 class="module-title">成长建议</h3>

          <div v-if="data.suggestions.length > 0" class="sg-list">
            <div v-for="(sg, i) in data.suggestions" :key="i" class="sg-card" :class="'sg-' + sg.type">
              <div class="sg-header">
                <span class="sg-icon">{{ sg.type === 'positive' ? '📈' : sg.type === 'reminder' ? '💡' : 'ℹ️' }}</span>
                <span class="sg-title">{{ sg.title }}</span>
              </div>
              <div class="sg-section">
                <span class="sg-section-title">原因说明</span>
                <p class="sg-reason">{{ sg.reason }}</p>
              </div>
              <div class="sg-section">
                <span class="sg-section-title">行动计划</span>
                <div v-for="(step, si) in sg.plan" :key="si" class="sg-step">
                  <span class="sg-step-dot">{{ si + 1 }}</span>
                  <span>{{ step }}</span>
                </div>
              </div>
              <div class="sg-section">
                <span class="sg-section-title">预期结果</span>
                <p class="sg-expected">{{ sg.expectedResult }}</p>
              </div>
              <div v-if="sg.lessonId" class="sg-link-row">
                <router-link :to="'/student/lesson/' + sg.lessonId" class="sg-link">→ 查看对应课时</router-link>
              </div>
            </div>
          </div>
          <p v-else class="module-empty">当前暂无明确成长建议，继续保持学习记录后，这里会自动生成建议。</p>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { subjectColor } from '@/config/subjectColors'
import PageHeader from '@/components/PageHeader.vue'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import request from '@/api/request'
import { getPeriodicSummaryNotifications, markPeriodicSummaryNotificationRead } from '@/api/student'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createLearningInsightPageResource } from '@/modules/learning-insight'
import {
  createStudentPeriodicSummaryNotificationResource,
  latestUnreadNotification,
} from '@/modules/student-periodic-summary-notifications'

type ReportPageData = {
  growthOverview?: any
  overview: {
    level: string
    levelText?: string
    levelReason?: string
    nextLevel?: string | null
    nextLevelTargets?: Array<{ label: string; value: string }>
    changes: Array<{
      label: string
      value: string
      direction: 'up' | 'down' | 'flat'
    }>
    weeklyStory: string
    summary: string
  }
  archive: {
    firstStudyDate: string
    totalDays: number
    totalQuestions: number
    completedLessons: number
    consecutiveDays: number
    badges: Array<{ icon: string; text: string; achievedAt?: string | null }>
  }
  diagnosis: {
    weakPoints: Array<{
      subject: string
      knowledgePoint: string
      diagnosisLevel?: string
      errorCount: number
      errorRate: number | null
      analysis: string
      suggestionPath: string
      lessonId: number | null
    }>
  }
  suggestions: Array<{
    type: 'positive' | 'reminder' | 'info'
    title: string
    reason: string
    plan: string[]
    expectedResult: string
    path?: string
    lessonId?: number
  }>
}

// ═══════════════════════════════════════════════════
// 状态管理
// ═══════════════════════════════════════════════════

const route = useRoute()
const pageState = ref<'loading' | 'loaded' | 'error'>('loading')
const isOffline = ref(false)
const periodicNotifications = createStudentPeriodicSummaryNotificationResource({
  list: getPeriodicSummaryNotifications,
  markRead: markPeriodicSummaryNotificationRead,
})
const periodicNotificationState = periodicNotifications.state
const latestPeriodicNotification = computed(() => latestUnreadNotification(periodicNotificationState.value))


/** URL 参数 mock=empty/error/loading 仅用于 Mock 验收调试 */
const mockParam = route.query.mock as string | undefined

/** Mock 数据容器 */
const data = reactive<ReportPageData>({
  overview: { level: '', changes: [], weeklyStory: '', summary: '' },
  archive: { firstStudyDate: '', totalDays: 0, totalQuestions: 0, completedLessons: 0, consecutiveDays: 0, badges: [] },
  diagnosis: { weakPoints: [] },
  suggestions: [],
})

const {
  state: insightState,
  load: loadReportWithInsight,
} = createLearningInsightPageResource(() => learningInsightHttpAdapter.read({ role: 'student' }))

// ═══════════════════════════════════════════════════
// 成长名片 Growth Card 计算属性
// ═══════════════════════════════════════════════════

const gv = computed(() =>  data.growthOverview || null)

const gcLevel = computed(() => gv.value?.level || '')
const gcLevelIcon = computed(() => ({ D:'🌱',C:'🌿',B:'🌳',A:'⭐',S:'👑' } as any)[gcLevel.value] || '🌱')
const gcLevelBrand = computed(() => ({ D:'萌芽学员',C:'成长学员',B:'进步学员',A:'卓越学员',S:'学霸大师' } as any)[gcLevel.value] || '')
const gcLevelBrands: any = { D:'萌芽学员',C:'成长学员',B:'进步学员',A:'卓越学员',S:'学霸大师' }
const gcLevelIcons: any = { D:'🌱',C:'🌿',B:'🌳',A:'⭐',S:'👑' }
const gcGrowthValue = computed(() => gv.value?.growthValue ?? 0)
const gcGrowthPercent = computed(() => Math.min(100, Math.round((gcGrowthValue.value / 100) * 100)))
const gcGrowthToNext = computed(() => gv.value?.growthToNext ?? 0)
const gcNextLevel = computed(() => gv.value?.nextLevel || null)
const gcNextLevelBrand = computed(() => (gv.value?.nextLevel ? ((gcLevelBrands as any)[gv.value.nextLevel] || gv.value.nextLevel) : ''))
const gcAiComment = computed(() => gv.value?.aiComment || '')
const gcLevelColor = computed((): any => ({ S:'#FF9500',A:'#5E9A0E',B:'#1E9BE0',C:'#FFB400',D:'#F56C6C' } as any)[gcLevel.value] || '#A3B894')

// 成长值动画
const gcDisplayValue = ref(0)
watch(gcGrowthValue, (nv: number) => {
  if (gcDisplayValue.value !== nv) {
    const start = gcDisplayValue.value; const dur = 600; const st = Date.now()
    function tick() { const p = Math.min((Date.now()-st)/dur,1); gcDisplayValue.value = Math.round(start+(nv-start)*p); if(p<1) requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }
}, { immediate: true })

// V6 computed
const v6Lv = computed(() => { const o = ['D','C','B','A','S']; const i = o.indexOf(gcLevel.value); return i>=0?i+1:1 })
const v6Grad = computed(() => ({ S:'linear-gradient(135deg,#FFD76E,#FF9500)',A:'linear-gradient(135deg,#8CC63F,#5E9A0E)',B:'linear-gradient(135deg,#B3D9F2,#1E9BE0)',C:'linear-gradient(135deg,#FFB400,#FF7A00)',D:'linear-gradient(135deg,#A3B894,#6B8460)' } as any)[gcLevel.value] || 'linear-gradient(135deg,#A3B894,#A3B894)')

const v6ChatLines = computed(() => {
  const c = gcAiComment.value; if (!c || c.length < 5) return ['同学你好！我是你的 AI 成长老师。完成首次学习后，我会为你生成个性化成长点评。']
  const text = c.replace(/[。！？]$/, '').replace(/[。！？]/g, '~').split('~').filter((s: string) => s.trim().length > 0)
  if (text.length <= 1) return ['同学你好！', text[0] || '继续加油！']
  const result = ['同学你好！' + text[0]]
  const rest = text.slice(1).join('，')
  if (rest) result.push(rest)
  return result
})

function v6OnPractice() {}
function v6OnTasks() {}

const v6Quests = computed(() => {
  const raw: any[] = gv.value?.nextLevelTargets || []
  const totalQ = data.archive?.totalQuestions || 0
  const acc = (data as any).overallAccuracy || 0
  const consec = data.archive?.consecutiveDays || 0
  const icons = ['📝','🔥','⭐']; const rewards = [20,15,10]; const names = ['累计完成150题','连续学习5天','正确率达到60%']
  const units = ['题','天','%']; const targets = [150,5,60]
  return raw.map((t: any, idx: number) => {
    let current = 0, target = 1, unit = ''
    if (idx === 0) { current = Math.min(totalQ,150); target = 150; unit = '题' }
    else if (idx === 1) { current = Math.min(consec,5); target = 5; unit = '天' }
    else if (idx === 2) { current = Math.min(acc,60); target = 60; unit = '%' }
    else { current = t.done?1:0; target = 1; unit = '' }
    return { name: names[idx]||'任务', icon: icons[idx]||'⭐', current, target, unit, reward: rewards[idx]||10, pct: target>0?Math.round(current/target*100):0, done: current>=target }
  })
})

/** 成长档案等级路径 */
const levelOrder: string[] = ['D', 'C', 'B', 'A', 'S']
const levelList = levelOrder
const currentLevelIdx = computed(() => { const idx = levelOrder.indexOf(data.overview.level); return idx >= 0 ? idx : -1 })

// ═══════════════════════════════════════════════════
// 成长档案辅助
// ═══════════════════════════════════════════════════

const hasArchiveData = computed(() =>  data.archive.totalDays > 0)

const isEmptyData = computed(() =>  data.archive.totalDays === 0)

// ═══════════════════════════════════════════════════
// 成长足迹 V2.0 — 徽章体系定义
// ═══════════════════════════════════════════════════

/** 所有可能的徽章阶梯定义（按类别升序，低→高） */
const BADGE_TIERS = [
  // 启动
  { key: 'firstDay', icon: '🏅', name: '首次学习', field: 'totalDays', threshold: 1 },
  // 练习 — 递进
  { key: 'firstPractice', icon: '✍️', name: '第一次练习', field: 'totalQuestions', threshold: 1 },
  { key: 'practice50', icon: '📝', name: '完成 50 题', field: 'totalQuestions', threshold: 50 },
  { key: 'practice100', icon: '📝', name: '完成 100 题', field: 'totalQuestions', threshold: 100 },
  { key: 'practice200', icon: '📝', name: '完成 200 题', field: 'totalQuestions', threshold: 200 },
  // 连续 — 递进
  { key: 'streak3', icon: '🔥', name: '连续 3 天', field: 'consecutiveDays', threshold: 3 },
  { key: 'streak7', icon: '🔥', name: '连续 7 天', field: 'consecutiveDays', threshold: 7 },
  { key: 'streak14', icon: '🔥', name: '连续 14 天', field: 'consecutiveDays', threshold: 14 },
  // 课时 — 递进
  { key: 'firstLesson', icon: '📖', name: '首次课时', field: 'completedLessons', threshold: 1 },
  { key: 'lesson5', icon: '📚', name: '完成 5 课时', field: 'completedLessons', threshold: 5 },
  { key: 'lesson10', icon: '📚', name: '完成 10 课时', field: 'completedLessons', threshold: 10 },
  // 正确率 — 递进
  { key: 'accuracy60', icon: '⭐', name: '正确率 60%', field: 'overallAccuracy', threshold: 60 },
  { key: 'accuracy80', icon: '⭐', name: '正确率 80%', field: 'overallAccuracy', threshold: 80 },
  // 错题攻克 — 递进
  { key: 'firstMastered', icon: '✅', name: '首次攻克', field: 'masteredCount', threshold: 1 },
  { key: 'mastered10', icon: '✅', name: '攻克 10 题', field: 'masteredCount', threshold: 10 },
]

/** 当前已获得的徽章名称集合 */
const earnedBadgeNames = computed(() =>  new Set(data.archive.badges.map(b => b.text)))

/** 从已有徽章推导 masteredCount */
const derivedMasteredCount = computed(() =>  {
  const names = earnedBadgeNames.value
  if (names.has("攻克 10 题")) return 10
  if (names.has("首次攻克")) return 1
  return 0
})

/** 获取当前字段值 */
function fieldValue(field: string) {
  if (field === 'totalQuestions') return data.archive.totalQuestions
  if (field === 'consecutiveDays') return data.archive.consecutiveDays
  if (field === 'completedLessons') return data.archive.completedLessons
  if (field === 'totalDays') return data.archive.totalDays
  if (field === 'overallAccuracy') return overallAccuracy.value || 0
  if (field === 'masteredCount') return derivedMasteredCount.value
  return 0
}

/** 某徽章是否已获得（含递进覆盖） */
function isEarned(tier: any) {
  if (earnedBadgeNames.value.has(tier.name)) return true
  // 递进：如果更高等级的同类徽章已获得，则此低等级也算已获得
  const higher = BADGE_TIERS.filter(t => t.field === tier.field && t.threshold > tier.threshold)
  return higher.some(t => earnedBadgeNames.value.has(t.name))
}

/** 获取某徽章的当前进度百分比 */
function badgeProgress(tier: any) {
  const val = fieldValue(tier.field)
  if (tier.threshold === 0) return 0
  // 对于已获得的徽章，进度 100%
  if (isEarned(tier)) return 100
  if (val === 0) return 0
  return Math.min(100, Math.round(val / tier.threshold * 100))
}

/** 下一枚徽章 */
const nextBadge: any = computed(() =>  {
  // 从全部 15 条规则中筛选未获得且进度最高的徽章
  const unearned = BADGE_TIERS.filter(t => !isEarned(t))
  if (unearned.length === 0) return null
  unearned.sort((a, b) => badgeProgress(b) - badgeProgress(a))
  return unearned[0]
})

/** 下一徽章进度百分比 */
const nextBadgePercent = computed(() =>  {
  if (!nextBadge.value) return 0
  return badgeProgress(nextBadge.value)
})

/** 整体徽章完成度 */
const overallBadgePercent = computed(() =>  {
  const earned = BADGE_TIERS.filter(t => isEarned(t)).length
  return BADGE_TIERS.length > 0 ? Math.round(earned / BADGE_TIERS.length * 100) : 0
})

/** 已获得徽章数量（完整口径） */
const earnedBadgeCount = computed(() =>  BADGE_TIERS.filter(t => isEarned(t)).length)

const hasNextBadge = computed(() =>  nextBadge.value !== null)
const hasEarnedBadges = computed(() =>  data.archive.badges.length > 0)

/** 下一目标进度描述 */
const nextBadgeProgressText = computed(() =>  {
  if (!nextBadge.value) return ''
  if (nextBadge.value.field === 'overallAccuracy') {
    const cur = fieldValue('overallAccuracy')
    return cur + '% / ' + nextBadge.value.threshold + '%'
  }
  if (nextBadge.value.field === 'masteredCount') {
    return fieldValue('masteredCount') + ' / ' + nextBadge.value.threshold
  }
  const val = fieldValue(nextBadge.value.field)
  const remain = nextBadge.value.threshold - val
  if (remain <= 0) return '即将达成！'
  if (nextBadge.value.field === 'totalQuestions') return '还差 ' + remain + ' 题'
  if (nextBadge.value.field === 'totalDays') return '还差 ' + remain + ' 天'
  if (nextBadge.value.field === 'consecutiveDays') return '还差 ' + remain + ' 天'
  if (nextBadge.value.field === 'completedLessons') return '还差 ' + remain + ' 课时'
  return '还差 ' + remain
})

const overallAccuracy = ref(0)

// ═══════════════════════════════════════════════════
// 数据加载
// ═══════════════════════════════════════════════════

async function loadData() {
  pageState.value = 'loading'

  // URL 参数 mock=error 直接进入错误状态
  if (mockParam === 'error') {
    await new Promise((resolve) => setTimeout(resolve, 800))
    pageState.value = 'error'
    return
  }

  // URL 参数 mock=loading 持续展示骨架屏（用于验收截图）
  if (mockParam === 'loading') {
    await new Promise(() => {}) // never resolves
    return
  }

  // 初始化所有模块为空（无 Mock fallback）
  data.archive = { firstStudyDate: '', totalDays: 0, totalQuestions: 0, completedLessons: 0, consecutiveDays: 0, badges: [] }
  data.diagnosis = { weakPoints: [] }
  data.overview = { level: '', levelText: '', levelReason: '', nextLevel: null, nextLevelTargets: [], changes: [], weeklyStory: '', summary: '' }
  data.suggestions = []
  const overallAccuracy = ref(0)

  try {
    // 异步延迟，让骨架屏可见
    await new Promise((resolve) => setTimeout(resolve, 600))

    // 全部 5 个模块均使用真实 API 数据
    if (mockParam !== 'empty') {
      try {
        const reportData = await loadReportWithInsight(async () => {
          const res = await request.get('/student/report')
          return res.data || res
        })
        if (!reportData) throw new Error('no data')

        // archive
        if (reportData.archive && reportData.archive.totalDays > 0) {
          const archive = { ...reportData.archive }
          if (archive.firstStudyDate && archive.firstStudyDate.includes('-')) {
            const [y, m, d] = archive.firstStudyDate.split('-')
            archive.firstStudyDate = `${y}年${m}月${d}日`
          }
          data.archive = archive
        }

        // diagnosis
        if (reportData.diagnosis && Array.isArray(reportData.diagnosis.weakPoints)) {
          data.diagnosis = {
            weakPoints: reportData.diagnosis.weakPoints.slice(0, 3).map((wp: any) => ({
              subject: wp.subject || '',
              knowledgePoint: wp.knowledgePoint || '',
              diagnosisLevel: wp.diagnosisLevel || 'knowledgePoint',
              errorCount: wp.errorCount ?? 0,
              errorRate: wp.errorRate,
              analysis: wp.analysis || '',
              suggestionPath: wp.suggestionPath || '',
              lessonId: wp.lessonId || null,
            })),
          }
        }

        // overview
                // Capture overallAccuracy from profile
        if (reportData.profile && reportData.profile.overallAccuracy != null) {
          overallAccuracy.value = reportData.profile.overallAccuracy
        }

        if (reportData.overview) {
          const ov = reportData.overview
          const changes: { label: string; value: string; direction: 'up' | 'down' | 'flat' }[] = []
          function dir(v: string): 'up' | 'down' | 'flat' {
            if (v.startsWith('+')) return 'up'
            if (v.startsWith('-')) return 'down'
            return 'flat'
          }
          if (ov.changes?.studyDays && ov.changes.studyDays !== '暂无对比') {
            changes.push({ label: '学习天数', value: ov.changes.studyDays, direction: dir(ov.changes.studyDays) })
          }
          if (ov.changes?.accuracy && ov.changes.accuracy !== '暂无对比') {
            changes.push({ label: '平均正确率', value: ov.changes.accuracy, direction: dir(ov.changes.accuracy) })
          }
          if (ov.changes?.weakSubjects && ov.changes.weakSubjects !== '暂无对比') {
            changes.push({ label: '薄弱学科数', value: ov.changes.weakSubjects, direction: dir(ov.changes.weakSubjects) })
          }
          data.overview = {
            level: ov.level || '',
            levelText: ov.levelText || '',
            levelReason: ov.levelReason || '',
            nextLevel: ov.nextLevel || null,
            nextLevelTargets: Array.isArray(ov.nextLevelTargets) ? ov.nextLevelTargets : [],
            changes,
            weeklyStory: ov.weeklyStory || '',
            summary: ov.summary || '',
          }
        }

        // growthOverview — 成长名片
        if (reportData.growthOverview) {
          data.growthOverview = { ...reportData.growthOverview }
        }

        // suggestions
        if (reportData.suggestions && Array.isArray(reportData.suggestions)) {
          data.suggestions = reportData.suggestions.map((sg: any) => ({
            type: sg.type || 'info',
            title: sg.title || '',
            reason: sg.reason || '',
            plan: Array.isArray(sg.plan) ? sg.plan : [],
            expectedResult: sg.expectedResult || '',
            path: sg.path || undefined,
            lessonId: sg.lessonId || undefined,
          }))
        }
      } catch {
        console.warn('[成长档案] API 调用失败，显示空状态')
      }
    }

    pageState.value = 'loaded'
  } catch {
    pageState.value = 'error'
  }
}

// ═══════════════════════════════════════════════════
// 离线检测
// ═══════════════════════════════════════════════════

function onOnline() { isOffline.value = false }
function onOffline() { isOffline.value = true }

function formatNotificationPeriod(localStart: string, localEnd: string) {
  const format = (value: string) => {
    const [year, month, day] = value.split('-')
    return `${year}年${Number(month)}月${Number(day)}日`
  }
  return `${format(localStart)} - ${format(localEnd)}`
}

onMounted(() => {
  isOffline.value = !navigator.onLine
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  periodicNotifications.refresh()
  loadData()
})

onUnmounted(() => {
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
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
.sg-info { border-left-color: #1E9BE0; }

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
</style>
