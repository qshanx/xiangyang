<template>
  <section v-if="summary?.nextReviewWrongId" class="review-home-card" aria-label="错题回顾" data-testid="wrong-question-review-home-card">
    <header>
      <h2>错题回顾</h2>
      <span>{{ summary.reviewDueCount }} 题待回顾</span>
    </header>
    <template v-if="summary.nextReview">
      <div class="review-question-title" v-html="renderRichMarkdown(summary.nextReview.title)" />
      <p>
        <time :datetime="summary.nextReview.correctionDate">{{ summary.nextReview.correctionDate }}</time> 订正
        · 第 {{ summary.nextReview.round }} 天回顾
        · {{ summary.nextReview.isDueToday ? '今天到期' : '已到期' }}（<time :datetime="summary.nextReview.dueDate">{{ summary.nextReview.dueDate }}</time>）
      </p>
    </template>
    <div class="review-home-actions">
      <router-link class="review-start" data-testid="wrong-question-review-home" :to="wrongQuestionReviewRoute(summary.nextReviewWrongId, 'home', mobile)">开始回顾</router-link>
      <router-link data-testid="wrong-question-review-all" :to="dueWrongQuestionReviewRoute">查看全部</router-link>
    </div>
  </section>
</template>

<script setup lang="ts">
import { dueWrongQuestionReviewRoute, wrongQuestionReviewRoute, type WrongQuestionSummary } from '@/modules/wrong-question-correction'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import 'katex/dist/katex.min.css'

defineProps<{ summary: WrongQuestionSummary | null; mobile?: boolean }>()
</script>

<style scoped>
.review-home-card { display:grid; gap:12px; padding:16px 18px; border:1px solid var(--color-border); border-radius:var(--radius-lg); background:var(--color-secondary-bg); color:var(--color-text-primary); }
.review-home-card header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px 12px; }
.review-home-card h2 { margin:0; font-size:18px; }
.review-home-card header span,.review-home-card > p { color:var(--color-text-secondary); font-size:14px; }
.review-home-card p { margin:0; line-height:1.55; }
.review-question-title { font-weight:600; overflow-wrap:anywhere; }
.review-question-title :deep(p) { margin:0; }
.review-home-actions { display:flex; flex-wrap:wrap; gap:6px 14px; }
.review-home-actions a { display:inline-flex; align-items:center; min-height:44px; padding:0 12px; border-radius:8px; color:var(--color-brand-ink); font-weight:650; text-decoration:none; }
.review-home-actions a:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:3px; }
.review-home-actions .review-start { background:var(--color-brand-ink); color:var(--color-bg-card); }
</style>
