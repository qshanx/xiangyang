<template>
<div class="practice-page">
    
    <div v-if="loading" class="loading">
<StudentPageHeader title="练习历史" description="查看所有练习记录和正确率变化" />
加载中...</div>

    <template v-else-if="records.length === 0">
      <div class="empty">
        <p>暂无练习记录</p>
        <router-link to="/student/courses" class="empty-btn">去课程页开始学习</router-link>
      </div>
    </template>

    <template v-else>
      <div class="summary-row">
        <div class="summary-card">
          <span class="summary-num">{{ summary.totalPractices }}</span>
          <span class="summary-label">练习次数</span>
        </div>
        <div class="summary-card">
          <span class="summary-num">{{ summary.totalQuestions }}</span>
          <span class="summary-label">总题数</span>
        </div>
        <div class="summary-card">
          <span class="summary-num">{{ summary.accuracy }}%</span>
          <span class="summary-label">平均正确率</span>
        </div>
      </div>

      <div class="record-list">
        <div class="record-card" v-for="r in records" :key="r.id">
          <div class="record-header" @click="toggleDetail(r.id)">
            <div class="record-info">
              <span class="record-date">{{ r.recordDate }} {{ r.recordTime }}</span>
              <span class="record-course">{{ r.courseName }} · {{ r.lessonTitle }}</span>
            </div>
            <div class="record-stats">
              <span class="record-count">{{ r.total }}题</span>
              <span class="record-correct">正确{{ r.correct }}</span>
              <span class="record-accuracy" :class="r.accuracy >= 60 ? 'good' : 'low'">{{ r.accuracy }}%</span>
              <span class="record-arrow">{{ expandedId === r.id ? '▲' : '▼' }}</span>
            </div>
          </div>
          <div v-if="expandedId === r.id" class="record-detail">
            <div class="result-item" v-for="(res, i) in r.results" :key="i"
              :class="res.isCorrect ? 'item-correct' : 'item-wrong'">
              <div class="result-q">{{ i+1 }}. {{ res.title }}</div>
              <div class="result-tags">
                <span class="tag-result" :class="res.isCorrect ? 'tag-correct' : 'tag-wrong'">
                  {{ res.isCorrect ? '✅ 正确' : '❌ 错误' }}
                </span>
              </div>
              <div v-if="!res.isCorrect" class="result-answers">
                你的答案：{{ res.userAnswer }} · 正确答案：{{ res.correctAnswer }}
              </div>
              <div class="result-analysis">{{ res.analysis }}</div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import request from '@/api/request'
import { ElMessage } from 'element-plus'

const router = useRouter()
const records = ref<any[]>([])
const loading = ref(true)
const expandedId = ref<number | null>(null)
const summary = reactive({ totalPractices: 0, totalQuestions: 0, accuracy: 0 })

function toggleDetail(id: number) {
  expandedId.value = expandedId.value === id ? null : id
}

async function loadHistory() {
  loading.value = true
  try {
    const res = await request.get('/student/practice-history')
    const data = res?.data || res || {}
    records.value = data.records || []
    summary.totalPractices = data.totalPractices || 0
    summary.totalQuestions = data.totalQuestions || 0
    summary.accuracy = data.accuracy || 0
  } catch {
    ElMessage.error('加载失败')
  }
  loading.value = false
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/student/dashboard')
}

onMounted(() => { loadHistory() })
</script>

<style scoped>
.practice-page { max-width: 900px; }
.page-header { margin-bottom: var(--space-md); display: flex; align-items: center; gap: var(--space-md); }
.page-header h2 { font-size: var(--font-size-xl); margin: 0; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 14px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); white-space: nowrap; transition: all var(--transition-fast); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }

.summary-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-md); margin-bottom: var(--space-xl); }
.summary-card { background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); text-align: center; box-shadow: var(--shadow-sm); }
.summary-num { display: block; font-size: 28px; font-weight: bold; color: var(--color-primary); line-height: 1.2; }
.summary-label { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; }

.record-card { background: var(--color-bg-card); border-radius: var(--radius-lg); margin-bottom: var(--space-sm); box-shadow: var(--shadow-sm); overflow: hidden; }
.record-header { display: flex; justify-content: space-between; align-items: center; padding: var(--space-md) var(--space-lg); cursor: pointer; transition: background 0.2s; }
.record-header:hover { background: var(--color-bg); }
.record-info { display: flex; flex-direction: column; gap: 2px; }
.record-date { font-size: 13px; color: var(--color-text-primary); font-weight: 500; }
.record-course { font-size: 12px; color: var(--color-text-secondary); }
.record-stats { display: flex; align-items: center; gap: 10px; }
.record-count { font-size: 13px; color: var(--color-text-regular); }
.record-correct { font-size: 12px; color: var(--color-text-secondary); }
.record-accuracy { font-size: 14px; font-weight: 600; padding: 2px 8px; border-radius: 8px; }
.record-accuracy.good { color: #52B87A; background: #F0FAF4; }
.record-accuracy.low { color: #F56C6C; background: #FEF0F0; }
.record-arrow { font-size: 10px; color: var(--color-text-placeholder); margin-left: 4px; }

.record-detail { border-top: 1px solid var(--color-border-light); padding: var(--space-md) var(--space-lg); }
.result-item { padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-border-light); }
.result-item:last-child { border-bottom: none; }
.result-q { font-size: 14px; color: var(--color-text-primary); margin-bottom: 6px; }
.result-tags { margin-bottom: 6px; }
.tag-result { font-size: 12px; font-weight: 500; }
.tag-correct { color: #52B87A; }
.tag-wrong { color: #F56C6C; }
.result-answers { font-size: 12px; color: var(--color-text-secondary); margin-bottom: 6px; }
.result-analysis { font-size: 12px; color: var(--color-text-secondary); background: var(--color-bg); padding: 8px 12px; border-radius: 6px; line-height: 1.6; }

.empty { text-align: center; padding: 80px 20px; color: var(--color-text-secondary); }
.empty p { font-size: 16px; margin-bottom: var(--space-md); }
.empty-btn { display: inline-block; padding: 8px 24px; background: var(--color-primary); color: #fff; border-radius: var(--radius-button); text-decoration: none; font-size: 14px; }
</style>
