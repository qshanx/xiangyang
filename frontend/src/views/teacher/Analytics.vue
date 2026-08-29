<template>
  <div class="teacher-analytics-page">
    <PageHeader title="学情分析" description="查看授权范围内学生的证据化学习画像" />

    <section v-if="rosterState === 'loading' || classState === 'loading'" class="roster-state">
      <el-skeleton :rows="3" animated />
    </section>

    <section v-else-if="rosterState === 'failed' || classState === 'failed'" class="roster-state">
      <div class="guide-icon">⚠️</div>
      <h2>授权名册暂时无法加载</h2>
      <p>页面不会尝试读取未经确认的学生画像。</p>
      <el-button type="primary" @click="loadRosterAndClasses">重新加载清单</el-button>
    </section>

    <section v-else-if="classOptions.length === 0" class="roster-state">
      <div class="guide-icon">👥</div>
      <h2>暂无可查看的班级</h2>
      <p>只有当前受权的在职班主任班级会出现在这里。</p>
    </section>

    <template v-else>
      <section class="roster-panel">
        <div class="roster-heading">
          <div>
            <span class="context-label">只读学生名册</span>
            <h2>{{ selectedClass?.displayName ?? '选择班级' }}</h2>
            <p>学生清单由班级授权和学生授权归属的交集生成。</p>
          </div>
          <el-select
            :model-value="selectedClass === null ? undefined : classIdOf(selectedClass.classRef)"
            placeholder="选择班级"
            @change="selectClass"
          >
            <el-option
              v-for="item in classOptions"
              :key="item.classRef"
              :label="`${item.displayName} · ${item.learnerCount} 人`"
              :value="classIdOf(item.classRef)"
            />
          </el-select>
        </div>

        <template v-if="selectedClass !== null">
          <el-input
            v-model="rosterKeyword"
            aria-label="按学生姓名筛选"
            clearable
            placeholder="输入学生姓名筛选"
          />
          <p class="roster-count">显示 {{ filteredRoster.length }} / {{ classRoster.length }} 名授权学生</p>
          <section v-if="classRoster.length === 0" class="roster-list-state">
            当前班级没有同时出现在授权学生清单中的学生。
          </section>
          <section v-else-if="filteredRoster.length === 0" class="roster-list-state">
            没有匹配姓名的学生。
          </section>
          <section v-else class="roster-list" aria-label="授权学生名册">
            <article v-for="learner in filteredRoster" :key="learner.learnerRef" class="roster-item">
              <div>
                <strong>{{ learner.displayName }}</strong>
                <small>{{ assignmentNames(learner) }}</small>
              </div>
              <el-button type="primary" plain @click="selectLearner(learnerIdOf(learner.learnerRef))">
                查看学情
              </el-button>
            </article>
          </section>
        </template>
      </section>

      <section class="worklist-panel">
        <div class="worklist-heading">
          <div>
            <span class="context-label">班级优先级</span>
            <h2>先关注谁</h2>
            <p>由已授权学习画像聚合，不展示私密对话或原始证据。</p>
          </div>
        </div>

        <section v-if="selectedClass === null" class="worklist-state">
          该班级不在当前授权范围内，系统未读取学习工作清单。
        </section>
        <section v-else-if="worklistState === 'loading'" class="worklist-state">
          <el-skeleton :rows="2" animated />
        </section>
        <section v-else-if="worklistState === 'failed'" class="worklist-state">
          工作清单暂时无法加载。
          <el-button link type="primary" @click="refreshWorklist">重新加载</el-button>
        </section>
        <section v-else class="worklist-list">
          <button
            v-for="item in worklistResult?.learners ?? []"
            :key="item.learnerRef"
            class="worklist-item"
            type="button"
            @click="selectLearner(learnerIdOf(item.learnerRef))"
          >
            <span>
              <strong>{{ item.displayName }}</strong>
              <small>{{ attentionLabel(item.attention) }}</small>
            </span>
            <span class="worklist-counts">
              强化 {{ item.stages.needsReinforcement }} ·
              阐述 {{ item.stages.awaitingTeachback }} ·
              稳定 {{ item.stages.stableMastery }}
            </span>
          </button>
        </section>
      </section>

      <section v-if="studentId !== null && selectedLearner === null" class="roster-state">
        <div class="guide-icon">🔒</div>
        <h2>无法查看该学生</h2>
        <p>该学生不在你当前的授权清单中，系统未发起画像请求。</p>
      </section>

      <section v-else-if="selectedLearner === null" class="selection-guide">
        <div class="guide-icon">👥</div>
        <h2>请先选择一名学生</h2>
        <p>选择后才会读取该学生的证据化学习摘要。</p>
      </section>

      <template v-else>
      <section class="student-context">
        <div>
          <span class="context-label">当前学生</span>
          <h2>{{ selectedLearner.displayName }}</h2>
          <p>{{ assignmentNames(selectedLearner) }}</p>
        </div>
      </section>

      <LearningInsightCard :state="insightState" />
      <div v-if="insightState.status === 'failed'" class="retry-row">
        <el-button type="primary" plain @click="refreshInsight">重新加载画像</el-button>
      </div>
      <p class="privacy-note">
        这里只展示任课范围内的学习摘要，不包含学生私密对话或原始学习证据。
      </p>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import {
  createAuthorizedLearningLearnerListResource,
  createAuthorizedTeachingClassListResource,
  createLearningInsightPageResource,
  createTeacherWorklistResource,
} from '@/modules/learning-insight'

