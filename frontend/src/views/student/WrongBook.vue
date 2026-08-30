<template>
<div class="wrongbook-page">
    

    <!-- Subject filter -->
<StudentPageHeader title="错题本" description="重新作答并完成订正，掌握阶段由学习画像统一判断" />

    <div class="filter-bar">
      <button type="button" class="filter-tag" :class="{ active: filterSubject === '' }" :aria-pressed="filterSubject === ''" @click="filterSubject = ''">全部 {{ wrongList.length }}</button>
      <button type="button" class="filter-tag" v-for="s in subjectList" :key="s" :class="{ active: filterSubject === s }" :aria-pressed="filterSubject === s" @click="filterSubject = s">{{ s }} {{ subjectCount(s) }}</button>
    </div>

    <!-- Status filter -->
    <div class="status-bar">
      <button type="button" class="status-tag" :class="{ active: filterStatus === 'pending' }" :aria-pressed="filterStatus === 'pending'" @click="filterStatus = 'pending'">待订正 <span class="status-badge">{{ pendingCount }}</span></button>
      <button type="button" class="status-tag" :class="{ active: filterStatus === 'resolved' }" :aria-pressed="filterStatus === 'resolved'" @click="filterStatus = 'resolved'">已订正 <span class="status-badge">{{ resolvedCount }}</span></button>
      <button type="button" class="status-tag" :class="{ active: filterStatus === 'all' }" :aria-pressed="filterStatus === 'all'" @click="filterStatus = 'all'">全部错题 <span class="status-badge">{{ filteredBySubject.length }}</span></button>
    </div>

    <div v-if="loading" class="loading">加载中...</div>

    <template v-else>
      <div v-if="Object.keys(groupedList).length === 0" class="empty">
        <p>{{ emptyText }}</p>
      </div>

      <div class="subject-group" v-for="(group, subj) in groupedList" :key="subj">
        <div class="group-header">
          <span class="group-subject" :style="{ background: subjectColor(subj) }">{{ subj }}</span>
          <span class="group-count">{{ group.length }}道</span>
        </div>

        <template v-for="w in group" :key="w.id">
          <div class="wrong-card" :class="{ 'card-resolved': w.isResolved }">
            <div class="wc-top">
              <span class="wc-subject" :style="{ background: subjectColor(w.subject) }">{{ w.subject || '其他' }}</span>
              <span class="wc-type">{{ w.questionType || '' }}</span>
              <span class="wc-count">{{ w.wrongCount > 1 ? w.wrongCount + '次错误' : '首次错误' }}</span>
            </div>
            <div class="wc-header">
              <span class="wc-status" v-if="w.isResolved">✅ 已订正</span>
              <span class="wc-status pending" v-else>⏳ 待订正</span>
              <span class="wc-date" v-if="w.createdAt">🕐 {{ formatTime(w.createdAt) }}</span>
            </div>
            <p class="wc-title">{{ w.title || ('题目 ID: ' + w.questionId) }}</p>
            <div class="wc-meta-info">
              <div class="wc-meta-row" v-if="w.sourceCourseName"><span class="wm-l">来源课程</span><span class="wm-v">{{ w.sourceCourseName }}</span></div>
              <div class="wc-meta-row" v-if="w.sourceLessonTitle"><span class="wm-l">来源课时</span><span class="wm-v">{{ w.sourceLessonTitle }}</span></div>
              <div class="wc-meta-row" v-if="w.knowledgePoints?.length"><span class="wm-l">知识点</span><span class="wm-v">{{ w.knowledgePoints.join('、') }}</span></div>
            </div>
            <div class="wc-answers">
              <div class="wc-answer-row"><span class="wc-alabel">我的答案</span><span class="wc-avalue wrong">{{ w.userAnswer || '未作答' }}</span></div>
            </div>
            <div class="wc-actions">
              <button type="button" class="wc-btn primary" :aria-label="`开始错题订正：${w.title || w.questionId}`" @click="startReview(w)">🔄 重新练习</button>
              <button type="button" class="wc-btn" :aria-expanded="expandedAnswer === w.id" @click="toggleAnswer(w.id)">👁️ 查看解析</button>
            </div>
                        <!-- 展示正确解析 -->
            <div v-if="expandedAnswer === w.id" class="wc-answer-reveal">
              <div class="wc-answer-section"><strong>正确答案</strong><p>{{ renderAnswer(w.correctAnswer, w.options) || '暂无' }}</p></div>
              <div class="wc-answer-section" v-if="w.userAnswer"><strong>你的答案</strong><p style="color:#f56c6c">{{ renderAnswer(w.userAnswer, w.options) }}</p></div>
              <div class="wc-analysis-section" v-if="w.analysis"><strong>题目解析</strong><p>{{ w.analysis }}</p></div>
              <div class="wc-hint-section" v-if="w.knowledgePoints && w.knowledgePoints.length"><strong>知识点</strong><p>{{ w.knowledgePoints.join('、') }}</p></div>
              <div class="wc-hint-section"><strong>解题思路</strong><p>{{ buildSafeReviewHint(w).approachHint }}</p></div>
              <div class="wc-hint-section"><strong>易错提醒</strong><p>{{ buildSafeReviewHint(w).trapHint }}</p></div>
              <div class="wc-hint-source" v-if="w.sourceCourseName">来源：{{ w.sourceCourseName }}</div>
              <button class="wc-btn" style="margin-top:6px;background:#8b5cf6;color:#fff;border:none;padding:3px 10px;border-radius:4px;font-size:12px;cursor:pointer" @click="askAiAnalysis(w)">AI 深度分析</button>
              <div v-if="w._aiResult" style="margin-top:6px;padding:6px;background:#f5f3ff;border-radius:4px;font-size:13px;white-space:pre-wrap">{{ w._aiResult }}</div>
            </div>
          </div>
        </template>
      </div>
    </template>
    <!-- Review dialog -->
    <div v-if="reviewVisible" class="review-overlay" @click.self="closeReview">
      <div class="review-dialog">
        <div class="review-header">
          <span class="review-title">📝 重新练习</span>
          <button class="review-close" @click="closeReview">✕</button>
        </div>
        <div v-if="!reviewSubmitted" class="review-body">
          <p class="review-q-title">{{ reviewQuestion?.title }}</p>

          <!-- 单选题/有选项的题目 -->
          <div v-if="reviewQuestion?.options?.length" class="review-options">
            <label class="review-option" v-for="opt in reviewQuestion.options" :key="opt.label"
              :class="{ selected: reviewAnswer === opt.label }"
              @click="selectReviewAnswer(opt.label)">
              <span class="opt-radio">{{ opt.label }}</span>
              <span>{{ opt.content }}</span>
            </label>
          </div>

          <!-- 简答题/问答题：多行输入框 -->
          <div v-else class="review-input-area">
            <el-input v-model="reviewAnswer" type="textarea" :rows="5" placeholder="请输入你的回答" />
          </div>

          <div class="review-actions">
            <button class="btn-primary" @click="submitReview" :disabled="!reviewAnswer">提交答案</button>
            <button class="btn-outline" @click="closeReview">取消</button>
          </div>
        </div>
        <div v-else class="review-body result-body">
          <div class="result-badge" :class="reviewResult?.isCorrect ? 'correct' : 'wrong'">
            {{ reviewResult?.isCorrect ? '✅ 回答正确！' : '❌ 回答错误' }}
          </div>
          <div class="result-detail">
            <p><strong>正确答案：</strong>{{ reviewResult?.correctAnswer }}</p>
            <p v-if="!reviewResult?.isCorrect"><strong>你的答案：</strong>{{ reviewAnswer }}</p>
            <p><strong>错误次数变化：</strong>{{ reviewWasCount }} → {{ reviewResult?.wrongCount }}</p>
            <p v-if="reviewResult?.resolved" class="resolved-note">✅ 本题已完成订正，接下来通过变式练习与复测继续验证。</p>
            <div class="result-analysis">
              <p><strong>解析：</strong>{{ reviewResult?.analysis }}</p>
            </div>
          </div>
          <div class="review-actions">
            <button class="btn-primary" @click="closeReview">关闭</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { ElMessage } from 'element-plus'
