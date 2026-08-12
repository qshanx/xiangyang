<template>
  <div class="report-page">
    <PageHeader title="AI 学习驾驶舱" description="诊断 · 推荐 · 行动 · 成长" />

    <!-- ═══ 第一屏：核心驾驶舱 Core Cockpit ═══ -->
    <div class="cockpit">
      <!-- 左侧：Growth Index + 仪表盘 -->
      <div class="cockpit-primary">
        <div class="gauge-section">
          <svg :viewBox="'0 0 180 100'" width="180" height="100" class="gauge-svg">
            <!-- 背景弧 -->
            <path d="M 20 80 A 70 70 0 1 1 160 80" fill="none" stroke="#F0F0F0" stroke-width="8" stroke-linecap="round" />
            <!-- 前景弧 -->
            <path :d="gaugeArc" fill="none" stroke="#FFB84D" stroke-width="8" stroke-linecap="round"
              style="transition: d 0.6s ease" />
            <text x="90" y="42" text-anchor="middle" font-size="36" font-weight="700" fill="#FFB84D">{{ growthIndex }}</text>
            <text x="90" y="60" text-anchor="middle" font-size="10" fill="#909399">综合成长指数</text>
          </svg>
        </div>
        <div class="gi-level">
          <span class="level-badge" :style="{ background: levelColor }">{{ profile.level }}</span>
          <span class="level-name">{{ levelLabel }}</span>
          <span class="level-gap" v-if="nextLevelGap > 0">距离 {{ nextLevelName }} 还差 {{ nextLevelGap }}%</span>
          <span class="level-gap" v-else>已达到最高等级</span>
        </div>
      </div>

      <!-- 右侧：AI 诊断 Callout -->
      <div class="cockpit-callout">
        <div class="callout-header">AI 核心判断</div>
        <div class="callout-body" v-if="coreDiagnosis">
          <p class="callout-text">{{ coreDiagnosis }}</p>
        </div>
        <div class="callout-body" v-else>
          <p class="callout-text">完成首次练习后，AI 将生成你的综合诊断。</p>
        </div>
        <div class="callout-action">
          <button class="action-btn-primary" @click="startTodayTask">开始今日学习</button>
          <span class="action-hint">基于薄弱项智能推荐</span>
        </div>
      </div>

      <!-- 底部：四个诊断指标卡 -->
      <div class="diagnostic-bar" v-if="profile.totalQuestions > 0">
        <div class="diag-card" :class="stabilityClass">
          <div class="diag-top"><span class="diag-name">稳定性</span><span class="diag-status">{{ stabilityLabel }}</span></div>
          <span class="diag-desc">{{ stabilityDesc }}</span>
        </div>
        <div class="diag-card" :class="momentumClass">
          <div class="diag-top"><span class="diag-name">动能</span><span class="diag-status">{{ momentumLabel }}</span></div>
          <span class="diag-desc">{{ momentumDesc }}</span>
        </div>
        <div class="diag-card" :class="riskClass">
          <div class="diag-top"><span class="diag-name">风险</span><span class="diag-status">{{ riskLevelText }}</span></div>
          <span class="diag-desc">{{ riskDesc }}</span>
        </div>
        <div class="diag-card" :class="balanceClass">
          <div class="diag-top"><span class="diag-name">均衡度</span><span class="diag-status">{{ balanceLabel }}</span></div>
          <span class="diag-desc">{{ balanceDesc }}</span>
        </div>
      </div>
    </div>

    <!-- ═══ 第二屏：雷达+趋势（保留 V3.0 结构） ═══ -->
    <div class="split-row">
      <div class="card radar-card">
        <div class="card-header"><h3>AI 能力画像</h3></div>
        <div class="radar-body" v-if="radarSubjects.length >= 3">
          <svg :viewBox="'0 0 ' + radarSize + ' ' + radarSize" width="100%" :height="radarSize" class="radar-svg">
            <polygon v-for="level in [0.2,0.4,0.6,0.8,1.0]" :key="level"
              :points="radarGridPoints(level)" fill="none" stroke="#F0F0F0" stroke-width="1" />
            <line v-for="(s,i) in radarSubjects" :key="'ax'+i"
              :x1="radarCenter" :y1="radarCenter" :x2="radarPoint(i, 1).x" :y2="radarPoint(i, 1).y" stroke="#ECECEC" stroke-width="1" />
            <polygon :points="radarDataPoints" fill="rgba(255,184,77,0.25)" stroke="#FFB84D" stroke-width="2" stroke-linejoin="round" />
            <circle v-for="(s,i) in radarSubjects" :key="'dp'+i"
              :cx="radarPoint(i, s.accuracy / 100).x" :cy="radarPoint(i, s.accuracy / 100).y"
              r="5" fill="#FFB84D" stroke="#fff" stroke-width="2"
              @mouseenter="hoveredRadar = i" @mouseleave="hoveredRadar = null" style="cursor:pointer" />
            <text v-for="(s,i) in radarSubjects" :key="'lb'+i"
              :x="radarPoint(i, 1.25).x" :y="radarPoint(i, 1.25).y"
              text-anchor="middle" dominant-baseline="middle" font-size="11" fill="#606266" font-weight="500">{{ s.name }}</text>
          </svg>
          <div v-if="hoveredRadar !== null && radarSubjects[hoveredRadar]" class="radar-tooltip">
            <strong>{{ radarSubjects[hoveredRadar].name }}</strong>
            <span>正确率：{{ radarSubjects[hoveredRadar].accuracy }}%</span>
            <span>已练：{{ radarSubjects[hoveredRadar].totalQuestions }}题</span>
            <span>错题：{{ radarSubjects[hoveredRadar].wrong }}题</span>
            <span class="radar-status" :style="{ color: statusColor(radarSubjects[hoveredRadar].accuracy) }">
              状态：{{ subjectStatus(radarSubjects[hoveredRadar].accuracy) }}
            </span>
          </div>
          <div class="radar-ai-summary" v-if="aiPortrait">{{ aiPortrait }}</div>
        </div>
        <div v-else class="empty-state-sm">完成更多练习后，将生成你的学科能力雷达图</div>
      </div>

      <div class="card trend-card">
        <div class="card-header">
          <h3>成长趋势</h3>
          <div class="trend-tabs">
            <span :class="{ active: trendMetric === 'accuracy' }" @click="trendMetric='accuracy'">正确率</span>
            <span :class="{ active: trendMetric === 'questions' }" @click="trendMetric='questions'">题数</span>
            <span class="trend-tab-disabled" title="待后续版本支持">时长</span>
          </div>
          <div class="seg-tabs">
            <span :class="{ active: trendPeriod === '7' }" @click="trendPeriod='7'">7天</span>
            <span :class="{ active: trendPeriod === '14' }" @click="trendPeriod='14'">14天</span>
            <span :class="{ active: trendPeriod === '30' }" @click="trendPeriod='30'">30天</span>
          </div>
        </div>
        <div class="trend-area">
          <div class="trend-svg" v-if="trendData.length > 0">
            <svg :viewBox="'0 0 ' + chartWidth + ' 130'" width="100%" height="130">
              <path :d="areaPath" fill="rgba(255,184,77,0.12)" />
              <line v-if="avgValue > 0" :x1="chartPadding" :y1="chartY(avgValue)" :x2="chartWidth - chartPadding" :y2="chartY(avgValue)"
                stroke="#E6A23C" stroke-width="1" stroke-dasharray="5,3" />
              <text v-if="maxPoint !== null" :x="chartX(maxPoint.index) + 4" :y="chartY(trendValue(trendData[maxPoint.index])) - 4"
                font-size="9" fill="#52B87A">▲ {{ trendValueLabel(trendData[maxPoint.index]) }}</text>
              <text v-if="minPoint !== null && minPoint.index !== maxPoint?.index"
                :x="chartX(minPoint.index) + 4" :y="chartY(trendValue(trendData[minPoint.index])) + 12"
                font-size="9" fill="#F56C6C">▼ {{ trendValueLabel(trendData[minPoint.index]) }}</text>
              <path :d="linePath" fill="none" stroke="#FFB84D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              <rect v-for="(seg,i) in streakSegments" :key="'ss'+i"
                :x="chartX(seg.start)" y="0" :width="chartX(seg.end) - chartX(seg.start)" height="118" fill="rgba(82,184,122,0.06)" rx="4" />
              <circle v-for="(p,i) in trendData" :key="i"
                :cx="chartX(i)" :cy="chartY(trendValue(p))" r="3" fill="#FFB84D" stroke="#fff" stroke-width="1.5" />
              <circle v-if="lastActiveIndex >= 0" :cx="chartX(lastActiveIndex)" :cy="chartY(trendValue(trendData[lastActiveIndex]))"
                r="6" fill="none" stroke="#FFB84D" stroke-width="2" opacity="0.6" />
              <text v-for="(p,i) in trendData.filter((_,idx) => idx % Math.max(1,Math.floor(trendData.length/5)) === 0)" :key="i"
                :x="chartX(trendData.indexOf(p))" y="128" text-anchor="middle" font-size="9" fill="#C0C4CC">{{ p.date.slice(5) }}</text>
            </svg>
          </div>
          <div v-else class="empty-state-sm" style="padding:20px 0">暂无趋势数据</div>
          <div class="trend-insight" v-if="trendMetric === 'accuracy' && trendStatDays !== null">
            <div class="ti-row">
              <span class="ti-item">有效学习 <strong>{{ trendStatDays }}</strong> 天</span>
              <span class="ti-item">完成 <strong>{{ trendStatQuestions }}</strong> 题</span>
              <span class="ti-item">平均 <strong>{{ trendStatAvg }}%</strong></span>
            </div>
            <div class="ti-note" v-if="trendInterpretation">{{ trendInterpretation }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 第三屏：AI 今日学习路径 ═══ -->
    <div class="card-wide" v-if="pathItems.length > 0">
      <div class="card-header"><h3>AI 今日学习路径</h3></div>
      <div class="path-steps">
        <div v-for="(item, i) in pathItems" :key="i" class="path-step">
          <!-- 纵向连接线 -->
          <div class="step-connector">
            <span class="step-dot">{{ i + 1 }}</span>
            <span v-if="i < pathItems.length - 1" class="step-line"></span>
          </div>
          <div class="step-card" :class="{ 'step-primary': i === 0 }">
            <div class="step-tag" v-if="i === 0">今日优先</div>
            <div class="step-section">
              <span class="step-section-title">诊断原因</span>
              <p class="step-reason">{{ item.reason }}</p>
            </div>
            <div class="step-section">
              <span class="step-section-title">推荐任务</span>
              <div class="step-task-row">
                <span class="step-subject" :style="{ color: subjectColor(item.subject) }">{{ item.subject }}</span>
                <span class="step-task-name">{{ item.task }}</span>
              </div>
            </div>
            <div class="step-section">
              <span class="step-section-title">预计影响</span>
              <span class="step-impact">{{ item.impact }}</span>
            </div>
            <button class="step-btn" @click="item.action()">开始</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 第四屏：知识成长地图 ═══ -->
    <div class="card-wide">
      <div class="card-header"><h3>知识成长地图</h3><router-link to="/student/courses" class="section-more">查看全部</router-link></div>
      <div v-if="knowledge.length === 0" class="empty-state-sm">暂无学习记录</div>
      <div v-else class="knowledge-grid">
        <div v-for="course in knowledge.slice(0, 6)" :key="course.courseId" class="kp-card">
          <div class="kp-card-header">
            <span class="kp-name">{{ course.courseName }}</span>
            <span class="kp-mastery" :class="masteryClass(courseAvgAccuracy(course))">{{ masteryLabel(courseAvgAccuracy(course)) }}</span>
          </div>
          <div class="kp-stats-row">
            <span class="kp-stat">已练 {{ course.lessons.length }} 课时</span>
            <span class="kp-stat">{{ courseAvgAccuracy(course) }}% 正确率</span>
          </div>
          <div class="kp-bar-wrap">
            <div class="kp-bar" :style="{ width: courseAvgAccuracy(course) + '%', background: courseColor(course.courseName) }"></div>
          </div>
          <div v-if="topWeakLesson(course)" class="kp-weak-row">薄弱：{{ topWeakLesson(course) }}</div>
          <div class="kp-actions">
            <button v-if="course.lessons[0]?.lessonId" class="kp-btn kp-btn-primary" @click="goToLesson(course.lessons[0].lessonId)">继续学习</button>
            <button v-if="course.courseId" class="kp-btn kp-btn-ai" @click="router.push('/student/ai-teacher?course=' + course.courseId)">AI 辅导</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 第五屏：里程碑 ═══ -->
    <div class="card-wide">
      <div class="card-header"><h3>里程碑</h3></div>
      <div class="ms-top-row" v-if="profile.totalQuestions > 0">
        <span class="ms-growth-label">成长值</span>
        <div class="ms-growth-bar-wrap">
          <div class="ms-growth-bar" :style="{ width: growthPercent + '%' }"></div>
        </div>
        <span class="ms-growth-num">{{ growthValue }}</span>
        <span class="ms-growth-next">升级还需 {{ growthToNext }}</span>
      </div>
      <div class="ms-level-road">
        <span v-for="l in ['D','C','B','A','S']" :key="l" class="ms-level-dot"
          :class="{ active: profile.level === l, passed: levelOrder.indexOf(l) < levelOrder.indexOf(profile.level) }">{{ l }}</span>
      </div>
      <div v-if="achievedMilestones.length === 0 && upcomingMilestones.length === 0" class="empty-state-sm">继续完成练习后，这里会记录你的成长突破</div>
      <div v-else>
        <div class="ms-section" v-if="achievedMilestones.length > 0">
          <span class="ms-section-label">已达成</span>
          <div class="ms-grid">
            <div v-for="m in achievedMilestones" :key="m.text" class="ms-badge ms-done"><span class="ms-text">{{ m.text }}</span></div>
          </div>
        </div>
        <div class="ms-section" v-if="upcomingMilestones.length > 0">
          <span class="ms-section-label">继续努力</span>
          <div class="ms-grid">
            <div v-for="m in upcomingMilestones" :key="m.text" class="ms-badge ms-pending"><span class="ms-text">{{ m.text }}</span></div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 第六屏：风险提醒 ═══ -->
    <div class="card-wide" v-if="weakPoints.length > 0">
      <div class="card-header"><h3>风险提醒</h3></div>
      <div class="risk-grid">
        <div v-for="wp in weakPoints" :key="wp.subject" class="risk-card">
          <span class="risk-subject">{{ wp.subject }}</span>
          <span class="risk-tag" :class="riskLevelClass(wp.wrongCount)">{{ riskLevelLabel(wp.wrongCount) }}</span>
          <span class="risk-count">{{ wp.wrongCount }} 道待复习</span>
          <router-link :to="wp.route" class="risk-link">去复习</router-link>
        </div>
      </div>
    </div>

    <div class="footer-note">
      <p v-if="profile.totalQuestions > 0">成长档案会随着你的每一次学习持续更新，下一次练习后，AI 将重新分析你的学习轨迹。</p>
      <p v-else>完成首次练习后，成长档案将自动记录你的学习数据，开启你的 AI 学习成长之旅。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { subjectColor } from '@/config/subjectColors'
import request from '@/api/request'
import PageHeader from '@/components/PageHeader.vue'

const router = useRouter()
const profile = reactive({ overallAccuracy: 0, totalQuestions: 0, totalCourses: 0, level: 'D', levelLabel: '' })
const trend = reactive({ streakDays: 0, lastStudyDate: null as string | null, daily: [] as any[] })
const trendPeriod = ref('7')
const trendMetric = ref<'accuracy' | 'questions' | 'study'>('accuracy')
const subjects = ref<any[]>([])
const knowledge = ref<any[]>([])
const habits = reactive({ streakDays: 0, avgQuestionsPerSession: 0, avgAccuracy: 0, completedChapters: 0, weeklyStudyCount: 0, totalStudyMinutes: 0, todayMinutes: 0 })
const recommendation = ref<any>(null)
const weakPoints = ref<any[]>([])

const chartWidth = 680; const chartPadding = 20; const chartHeight = 120; const noDataValue = -1
const radarSize = 250; const radarCenter = radarSize / 2; const radarRadius = radarSize / 2 - 38
const hoveredRadar = ref<number | null>(null)

const levelOrder = ['D', 'C', 'B', 'A', 'S']
const levelColor = computed(() => ({ A: '#52B87A', B: '#409EFF', C: '#E6A23C', D: '#F56C6C' })[profile.level] || '#909399')
const levelLabel = computed(() => ({ A: '学霸', B: '优秀', C: '稳步前进', D: '需要加油' })[profile.level] || '')
const streakDays = computed(() => trend.streakDays)

// ═══════════════════ Growth Index ═══════════════════
const totalWrongCount = computed(() => weakPoints.value.reduce((s: number, wp: any) => s + (wp.wrongCount || 0), 0))

const growthIndex = computed(() => {
  if (profile.totalQuestions === 0) return 0
  const accuracyScore = Math.min(profile.overallAccuracy, 100) * 0.35
  const practiceScore = Math.min(profile.totalQuestions / 200, 1) * 20
  const streakScore = Math.min(streakDays.value / 14, 1) * 15
  const coverageScore = Math.min(habits.completedChapters / 10, 1) * 10
  const riskPenalty = Math.min(totalWrongCount.value * 1.5, 20)
  return Math.max(0, Math.min(100, Math.round(accuracyScore + practiceScore + streakScore + coverageScore - riskPenalty)))
})

const nextLevelName = computed(() => {
  const idx = levelOrder.indexOf(profile.level)
  return idx >= 0 && idx < levelOrder.length - 1 ? levelOrder[idx + 1] + '级' : '最高级'
})

const nextLevelGap = computed(() => {
  const idx = levelOrder.indexOf(profile.level)
  if (idx < 0) return 0
  const nextThreshold = (idx + 1) * 20
  return Math.max(0, nextThreshold - profile.overallAccuracy)
})

/** SVG 半圆仪表盘弧线路径：0→100 映射到 180°→0° */
const gaugeArc = computed(() => {
  const r = 70; const cx = 90; const cy = 80
  const ratio = Math.min(growthIndex.value / 100, 1)
  const startAngle = Math.PI; const endAngle = Math.PI * (1 - ratio)
  const sx = cx + r * Math.cos(startAngle); const sy = cy + r * Math.sin(startAngle)
  const ex = cx + r * Math.cos(endAngle); const ey = cy + r * Math.sin(endAngle)
  const largeArc = ratio > 0.5 ? 1 : 0
  return `M ${sx} ${sy} A ${r} ${r} 0 ${largeArc} 0 ${ex} ${ey}`
})

// ═══ 稳定性 Stability ═══
const stabilityLabel = computed(() => {
  const valid = trend.daily.slice(-14).filter((d: any) => d.accuracy > 0).length
  const ratio = valid / 14
  if (ratio >= 0.6) return '高'
  if (ratio >= 0.3) return '中'
  return '低'
})
const stabilityDesc = computed(() => {
  if (stabilityLabel.value === '高') return '学习节奏稳定，继续坚持'
  if (stabilityLabel.value === '中') return '有进步空间，建议保持连续'
  return '最近学习不连续，建议增加频率'
})
const stabilityClass = computed(() => {
  if (stabilityLabel.value === '高') return 'diag-green'
  if (stabilityLabel.value === '中') return 'diag-orange'
  return 'diag-red'
})

// ═══ 动能 Momentum ═══
const momentumLabel = computed(() => {
  const valid = trend.daily.filter((d: any) => d.accuracy > 0).map((d: any) => d.accuracy)
  if (valid.length < 3) return '数据不足'
  const recent = valid.slice(-3)
  const diff = recent[2] - recent[0]
  if (diff > 5) return '上升'
  if (diff < -5) return '下降'
  return '平稳'
})
const momentumDesc = computed(() => {
  if (momentumLabel.value === '上升') return '近期持续进步，效果良好'
  if (momentumLabel.value === '下降') return '近期有所回落，需回顾'
  if (momentumLabel.value === '平稳') return '整体稳定，建议寻求突破'
  return '需更多连续练习才能判断趋势'
})
const momentumClass = computed(() => {
  if (momentumLabel.value === '上升') return 'diag-green'
  if (momentumLabel.value === '下降') return 'diag-red'
  return 'diag-orange'
})

// ═══ 风险指数 Risk Index ═══
const riskIndex = computed(() => {
  let risk = 0
  weakPoints.value.forEach((wp: any) => { risk += (wp.wrongCount || 0) * 1.5 })
  subjects.value.forEach((s: any) => { if (s.accuracy < 60) risk += (60 - s.accuracy) * 0.3 })
  knowledge.value.forEach((c: any) => {
    ;(c.lessons || []).forEach((l: any) => { if (l.total > 0 && l.accuracy < 40) risk += 2 })
  })
  return Math.min(Math.round(risk), 100)
})

const riskLevelText = computed(() => {
  if (riskIndex.value <= 20) return '低风险'
  if (riskIndex.value <= 50) return '中风险'
  return '高风险'
})
const riskDesc = computed(() => {
  if (riskLevelText.value === '低风险') return '整体处于健康水平'
  if (riskLevelText.value === '中风险') return '错题负担偏高，建议及时复习'
  return '错题堆积较多，建议优先处理'
})
const riskClass = computed(() => {
  if (riskLevelText.value === '低风险') return 'diag-green'
  if (riskLevelText.value === '中风险') return 'diag-orange'
  return 'diag-red'
})

// ═══ 均衡度 Balance ═══
const balanceLabel = computed(() => {
  const accs = subjects.value.filter((s: any) => s.totalQuestions > 0).map((s: any) => s.accuracy)
  if (accs.length < 2) return '数据不足'
  const mean = accs.reduce((a: number, b: number) => a + b, 0) / accs.length
  const variance = accs.reduce((sum: number, a: number) => sum + (a - mean) ** 2, 0) / accs.length
  const stdDev = Math.sqrt(variance)
  if (stdDev > 25) return '严重偏科'
  if (stdDev > 10) return '轻度偏科'
  return '均衡'
})
const balanceDesc = computed(() => {
  if (balanceLabel.value === '均衡') return '各学科发展较为均衡'
  if (balanceLabel.value === '轻度偏科') return '学科差异明显，建议偏重薄弱学科'
  if (balanceLabel.value === '严重偏科') return '学科差距较大，需重点突破'
  return '需更多学科数据'
})
const balanceClass = computed(() => {
  if (balanceLabel.value === '均衡') return 'diag-green'
  if (balanceLabel.value === '轻度偏科') return 'diag-orange'
  return 'diag-red'
})

// ═══ AI 核心诊断（60-100 字） ═══
const coreDiagnosis = computed(() => {
  if (profile.totalQuestions === 0) return null
  const parts: string[] = []
  // 当前阶段
  if (profile.overallAccuracy >= 80) parts.push('整体表现优秀')
  else if (profile.overallAccuracy >= 60) parts.push('处在巩固阶段')
  else parts.push('处在基础巩固期')

  // 主要风险
  if (balanceLabel.value === '严重偏科' || balanceLabel.value === '轻度偏科') {
    const sorted = [...subjects.value].filter((s: any) => s.totalQuestions > 0).sort((a: any, b: any) => a.accuracy - b.accuracy)
    if (sorted.length > 0 && sorted[0].accuracy < 60) parts.push(sorted[0].name + '是主要风险点')
  }
  if (riskLevelText.value === '高风险' && weakPoints.value.length > 0) {
    if (!parts.some(p => p.includes(weakPoints.value[0].subject)))
      parts.push(weakPoints.value[0].subject + '错题堆积需要优先处理')
  }

  // 今日优先
  if (recommendation.value) {
    parts.push('建议今天优先完成' + recommendation.value.lessonTitle + '的练习')
  } else if (weakPoints.value.length > 0) {
    parts.push('建议今天优先复习' + weakPoints.value[0].subject + '错题')
  }
  parts.push('用最短路径降低薄弱学科风险。')

  return parts.join('，')
})

// ═══ 核心驾驶舱按钮 ═══
function startTodayTask() {
  if (recommendation.value) { router.push('/student/lesson/' + recommendation.value.lessonId); return }
  if (weakPoints.value.length > 0) { router.push('/student/wrong-book'); return }
  router.push('/student/practice')
}

// ═══ AI 今日学习路径 ═══
const pathItems = computed(() => {
  const items: { subject: string; task: string; reason: string; impact: string; action: () => void }[] = []
  if (recommendation.value) {
    const subj = recommendation.value.courseName.split(' · ')[0] || recommendation.value.courseName
    items.push({
      subject: subj,
      task: recommendation.value.lessonTitle,
      reason: '该知识点正确率较低，是当前推荐优先复习内容',
      impact: '有助于降低' + subj + '薄弱风险',
      action: () => goToLesson(recommendation.value.lessonId),
    })
  }
  if (weakPoints.value.length > 0) {
    const wp = weakPoints.value[0]
    items.push({
      subject: wp.subject,
      task: '复习 ' + wp.wrongCount + ' 道错题',
      reason: wp.subject + '存在 ' + wp.wrongCount + ' 道待复习错题，是当前高风险学科',
      impact: '有助于降低错题堆积风险，减轻该学科负担',
      action: () => router.push('/student/wrong-book'),
    })
  }
  if (items.length < 2) {
    items.push({
      subject: '综合',
      task: '保持每日练习',
      reason: '保持学习连续性，积累更多学习数据',
      impact: '有助于稳定学习状态，提升综合成长指数',
      action: () => router.push('/student/practice'),
    })
  }
  return items.slice(0, 2)
})

// ═══ 雷达图 ═══
const radarSubjects = computed(() => subjects.value.filter((s: any) => s.totalQuestions > 0).slice(0, 7))

function radarPoint(index: number, ratio: number): { x: number; y: number } {
  const count = radarSubjects.value.length; if (count === 0) return { x: radarCenter, y: radarCenter }
  const angle = (Math.PI * 2 / count) * index - Math.PI / 2
  return { x: radarCenter + radarRadius * ratio * Math.cos(angle), y: radarCenter + radarRadius * ratio * Math.sin(angle) }
}
function radarGridPoints(ratio: number): string {
  const count = radarSubjects.value.length; if (count === 0) return ''
  return Array.from({ length: count }, (_, i) => { const p = radarPoint(i, ratio); return p.x + ',' + p.y }).join(' ')
}
const radarDataPoints = computed(() => radarSubjects.value.map((s, i) => { const p = radarPoint(i, Math.max(s.accuracy, 2) / 100); return p.x + ',' + p.y }).join(' '))

function subjectStatus(acc: number): string {
  if (acc >= 80) return '优势学科'; if (acc >= 60) return '稳定学科'; if (acc >= 40) return '待提升学科'; return '薄弱学科'
}
function statusColor(acc: number): string {
  if (acc >= 80) return '#52B87A'; if (acc >= 60) return '#409EFF'; if (acc >= 40) return '#E6A23C'; return '#F56C6C'
}

const aiPortrait = computed(() => {
  const r = radarSubjects.value; if (r.length < 2) return null
  const sorted = [...r].sort((a, b) => b.accuracy - a.accuracy)
  const best = sorted[0]; const worst = sorted[sorted.length - 1]
  const hasGap = best.accuracy - worst.accuracy > 30
  let text = ''
  if (hasGap) text += '能力分布不够均衡'
  else text += '各学科能力相对均衡'
  if (best && best.accuracy >= 60) text += '，' + best.name + '掌握较稳定'
  else if (best) text += '，' + best.name + '相对较好'
  if (worst && worst.accuracy < 60) text += '，' + worst.name + '偏弱'
  text += '。建议优先提升' + (recommendation.value ? recommendation.value.courseName : worst.name)
  return text
})

// ═══ 趋势图 ═══
const trendData = computed(() => { const days = parseInt(trendPeriod.value); return trend.daily.slice(-days) })

function trendValue(entry: any): number {
  if (trendMetric.value === 'accuracy') return entry.accuracy
  if (trendMetric.value === 'questions') return entry.questions || 0
  return 0
}
function trendValueLabel(entry: any): string {
  if (trendMetric.value === 'accuracy') return entry.accuracy + '%'
  return entry.questions + '题'
}

const maxT = computed(() => {
  const values = trendData.value.map(trendValue).filter((v: number) => v > 0)
  if (values.length === 0) return 100; const max = Math.max(...values)
  return trendMetric.value === 'accuracy' ? Math.max(100, max) : max * 1.2
})

const avgValue = computed(() => {
  const values = trendData.value.map(trendValue).filter((v: number) => v > 0)
  if (values.length < 2) return 0
  return Math.round(values.reduce((s: number, v: number) => s + v, 0) / values.length * 10) / 10
})

const maxPoint = computed(() => {
  let maxI = -1, maxV = -1
  trendData.value.forEach((e: any, i: number) => { const v = trendValue(e); if (v > 0 && v > maxV) { maxV = v; maxI = i } })
  return maxI >= 0 ? { index: maxI, value: maxV } : null
})

const minPoint = computed(() => {
  let minI = -1, minV = Infinity
  trendData.value.forEach((e: any, i: number) => { const v = trendValue(e); if (v > 0 && v < minV) { minV = v; minI = i } })
  return minI >= 0 ? { index: minI, value: minV } : null
})

const lastActiveIndex = computed(() => {
  for (let i = trendData.value.length - 1; i >= 0; i--) { if (trendValue(trendData.value[i]) > 0) return i }
  return -1
})

const streakSegments = computed(() => {
  const segs: { start: number; end: number }[] = []; let start = -1
  trendData.value.forEach((e: any, i: number) => {
    if (trendValue(e) > 0) { if (start < 0) start = i }
    else { if (start >= 0) { if (i - start >= 2) segs.push({ start, end: i - 1 }); start = -1 } }
  })
  if (start >= 0 && trendData.value.length - start >= 2) segs.push({ start, end: trendData.value.length - 1 })
  return segs
})

const linePath = computed(() => {
  const d = trendData.value; if (d.length === 0) return ''
  const y = (i: number) => chartY(trendValue(d[i])); let p = `M ${chartX(0)} ${y(0)}`
  for (let i = 1; i < d.length; i++) p += ` L ${chartX(i)} ${y(i)}`
  return p
})

const areaPath = computed(() => {
  const d = trendData.value; if (d.length === 0) return ''
  const y = (i: number) => chartY(trendValue(d[i]))
  let p = `M ${chartX(0)} ${y(0)}`; for (let i = 1; i < d.length; i++) p += ` L ${chartX(i)} ${y(i)}`
  return p + ` L ${chartX(d.length - 1)} ${chartHeight} L ${chartX(0)} ${chartHeight} Z`
})

function chartX(i: number): number {
  const len = trendData.value.length; return len > 1 ? chartPadding + (i / (len - 1)) * (chartWidth - chartPadding * 2) : chartWidth / 2
}
function chartY(v: number): number { return chartHeight - (Math.max(v, 0) / maxT.value) * (chartHeight - 10) }

const trendStatDays = computed(() => {
  if (trendMetric.value !== 'accuracy') return null
  return trendData.value.filter((x: any) => x.accuracy !== noDataValue && x.accuracy > 0).length
})
const trendStatQuestions = computed(() => {
  if (trendMetric.value !== 'accuracy') return null
  return trendData.value.reduce((s: number, x: any) => s + (x.questions || 0), 0)
})
const trendStatAvg = computed(() => {
  if (trendMetric.value !== 'accuracy') return null
  const valid = trendData.value.filter((x: any) => x.accuracy !== noDataValue && x.accuracy > 0)
  if (valid.length < 2) return null
  return Math.round(valid.reduce((s: number, x: any) => s + x.accuracy, 0) / valid.length)
})

const trendInterpretation = computed(() => {
  if (trendMetric.value !== 'accuracy') return null
  const valid = trendData.value.filter((x: any) => x.accuracy !== noDataValue && x.accuracy > 0)
  if (valid.length < 2) return '最近学习数据较少，建议先保持连续学习'
  const recent = valid.slice(-3)
  if (recent.length < 2) return null
  const first = recent[0].accuracy; const last = recent[recent.length - 1].accuracy
  if (last > first + 10) return '最近正确率有提升趋势，坚持练习会越来越好'
  if (last < first - 10) return '最近正确率有所下降，建议减少新内容推进，先巩固已学知识'
  if (streakDays.value >= 3) return '连续学习 ' + streakDays.value + ' 天，保持节奏就能稳步提升'
  return '整体趋势平稳，建议持续练习以获得更明显的进步'
})

// ═══ 知识成长地图 ═══
function masteryLabel(accuracy: number): string {
  if (accuracy >= 80) return '熟练掌握'; if (accuracy >= 60) return '基本掌握'; if (accuracy >= 40) return '正在提升'; return '需要巩固'
}
function masteryClass(accuracy: number): string {
  if (accuracy >= 80) return 'm-level-4'; if (accuracy >= 60) return 'm-level-3'; if (accuracy >= 40) return 'm-level-2'; return 'm-level-1'
}
function courseAvgAccuracy(course: any): number {
  const lessons = course.lessons || []; if (lessons.length === 0) return 0
  const total = lessons.reduce((s: number, l: any) => s + (l.total || 0), 0)
  const correct = lessons.reduce((s: number, l: any) => s + (l.correct || 0), 0)
  return total > 0 ? Math.round(correct / total * 100) : 0
}
function topWeakLesson(course: any): string {
  const lessons = (course.lessons || []).filter((l: any) => l.total > 0)
  if (lessons.length === 0) return ''; lessons.sort((a: any, b: any) => a.accuracy - b.accuracy)
  return lessons[0].lessonTitle
}
function courseColor(courseName: string): string {
  return subjectColor(courseName.split(' · ')[0] || courseName)
}

// ═══ 里程碑 + 成长值 ═══
const growthValue = computed(() => {
  const acc = Math.min(profile.overallAccuracy * 0.5, 50)
  const q = Math.min(profile.totalQuestions * 0.25, 25)
  const s = Math.min(streakDays.value * 5, 15)
  const c = Math.min(habits.completedChapters * 2, 10)
  return Math.round(acc + q + s + c)
})

const growthPercent = computed(() => Math.min(growthValue.value, 100))
const growthToNext = computed(() => Math.max(0, 100 - growthValue.value))

const achievedMilestones = computed(() => {
  const list: { text: string }[] = []
  if (profile.totalQuestions >= 100) list.push({ text: '完成 100 题' })
  else if (profile.totalQuestions >= 50) list.push({ text: '完成 50 题' })
  if (profile.overallAccuracy >= 80) list.push({ text: '正确率突破 80%' })
  else if (profile.overallAccuracy >= 60) list.push({ text: '正确率突破 60%' })
  if (trend.streakDays >= 7) list.push({ text: '连续学习 7 天' })
  else if (trend.streakDays >= 3) list.push({ text: '连续学习 3 天' })
  if (habits.completedChapters >= 10) list.push({ text: '完成 10 课时' })
  else if (habits.completedChapters >= 5) list.push({ text: '完成 5 课时' })
  return list
})

const upcomingMilestones = computed(() => {
  const list: { text: string }[] = []
  if (profile.totalQuestions < 50) list.push({ text: '完成 50 题，还差 ' + (50 - profile.totalQuestions) + ' 题' })
  else if (profile.totalQuestions < 100) list.push({ text: '完成 100 题，还差 ' + (100 - profile.totalQuestions) + ' 题' })
  if (profile.overallAccuracy < 60) list.push({ text: '正确率突破 60%，还差 ' + (60 - profile.overallAccuracy) + '%' })
  else if (profile.overallAccuracy < 80) list.push({ text: '正确率突破 80%，还差 ' + (80 - profile.overallAccuracy) + '%' })
  if (trend.streakDays < 3) list.push({ text: '连续学习 3 天，还差 ' + (3 - trend.streakDays) + ' 天' })
  else if (trend.streakDays < 7) list.push({ text: '连续学习 7 天，还差 ' + (7 - trend.streakDays) + ' 天' })
  if (habits.completedChapters < 5) list.push({ text: '完成 5 个课时，还差 ' + (5 - habits.completedChapters) + ' 个' })
  else if (habits.completedChapters < 10) list.push({ text: '完成 10 个课时，还差 ' + (10 - habits.completedChapters) + ' 个' })
  return list.slice(0, 3)
})

// ═══ 风险提醒 ═══
function riskLevelClass(count: number): string { if (count >= 10) return 'risk-high'; if (count >= 3) return 'risk-mid'; return 'risk-low' }
function riskLevelLabel(count: number): string { if (count >= 10) return '高风险'; if (count >= 3) return '中风险'; return '低风险' }
function goToLesson(id: number) { router.push('/student/lesson/' + id) }

onMounted(async () => {
  try {
    const [reportRes, dashRes] = await Promise.allSettled([
      request.get('/student/report'), request.get('/student/dashboard'),
    ])
    if (reportRes.status === 'fulfilled') {
      const d = reportRes.value.data || reportRes.value
      Object.assign(profile, d.profile || {}); Object.assign(trend, d.trend || {})
      subjects.value = d.subjects || []; knowledge.value = d.knowledge || []
      Object.assign(habits, d.habits || {}); recommendation.value = d.recommendation || null
    }
    if (dashRes.status === 'fulfilled') {
      const dd = dashRes.value.data || dashRes.value; weakPoints.value = dd.weakPoints || []
    }
  } catch {}
})
</script>

<style scoped>
.report-page { max-width: 1120px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }

/* ═══ 核心驾驶舱 Cockpit ═══ */
.cockpit { background: linear-gradient(135deg, #FFFBF0, #FFF5E6); border-radius: 16px; padding: 24px 28px; display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
.cockpit-primary { display: flex; align-items: center; gap: 20px; }
.gauge-section { flex-shrink: 0; }
.gauge-svg { display: block; }
.gi-level { display: flex; flex-direction: column; gap: 4px; }
.level-badge { display: inline-block; padding: 3px 14px; border-radius: 10px; color: #fff; font-size: 15px; font-weight: 700; width: fit-content; }
.level-name { font-size: 14px; color: #606266; font-weight: 500; }
.level-gap { font-size: 12px; color: #909399; }

.cockpit-callout { flex: 1; min-width: 260px; background: rgba(255,255,255,0.9); border: 1px solid #FFE8C2; border-radius: 14px; padding: 16px 20px; box-shadow: 0 4px 12px rgba(255,184,77,0.12); }
.callout-header { font-size: 13px; font-weight: 700; color: #409EFF; margin-bottom: 6px; letter-spacing: 0.5px; }
.callout-text { font-size: 13px; color: #606266; line-height: 1.7; margin: 0; }
.callout-action { display: flex; align-items: center; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
.action-btn-primary { padding: 10px 24px; background: #FFB84D; color: #fff; border: none; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; white-space: nowrap; box-shadow: 0 4px 12px rgba(255,184,77,0.3); }
.action-btn-primary:hover { background: #E6A030; }
.action-hint { font-size: 11px; color: #909399; }

.diagnostic-bar { width: 100%; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.diag-card { background: rgba(255,255,255,0.85); border-radius: 10px; padding: 12px 14px; border: 1px solid #F0F0F0; }
.diag-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.diag-name { font-size: 11px; color: #909399; }
.diag-status { font-size: 13px; font-weight: 700; }
.diag-desc { display: block; font-size: 11px; color: #909399; line-height: 1.4; }
.diag-green { border-left: 3px solid #52B87A; } .diag-green .diag-status { color: #52B87A; }
.diag-orange { border-left: 3px solid #E6A23C; } .diag-orange .diag-status { color: #E6A23C; }
.diag-red { border-left: 3px solid #F56C6C; } .diag-red .diag-status { color: #F56C6C; }

/* ═══ 通用卡片 ═══ */
.card, .card-wide { background: #fff; border-radius: 14px; padding: 16px 18px; box-shadow: 0 2px 8px rgba(0,0,0,0.04); transition: box-shadow 0.2s; }
.card:hover, .card-wide:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.08); }
.card-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; flex-wrap: wrap; gap: 6px; }
.card-header h3 { font-size: 15px; font-weight: 700; color: #303133; margin: 0; }
.section-more { font-size: 12px; color: #909399; text-decoration: none; }
.section-more:hover { color: #409EFF; }
.split-row { display: grid; grid-template-columns: 1fr 1.2fr; gap: 14px; }
.empty-state-sm { text-align: center; padding: 24px 0; color: #C0C4CC; font-size: 13px; }

/* ═══ 趋势标签 ═══ */
.seg-tabs { display: flex; background: #F5F5F5; border-radius: 6px; padding: 2px; }
.seg-tabs span { padding: 3px 10px; border-radius: 5px; font-size: 11px; cursor: pointer; color: #909399; }
.seg-tabs span.active { background: #fff; color: #303133; font-weight: 500; box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
.trend-tabs { display: flex; background: #F0F9FF; border-radius: 6px; padding: 2px; }
.trend-tabs span { padding: 3px 10px; border-radius: 5px; font-size: 11px; cursor: pointer; color: #909399; }
.trend-tabs span.active { background: #409EFF; color: #fff; font-weight: 500; }
.trend-tab-disabled { padding: 3px 10px; border-radius: 5px; font-size: 11px; cursor: not-allowed; color: #C0C4CC; }

/* ═══ 雷达图 ═══ */
.radar-card { position: relative; }
.radar-body { display: flex; flex-direction: column; align-items: center; }
.radar-svg { display: block; }
.radar-tooltip { position: absolute; top: 40px; right: 12px; background: #fff; border: 1px solid #E4E7ED; border-radius: 8px; padding: 8px 12px; font-size: 11px; color: #606266; display: flex; flex-direction: column; gap: 2px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); z-index: 10; }
.radar-tooltip strong { font-size: 13px; color: #303133; }
.radar-status { font-weight: 500; margin-top: 2px; }
.radar-ai-summary { margin-top: 8px; padding: 8px 12px; background: #F9FAFB; border-radius: 8px; font-size: 12px; color: #606266; line-height: 1.6; border-left: 3px solid #FFB84D; }

/* ═══ 趋势 ═══ */
.trend-svg { width: 100%; }
.trend-insight { margin-top: 8px; background: #F9FAFB; border-radius: 8px; padding: 8px 12px; }
.ti-row { display: flex; gap: 12px; font-size: 12px; color: #606266; margin-bottom: 4px; flex-wrap: wrap; }
.ti-item strong { font-weight: 600; color: #303133; }
.ti-note { font-size: 12px; color: #909399; line-height: 1.5; padding-top: 4px; border-top: 1px solid #F0F0F0; }

/* ═══ AI 今日学习路径 ═══ */
.path-steps { display: flex; flex-direction: column; gap: 0; }
.path-step { display: flex; gap: 16px; align-items: stretch; }
.step-connector { display: flex; flex-direction: column; align-items: center; width: 28px; flex-shrink: 0; padding-top: 4px; }
.step-dot { width: 28px; height: 28px; border-radius: 50%; background: #FFB84D; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; z-index: 1; }
.step-line { width: 2px; flex: 1; background: #FFE8C2; margin: 2px auto; min-height: 20px; }
.step-card { flex: 1; background: #F9FAFB; border: 1px solid #F0F0F0; border-radius: 12px; padding: 14px 18px; margin-bottom: 12px; position: relative; }
.step-primary { border-color: #FFE8C2; background: #FFFBF5; }
.step-tag { position: absolute; top: -1px; right: 16px; background: #FFB84D; color: #fff; font-size: 10px; font-weight: 600; padding: 2px 10px; border-radius: 0 0 8px 8px; }
.step-section { margin-bottom: 6px; }
.step-section-title { display: block; font-size: 11px; font-weight: 600; color: #909399; margin-bottom: 2px; }
.step-reason { font-size: 13px; color: #606266; margin: 0; line-height: 1.5; }
.step-task-row { display: flex; gap: 8px; align-items: center; }
.step-subject { font-size: 13px; font-weight: 600; }
.step-task-name { font-size: 14px; font-weight: 600; color: #303133; }
.step-impact { font-size: 12px; color: #52B87A; }
.step-btn { padding: 7px 20px; background: #FFB84D; color: #fff; border: none; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; margin-top: 4px; }
.step-btn:hover { background: #E6A030; }

/* ═══ 知识成长地图 ═══ */
.knowledge-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.kp-card { border: 1px solid #F0F0F0; border-radius: 10px; padding: 12px 14px; transition: box-shadow 0.2s; min-height: 130px; display: flex; flex-direction: column; }
.kp-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
.kp-card-header { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.kp-name { font-size: 13px; font-weight: 600; color: #303133; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kp-mastery { font-size: 11px; font-weight: 500; padding: 1px 8px; border-radius: 8px; white-space: nowrap; flex-shrink: 0; }
.m-level-4 { background: #F0FAF4; color: #52B87A; }
.m-level-3 { background: #F0F9FF; color: #409EFF; }
.m-level-2 { background: #FFF5E6; color: #E6A23C; }
.m-level-1 { background: #FEF0F0; color: #F56C6C; }
.kp-stats-row { display: flex; gap: 10px; font-size: 11px; color: #909399; margin-bottom: 4px; }
.kp-bar-wrap { height: 4px; background: #F0F0F0; border-radius: 2px; overflow: hidden; margin-bottom: 4px; }
.kp-bar { height: 100%; border-radius: 2px; transition: width 0.4s; }
.kp-weak-row { font-size: 11px; color: #F56C6C; margin-bottom: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kp-actions { display: flex; gap: 6px; margin-top: auto; padding-top: 6px; }
.kp-btn { padding: 4px 10px; border-radius: 6px; font-size: 11px; cursor: pointer; border: 1px solid #E4E7ED; background: transparent; color: #606266; transition: all 0.15s; text-decoration: none; }
.kp-btn-primary { background: #FFB84D; color: #fff; border-color: #FFB84D; }
.kp-btn-primary:hover { background: #E6A030; }
.kp-btn-ai { background: #F0F9FF; color: #409EFF; border-color: #B3D9F2; }
.kp-btn-ai:hover { background: #E0F0FF; }

/* ═══ 里程碑 ═══ */
.ms-top-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.ms-growth-label { font-size: 12px; color: #909399; white-space: nowrap; }
.ms-growth-bar-wrap { flex: 1; height: 8px; background: #F0F0F0; border-radius: 4px; overflow: hidden; max-width: 200px; }
.ms-growth-bar { height: 100%; background: linear-gradient(90deg, #FFB84D, #FF9A3C); border-radius: 4px; transition: width 0.6s; }
.ms-growth-num { font-size: 18px; font-weight: 700; color: #FFB84D; }
.ms-growth-next { font-size: 11px; color: #909399; }
.ms-level-road { display: flex; gap: 6px; margin-bottom: 12px; align-items: center; }
.ms-level-dot { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; background: #F0F0F0; color: #C0C4CC; position: relative; }
.ms-level-dot + .ms-level-dot::before { content: ''; position: absolute; left: -8px; top: 50%; width: 14px; height: 2px; background: #F0F0F0; }
.ms-level-dot.active { background: #FFB84D; color: #fff; box-shadow: 0 2px 6px rgba(255,184,77,0.4); }
.ms-level-dot.passed { background: #52B87A; color: #fff; }
.ms-section { margin-bottom: 8px; }
.ms-section:last-child { margin-bottom: 0; }
.ms-section-label { display: block; font-size: 12px; color: #909399; margin-bottom: 6px; }
.ms-grid { display: flex; flex-wrap: wrap; gap: 8px; }
.ms-badge { display: flex; padding: 6px 14px; border-radius: 20px; font-size: 13px; }
.ms-done { background: #F0FAF4; color: #52B87A; border: 1px solid #C8E6D0; }
.ms-pending { background: #F5F5F5; color: #909399; border: 1px solid #E0E0E0; }
.ms-text { font-weight: 500; }

/* ═══ 风险提醒 ═══ */
.risk-grid { display: flex; flex-direction: column; gap: 6px; }
.risk-card { display: flex; align-items: center; gap: 10px; background: #FFFBF0; border: 1px solid #FFE8C2; border-radius: 8px; padding: 8px 14px; flex-wrap: wrap; }
.risk-subject { font-size: 13px; font-weight: 600; color: #E6A23C; min-width: 36px; }
.risk-tag { font-size: 11px; padding: 1px 8px; border-radius: 8px; font-weight: 500; }
.risk-high { background: #FEF0F0; color: #F56C6C; }
.risk-mid { background: #FFF5E6; color: #E6A23C; }
.risk-low { background: #F0F4FF; color: #409EFF; }
.risk-count { font-size: 12px; color: #606266; }
.risk-link { font-size: 12px; color: #409EFF; text-decoration: none; white-space: nowrap; }

.footer-note { text-align: center; padding: 12px 0 4px; }
.footer-note p { font-size: 12px; color: #C0C4CC; margin: 0; line-height: 1.6; }

@media (max-width: 768px) {
  .split-row { grid-template-columns: 1fr; }
  .knowledge-grid { grid-template-columns: 1fr; }
  .cockpit { flex-direction: column; }
  .cockpit-primary { flex-direction: column; align-items: flex-start; }
  .diagnostic-bar { grid-template-columns: repeat(2, 1fr); }
}
</style>
