import { readonly, ref, type DeepReadonly, type Ref } from 'vue'

export type LearningInsightStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'

export type LearningInsightProjection = {
  status: 'insufficient_data' | 'observed'
  freshness: 'current' | 'updating'
  knowledgePoints: Array<{ stage: LearningInsightStage }>
}

export type LearningInsightSummary = {
  state: 'insufficient_data' | 'observed'
  title: string
  description: string
  freshnessLabel: '画像更新中' | null
  groups: Array<{
    stage: LearningInsightStage
    label: string
    count: number
  }>
}

export type LearningInsightViewState =
  | { status: 'loading' }
  | { status: 'loaded'; summary: LearningInsightSummary }
  | { status: 'failed' }

export type LearningInsightPageResource = {
  state: DeepReadonly<Ref<LearningInsightViewState>>
  load<TPage>(loadPage: () => Promise<TPage>): Promise<TPage>
}

const visibleStages = [
  { stage: 'needs_reinforcement', label: '需要强化' },
  { stage: 'awaiting_teachback', label: '等待思路阐述' },
  { stage: 'initial_mastery', label: '初步掌握' },
  { stage: 'insufficient_data', label: '证据积累中' },
] as const

export function createLearningInsightPageResource(
  loadInsight: () => Promise<LearningInsightProjection>,
): LearningInsightPageResource {
  const state = ref<LearningInsightViewState>({ status: 'loading' })
  let loadRun = 0

  return {
    state: readonly(state),
    load<TPage>(loadPage: () => Promise<TPage>): Promise<TPage> {
      const currentRun = ++loadRun
      state.value = { status: 'loading' }
      try {
        void loadInsight().then(
          projection => {
            if (currentRun !== loadRun) return
            state.value = { status: 'loaded', summary: summarizeLearningInsight(projection) }
          },
          () => {
            if (currentRun !== loadRun) return
            state.value = { status: 'failed' }
          },
        )
      } catch {
        state.value = { status: 'failed' }
      }
      return loadPage()
    },
  }
}

export function summarizeLearningInsight(
  projection: LearningInsightProjection,
): LearningInsightSummary {
  const freshnessLabel = projection.freshness === 'updating' ? '画像更新中' : null

  if (projection.status === 'insufficient_data') {
    return {
      state: 'insufficient_data',
      title: '学习画像正在积累',
      description: '完成微测、订正或思路阐述后，这里会显示有证据的学习状态',
      freshnessLabel,
      groups: [],
    }
  }

  return {
    state: 'observed',
    title: '学习画像',
    description: '依据已记录的作答、订正和思路阐述更新',
    freshnessLabel,
    groups: visibleStages.flatMap(({ stage, label }) => {
      const count = projection.knowledgePoints.filter(item => item.stage === stage).length
      return count > 0 ? [{ stage, label, count }] : []
    }),
  }
}