import {
  toCorrectionResult,
  toWrongQuestionView,
} from '@/modules/wrong-question-correction'
import { isLearningRoundReleased } from '@/config/learning-round-release'

const route = useRoute()
const router = useRouter()
const wrongList = ref<any[]>([])
const loading = ref(true)
const filterSubject = ref('')
const filterStatus = ref('pending')

const subjectList = computed(() => {
  const set = new Set(wrongList.value.map((w: any) => w.subject).filter(Boolean))
  const list = [...set] as string[]
  list.sort()
  return list
})

const filteredBySubject = computed(() => {
  if (!filterSubject.value) return wrongList.value
  return wrongList.value.filter((w: any) => w.subject === filterSubject.value)
})
const resolvedCount = computed(() => filteredBySubject.value.filter((w: any) => w.isResolved).length)
const pendingCount = computed(() => filteredBySubject.value.filter((w: any) => !w.isResolved).length)

const filteredList = computed(() => {
  let list = wrongList.value
  if (filterSubject.value) list = list.filter((w: any) => w.subject === filterSubject.value)
  if (filterStatus.value === 'pending') list = list.filter((w: any) => !w.isResolved)
  else if (filterStatus.value === 'resolved') list = list.filter((w: any) => w.isResolved)
  // 'all': show all, no filter
  return list
})

