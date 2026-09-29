<template><section v-if="loading || error || words.length" class="weak-vocabulary"><h3>针对性学习 · 单词</h3><p v-if="loading">正在读取薄弱单词…</p><p v-else-if="error" role="alert">{{ error }} <button @click="load">重试</button></p><template v-else><ul><li v-for="word in words.slice(0, 3)" :key="`${word.wordId}:${word.direction}`">{{ word.word }} <span>{{ label(word.direction) }}</span></li></ul><router-link :to="{ path: '/student/ai-teacher/vocabulary', query: { ...scope, from: 'today', targeted: '1' } }">练习这些薄弱单词 →</router-link></template></section></template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import request from '@/api/request'
const props = defineProps<{ scope: { grade: string; edition: string; volume: string } }>()
const words = ref<any[]>([]), loading = ref(false), error = ref(''); let version = 0
function label(d: string) { return ({ english_to_chinese: '认义', chinese_to_english: '拼写', context: '语境' } as Record<string,string>)[d] }
async function load() { const run = ++version; loading.value = true; error.value = ''; words.value = []; try { const response:any = await request.get('/student/vocabulary/weak-words', { params: props.scope }); if (run === version) words.value = (response.data ?? response).items } catch { if (run === version) error.value = '薄弱单词暂时无法读取' } finally { if (run === version) loading.value = false } }
watch(() => [props.scope.grade, props.scope.edition, props.scope.volume], load, { immediate: true })
</script>
<style scoped>.weak-vocabulary{margin-top:18px;padding:18px;border:1px solid var(--color-border);border-radius:16px;background:var(--color-bg-card)}h3{font-size:16px;margin:0}ul{display:flex;gap:12px;flex-wrap:wrap;list-style:none;padding:0}li{padding:7px 10px;background:var(--color-bg-secondary);border-radius:8px}li span{font-size:12px;color:var(--color-text-secondary);margin-left:6px}a{display:inline-flex;min-height:44px;align-items:center;color:var(--color-secondary-dark);font-weight:600}</style>