type LearnerOption = {
  readonly learnerRef: string
  readonly displayName: string
  readonly assignments: readonly { readonly classRef: string; readonly className: string }[]
}

const route = useRoute()
const router = useRouter()
const {
  state: rosterResourceState,
  refresh: loadRoster,
} = createAuthorizedLearningLearnerListResource(
  () => learningInsightHttpAdapter.listAuthorizedLearners(),
)
const rosterState = computed(() => rosterResourceState.value.status)
const learners = computed(() => rosterResourceState.value.status === 'loaded'
  ? rosterResourceState.value.result.learners
  : [])
const {
  state: classResourceState,
  refresh: loadClasses,
} = createAuthorizedTeachingClassListResource(
  () => learningInsightHttpAdapter.listAuthorizedClasses(),
)
const classState = computed(() => classResourceState.value.status)
const classOptions = computed(() => classResourceState.value.status === 'loaded'
  ? classResourceState.value.result.classes
  : [])

const requestedClassId = computed(() => {
  const raw = Array.isArray(route.query.classId)
    ? route.query.classId[0]
    : route.query.classId
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : null
})
const selectedClass = computed(() => {
  if (requestedClassId.value === null) return classOptions.value[0] ?? null
  return classOptions.value.find(item => classIdOf(item.classRef) === requestedClassId.value) ?? null
})
const rosterKeyword = ref('')
const classRoster = computed(() => selectedClass.value === null
  ? []
  : learners.value.filter(learner => learner.assignments.some(
    assignment => assignment.classRef === selectedClass.value?.classRef,
  )))
const filteredRoster = computed(() => {
  const keyword = rosterKeyword.value.trim().toLocaleLowerCase('zh-Hans-CN')
  if (!keyword) return classRoster.value
  return classRoster.value.filter(learner => learner.displayName.toLocaleLowerCase('zh-Hans-CN').includes(keyword))
})
const {
  state: worklistResourceState,
  refresh: refreshWorklist,
} = createTeacherWorklistResource(() => {
  const currentClass = selectedClass.value
  if (currentClass === null) return Promise.reject(new Error('missing authorized class'))
  const classId = classIdOf(currentClass.classRef)
  if (classId === null) return Promise.reject(new Error('invalid authorized class'))
  return learningInsightHttpAdapter.readTeacherWorklist(classId)
})
const worklistState = computed(() => worklistResourceState.value.status)
const worklistResult = computed(() => worklistResourceState.value.status === 'loaded'
  ? worklistResourceState.value.result
  : null)

const studentId = computed(() => {
  const raw = Array.isArray(route.query.studentId)
    ? route.query.studentId[0]
    : route.query.studentId
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : null
})

const selectedLearner = computed(() => studentId.value === null
  ? null
  : classRoster.value.find(learner => learner.learnerRef === `student:${studentId.value}`) ?? null)

const {
  state: insightState,
  refresh: refreshInsight,
} = createLearningInsightPageResource(() => {
  const learner = selectedLearner.value
  if (learner === null) {
    return Promise.reject(new Error('missing student'))
  }
  const learnerId = learnerIdOf(learner.learnerRef)
  return learningInsightHttpAdapter.read({ role: 'teacher', learnerId })
})

watch(selectedLearner, learner => {
  if (learner !== null) refreshInsight()
}, { immediate: true })

watch(selectedClass, currentClass => {
  if (currentClass !== null) refreshWorklist()
}, { immediate: true })

