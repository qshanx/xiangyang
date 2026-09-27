<template>
<PageHeader title="智能练习" description="根据你的练习数据推荐复习内容" />
  <button class="back-btn mobile-back-icon" aria-label="返回练习中心" @click="goBack">← 返回练习中心</button>
  <div class="smart-page">
    <div v-if="loading" class="loading">加载中...</div>

    <template v-else>
      <div v-if="items.length === 0" class="empty">
        <p>暂无智能推荐内容，请先完成同步练习</p>
      </div>

      <p class="recommend-summary" v-if="items.length > 0">共推荐 {{ items.length }} 个课时</p>

      <div class="smart-list">
        <div v-for="item in items" :key="item.lessonId" class="smart-card">
          <div class="sc-rate-row">
            <span class="sc-rate" :class="rateClass(item.accuracy)">{{ item.accuracy }}%</span>
            <span class="sc-reason">{{ item.reason }}</span>
          </div>
          <div class="sc-title">{{ item.lessonTitle }}</div>
          <div class="sc-meta">{{ item.courseName }} · {{ item.subjectName }}</div>
          <div class="sc-stats">
            <span>已练 <strong>{{ item.totalQuestions }}</strong> 题</span>
            <span>错 <strong class="wrong">{{ item.wrongCount }}</strong> 题</span>
            <span class="sc-avail">可练习 {{ item.availableQuestions }} 题</span>
          </div>
          <div class="sc-action">
            <button class="sc-btn" @click="startPractice(item)">开始练习 →</button>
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
const items = ref<any[]>([])

function rateClass(acc: number): string {
  if (acc < 40) return 'rate-danger'
  if (acc < 60) return 'rate-warn'
  return 'rate-ok'
}

function goBack() { router.push('/student/practice') }

function startPractice(item: any) {
  if (!item.availableQuestions || item.availableQuestions === 0) {
    ElMessage.info('该课时暂无可用练习题')
    return
  }
  router.push('/student/lesson/' + item.lessonId + '/practice?source=smart')
}

onMounted(async () => {
  loading.value = true
  try {
    const res: any = await request.get('/student/smart-practice')
    items.value = res.data || res || []
  } catch { items.value = [] }
  loading.value = false
})
</script>

<style scoped>
.smart-page { max-width: 900px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; color: var(--color-text-secondary); margin-bottom: var(--space-lg); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.recommend-summary { font-size: 13px; color: var(--color-text-secondary); margin-bottom: var(--space-md); }
.loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }
.empty { text-align: center; padding: 60px; color: var(--color-text-secondary); font-size: 14px; }

.smart-list { display: flex; flex-direction: column; gap: 10px; }
.smart-card { background: #fff; border-radius: 10px; padding: 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.sc-rate-row { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.sc-rate { width: 36px; height: 24px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: #fff; flex-shrink: 0; }
.rate-danger { background: #F56C6C; }
.rate-warn { background: #FFB400; }
.rate-ok { background: #5E9A0E; }
.sc-reason { font-size: 12px; color: var(--color-text-secondary); flex: 1; }
.sc-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); margin-bottom: 2px; }
.sc-meta { font-size: 12px; color: var(--color-text-secondary); margin-bottom: 6px; }
.sc-stats { display: flex; gap: 12px; font-size: 12px; color: var(--color-text-regular); margin-bottom: 10px; }
.sc-stats .wrong { color: #F56C6C; }
.sc-avail { color: var(--color-text-secondary); margin-left: auto; }
.sc-action { text-align: right; }
.sc-btn { padding: 7px 20px; background: linear-gradient(135deg, #FF9500, #FFB400); color: #fff; border: none; border-radius: 8px; font-size: 13px; cursor: pointer; }
.sc-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(255,184,77,0.4); }
</style>