const groupedList = computed(() => {
  const groups: Record<string, any[]> = {}
  for (const w of filteredList.value) {
    const key = w.subject || '其他'
    if (!groups[key]) groups[key] = []
    groups[key].push(w)
  }
  return groups
})

const emptyText = computed(() => {
  if (filterStatus.value === 'resolved') return '还没有已订正的错题，完成一次重新作答后会显示在这里。'
  if (filterStatus.value === 'pending') return '🎉 暂无待订正错题！'
  if (filterSubject.value) return '当前学科下暂无错题'
  return '🎉 暂无错题，继续保持！'
})

function subjectCount(subject: string) {
  return wrongList.value.filter((w: any) => w.subject === subject).length
}

// Review state
const reviewVisible = ref(false)
const reviewQuestion = ref<any>(null)
const reviewAnswer = ref('')
const reviewSubmitted = ref(false)
const reviewResult = ref<any>(null)
const reviewWasCount = ref(0)
const expandedAnswer = ref<number | null>(null)
let currentReviewWq: any = null

function toggleAnswer(id: number) {
  expandedAnswer.value = expandedAnswer.value === id ? null : id
}

// 过滤解析文本中的答案提示，只保留思路讲解
function renderAnswer(answer: any, options: any[]): string {
  if (!answer) return '';
  if (!options || !options.length) return String(answer);
  var opt = null;
  for (var i = 0; i < options.length; i++) {
    if (options[i].label === answer) { opt = options[i]; break; }
  }
  if (opt) return opt.label + '. ' + opt.content;
  return String(answer);
}

