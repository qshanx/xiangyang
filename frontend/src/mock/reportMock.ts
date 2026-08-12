// ═════════════════════════════════════════════════════════
// 成长档案 Mock 数据
// 仅服务于 5 个模块，不引入旧版字段结构
// ═════════════════════════════════════════════════════════

/** 相比上周变化项 */
export interface ChangeItem {
  label: string
  value: string
  direction: 'up' | 'down' | 'flat'
}

/** 学科变化排行项 */
export interface SubjectChange {
  subject: string
  accuracy: number
  currentScore?: number
  historyScore?: number | null
  metricLabel?: string
  change: number | null
  status?: string
  practiceCount?: number
  lastStudyDate?: string
  levelLabel?: string
  suggestion?: string
}

/** 雷达对比数据 */
export interface RadarData {
  labels: string[]
  early: number[]
  recent: number[]
}

/** 徽章项 */
export interface BadgeItem {
  icon: string
  text: string
  achievedAt?: string | null
}

/** 薄弱知识点 */
export interface WeakPointItem {
  subject: string
  knowledgePoint: string
  diagnosisLevel?: string
  errorCount: number
  errorRate: number | null
  analysis: string
  suggestionPath: string
  lessonId: number | null
}

/** 成长建议 */
export interface SuggestionItem {
  type: 'positive' | 'reminder' | 'info'
  title: string
  reason: string
  plan: string[]
  expectedResult: string
  path?: string
  lessonId?: number
  content?: string // 旧字段保留兼容
}

/** 完整 Mock 数据结构 */
export interface ReportMockData {
  growthOverview?: any
  dailyTasks?: any
  growthPrediction?: any
  timeline?: any
  overview: {
    level: string
    levelText?: string
    levelReason?: string
    nextLevel?: string | null
    nextLevelTargets?: { label: string; value: string }[]
    changes: ChangeItem[]
    weeklyStory: string
    summary: string
  }
  abilityChanges: {
    title?: string
    subtitle?: string
    hasEnoughData?: boolean
    hasHistory?: boolean
    summary?: {
      text: string
      overallChange: number
      bestSubject: string | null
      weakestSubject: string | null
      improvedMost?: string | null
      declineMost?: string | null
    }
    subjects: SubjectChange[]
    radarData: RadarData | null
    radarCurrent?: { subject: string; score: number }[]
    radarHistory?: { subject: string; score: number }[]
    highlights?: {
      bestSubject: string | null
      weakestSubject: string | null
      improvedMost?: string | null
      declineMost?: string | null
    }
  }
  archive: {
    firstStudyDate: string
    totalDays: number
    totalQuestions: number
    completedLessons: number
    consecutiveDays: number
    badges: BadgeItem[]
  }
  diagnosis: {
    weakPoints: WeakPointItem[]
  }
  suggestions: SuggestionItem[]
}

/** 等级映射 */
export const LEVEL_CONFIG: Record<string, { color: string; bg: string; label: string }> = {
  D: { color: '#F56C6C', bg: '#FEF0F0', label: '起步' },
  C: { color: '#E6A23C', bg: '#FFF5E6', label: '稳步前进' },
  B: { color: '#409EFF', bg: '#F0F9FF', label: '良好' },
  A: { color: '#52B87A', bg: '#F0FAF4', label: '优秀' },
  S: { color: '#FFB84D', bg: '#FFFBF0', label: '卓越' },
}

export const LEVEL_ORDER = ['D', 'C', 'B', 'A', 'S']

/**
 * 生成完整 Mock 数据
 * 调用时可模拟延迟
 */
