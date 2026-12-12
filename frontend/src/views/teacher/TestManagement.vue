<template>
  <main class="test-page"><PreviewNotice />
    <nav v-if="taskWorkspaceIds.length && !paper" class="workspace-tabs" aria-label="已打开的测试">
      <button :class="{ active: !activeTask }" @click="backToList">测试管理</button>
      <span v-for="taskId in taskWorkspaceIds" :key="taskId" class="workspace-tab" :class="{ active: activeTaskId === taskId }">
        <button @click="openTask(taskId)">{{ taskTitle(taskId) }}</button>
        <button class="workspace-tab-close" :aria-label="`关闭 ${taskTitle(taskId)}`" @click.stop="closeTask(taskId)">×</button>
      </span>
    </nav>
    <p v-if="error" class="error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
    <section v-if="servicePending" class="empty-state test-center-pending"><h2>测试中心正在接入</h2><p>试卷上传、AI 识别、派发和复核将在服务接入后开放。</p></section><template v-else-if="!paper && !review && !activeTask">
      <div class="list-toolbar">
        <nav class="tabs" aria-label="测试管理视图">
          <button :class="{active: tab === 'papers'}" :aria-pressed="tab === 'papers'" @click="tab = 'papers'">试卷管理 <span class="tab-count">{{ papers.length }}</span></button>
          <button :class="{active: tab === 'tasks'}" :aria-pressed="tab === 'tasks'" @click="tab = 'tasks'">已派发测试 <span class="tab-count">{{ tasks.length }}</span></button>
        </nav>
        <div class="list-actions">
          <template v-if="tab === 'papers'"><select v-model="subjectFilter" aria-label="筛选学科"><option value="">全部学科</option><option>数学</option><option>语文</option><option>英语</option></select><input v-model="search" type="search" placeholder="搜索试卷…" aria-label="搜索试卷" /></template>
          <button class="primary" :disabled="busy" @click="createOpen = true">＋ 上传试卷</button>
        </div>
      </div>
      <p v-if="busy" class="loading-state" role="status">正在加载…</p>
      <section v-if="tab === 'papers'" class="paper-library" aria-label="试卷列表">
        <div v-if="!filteredPapers.length && !busy" class="empty-state"><h2>{{ papers.length ? '没有找到这份试卷' : '还没有试卷' }}</h2><p>{{ papers.length ? '试试其他名称或学科。' : '上传图片或 PDF，识别后逐题核对。' }}</p><button v-if="search || subjectFilter" @click="search = ''; subjectFilter = ''">清除筛选</button></div>
        <article v-for="p in filteredPapers" :key="p.id" class="paper-row">
          <div class="paper-identity"><h3>{{ p.title }}</h3><p>{{ p.subject }} · 已派发 {{ p.versions.reduce((n: number, v: any) => n + v._count.tasks, 0) }} 次</p></div>
          <span class="badge" :class="{pending:p.state!=='ready'}">{{ p.state === 'ready' ? '可派发' : '待校对' }}</span>
          <button :disabled="busy" @click="openPaper(p.id)">{{ p.state === 'ready' ? '查看 / 派发' : '继续校对' }} <span aria-hidden="true">→</span></button>
        </article>
      </section>
      <section v-else class="task-list" aria-label="已派发测试列表">
        <div v-if="!tasks.length && !busy" class="empty-state"><h2>还没有派发测试</h2><p>在试卷管理中确认成卷，即可选择学生派发。</p><button @click="tab = 'papers'">查看试卷</button></div>
        <article v-for="t in tasks" :key="t.id" class="paper-row task-row">
          <div class="paper-identity">
            <h3>{{ t.version.snapshot.title }}</h3>
            <p>{{ t.withdrawnAt ? '已撤回' : t.deadline ? '截止 '+date(t.deadline) : '不限截止时间' }} · {{ t.attempts.length }} 人<span v-if="!t.correctionProgress"> · {{ publishedCount(t) }} 人已公布</span></p>
            <p v-if="t.correctionProgress" class="correction-progress">{{ t.correctionProgress.completed }} 人已完成 · {{ t.correctionProgress.pendingCorrection }} 人待订正 · {{ t.correctionProgress.unsubmitted }} 人未提交</p>
          </div>
          <span class="badge" :class="{pending:submittedCount(t)>0}">{{ submittedCount(t) }} 人待复核</span>
          <button :disabled="busy" @click="openTask(t.id)">打开测试 <span aria-hidden="true">→</span></button>
        </article>
      </section>
    </template>
    <template v-else-if="activeTask && !review && !paper">
      <header class="task-workspace-head"><div><h1>{{ activeTask.version.snapshot.title }}</h1><p>{{ activeTask.withdrawnAt ? '测试已撤回' : activeTask.deadline ? `截止 ${date(activeTask.deadline)}` : '不限截止时间' }} · {{ activeTask.attempts.length }} 人</p></div><div class="task-workspace-actions"><button v-if="activeTask.deadline && !activeTask.withdrawnAt" @click="extendTask = activeTask; extension = ''">延长截止时间</button><button v-if="!activeTask.withdrawnAt && activeTask.attempts.every((a: any) => a.state === 'assigned')" @click="withdraw(activeTask)">撤回测试</button></div></header>
      <nav class="tabs task-tabs" aria-label="测试详情"><button :class="{ active: taskView === 'overview' }" @click="taskView = 'overview'">总览</button><button :class="{ active: taskView === 'questions' }" @click="taskView = 'questions'">题目 <span class="tab-count">{{ taskQuestions.length }}</span></button><button :class="{ active: taskView === 'students' }" @click="taskView = 'students'">学生作答 <span class="tab-count">{{ activeTask.attempts.length }}</span></button></nav>
      <section v-if="taskView === 'overview'" class="task-overview" :class="{'with-correction-progress': activeCorrectionProgress}">
        <div class="task-stat"><span>已派发</span><b>{{ activeTask.attempts.length }}</b><small>位学生</small></div>
        <div class="task-stat"><span>待复核</span><b>{{ submittedCount(activeTask) }}</b><small>位学生</small></div>
        <div class="task-stat"><span>已公布平均分</span><b>{{ publishedAverage(activeTask) }}</b><small>分</small></div>
        <template v-if="activeCorrectionProgress">
          <div class="task-stat"><span>已完成</span><b>{{ activeCorrectionProgress.completed }}</b><small>位学生</small></div>
          <div class="task-stat"><span>待订正</span><b>{{ activeCorrectionProgress.pendingCorrection }}</b><small>位学生</small></div>
          <div class="task-stat"><span>未提交</span><b>{{ activeCorrectionProgress.unsubmitted }}</b><small>位学生</small></div>
        </template>
        <div v-else class="task-stat"><span>已公布</span><b>{{ publishedCount(activeTask) }}</b><small>份作答</small></div>
      </section>
      <section v-else-if="taskView === 'questions'" class="task-questions"><p class="task-section-note">本页展示派发时的题目版本，不会随试卷后来编辑而改变。</p><article v-for="(q, index) in taskQuestions" :key="q.id" class="question task-question"><header><h2>第 {{ q.number || index + 1 }} 题</h2><span>{{ q.maxCenti / 100 }} 分</span></header><div v-if="q.material" v-html="rich(q.material)" /><div v-html="rich(q.stem)" /><p v-for="o in q.options" :key="o.label"><b>{{ o.label }}.</b> <span v-html="rich(o.content)" /></p></article></section>
      <section v-else class="task-students"><p class="task-section-note">选择已提交或已公布的学生，可查看原始作答并完成复核。</p><article v-for="a in activeTask.attempts" :key="a.id" class="recipient student-attempt"><div><b>{{ a.name || '学生' }}</b><span>{{ attemptState(a) }}{{ a.state === 'published' ? ` · ${a.totalCenti / 100} 分` : '' }}</span></div><button v-if="['submitted','published'].includes(a.state)" :disabled="busy" @click="openReview(a.id)">{{ a.state === 'published' ? '查看作答' : '复核作答' }}</button><span v-else class="attempt-pending">{{ a.state === 'answering' ? '正在作答' : '尚未开始' }}</span></article></section>
    </template>
    <template v-else-if="paper">
      <section class="toolbar editor-toolbar"><button :disabled="busy" @click="back">返回列表</button><input v-model="paper.title" aria-label="试卷名称" :disabled="busy" @input="dirty = true" /><span class="save-state">{{ dirty ? '未保存' : paper.state === 'ready' ? '可派发' : '草稿已保存' }}</span><button :disabled="busy || !dirty" @click="save">保存</button><button v-if="paper.state !== 'ready' || dirty" class="primary" :disabled="busy || !paper.draft.questions.length" @click="confirmPaper">确认成卷</button><button v-else class="primary" :disabled="busy" @click="openDispatch">派发</button></section>
      <button class="source-toggle" :aria-expanded="sourcesOpen" @click="sourcesOpen = !sourcesOpen">{{ sourcesOpen ? '收起原卷与附件' : '查看原卷 / 补充材料' }}</button>
      <div class="workbench"><aside class="sources simple-upload" :class="{'mobile-open':sourcesOpen || !paper.draft.questions.length}"><section class="quick-upload"><h2>{{ paper.draft.questions.length ? '补充试卷材料' : '拍照上传试卷' }}</h2><p>{{ paper.draft.questions.length ? '可继续补传试卷页，系统会追加识别。' : '直接拍照或选择图片、PDF，上传后自动识别题目。' }}</p><label class="camera-upload"><span>拍照或选择试卷</span><small>支持多张图片和 PDF</small><input type="file" multiple accept=".pdf,image/png,image/jpeg,image/webp" capture="environment" :disabled="busy" @change="uploadFiles($event, 'questions')" /></label></section><details v-if="paper.draft.questions.length && paper.assets.some((a:any) => a.kind === 'questions')" class="answer-supplement"><summary>有标准答案页？补充上传（可选）</summary><p>只在已有答案资料时上传；系统会按题号、题型和内容匹配，不会替代你已校对的题目。</p><label class="upload-action">选择答案图片或 PDF<input type="file" multiple accept=".pdf,image/png,image/jpeg,image/webp" :disabled="busy" @change="uploadFiles($event, 'answers')" /></label></details><p class="upload-progress" role="status" :class="{working: busy}">{{ uploadStatus }}</p><button v-if="recognitionBatch && !busy" @click="run(recognizeUploaded)">重试识别</button><ul v-if="paper.assets.filter((a:any) => a.kind !== 'figure').length" class="asset-list"><li v-for="a in paper.assets.filter((a:any) => a.kind !== 'figure')" :key="a.id"><button @click="selectedAsset = a">{{ a.kind === 'answers' ? '答案页' : '试卷' }} · {{ a.name }}</button></li></ul><PrivateAsset v-if="selectedAsset" :id="selectedAsset.id" role="teacher" :pdf="selectedAsset.mime === 'application/pdf'" /></aside>
      <section class="questions"><div v-if="paper.draft.questions.length" class="question-navigation"><div><h2>逐题核对 <span>{{ activeQuestion + 1 }} / {{ paper.draft.questions.length }}</span></h2><span>{{ paper.draft.questions.filter((q:any)=>q.warnings.length || !q.answer.trim()).length }} 题待确认</span></div><nav aria-label="选择校对题目"><button v-for="(q,i) in paper.draft.questions" :key="q.id" :class="{active:i===activeQuestion,uncertain:q.warnings.length}" :aria-current="i===activeQuestion ? 'step' : undefined" @click="activeQuestion=i">{{ i+1 }}</button></nav></div><p v-if="!paper.draft.questions.length" class="empty-state">上传试卷后，识别结果会显示在这里。</p><article v-for="(q, index) in paper.draft.questions" v-show="index === activeQuestion" :key="q.id" class="question"><header><h2>第 {{ index + 1 }} 题</h2><span>{{ q.maxCenti / 100 }} 分</span><button v-if="q.source" @click="locate(q.source)">对照原卷</button></header><div class="row"><label>题型<select v-model="q.type" @change="dirty = true"><option value="single">单选题</option><option value="multiple">多选题</option><option value="boolean">判断题</option><option value="blank">填空题</option><option value="written">解答题</option></select></label><label>分值<input type="number" min="0.01" step="0.01" :value="q.maxCenti / 100" @change="q.maxCenti = Math.round(Number(($event.target as HTMLInputElement).value) * 100); dirty = true" /></label></div><label>题目<textarea v-model="q.stem" rows="4" @input="dirty = true" /></label><template v-if="['single','multiple','boolean'].includes(q.type)"><div v-for="(o, oi) in q.options" :key="oi" class="row"><input v-model="o.label" aria-label="选项标签" @input="dirty = true" /><textarea v-model="o.content" aria-label="选项内容" @input="dirty = true" /></div><button @click="q.options.push({label: String.fromCharCode(65 + q.options.length), content: ''}); dirty = true">添加选项</button></template><label>正确答案<textarea v-model="q.answer" rows="2" @input="dirty = true" /><small>{{ q.answerSource ? '答案已从答案页匹配，请对照确认。' : '未上传或未匹配答案页，请手动填写。' }}</small></label><div v-if="q.warnings.length" class="warning"><strong>需要确认</strong><p>{{ q.warnings[0] }}</p><button @click="q.warnings = []; dirty = true">确认无误</button></div><details class="question-more"><summary>更多设置</summary><label>原题号<input v-model="q.number" @input="dirty = true" /></label><label>共用材料<textarea v-model="q.material" rows="2" @input="dirty = true" /></label><label>解析<textarea v-model="q.analysis" rows="2" @input="dirty = true" /></label><label>评分标准<textarea v-model="q.rubric" rows="2" @input="dirty = true" /></label><button @click="cropQuestion = q; cropForm = { page: q.source?.page || 1, left: 0, top: 0, width: 200, height: 200 }">裁剪配图</button><footer class="row"><button :disabled="index === 0" @click="move(index, -1)">上移</button><button :disabled="index === paper.draft.questions.length - 1" @click="move(index, 1)">下移</button><button @click="split(index)">拆分题目</button><button :disabled="index === paper.draft.questions.length - 1" @click="merge(index)">合并下一题</button><button @click="paper.draft.questions.splice(index,1); dirty = true">删除题目</button></footer></details><div class="question-paging"><button :disabled="index === 0" @click="activeQuestion--">上一题</button><button :disabled="index === paper.draft.questions.length - 1" @click="activeQuestion++">下一题</button></div></article><button @click="paper.draft.questions.push(blank()); activeQuestion = paper.draft.questions.length-1; dirty = true">＋ 手动添加题目</button></section></div>
    </template>
    <template v-else-if="review"><section class="toolbar"><button :disabled="busy" @click="backToTask">返回本次测试</button><h2>{{ review.snapshot.title }}</h2><span>{{ state(review.state) }}</span><span v-if="review.state === 'submitted'">{{ ({waiting:'等待 AI 初评',running:'AI 初评中',failed:'AI 初评失败，可重试或手动复核',done:'AI 初评完成'} as any)[review.gradingState] }}</span><button v-if="review.state === 'submitted'" @click="openReview(review.id)">刷新初评结果</button><button v-if="review.state === 'submitted'" :disabled="busy" @click="aiGrade">AI 初评 / 重试</button><button v-if="review.state === 'submitted'" class="primary" :disabled="busy" @click="publish">复核完成并公布成绩</button><strong v-else>总分 {{ review.totalCenti / 100 }}</strong></section><article v-for="q in review.snapshot.questions" :key="q.id" class="question"><h2>{{ q.number }} · {{ q.maxCenti / 100 }} 分</h2><div v-html="rich(q.material)" /><div v-html="rich(q.stem)" /><p v-for="o in q.options" :key="o.label"><span>{{ o.label }}.</span><span v-html="rich(o.content)" /></p><PrivateAsset v-for="id in q.imageIds" :key="id" :id="id" role="teacher" /><p><b>标准答案：</b>{{ q.answer }}</p><p><b>学生原始答案：</b>{{ answer(q.id)?.text || '无文字作答' }}</p><PrivateAsset v-for="id in answer(q.id)?.imageIds || []" :key="id" :id="id" role="teacher" /><p class="hint">AI 初评：{{ preliminary(q.id)?.earnedCenti == null ? '待初评' : preliminary(q.id).earnedCenti / 100 + ' 分' }} · {{ preliminary(q.id)?.comment }}</p><template v-if="gradeFor(q.id)"><label>识别文字（可修正，原图保留）<textarea v-model="gradeFor(q.id).recognizedText" :disabled="review.state === 'published'" /></label><label>最终得分<input type="number" min="0" :max="q.maxCenti / 100" step="0.01" :value="gradeFor(q.id).earnedCenti / 100" :disabled="review.state === 'published'" @input="gradeFor(q.id).earnedCenti = Math.round(Number(($event.target as HTMLInputElement).value) * 100)" /></label><label>评语 / 扣分原因<textarea v-model="gradeFor(q.id).comment" :disabled="review.state === 'published'" /></label></template>
      <p v-if="review.state === 'published' && correctionFor(q.id)" class="attempt-correction-status">
        <b>本次测试订正：</b>{{ correctionFor(q.id)?.status === 'correct' ? '本次订正通过' : correctionFor(q.id)?.status === 'incorrect' ? '本次订正未通过' : '待订正' }}
      </p>
      </article></template>
    <TestDialog :open="createOpen" title="新建试卷" :busy="busy" @close="createOpen = false"><label>试卷名称<input v-model="newTitle" autofocus /></label><label>学科<select v-model="newSubject"><option>数学</option><option>语文</option><option>英语</option></select></label><button :disabled="busy" @click="createOpen = false">取消</button><button class="primary" :disabled="busy || !newTitle.trim()" @click="create">创建并上传</button></TestDialog>
    <TestDialog :open="dispatchOpen" title="派发试卷" :busy="busy" @close="dispatchOpen = false"><p class="hint">{{ paper?.title }}</p><select :disabled="busy" aria-label="派发班级" v-model="classId" @change="selectClass"><option :value="0">请选择班级</option><option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option></select><p>已选 {{ studentIds.length }} 人，未选 {{ members.length - studentIds.length }} 人</p><button :disabled="busy" @click="studentIds = members.map((s: any) => s.id)">全选</button><button :disabled="busy" @click="studentIds = []">清空</button><div class="member-list"><label v-for="s in members" :key="s.id"><input :disabled="busy" type="checkbox" v-model="studentIds" :value="s.id" />{{ s.name }}</label></div><label>截止时间（留空表示不限）<input type="datetime-local" v-model="deadline" /></label><button :disabled="busy" @click="dispatchOpen = false">取消</button><button class="primary" :disabled="busy || !studentIds.length" @click="dispatch">确认派发</button></TestDialog>
    <TestDialog :open="!!extendTask" title="延长截止时间" :busy="busy" @close="extendTask = null"><input type="datetime-local" v-model="extension" /><button :disabled="busy" @click="extendTask = null">取消</button><button :disabled="busy || !extension" @click="extend">保存</button></TestDialog>
    <TestDialog :open="!!cropQuestion" title="裁剪配图" :busy="busy" @close="cropQuestion = null"><p v-if="!selectedAsset">请先在左侧选择题目原稿。</p><CropSelection v-if="selectedAsset && cropQuestion" :asset-id="selectedAsset.id" @change="cropForm = $event" /><button :disabled="busy" @click="cropQuestion = null">取消</button><button :disabled="busy || !selectedAsset" @click="crop">添加配图</button></TestDialog>
  </main>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import request, { type TestCenterCorrection, type TestCenterCorrectionProgress } from '@/api/test-center'