function buildSafeReviewHint(w: any): { knowledgeHint: string; approachHint: string; trapHint: string } {
  const title = w.title || ''
  const subject = w.subject || ''
  const type = w.questionType || ''
  const kps = w.knowledgePoints || []
  const isChoice = type === 'choice' || type === 'single_choice' || !type
  const isMulti = type === 'multiple_choice'
  const isTF = type === 'true_false' || type === 'judgment'
  const isFill = type === 'blank' || type === 'fill_blank'
  const isEssay = type === 'short_answer' || type === 'essay'
  let knowledgeHint = '', approachHint = '', trapHint = ''
  if (kps.length > 0) knowledgeHint = '本题考查' + kps.join('、') + '相关知识点。'
  else if (title) {
    const normalizedTitle = title.replace(/[（(][^）)]*[）)]/g, '').trim()
    const keywords = normalizedTitle
      .split(/[,，、]|关于|对于|下列|以下|错误|理解|叙述|说法|描述/g)
      .filter((keyword: string) => keyword.length > 2)
      .slice(0, 2)
    knowledgeHint = keywords.length > 0
      ? '本题考查' + keywords.join('和') + '相关内容。'
      : '回顾题目涉及的核心概念与定义。'
  }
  else knowledgeHint = '回顾该知识点的基础概念与原理。'
  if (isChoice || isMulti) approachHint = '逐一分析每个选项是否符合题意。' + (isMulti ? '注意多选题需全部选对才得分。' : '排除明显错误的选项后缩小范围。')
  else if (isTF) approachHint = '判断题干表述是否与教材讲解一致，注意绝对化表述(都、一定)往往不正确。'
  else if (isFill) approachHint = '回忆相关概念的定义和关键术语，注意书写准确。'
  else if (isEssay) approachHint = '先梳理答题框架，分点作答。注意结合题干中的关键词展开论述。'
  else approachHint = '仔细审题，明确题目要求后作答。'
  if (isChoice || isMulti) trapHint = '注意选项中的绝对化表述(一定、都、全部)和概念偷换。审题时注意正确和错误的区分。'
  else if (isTF) trapHint = '判断题往往存在细微的概念差异，注意限定词和修饰语。'
  else if (isFill) trapHint = '注意专业术语的准确拼写，避免同音字混淆。'
  else if (isEssay) trapHint = '避免偏离主题，每个论点都要紧扣题目要求。注意分点作答，逻辑清晰。'
  else trapHint = '仔细阅读题目要求，避免因粗心导致失分。'
  if (subject === '数学') trapHint += ' 计算过程中注意单位和公式的准确使用。'
  else if (subject === '化学') trapHint += ' 注意化学方程式的配平和反应条件。'
  else if (subject === '物理') trapHint += ' 注意单位的换算和公式的适用条件。'
  return { knowledgeHint, approachHint, trapHint }
}

function formatTime(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return m + '-' + day
}

function subjectColor(s: string) {
  const map: Record<string, string> = { '数学': '#FF9500', '英语': '#7CB518', '语文': '#1E9BE0', '物理': '#FFB400', '化学': '#F56C6C', '生物': '#7CB518', '地理': 'var(--color-text-secondary)' }
  return map[s] || 'var(--color-text-secondary)'
}

async function startReview(w: any) {
  const wrongQuestionRef = `wrong-question:${w.id}`
  if (isLearningRoundReleased && /^wrong-question:[1-9]\d*$/.test(wrongQuestionRef)) {
    await router.push({ name: 'StudentAiTeacher', query: { wrongQuestionRef } })
    return
  }
  currentReviewWq = w
  reviewAnswer.value = ''
  reviewSubmitted.value = false
  reviewResult.value = null
  reviewVisible.value = true
  try {
    const res = await request.get('/student/questions/' + w.questionId)
    reviewQuestion.value = res?.data || res
  } catch {
    ElMessage.error('加载题目失败')
    reviewVisible.value = false
  }
}

function selectReviewAnswer(label: string) {
  reviewAnswer.value = label
}

function closeReview() {
  reviewVisible.value = false
  reviewQuestion.value = null
  reviewAnswer.value = ''
  reviewSubmitted.value = false
  reviewResult.value = null
}

async function submitReview() {
  if (!reviewAnswer.value || !currentReviewWq) return
  try {
    reviewWasCount.value = currentReviewWq.wrongCount
    const res = await request.post('/student/wrong-questions/' + currentReviewWq.id + '/review', { answer: reviewAnswer.value })
    const data = res?.data || res
    reviewResult.value = toCorrectionResult(data)
    reviewSubmitted.value = true
    currentReviewWq.wrongCount = data.wrongCount
    currentReviewWq.isResolved = reviewResult.value.resolved
  } catch {
    ElMessage.error('提交失败')
  }
}

async function loadWrongQuestions() {
  loading.value = true
  try {
    const res = await request.get('/student/wrong-questions')
    const items = res?.data || res || []
    wrongList.value = Array.isArray(items) ? items.map(toWrongQuestionView) : []
    // 如果 URL 中有 ?subject= 参数，自动设置筛选
    const subjectParam = route.query.subject as string
    if (subjectParam && subjectList.value.includes(subjectParam)) {
      filterSubject.value = subjectParam
    }
  } catch {
    wrongList.value = []
  }
  loading.value = false
}

