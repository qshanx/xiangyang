<script setup lang="ts">
import { computed } from 'vue'
import { ElButton } from 'element-plus'
import {
  reflectionRanges, reflectionStatusLabels,
  type ReflectionItem, type ReflectionRange, type ReflectionState,
} from '@/modules/wrong-question-reflection'
import { renderRichMarkdown } from '@/utils/richMarkdown'

const props = defineProps<{ range: ReflectionRange; state: ReflectionState }>()
const emit = defineEmits<{
  range: [range: ReflectionRange]
  practice: [id: number]
  preview: [id: number]
  back: []
  retry: []
}>()

const overview = computed(() => props.state.status === 'ready' ? props.state.overview : null)
const recommended = computed(() => overview.value?.items.find(item => item.id === overview.value?.recommendedId))
const sections = computed(() => [
  { key: 'review', title: '待复盘', items: overview.value?.items.filter(item => item.section === 'review') || [] },
  { key: 'history', title: props.range === 'today' ? '今天复习过' : '这段时间复习过', items: overview.value?.items.filter(item => item.section === 'history') || [] },
])
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
const displayDate = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' })

function reason(item: ReflectionItem) {
  switch (item.reason) {
    case 'repeated_wrong':
      return item.lastWrongAt && day.format(new Date(item.lastWrongAt)) === overview.value?.today
        ? '这道题今天重做又错'
        : '这段时间重做又错'
    case 'unpracticed': return '收录后还没重做过'
    case 'collected': return '这段时间收录的错题'
    case 'reviewed': return '查看已保存的复盘结果'
  }
}
</script>

<template>
  <section class="reflection" aria-labelledby="wrong-question-reflection-heading">
    <button type="button" class="back" @click="emit('back')">← 返回错题本</button>
    <h2 id="wrong-question-reflection-heading">复盘错题</h2>
    <div class="ranges" role="group" aria-label="复盘时间范围">
      <ElButton
        v-for="option in reflectionRanges"
        :key="option.value"
        native-type="button"
        :aria-pressed="range === option.value"
        :data-testid="'wrong-question-reflection-range-' + option.value"
        @click="emit('range', option.value)"
      >{{ option.label }}</ElButton>
    </div>

    <p v-if="state.status === 'loading'" class="notice" role="status">正在读取错题复盘…</p>
    <div v-else-if="state.status === 'failed'" class="notice" role="alert">
      <p>错题复盘暂时没有加载出来。</p>
      <ElButton native-type="button" @click="emit('retry')">重新加载</ElButton>
    </div>
    <template v-else>
      <div v-if="recommended" class="recommendation">
        <p>建议先做</p>
        <div class="stem" v-html="renderRichMarkdown(recommended.title || '题目内容暂缺')" />
        <p>{{ reason(recommended) }}</p>
        <ElButton native-type="button" class="primary" data-testid="wrong-question-reflection-recommended" @click="emit('practice', recommended.id)">自己试一次</ElButton>
      </div>

      <p v-if="!state.overview.items.length" class="notice" role="status">这个时间范围没有可复盘的错题或作答记录。可以试试切换时间范围。</p>
      <template v-for="section in sections" :key="section.key">
        <section v-if="section.items.length" class="results" :aria-label="section.title">
          <h3 :data-testid="section.key === 'history' ? 'wrong-question-reflection-history' : undefined">{{ section.title }}</h3>
          <ul>
            <li v-for="item in section.items" :key="item.id" :data-testid="'wrong-question-reflection-item-' + item.id">
              <div class="metadata">
                <span v-if="item.subject">{{ item.subject }} · </span>收录于
                <time :datetime="item.collectedAt">{{ displayDate.format(new Date(item.collectedAt)) }}</time>
                <template v-if="item.reason === 'repeated_wrong' && item.lastWrongAt">
                  · 再次答错于 <time :datetime="item.lastWrongAt">{{ displayDate.format(new Date(item.lastWrongAt)) }}</time>
                </template>
              </div>
              <div class="stem" v-html="renderRichMarkdown(item.title || '题目内容暂缺')" />
              <p v-if="item.latestReview" class="last-review">
                <strong>{{ reflectionStatusLabels[item.latestReview.status] }}</strong>
                <template v-if="item.latestReview.submittedAnswer"> · 本次作答 {{ item.latestReview.submittedAnswer }}</template>
              </p>
              <p v-else-if="item.reason === 'unpracticed'" class="last-review">{{ reason(item) }}</p>
              <div class="actions">
                <ElButton v-if="item.canPractice" native-type="button" data-testid="wrong-question-reflection-practice" @click="emit('practice', item.id)">自己试一次</ElButton>
                <ElButton native-type="button" text data-testid="wrong-question-reflection-preview" @click="emit('preview', item.id)">查看原题</ElButton>
              </div>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </section>
</template>

<style scoped>
.reflection { display:grid; gap:16px; min-width:0; }
.reflection h2,.reflection h3,.reflection p { margin:0; }
.reflection h2 { font-size:24px; }
.reflection h3 { font-size:18px; }
.back { justify-self:start; min-height:44px; padding:0 8px; border:0; background:transparent; color:var(--color-brand-ink); font:inherit; cursor:pointer; }
.back:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
.ranges,.actions { display:flex; flex-wrap:wrap; gap:8px; }
.ranges .el-button,.actions .el-button { min-height:44px; margin:0; }
.ranges .el-button[aria-pressed="true"] { color:var(--color-brand-ink); background:var(--color-secondary-bg); border-color:var(--color-brand-ink); }
.recommendation,.notice,.results li { display:grid; gap:9px; min-width:0; padding:16px; border:1px solid var(--color-border); border-radius:var(--radius-lg); background:var(--color-bg-card); }
.recommendation { background:var(--color-secondary-bg); }
.recommendation .primary,.notice .el-button { justify-self:start; min-height:44px; }
.results ul { display:grid; gap:8px; margin:10px 0 0; padding:0; list-style:none; }
.metadata,.last-review { color:var(--color-text-secondary); font-size:14px; }
.stem,.last-review { overflow-wrap:anywhere; }
.stem :deep(p) { margin:0; }
</style>
