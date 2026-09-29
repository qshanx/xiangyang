<template>
<PageHeader title="专项突破" description="针对薄弱知识点集中训练" />
  <button class="back-btn mobile-back-icon" aria-label="返回练习中心" @click="goBack">← 返回练习中心</button>
  <div class="special-page">
    <div v-if="loading" class="loading">加载中...</div>

    <template v-else>
      <div v-if="weakItems.length === 0" class="empty">
        <p>当前暂无明显薄弱项，可继续同步练习</p>
      </div>

      <div class="weak-list">
        <div v-for="item in weakItems" :key="item.lessonId" class="weak-card">
          <div class="wc-left">
            <div class="wc-rate" :class="rateClass(item.accuracy)">{{ item.accuracy }}%</div>
          </div>
          <div class="wc-body">
            <div class="wc-title">{{ item.lessonTitle }}</div>
            <div class="wc-meta">
              <span>{{ item.courseName }}</span>
              <span v-if="item.unitTitle"> · {{ item.unitTitle }}</span>
            </div>
            <div class="wc-stats">
              <span>已练 <strong>{{ item.totalQuestions }}</strong> 题</span>
              <span>错 <strong class="wrong">{{ item.wrongCount }}</strong> 题</span>
              <span class="wc-time" v-if="item.lastPractice">🕐 {{ formatDate(item.lastPractice) }}</span>
            </div>
          </div>
          <div class="wc-right">
            <button class="wc-btn" @click="startPractice(item)">开始突破 →</button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import request from '@/api/request'
import { ElMessage } from 'element-plus'

const router = useRouter()
const loading = ref(true)
const weakItems = ref<any[]>([])

function rateClass(acc: number): string {
  if (acc < 40) return 'rate-danger'
  if (acc < 60) return 'rate-warn'
  return 'rate-ok'
}

function formatDate(d: any): string {
  if (!d) return ''
  const dt = new Date(d)
  if (isNaN(dt.getTime())) return ''
  return String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0')
}

function goBack() { router.push('/student/practice') }

function startPractice(item: any) {
  if (!item.availableQuestions || item.availableQuestions === 0) {
    ElMessage.info('该课时暂无可用练习题')
    return
  }
  router.push('/student/lesson/' + item.lessonId + '/practice?source=special')
}

onMounted(async () => {
  loading.value = true
  try {
    const res: any = await request.get('/student/special-practice')
    const data = res.data || res
    weakItems.value = Array.isArray(data) ? data.filter((i: any) => i.accuracy < 60).slice(0, 20) : []
  } catch { weakItems.value = [] }
  loading.value = false
})
</script>

<style scoped>
.special-page { max-width: 900px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; color: var(--color-text-secondary); margin-bottom: var(--space-lg); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }
.empty { text-align: center; padding: 60px; color: var(--color-text-secondary); font-size: 14px; }

.weak-list { display: flex; flex-direction: column; gap: 8px; }
.weak-card { display: flex; align-items: center; gap: 14px; background: #fff; border-radius: 10px; padding: 14px 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.wc-left { width: 48px; text-align: center; }
.wc-rate { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: #fff; }
.rate-danger { background: #F56C6C; }
.rate-warn { background: #FFB400; }
.rate-ok { background: #5E9A0E; }
.wc-body { flex: 1; min-width: 0; }
.wc-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); }
.wc-meta { font-size: 12px; color: var(--color-text-secondary); margin: 2px 0 4px; }
.wc-stats { display: flex; gap: 10px; font-size: 12px; color: var(--color-text-regular); }
.wc-stats .wrong { color: #F56C6C; }
.wc-time { color: var(--color-text-secondary); margin-left: auto; }
.wc-btn { padding: 7px 18px; background: #FF9500; color: #fff; border: none; border-radius: 6px; font-size: 12px; cursor: pointer; white-space: nowrap; }
.wc-btn:hover { background: #FF7A00; }
</style>