onMounted(() => { loadWrongQuestions() })
async function askAiAnalysis(w: any) {
  if (w._aiLoading) return;
  w._aiLoading = true;
  w._aiResult = '';
  try {
    var res = await request.post('/student/wrong-questions/' + w.id + '/ai-analysis', {
      questionTitle: w.title,
      questionType: w.questionType,
      userAnswer: w.userAnswer,
      correctAnswer: w.correctAnswer,
      options: w.options,
      analysis: w.analysis
    });
    var data = res && res.data || res;
    w._aiResult = data && data.analysis || 'AI 分析失败';
  } catch (e) {
    w._aiResult = 'AI 分析暂时不可用';
  }
  w._aiLoading = false;
}
</script>

<!-- style section unchanged -->
<style scoped>
.wrongbook-page { max-width: 900px; }
.page-title { font-size: var(--font-size-xl); margin: 0 0 var(--space-md); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }

/* Filters */
.filter-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.filter-tag { padding: 6px 16px; border: 1px solid var(--color-border); border-radius: 20px; font-size: 13px; cursor: pointer; color: var(--color-text-regular); transition: all 0.2s; background: #fff; }
.filter-tag:hover { border-color: var(--color-primary); color: var(--color-primary); }
.filter-tag.active { background: var(--color-primary); border-color: var(--color-primary); color: #fff; }

.status-bar { display: flex; gap: 0; margin-bottom: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-md); padding: 3px; }
.status-tag { flex: 1; text-align: center; padding: 8px 16px; border: 0; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 6px; background: transparent; }
.status-tag.active { background: var(--color-primary); color: #fff; font-weight: 500; }
.status-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; border-radius: 9px; padding: 0 5px; font-size: 11px; background: #EAF4DA; color: var(--color-text-secondary); }
.status-tag.active .status-badge { background: rgba(255,255,255,0.25); color: #fff; }

/* Subject group */
.subject-group { margin-bottom: var(--space-lg); }
.group-header { display: flex; align-items: center; gap: 8px; margin-bottom: var(--space-sm); padding-bottom: 8px; border-bottom: 1px solid var(--color-border-light); }
.group-subject { padding: 3px 12px; border-radius: 10px; color: #fff; font-size: 13px; font-weight: 500; }
.group-count { font-size: 13px; color: var(--color-text-secondary); }

.wrong-card { background: #fff; border-radius: 10px; padding: 16px; margin-bottom: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); cursor: pointer; transition: all 0.15s; border: 1px solid transparent; }
.wrong-card:hover { border-color: #FF9500; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
.card-resolved { border-color: #F0F7E4; background: #F3FAE9; }
.card-resolved .wc-answer-row .wc-avalue.wrong { opacity: 0.6; }
.card-resolved:hover { border-color: #C6E39A; }
.wc-top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.wc-subject { font-size: 11px; padding: 1px 10px; border-radius: 8px; color: #fff; }
.wc-type { font-size: 11px; color: var(--color-text-secondary); }
.wc-header { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.wc-status { font-size: 11px; color: #5E9A0E; }
.wc-status.pending { color: #FFB400; }
.wc-date { font-size: 11px; color: var(--color-text-secondary); margin-left: auto; }
.wc-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); margin-bottom: 10px; line-height: 1.5; }
.wc-meta { display: flex; gap: 12px; margin-bottom: 8px; font-size: 11px; color: var(--color-text-secondary); }
.wc-meta-info { background: #F3FAE9; border-radius: 8px; padding: 6px 12px; margin-bottom: 8px; }
.wc-meta-row { display: flex; gap: 8px; padding: 2px 0; font-size: 12px; }
.wm-l { color: var(--color-text-secondary); width: 52px; flex-shrink: 0; }
.wm-v { color: var(--color-text-regular); flex: 1; }
.wc-count { font-size: 11px; color: #F56C6C; margin-left: auto; }
.wc-answers { background: #F3FAE9; border-radius: 8px; padding: 8px 12px; margin-bottom: 10px; }
.wc-answer-row { display: flex; gap: 8px; padding: 3px 0; font-size: 13px; }
.wc-answer-reveal { background: #FFF6E0; border: 1px solid #FFE1A8; border-radius: 8px; padding: 8px 12px; margin: 0 0 8px; }
.wc-analysis-text { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; line-height: 1.6; }
.wc-hint-section { margin-bottom: 8px; }
.wc-hint-section strong { font-size: 12px; color: var(--color-text-primary); display: block; margin-bottom: 2px; }
.wc-hint-section p { font-size: 12px; color: var(--color-text-regular); line-height: 1.6; margin: 0; }
.wc-hint-source { margin-top: 8px; padding-top: 8px; border-top: 1px solid #EAF4DA; font-size: 11px; color: var(--color-text-secondary); }
.wc-hint-empty { font-size: 12px; color: var(--color-text-secondary); }
.review-input-area { margin: 16px 0; }
.wc-alabel { color: var(--color-text-secondary); width: 52px; flex-shrink: 0; }
.wc-avalue.wrong { color: #F56C6C; }
.wc-avalue.correct { color: #5E9A0E; }
.wc-actions { display: flex; gap: 8px; }
.wc-btn { padding: 6px 16px; border: 1px solid #DFEECB; border-radius: 8px; font-size: 12px; cursor: pointer; background: #fff; color: var(--color-text-regular); transition: all 0.15s; }
.wc-btn:hover { border-color: #FF9500; color: #FF9500; }
.wc-btn.primary { background: #FF9500; color: #fff; border-color: #FF9500; }
.wc-btn.primary:hover { background: #FF7A00; }
.empty { text-align: center; padding: var(--space-3xl); color: var(--color-text-secondary); }

/* Review dialog */
.review-overlay { position: fixed; inset: 0; z-index: 100; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; }
.review-dialog { background: #fff; border-radius: var(--radius-xl); width: 90%; max-width: 520px; max-height: 80vh; display: flex; flex-direction: column; box-shadow: 0 8px 40px rgba(0,0,0,0.15); }
.review-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid #eee; }
.review-title { font-size: 16px; font-weight: 600; }
.review-close { background: none; border: none; font-size: 18px; cursor: pointer; color: var(--color-text-secondary); padding: 4px 8px; }
.review-body { padding: 20px; overflow-y: auto; }
.review-q-title { font-size: 15px; font-weight: 500; margin-bottom: 16px; color: var(--color-text-primary); }
.review-options { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
.review-option { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border: 1px solid #DFEECB; border-radius: 8px; cursor: pointer; transition: all 0.2s; font-size: 14px; }
.review-option:hover { border-color: var(--color-primary); }
.review-option.selected { border-color: var(--color-primary); background: var(--color-primary-bg); }
.opt-radio { width: 24px; height: 24px; border-radius: 50%; border: 1px solid #ccc; display: flex; align-items: center; justify-content: center; font-size: 12px; flex-shrink: 0; }
.review-option.selected .opt-radio { background: var(--color-primary); color: #fff; border-color: var(--color-primary); }
.review-actions { display: flex; gap: 8px; justify-content: flex-end; }
.btn-primary { padding: 8px 24px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-button); cursor: pointer; font-size: 14px; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-outline { padding: 8px 24px; border: 1px solid #DFEECB; border-radius: var(--radius-button); background: transparent; cursor: pointer; font-size: 14px; }
.result-body { text-align: center; }
.result-badge { font-size: 18px; font-weight: 600; padding: 16px; border-radius: 12px; margin-bottom: 16px; }
.result-badge.correct { background: #F0F7E4; color: #5E9A0E; }
.result-badge.wrong { background: #FEF0F0; color: #F56C6C; }
.result-detail { text-align: left; font-size: 14px; color: var(--color-text-regular); line-height: 1.8; margin-bottom: 16px; }
.resolved-note { color: #5E9A0E; font-weight: 600; }
.result-analysis { background: #F3FAE9; border-radius: 8px; padding: 12px 16px; margin-top: 8px; }
@media (max-width: 600px) { .wrongbook-page { max-width: 100%; } .filter-tag { padding: 6px 10px; } .status-tag { padding: 8px 6px; } .wrong-card { padding: 12px; } .wc-actions { flex-wrap: wrap; } .review-dialog { width: calc(100% - 24px); max-height: 88vh; } }
</style>
