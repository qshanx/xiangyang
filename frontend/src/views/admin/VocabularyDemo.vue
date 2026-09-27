<template><main class="vocabulary-demo"><header><router-link to="/teacher/vocabulary">← 教材词汇</router-link><h1>背单词</h1></header><p v-if="error" role="alert">{{ error }}</p><p v-else-if="loading">正在读取演示批次…</p><p v-else-if="!datasets.length">本账号尚无启用的演示数据。</p><template v-else><label>演示教材<select v-model="selected"><option v-for="item in datasets" :key="item.id" :value="item.id">{{ item.grade }} · {{ item.edition }} · {{ item.volume }}</option></select></label><VocabularyProgressMap v-if="dataset" :scope="dataset" :dataset-id="dataset.id" /></template></main></template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import request from '@/api/request'
import VocabularyProgressMap from '@/components/VocabularyProgressMap.vue'
const datasets = ref<any[]>([]), selected = ref(''), loading = ref(true), error = ref('')
const dataset = computed(() => datasets.value.find(item => item.id === selected.value))
onMounted(async () => { try { const response:any = await request.get('/vocabulary-admin/demo/datasets'); datasets.value = response.data ?? response; selected.value = datasets.value[0]?.id || '' } catch (cause:any) { error.value = cause?.response?.data?.message || '演示数据暂时无法读取' } finally { loading.value = false } })
</script>
<style scoped>.vocabulary-demo{max-width:1120px;margin:auto;padding:24px 16px 60px}h1{margin:18px 0 24px}label{display:flex;align-items:center;gap:12px;flex-wrap:wrap}select{font:inherit;padding:12px;max-width:100%;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card)}a{color:var(--color-text-secondary)}</style>
