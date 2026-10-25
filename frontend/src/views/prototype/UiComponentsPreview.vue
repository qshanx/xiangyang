<template>
  <main class="ui-components-preview app-main-layout" data-student-meadow data-student-garden :data-student-style="studentStyleTheme">
    <div class="preview-content">
      <PageHeader title="正式组件使用示例" description="开发预览 · 示例数据。这里验证组件合同，不提交学习记录，也不代表业务页面已接入。" />
      <div class="preview-themes" role="group" aria-label="预览学生主题">
        <el-button v-for="theme in studentStyleThemes" :key="theme.id" :data-preview-theme="theme.id" :aria-pressed="studentStyleTheme === theme.id" @click="setStudentStyleTheme(theme.id)">
          {{ theme.name }}
        </el-button>
      </div>

      <section class="preview-section" data-example="headers" aria-labelledby="headers-title">
        <h2 id="headers-title">页头与基础控件</h2>
        <StudentPageHeader title="学生页面标题" description="StudentPageHeader 保留学生页面内容宽度，内部复用 PageHeader。">
          <div class="preview-controls">
            <el-button type="primary" data-testid="element-primary">开始练习</el-button>
            <el-button>次要操作</el-button>
            <el-button disabled>暂不可用</el-button>
          </div>
          <label class="preview-field">输入示例 <el-input v-model="inputValue" placeholder="输入学习问题" /></label>
        </StudentPageHeader>
      </section>

      <section class="preview-section" data-example="answers" aria-labelledby="answers-title">
        <h2 id="answers-title">答题选项</h2>
        <div class="preview-grid">
          <article data-testid="single-options">
            <h3>单选 · 长中文与公式</h3>
            <CoachAnswerOptions v-model="singleAnswer" :options="richOptions" />
            <p class="preview-result">当前答案：<output data-testid="single-value">{{ singleAnswer || '尚未选择' }}</output></p>
          </article>
          <article data-testid="second-options">
            <h3>第二个单选实例</h3>
            <CoachAnswerOptions v-model="secondAnswer" :options="plainOptions" />
            <p class="preview-result">当前答案：<output data-testid="second-value">{{ secondAnswer || '尚未选择' }}</output></p>
            <p class="preview-note">两个实例的选项组彼此独立。</p>
          </article>
          <article data-testid="multiple-options">
            <h3>多选 · 按选项顺序输出</h3>
            <CoachAnswerOptions v-model="multipleAnswer" :options="plainOptions" multiple />
            <p class="preview-result">当前答案：<output data-testid="multiple-value">{{ multipleAnswer || '尚未选择' }}</output></p>
          </article>
          <article data-testid="disabled-options">
            <h3>禁用 · 保留已有答案</h3>
            <CoachAnswerOptions v-model="disabledAnswer" :options="plainOptions" disabled />
            <p class="preview-result">当前答案：<output data-testid="disabled-value">{{ disabledAnswer }}</output></p>
          </article>
        </div>
      </section>

      <section class="preview-section" data-example="read-aloud" aria-labelledby="read-title">
        <h2 id="read-title">英文朗读开关</h2>
        <ReadAloudOptions :expanded="readAloudExpanded" @toggle="readAloudExpanded = !readAloudExpanded" />
        <p class="preview-note">本例只展示展开合同；真实朗读由业务页面提供英文内容与音频能力。</p>
      </section>

      <section class="preview-section" data-example="voice" aria-labelledby="voice-title">
        <h2 id="voice-title">录音反馈与语音可用性</h2>
        <p class="preview-note">受控状态示例：按住按钮或聚焦后按住空格查看反馈，不调用麦克风、声转文或学习 API。</p>
        <div class="composer">
          <button ref="voiceAnchor" type="button" class="preview-recording-button" data-testid="recording-control"
            @pointerdown="startPointerFeedback" @pointerup="recordingMode = 'idle'" @pointercancel="recordingMode = 'idle'"
            @keydown.space.prevent="recordingMode = 'keyboard'" @keyup.space.prevent="recordingMode = 'idle'" @blur="recordingMode = 'idle'">
            按住查看录音反馈
          </button>
        </div>
        <div class="preview-controls preview-availability" role="group" aria-label="预览语音可用性">
          <el-button v-for="status in availabilityExamples" :key="status.id" :data-voice-status="status.id" :aria-pressed="voiceAvailabilityStatus === status.id" @click="voiceAvailabilityStatus = status.id">{{ status.label }}</el-button>
        </div>
        <VoiceInputAvailability :status="voiceAvailabilityStatus" @retry="retryVoiceFixture" />
        <p class="preview-result">重试事件：<output data-testid="voice-retry-count">{{ voiceRetryCount }}</output> · 当前状态：<output data-testid="voice-status-value">{{ voiceAvailabilityStatus }}</output></p>
        <VoiceRecordingFeedback v-if="recordingMode !== 'idle'" :keyboard-held="recordingMode === 'keyboard'" :anchor="voiceAnchor" />
      </section>

      <section class="preview-section" data-example="growth" aria-labelledby="growth-title">
        <h2 id="growth-title">完成反馈</h2>
        <p class="preview-note">烟花为本地视觉预览，不保存学习记录；正式辅导仅在完成成功并返回后播放。</p>
        <el-button data-testid="coaching-fireworks-preview" @click="previewCoachingCompletion">预览两秒完成烟花</el-button>
        <p class="preview-note">课时、练习和无有效计数是组件合同示例。练习展示不代表练习业务已正式接入；按钮保留真实路由行为。</p>
        <div class="preview-controls">
          <el-button data-feedback="lesson" @click="openFeedback('lesson')">课时完成</el-button>
          <el-button data-feedback="practice" @click="openFeedback('practice')">练习完成 · 4 / 5</el-button>
          <el-button data-feedback="unsynced" @click="openFeedback('unsynced')">练习 · 无有效计数</el-button>
          <el-button data-feedback="lesson-long" @click="openFeedback('lesson', true)">课时完成 · 长标题</el-button>
        </div>
        <p class="preview-result">关闭事件：<output data-testid="feedback-close-count">{{ feedbackCloseCount }}</output></p>
      </section>

      <section class="preview-section" data-example="insight" aria-labelledby="insight-title">
        <h2 id="insight-title">学习画像状态</h2>
        <div class="preview-grid insight-examples">
          <article v-for="example in insightExamples" :key="example.label" :data-insight-state="example.state.status">
            <h3>{{ example.label }}</h3>
            <LearningInsightCard :state="example.state" />
          </article>
        </div>
      </section>
    </div>
    <GrowthFeedback v-if="feedbackKind === 'lesson'" :visible="feedbackVisible" subject="数学" :task="feedbackTask" task-type="lesson" @close="closeFeedback" />
    <GrowthFeedback v-else :visible="feedbackVisible" subject="数学" :task="feedbackTask" task-type="practice" :correct-count="feedbackKind === 'practice' ? 4 : NaN" :total-count="feedbackKind === 'practice' ? 5 : NaN" @close="closeFeedback" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { showCoachingCompletionFireworks } from '@/views/student/components/coaching-completion-fireworks'
