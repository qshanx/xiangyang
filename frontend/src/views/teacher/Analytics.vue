<template>
  <div class="teacher-analytics-page">
    <PageHeader title="学情分析" description="查看授权范围内学生的证据化学习画像" />

    <section v-if="rosterState === 'loading'" class="roster-state">
      <el-skeleton :rows="3" animated />
    </section>

    <section v-else-if="rosterState === 'failed'" class="roster-state">
      <div class="guide-icon">⚠️</div>
      <h2>授权学生清单暂时无法加载</h2>
      <p>页面不会尝试读取未经确认的学生画像。</p>
      <el-button type="primary" @click="loadRoster">重新加载清单</el-button>
    </section>

    <section v-else-if="learners.length === 0" class="roster-state">
      <div class="guide-icon">👥</div>
      <h2>暂无可查看的学生</h2>
      <p>只有在职教师担任班主任的活跃班级学生会出现在这里。</p>
    </section>

    <template v-else>
      <section class="worklist-panel">
        <div class="worklist-heading">
          <div>
            <span class="context-label">班级优先级</span>
            <h2>先关注谁</h2>
            <p>由已授权学习画像聚合，不展示私密对话或原始证据。</p>
          </div>
          <el-select
            :model-value="selectedClass?.id"
            placeholder="选择班级"
            @change="selectClass"
          >
            <el-option
              v-for="item in classOptions"
              :key="item.id"
              :label="item.name"
              :value="item.id"
            />
          </el-select>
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

      <section class="learner-selector">
        <label for="teacher-learning-student">选择任课学生</label>
        <el-select
          id="teacher-learning-student"
          :model-value="studentId ?? undefined"
          placeholder="请选择学生"
          filterable
          @change="selectLearner"
        >
          <el-option
            v-for="learner in learners"
            :key="learner.learnerRef"
            :label="`${learner.displayName} · ${assignmentNames(learner)}`"
            :value="learnerIdOf(learner.learnerRef)"
          />
        </el-select>
        <p>清单由服务端根据当前班主任关系生成，不依赖页面传入的姓名。</p>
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
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import {
  createAuthorizedLearningLearnerListResource,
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
const classOptions = computed(() => {
  const classes = new Map<number, { id: number; name: string }>()
  for (const learner of learners.value) {
    for (const assignment of learner.assignments) {
      const id = classIdOf(assignment.classRef)
      if (id !== null) classes.set(id, { id, name: assignment.className })
    }
  }
  return [...classes.values()].sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'))
})

const requestedClassId = computed(() => {
  const raw = Array.isArray(route.query.classId)
    ? route.query.classId[0]
    : route.query.classId
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : null
})
const selectedClass = computed(() => {
  if (requestedClassId.value === null) return classOptions.value[0] ?? null
  return classOptions.value.find(item => item.id === requestedClassId.value) ?? null
})
const {
  state: worklistResourceState,
  refresh: refreshWorklist,
} = createTeacherWorklistResource(() => {
  const currentClass = selectedClass.value
  if (currentClass === null) return Promise.reject(new Error('missing authorized class'))
  return learningInsightHttpAdapter.readTeacherWorklist(currentClass.id)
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
  : learners.value.find(learner => learner.learnerRef === `student:${studentId.value}`) ?? null)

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

onMounted(loadRoster)

function selectLearner(learnerId: number) {
  const { studentName: _ignoredStudentName, ...query } = route.query
  void router.replace({
    name: 'TeacherAnalytics',
    query: { ...query, studentId: String(learnerId) },
  })
}

function selectClass(classId: number) {
  void router.replace({
    name: 'TeacherAnalytics',
    query: { ...route.query, classId: String(classId) },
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
.learner-selector { display: grid; grid-template-columns: minmax(140px, 180px) minmax(220px, 1fr); align-items: center; gap: var(--space-sm) var(--space-md); margin-bottom: var(--space-lg); padding: var(--space-lg); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); }
.learner-selector label { color: var(--color-text-primary); font-weight: 600; }
.learner-selector p { grid-column: 2; margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-xs); line-height: 1.6; }
.learner-selector :deep(.el-select) { width: 100%; }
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
  .learner-selector { grid-template-columns: 1fr; padding: var(--space-md); }
  .learner-selector p { grid-column: 1; }
  .worklist-panel { padding: var(--space-md); }
  .worklist-heading, .worklist-item { align-items: flex-start; flex-direction: column; }
  .worklist-heading :deep(.el-select) { width: 100%; }
  .student-context { align-items: flex-start; padding: var(--space-md); }
  .selection-guide { padding: 40px 16px; }
}
</style>