import PreviewNotice from '@/components/test-center/PreviewNotice.vue'
import { testCenterPreviewEnabled } from '@/modules/test-center-preview'
import TestDialog from '@/components/test-center/TestDialog.vue'
import PrivateAsset from '@/components/test-center/PrivateAsset.vue'
import CropSelection from '@/components/test-center/CropSelection.vue'
import { renderRichMarkdown as rich } from '@/utils/richMarkdown'
import 'katex/dist/katex.min.css'
const base = '/teacher/test-center'
const route = useRoute(), router = useRouter()
const papers = ref<any[]>([]), tasks = ref<any[]>([]), paper = ref<any>(null), review = ref<any>(null), grades = ref<any[]>([])
const taskWorkspaceIds = ref<string[]>([]), activeTaskId = ref<string | null>(null), taskView = ref<'overview' | 'questions' | 'students'>('overview')
const reviewTaskId = ref<string | null>(null)
const search=ref(''), subjectFilter=ref(''), activeQuestion=ref(0), sourcesOpen=ref(false)
const filteredPapers=computed(()=>papers.value.filter(p=>(!subjectFilter.value||p.subject===subjectFilter.value)&&p.title.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())))
const activeTask = computed(() => tasks.value.find(t => t.id === activeTaskId.value) || null)
const activeCorrectionProgress = computed<TestCenterCorrectionProgress | undefined>(() => activeTask.value?.correctionProgress)
const taskQuestions = computed(() => activeTask.value?.version?.snapshot?.questions || [])
watch(()=>paper.value?.draft.questions.length, (length)=>{if(length)activeQuestion.value=Math.min(activeQuestion.value,length-1)})
const busy = ref(false), error = ref(''), notice = ref(''), servicePending = ref(false), tab = ref('papers'), dirty = ref(false), preview = ref(false)
const createOpen = ref(false), newTitle = ref(''), newSubject = ref('数学'), selectedAsset = ref<any>(null), uploadStatus = ref('上传试卷后自动识别')
const dispatchOpen = ref(false), classes = ref<any[]>([]), classId = ref(0), studentIds = ref<number[]>([]), deadline = ref(''), requestKey = ref(''), extendTask = ref<any>(null), extension = ref('')
const recognitionBatch = ref<{assetIds:string[];mode:string} | null>(null)
const cropQuestion = ref<any>(null), cropForm = ref<Record<string,number>>({page:1,left:0,top:0,width:200,height:200})
const members = computed(() => classes.value.find(c => c.id === classId.value)?.students.map((s: any) => s.student) || [])
const date = (s: string) => new Date(s).toLocaleString('zh-CN')
const state = (s: string) => ({assigned:'未开始',answering:'作答中',submitted:'待复核',published:'已公布'} as any)[s] || s
function attemptState(attempt: { state: string; correctionState?: 'pending' | 'completed' }) {
  if (attempt.state === 'published' && attempt.correctionState) {
    return attempt.correctionState === 'completed' ? '已完成' : '待订正'
  }
  if (attempt.state === 'assigned' || attempt.state === 'answering') return '未提交'
  return state(attempt.state)
}
const submittedCount = (task: any) => task.attempts.filter((attempt: any) => attempt.state === 'submitted').length
const publishedCount = (task: any) => task.attempts.filter((attempt: any) => attempt.state === 'published').length
const publishedAverage = (task: any) => { const published = task.attempts.filter((attempt: any) => attempt.state === 'published' && typeof attempt.totalCenti === 'number'); return published.length ? (published.reduce((sum: number, attempt: any) => sum + attempt.totalCenti, 0) / published.length / 100).toFixed(1) : '—' }
const taskTitle = (taskId: string) => tasks.value.find(task => task.id === taskId)?.version?.snapshot?.title || '测试'
async function run(fn: () => Promise<void>) { if (busy.value) return; busy.value = true; error.value = ''; notice.value = ''; try { await fn() } catch(e: any) { if (!testCenterPreviewEnabled && e.response?.status === 404) { servicePending.value = true; notice.value = '测试中心服务正在接入，试卷上传与派发将在服务上线后开放。' } else error.value = e.response?.data?.message || e.message || '操作失败，请重试' } finally { busy.value = false } }
async function loadTasks() { tasks.value = await request.get(base+'/tasks') as any }
async function load() { papers.value = await request.get(base+'/papers') as any; await loadTasks() }
function updateWorkspaceLocation(attemptId?: string) {
  if (testCenterPreviewEnabled) return
  const query = { ...route.query }
  if (activeTaskId.value) query.task = activeTaskId.value
  else delete query.task
  if (attemptId) query.attempt = attemptId
  else delete query.attempt
  return router.replace({ query })
}
function selectTask(taskId: string) {
  if (!taskWorkspaceIds.value.includes(taskId)) taskWorkspaceIds.value.push(taskId)
  activeTaskId.value = taskId
  taskView.value = 'overview'
  review.value = null
}
function openTask(taskId: string) {
  selectTask(taskId)
  void updateWorkspaceLocation()
  run(loadTasks)
}
function closeTask(taskId: string) {
  taskWorkspaceIds.value = taskWorkspaceIds.value.filter(id => id !== taskId)
  if (activeTaskId.value === taskId) activeTaskId.value = taskWorkspaceIds.value.at(-1) || null
  review.value = null
  void updateWorkspaceLocation()
}
function backToList() { activeTaskId.value = null; review.value = null; void updateWorkspaceLocation() }
function backToTask() { review.value = null; activeTaskId.value = reviewTaskId.value; taskView.value = 'students'; void updateWorkspaceLocation(); run(load) }
async function refreshPaper() { paper.value = await request.get(base+'/papers/'+paper.value.id) as any; dirty.value = false }
function openPaper(id: string) { run(async () => { recognitionBatch.value = null; paper.value = await request.get(base+'/papers/'+id) as any; dirty.value = false; selectedAsset.value = paper.value.assets[0] || null; uploadStatus.value = paper.value.draft.questions.length ? '识别完成，请逐题核对' : '上传试卷后自动识别'; preview.value = false; activeQuestion.value = 0; sourcesOpen.value = false }) }
function back() { if (dirty.value && !window.confirm('草稿尚未保存，确定离开吗？')) return; paper.value = null; review.value = null; dirty.value = false; run(load) }
function create() { run(async () => { recognitionBatch.value = null; const p = await request.post(base+'/papers',{title:newTitle.value,subject:newSubject.value}) as any; createOpen.value = false; paper.value = {...p, assets:[]}; dirty.value = false; selectedAsset.value = null; uploadStatus.value = '上传试卷后自动识别'; activeQuestion.value = 0; sourcesOpen.value = false; preview.value = false }) }
async function saveRaw() { await request.patch(base+'/papers/'+paper.value.id,{revision:paper.value.revision,title:paper.value.title,draft:paper.value.draft}); await refreshPaper() }
function save() { run(async () => { await saveRaw(); notice.value = '草稿已保存' }) }
function confirmPaper() { run(async () => { if(dirty.value) await saveRaw(); await request.post(base+'/papers/'+paper.value.id+'/confirm',{revision:paper.value.revision}); await refreshPaper(); notice.value = '已确认成卷，可以派发' }) }
async function recognizeUploaded() {
  if (!recognitionBatch.value) return
  const batch = recognitionBatch.value
  uploadStatus.value = batch.mode === 'answers' ? '正在匹配答案…' : '文件已上传，正在识别题目…'
  try {
    if (dirty.value) await saveRaw()
    await request.post(base+'/papers/'+paper.value.id+'/recognize',{revision:paper.value.revision,...batch},{timeout:600000})
    await refreshPaper()
    recognitionBatch.value = null
    uploadStatus.value = batch.mode === 'answers' ? '答案已匹配，请逐题确认' : '识别完成，请逐题核对'
    notice.value = uploadStatus.value
  } catch (e) { uploadStatus.value = '识别未完成，已上传的文件保留'; throw e }
}
function uploadFiles(event: Event, kind: 'questions' | 'answers') {
  const input = event.target as HTMLInputElement, files = Array.from(input.files || [])
  if (!files.length) return
  run(async () => {
    if (dirty.value) await saveRaw()
    uploadStatus.value = `正在上传 ${files.length} 个文件…`
    const form = new FormData()
    files.forEach(f => form.append('files', f)); form.append('kind', kind)
    let assets: any[]
    try {
      assets = await request.post(base+'/papers/'+paper.value.id+'/assets',form,{headers:{'Content-Type':'multipart/form-data'},onUploadProgress:(event:any)=>{if(event.total) uploadStatus.value = `正在上传 ${Math.round(event.loaded / event.total * 100)}%`}}) as any
    } catch (e) { uploadStatus.value = '上传未完成，请重新选择文件'; throw e }
    await refreshPaper()
    selectedAsset.value = assets[0]; input.value = ''
    recognitionBatch.value = { assetIds:assets.map(a=>a.id),mode:kind==='answers'?'answers':'continuous' }
    await recognizeUploaded()
  })
}
function moveAsset(id: string, delta: number) { const a = paper.value.assets; const i = a.findIndex((a:any)=>a.id===id); if(i+delta>=0) [a[i],a[i+delta]]=[a[i+delta],a[i]] }
function locate(source: any) { sourcesOpen.value = true; selectedAsset.value = paper.value.assets.find((a:any)=>a.id===source.assetId); notice.value = `请查看第 ${source.page} 页 ${source.region || ''}` }
function blank() { return {id:crypto.randomUUID(),number:'',type:'written',material:'',stem:'',options:[],answer:'',analysis:'',rubric:'',maxCenti:100,imageIds:[],warnings:[]} }
function move(i:number,d:number) { const qs=paper.value.draft.questions; [qs[i],qs[i+d]]=[qs[i+d],qs[i]]; dirty.value=true }
function split(i:number) { const qs=paper.value.draft.questions; qs.splice(i+1,0,{...blank(),source:qs[i].source,material:qs[i].material}); dirty.value=true; notice.value='已添加下一小题，请将需拆出的内容移到新题，并核对分值和答案' }
function merge(i:number) { const qs=paper.value.draft.questions,q=qs[i],next=qs[i+1]; q.stem+='\n\n'+[next.material !== q.material ? next.material : '', next.stem].filter(Boolean).join('\n\n'); q.answer+='\n'+next.answer; q.analysis+='\n'+next.analysis; q.rubric+='\n'+next.rubric; q.maxCenti+=next.maxCenti; q.options.push(...next.options); q.imageIds.push(...next.imageIds); q.warnings.push('合并后请核对选项、答案和分值'); qs.splice(i+1,1); dirty.value=true }
function crop() { run(async()=>{ const a=await request.post(base+'/papers/'+paper.value.id+'/crop',{assetId:selectedAsset.value.id,...cropForm.value}) as any; paper.value.assets.push(a); cropQuestion.value.imageIds.push(a.id); cropQuestion.value=null; dirty.value=true }) }
function openDispatch() { run(async()=>{ classes.value=await request.get(base+'/classes') as any; classId.value=0; studentIds.value=[]; deadline.value=''; requestKey.value=crypto.randomUUID(); dispatchOpen.value=true }) }
function selectClass(){studentIds.value=members.value.map((s:any)=>s.id)}
function dispatch(){run(async()=>{await request.post(base+'/papers/'+paper.value.id+'/dispatch',{revision:paper.value.revision,classId:classId.value,studentIds:studentIds.value,deadline:deadline.value?new Date(deadline.value).toISOString():null,requestKey:requestKey.value});dispatchOpen.value=false;notice.value=`已派发给 ${studentIds.value.length} 位学生`})}
function extend(){run(async()=>{await request.patch(base+'/tasks/'+extendTask.value.id,{action:'extend',deadline:new Date(extension.value).toISOString()});extendTask.value=null;await load()})}
function withdraw(t:any){if(window.confirm('确定撤回这次测试吗？'))run(async()=>{await request.patch(base+'/tasks/'+t.id,{action:'withdraw'});await load()})}
function prepareGrades(){grades.value=review.value.finalGrades || review.value.snapshot.questions.map((q:any)=>{const g=preliminary(q.id);return {questionId:q.id,earnedCenti:g?.earnedCenti??0,comment:g?.comment||'',recognizedText:g?.recognizedText||''}})}
async function readReview(id: string) {
  const taskId = activeTaskId.value
  const latest = await request.get(`${base}/attempts/${id}`)
  if (activeTaskId.value !== taskId) return
  reviewTaskId.value = taskId
  review.value = latest
  prepareGrades()
}
function openReview(id: string) {
  run(async () => {
    await readReview(id)
    if (review.value?.id === id) await updateWorkspaceLocation(id)
  })
}
function correctionFor(questionId: string): TestCenterCorrection | undefined {
  return review.value?.corrections?.find((entry: TestCenterCorrection) => entry.questionId === questionId)
}
function answer(id:string){return review.value.answers.find((a:any)=>a.questionId===id)}
function preliminary(id:string){return review.value.preliminary?.find((g:any)=>g.questionId===id)}
function gradeFor(id:string){return grades.value.find(g=>g.questionId===id)}
function aiGrade(){run(async()=>{review.value=await request.post(base+'/attempts/'+review.value.id+'/grade',{}, {timeout:600000}) as any;prepareGrades()})}
function publish(){if(window.confirm(testCenterPreviewEnabled ? '确认公布示例成绩？正式接入后，未得满分的题将进入错题本。' : '确认所有题目评分无误并公布？未得满分的题会同步进入错题本。'))run(async()=>{await request.post(base+'/attempts/'+review.value.id+'/publish',{revision:review.value.revision,grades:grades.value});review.value=await request.get(base+'/attempts/'+review.value.id) as any;prepareGrades();notice.value=testCenterPreviewEnabled ? '成绩已公布；当前仅为错题收录预览' : '成绩已公布，错题已同步'})}
onBeforeRouteLeave(()=>!dirty.value || window.confirm('草稿尚未保存，确定离开吗？'))
onMounted(() => run(async () => {
  await load()
  const taskId = route.query.task
  const attemptId = route.query.attempt
  if (testCenterPreviewEnabled || typeof taskId !== 'string') return
  const task = tasks.value.find(item => item.id === taskId)
  if (!task) return
  tab.value = 'tasks'
  selectTask(taskId)
  if (typeof attemptId === 'string' && task.attempts.some((item: { id: string; state: string }) =>
    item.id === attemptId && (item.state === 'submitted' || item.state === 'published'))) {
    taskView.value = 'students'
    await readReview(attemptId)
  }
}))
</script>
<style scoped src="../../styles/test-center.css"></style>