import { questionLearningCompletionMessage } from '@/modules/wrong-question-learning-session'
import 'katex/dist/katex.min.css'
import PageHeader from '@/components/PageHeader.vue'
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
import ReadAloudOptions from '@/components/ReadAloudOptions.vue'
import GrowthFeedback from '@/components/GrowthFeedback.vue'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import VoiceRecordingFeedback from '@/components/VoiceRecordingFeedback.vue'
import VoiceInputAvailability from '@/components/VoiceInputAvailability.vue'
import { useStudentStyleTheme } from '@/modules/student-style-theme'
import { summarizeLearningInsight, type LearningInsightViewState } from '@/modules/learning-insight'

const { studentStyleTheme, studentStyleThemes, setStudentStyleTheme } = useStudentStyleTheme()
function previewCoachingCompletion() {
  ElMessage({ message: questionLearningCompletionMessage, type: 'success', duration: 7000, showClose: true,
    customClass: 'coaching-completion-feedback', appendTo: document.querySelector<HTMLElement>('[data-student-garden]') || document.body })
  showCoachingCompletionFireworks()
}
const inputValue = ref('')
const singleAnswer = ref('')
const secondAnswer = ref('')
const multipleAnswer = ref('')
const disabledAnswer = ref('A')
const readAloudExpanded = ref(false)
const voiceAnchor = ref<HTMLButtonElement | null>(null)
const recordingMode = ref<'idle' | 'pointer' | 'keyboard'>('idle')
const availabilityExamples = [
  { id: 'loading', label: '加载中' },
  { id: 'ready', label: '可用' },
  { id: 'disabled', label: '未启用' },
  { id: 'error', label: '连接失败' },
] as const
const voiceAvailabilityStatus = ref<(typeof availabilityExamples)[number]['id']>('error')
const voiceRetryCount = ref(0)
function startPointerFeedback(event: PointerEvent) {
  recordingMode.value = 'pointer'
  ;(event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId)
}
function retryVoiceFixture() { voiceRetryCount.value += 1; voiceAvailabilityStatus.value = 'loading' }
const plainOptions = [
  { label: 'A', content: '先说明已知条件。' },
  { label: 'B', content: '再检查计算过程。' },
  { label: 'C', content: '最后验证结论。' },
]
const richOptions = [
  { label: 'A', content: '先求平均数，再计算每个数据与平均数之差的平方，最后把这些平方相加并除以数据个数。长中文说明应自然换行，不能撑宽页面。' },
  { label: 'B', content: String.raw`方差公式：

$$s^2=\frac{(x_1-\bar{x})^2+(x_2-\bar{x})^2+(x_3-\bar{x})^2+(x_4-\bar{x})^2+(x_5-\bar{x})^2+(x_6-\bar{x})^2+(x_7-\bar{x})^2+(x_8-\bar{x})^2}{8}$$` },
  { label: 'C', content: '平移数据不会改变方差，例如 $x \\to x+3$。' },
]
type FeedbackKind = 'lesson' | 'practice' | 'unsynced'
const feedbackKind = ref<FeedbackKind>('lesson')
const feedbackVisible = ref(false)
const feedbackCloseCount = ref(0)
const useLongFeedbackTask = ref(false)
const feedbackTask = computed(() => useLongFeedbackTask.value
  ? `LongEnglishCourseTitleWithoutSpaces${'FractionVarianceAndKnowledgeReview'.repeat(6)}\n${'多行课时标题与说明，确保短屏仍能完整阅读并找到下一步操作。'.repeat(8)}`
  : feedbackKind.value === 'lesson' ? '分式 · 示例课时' : '分式 · 示例练习')