export function getReportMockData(): ReportMockData {
  return {
    // ═══ 模块 1：成长概览 ═══
    overview: {
      level: 'C',
      changes: [
        { label: '学习天数', value: '+3 天', direction: 'up' },
        { label: '平均正确率', value: '+5%', direction: 'up' },
        { label: '薄弱学科数', value: '-1 科', direction: 'up' },
      ],
      weeklyStory: '本周你在数学科目上完成了 3 次学习，正确率从 65% 提升到了 78%。英语和语文也保持了稳定的学习节奏，整体表现稳步向好。',
      summary: '通过本周学习，整体数据有所提升，保持当前节奏有助于持续成长。',
    },

    // ═══ 模块 2：能力变化 ═══
    abilityChanges: {
      subjects: [
        { subject: '数学', accuracy: 78, change: +8 },
        { subject: '语文', accuracy: 85, change: +3 },
        { subject: '英语', accuracy: 60, change: -5 },
      ],
      radarData: {
        labels: ['数学', '语文', '英语', '物理', '化学'],
        early: [55, 70, 65, 45, 30],
        recent: [78, 85, 60, 52, 35],
      },
    },

    // ═══ 模块 3：成长档案 ═══
    archive: {
      firstStudyDate: '2026年06月10日',
      totalDays: 22,
      totalQuestions: 168,
      completedLessons: 14,
      consecutiveDays: 5,
      badges: [
        { icon: '🏅', text: '首次学习' },
        { icon: '📝', text: '完成 50 题' },
        { icon: '📝', text: '完成 100 题' },
        { icon: '🔥', text: '连续 3 天' },
        { icon: '🔥', text: '连续 7 天' },
        { icon: '📚', text: '完成 5 课时' },
      ],
    },

    // ═══ 模块 4：知识诊断 ═══
    diagnosis: {
      weakPoints: [
        {
          subject: '数学',
          knowledgePoint: '分数除法 — 分数除以分数',
          errorCount: 8,
          errorRate: 72,
          analysis: '该知识点错误率较高，主要集中在计算过程中倒数变换环节出错，建议回顾分数除法的基本法则。',
          suggestionPath: '教材第三章第二节：分数除法',
          lessonId: 1022,
        },
        {
          subject: '英语',
          knowledgePoint: '一般过去时 — 不规则动词变化',
          errorCount: 5,
          errorRate: 50,
          analysis: '不规则动词的过去式变化记忆不够牢固，常见错误集中在 go→went、eat→ate 等高频词上。',
          suggestionPath: '教材 Unit 3：一般过去时',
          lessonId: 2032,
        },
        {
          subject: '数学',
          knowledgePoint: '混合运算 — 分数四则混合运算',
          errorCount: 3,
          errorRate: 42,
          analysis: '运算顺序偶有混淆，在涉及括号的题目中容易先算加减后算乘除，建议强化运算顺序记忆。',
          suggestionPath: '教材第三章第四节：分数混合运算',
          lessonId: 1013,
        },
      ],
    },

    // ═══ 模块 5：成长建议 ═══
    suggestions: [
      {
        type: 'reminder',
        title: '数学分数除法需要巩固',
        reason: '最近练习错误率较高',
        plan: ['回顾对应课时', '到错题本复习'],
        expectedResult: '有助于降低错误率',
        path: '教材第三章第二节：分数除法',
        lessonId: 1022,
      },
      {
        type: 'positive',
        title: '语文阅读理解掌握较好',
        reason: '语文学科整体正确率较高',
        plan: ['保持当前学习节奏', '适当关注其他学科'],
        expectedResult: '继续保持均衡发展',
      },
      {
        type: 'reminder',
        title: '英语不规则动词需要记忆',
        reason: '不规则动词过去式是常见难点',
        plan: ['系统梳理变化规律', '完成专项练习'],
        expectedResult: '有助于提升语法正确率',
        path: '教材 Unit 3：一般过去时',
        lessonId: 2032,
      },
    ],
  }
}

/**
 * 生成 Empty 状态 Mock 数据（无任何学习记录）
 */
export function getEmptyReportMockData(): ReportMockData {
  return {
    overview: {
      level: '',
      changes: [],
      weeklyStory: '',
      summary: '',
    },
    abilityChanges: {
      subjects: [],
      radarData: null,
    },
    archive: {
      firstStudyDate: '',
      totalDays: 0,
      totalQuestions: 0,
      completedLessons: 0,
      consecutiveDays: 0,
      badges: [],
    },
    diagnosis: {
      weakPoints: [],
    },
    suggestions: [],
  }
}
