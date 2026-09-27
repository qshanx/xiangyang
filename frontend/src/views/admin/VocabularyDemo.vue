<template>
  <AppMainLayout data-student-meadow data-student-garden :hide-navigation="true" class="vocabulary-preview-layout">
    <div class="vocabulary-preview">
      <header class="preview-header">
        <router-link to="/teacher/vocabulary" aria-label="返回教材词汇">← 返回</router-link>
        <span>学生视角 · 演示数据</span>
      </header>
      <main class="vocabulary-demo">
        <h1>背单词</h1>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else-if="loading">正在读取演示数据…</p>
        <p v-else-if="!datasets.length">本账号尚无启用的演示数据。</p>
        <template v-else>
          <label class="scope-label">教材范围
            <select v-model="selected"><option v-for="item in datasets" :key="item.id" :value="item.id">{{ item.grade }} · {{ item.edition }} · {{ item.volume }}</option></select>
          </label>
          <VocabularyProgressMap v-if="dataset" :scope="dataset" :dataset-id="dataset.id" />
        </template>
      </main>
    </div>
  </AppMainLayout>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppMainLayout from '@/layout/AppMainLayout.vue'
import request from '@/api/request'
import VocabularyProgressMap from '@/components/VocabularyProgressMap.vue'
const datasets = ref<any[]>([]), selected = ref(''), loading = ref(true), error = ref('')
const dataset = computed(() => datasets.value.find(item => item.id === selected.value))
onMounted(async () => { try { const response:any = await request.get('/vocabulary-admin/demo/datasets'); datasets.value = response.data ?? response; selected.value = datasets.value[0]?.id || '' } catch (cause:any) { error.value = cause?.response?.data?.message || '演示数据暂时无法读取' } finally { loading.value = false } })
</script>
<style scoped>
.vocabulary-preview-layout{--color-bg:#f7faf8;--color-bg-page:#f7faf8;background:var(--color-bg)}
.vocabulary-preview{min-height:100%;padding:24px 28px 64px}
.preview-header{display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1280px;margin:0 auto;color:var(--color-text-secondary);font-size:13px}
.preview-header a{display:inline-flex;align-items:center;min-height:44px;color:var(--color-text-secondary);text-decoration:none}
.preview-header a:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
.vocabulary-demo{width:100%;max-width:1280px;margin:0 auto}
h1{margin:12px 0 20px;font-size:28px;color:var(--color-text-primary)}
.scope-label{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:14px;color:var(--color-text-secondary)}
select{font:inherit;padding:10px 12px;max-width:100%;min-height:44px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary)}
@media(max-width:700px){.vocabulary-preview{padding:12px 14px 48px}.preview-header{font-size:12px}h1{margin:8px 0 16px;font-size:24px}.scope-label{display:grid;gap:8px}.scope-label select{width:100%}}
</style>