onMounted(loadRosterAndClasses)

function loadRosterAndClasses() {
  loadRoster()
  loadClasses()
}

function selectLearner(learnerId: number) {
  const { studentName: _ignoredStudentName, ...query } = route.query
  void router.replace({
    name: 'TeacherAnalytics',
    query: { ...query, studentId: String(learnerId) },
  })
}

function selectClass(classId: number) {
  const { studentId: _ignoredStudentId, studentName: _ignoredStudentName, ...query } = route.query
  void router.replace({
    name: 'TeacherAnalytics',
    query: { ...query, classId: String(classId) },
  })
}

function learnerIdOf(learnerRef: string): number {
  return Number(learnerRef.slice('student:'.length))
}

function classIdOf(classRef: string): number | null {
  const value = Number(classRef.slice('class:'.length))
  return classRef === `class:${value}` && Number.isSafeInteger(value) && value > 0 ? value : null
}

function assignmentNames(learner: LearnerOption): string {
  return [...new Set(learner.assignments.map(item => item.className))].join('、')
}

function attentionLabel(attention: 'needs_reinforcement' | 'awaiting_teachback' | 'insufficient_data' | 'none'): string {
  if (attention === 'needs_reinforcement') return '需要强化'
  if (attention === 'awaiting_teachback') return '等待思路阐述'
  if (attention === 'insufficient_data') return '证据积累中'
  return '当前无需优先跟进'
}
</script>

<style scoped>
.teacher-analytics-page { max-width: 960px; }
.roster-state, .selection-guide { padding: 48px 24px; border: 1px dashed var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); text-align: center; }
.guide-icon { font-size: 40px; }
.roster-state h2, .selection-guide h2 { margin: var(--space-md) 0 var(--space-xs); color: var(--color-text-primary); font-size: var(--font-size-lg); }
.roster-state p, .selection-guide p { margin: 0 0 var(--space-lg); color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.roster-panel { margin-bottom: var(--space-lg); padding: var(--space-lg); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); }
.roster-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-md); }
.roster-heading h2 { margin: 2px 0 0; color: var(--color-text-primary); font-size: var(--font-size-lg); }
.roster-heading p, .roster-count { margin: 4px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-xs); line-height: 1.6; }
.roster-heading :deep(.el-select) { width: min(240px, 45vw); }
.roster-list, .roster-list-state { margin-top: var(--space-md); }
.roster-list { display: grid; gap: var(--space-sm); }
.roster-list-state { color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.roster-item { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); padding: var(--space-sm) var(--space-md); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg-page); }
.roster-item strong, .roster-item small { display: block; }
.roster-item small { margin-top: 2px; color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.worklist-panel { margin-bottom: var(--space-lg); padding: var(--space-lg); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); }
.worklist-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-md); }
.worklist-heading h2 { margin: 2px 0 0; color: var(--color-text-primary); font-size: var(--font-size-lg); }
.worklist-heading p { margin: 4px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.worklist-heading :deep(.el-select) { width: min(240px, 45vw); }
.worklist-state { padding: var(--space-md) 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.worklist-list { display: grid; gap: var(--space-sm); }
.worklist-item { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); width: 100%; padding: var(--space-sm) var(--space-md); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg-page); color: inherit; text-align: left; cursor: pointer; }
.worklist-item:hover { border-color: var(--color-primary); }
.worklist-item strong, .worklist-item small { display: block; }
.worklist-item small, .worklist-counts { color: var(--color-text-secondary); font-size: var(--font-size-xs); line-height: 1.6; }
.student-context { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-xl); padding: var(--space-md) var(--space-lg); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); }
.context-label { color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.student-context h2 { margin: 2px 0 0; color: var(--color-text-primary); font-size: var(--font-size-lg); }
.student-context p { margin: 4px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.retry-row { margin-top: var(--space-md); text-align: right; }
.privacy-note { margin: var(--space-md) 0 0; color: var(--color-text-secondary); font-size: var(--font-size-xs); line-height: 1.6; }

@media (max-width: 600px) {
  .roster-panel, .worklist-panel { padding: var(--space-md); }
  .roster-heading, .worklist-heading, .worklist-item, .roster-item { align-items: flex-start; flex-direction: column; }
  .roster-heading :deep(.el-select) { width: 100%; }
  .student-context { align-items: flex-start; padding: var(--space-md); }
  .selection-guide { padding: 40px 16px; }
}
</style>