function openFeedback(kind: FeedbackKind, longTask = false) { feedbackKind.value = kind; useLongFeedbackTask.value = longTask; feedbackVisible.value = true }
function closeFeedback() { feedbackVisible.value = false; feedbackCloseCount.value += 1 }
const insightExamples: Array<{ label: string; state: LearningInsightViewState }> = [
  { label: '加载中', state: { status: 'loading' } },
  { label: '加载失败', state: { status: 'failed' } },
  { label: '已加载 · 示例数据', state: { status: 'loaded', summary: summarizeLearningInsight({
    learnerRef: 'student:1', status: 'observed', freshness: 'current',
    knowledgePoints: [{ stage: 'needs_reinforcement' }, { stage: 'initial_mastery' }, { stage: 'stable_mastery' }],
  }) } },
]
</script>

<style scoped>
.ui-components-preview { display:block; min-height:100vh; width:100%; background:var(--color-bg); color:var(--color-text-primary); padding:32px 24px 60px; }
.preview-content { width:100%; max-width:1120px; margin:0 auto; }
.preview-themes, .preview-controls { display:flex; flex-wrap:wrap; gap:10px; }
.preview-themes { margin-bottom:24px; }
.preview-themes :deep(.el-button), .preview-controls :deep(.el-button) { margin:0; }
.preview-themes [aria-pressed="true"] { border-color:var(--color-secondary); color:var(--color-secondary-dark); background:var(--color-secondary-bg); }
.preview-section { padding:24px; margin-bottom:20px; background:var(--color-bg-card); border:1px solid var(--color-border); border-radius:var(--radius-lg); }
.preview-section h2 { font-size:18px; margin-bottom:18px; }
.preview-section h3 { font-size:14px; margin-bottom:12px; }
.preview-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:24px; }
.preview-grid > article { min-width:0; }
.preview-recording-button { min-height:44px; padding:10px 14px; border:1px solid var(--color-control-border); border-radius:var(--radius-button); background:var(--color-bg-card); color:var(--color-secondary-dark); }
.preview-recording-button:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:3px; }
.preview-availability { margin-top:16px; }
.preview-field { display:grid; gap:8px; max-width:420px; margin-top:16px; font-size:14px; }
.preview-note, .preview-result { font-size:13px; line-height:1.6; color:var(--color-text-secondary); margin:12px 0; }
.preview-result output { color:var(--color-text-primary); font-weight:600; }
.insight-examples { grid-template-columns:repeat(3,minmax(0,1fr)); }
@media (max-width:768px) {
  .ui-components-preview { padding:20px 12px 32px; }
  .preview-section { padding:16px; }
  .preview-grid, .insight-examples { grid-template-columns:minmax(0,1fr); gap:20px; }
  .preview-themes :deep(.el-button), .preview-controls :deep(.el-button) { min-height:44px; }
}
</style>
