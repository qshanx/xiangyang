<template>
  <section class="learning-insight">
    <header class="insight-heading">
      <h3>🌱 学习画像</h3>
      <span v-if="state.status === 'loaded' && state.summary.freshnessLabel" class="insight-freshness">
        {{ state.summary.freshnessLabel }}
      </span>
    </header>

    <el-skeleton v-if="state.status === 'loading'" :rows="3" animated class="insight-surface" />
    <div v-else-if="state.status === 'failed'" class="insight-surface insight-fallback">
      学习画像暂时没有加载出来，其他学习数据不受影响。
    </div>
    <div v-else class="insight-surface">
      <h4>{{ state.summary.title }}</h4>
      <p>{{ state.summary.description }}</p>
      <p v-if="state.summary.evidenceNote" class="insight-evidence-note">{{ state.summary.evidenceNote }}</p>
      <div v-if="state.summary.groups.length > 0" class="insight-groups">
        <article v-for="group in state.summary.groups" :key="group.stage" :class="'insight-' + group.stage">
          <strong>{{ group.count }}</strong>
          <span>{{ group.label }}</span>
        </article>
      </div>
      <p v-else-if="state.summary.state === 'observed'" class="insight-empty">
        当前没有需要额外提示的学习阶段。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { DeepReadonly } from 'vue'
import type { LearningInsightViewState } from '@/modules/learning-insight'

defineProps<{
  state: DeepReadonly<LearningInsightViewState>
}>()
</script>

<style scoped>
.insight-heading { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-md); }
.insight-heading h3 { margin: 0; color: var(--color-text-primary); font-size: 16px; font-weight: 600; }
.insight-freshness { color: var(--color-warning); font-size: var(--font-size-xs); }
.insight-surface { min-height: 154px; padding: var(--space-md); background: var(--color-bg-card); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.insight-surface h4 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-sm); }
.insight-surface > p { margin: var(--space-xs) 0 var(--space-md); color: var(--color-text-secondary); font-size: var(--font-size-xs); line-height: 1.6; }
.insight-evidence-note { padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-bg-page); color: var(--color-text-secondary); }
.insight-groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: var(--space-sm); }
.insight-groups article { padding: var(--space-sm); border-radius: var(--radius-md); text-align: center; background: var(--color-bg-page); }
.insight-groups strong { display: block; font-size: var(--font-size-lg); }
.insight-groups span { display: block; margin-top: 2px; color: var(--color-text-secondary); font-size: var(--font-size-xs); }
.insight-needs_reinforcement strong { color: var(--color-danger); }
.insight-awaiting_teachback strong { color: var(--color-warning); }
.insight-initial_mastery strong { color: var(--color-success); }
.insight-stable_mastery strong { color: var(--color-success); }
.insight-insufficient_data strong { color: var(--color-text-secondary); }
.insight-fallback, .insight-empty { color: var(--color-text-secondary); font-size: var(--font-size-sm); line-height: 1.6; }
.insight-empty { margin-bottom: 0 !important; }

@media (max-width: 600px) {
  .insight-groups { grid-template-columns: 1fr; }
}
</style>
