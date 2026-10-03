<template>
  <section class="word-map" :class="{ 'has-study-mode': Boolean(studyLabel) }" aria-label="词书学习地图">
    <header><h2>单元学习地图</h2><span v-if="datasetId" class="demo-badge">演示数据</span></header>
    <p v-if="error" role="alert">{{ error }} <button @click="loadBook">重新读取</button></p>
    <p v-else-if="!book" role="status">正在读取单元进度…</p>
    <template v-else>
      <div v-if="!datasetId && unitCode" class="mobile-unit-action"><button class="practice" :disabled="!learnableUnitCodes?.includes(unitCode)" @click="$emit('study', unitCode)">{{ studyLabel || (activeUnitCode === unitCode ? '继续学习' : `学习${unit?.unit?.unitTitle || '本单元'}`) }}</button></div>
      <div class="map-overview">
        <svg v-if="book.units.length" viewBox="0 0 400 400" class="unit-wheel" aria-label="选择单元查看单词表现">
          <g v-for="(unit, index) in book.units" :class="{ dark: unit.score !== null && unit.score >= 80 }" :key="unit.unitCode" role="button" tabindex="0" :aria-label="`${unit.unitTitle}，最近表现 ${scoreText(unit.score)}，已练 ${unit.practicedWords}/${unit.wordCount} 词`" :aria-pressed="unitCode === unit.unitCode" @click="selectUnit(unit.unitCode)" @keydown.enter.prevent="selectUnit(unit.unitCode)" @keydown.space.prevent="selectUnit(unit.unitCode)">
            <path :d="sector(index, book.units.length)" :fill="color(unit.score)" :class="{ chosen: unitCode === unit.unitCode }" />
            <text :x="labelPoint(index, book.units.length)[0]" :y="labelPoint(index, book.units.length)[1] - 5" text-anchor="middle">{{ unit.unitTitle.replace(/第|单元/g, '') }}</text>
            <text :x="labelPoint(index, book.units.length)[0]" :y="labelPoint(index, book.units.length)[1] + 14" text-anchor="middle" class="slice-score">{{ scoreText(unit.score) }}</text>
          </g>
          <text x="200" y="187" text-anchor="middle" class="center-number">{{ book.practicedWords }}</text>
          <text x="200" y="215" text-anchor="middle" class="center-label">已练 / {{ book.wordCount }} 词</text>
        </svg>
        <div class="map-key">
          <h3>最近表现</h3>
          <ul><li v-for="item in legend" :key="item.label"><i :style="{ background: item.color }" />{{ item.label }}</li></ul>
          <details><summary>统计口径</summary><p>按每个单词、每个方向最近一次有效首次作答，计算独立正确比例。提示后正确、订正和未知帮助情况不算独立正确。灰色表示没有练习记录。</p></details>
          <div class="unit-shortcuts"><button v-for="unit in book.units" :key="unit.unitCode" :aria-pressed="unitCode === unit.unitCode" @click="selectUnit(unit.unitCode)">{{ unit.unitTitle }} <span>{{ unit.practicedWords }}/{{ unit.wordCount }}</span></button></div>
        </div>
      </div>
      <section v-if="unitCode" ref="unitDetail" class="unit-detail" aria-live="polite">
        <p v-if="unitError" role="alert">{{ unitError }} <button @click="loadUnit">重试</button></p>
        <p v-else-if="unitLoading">正在读取单词…</p>
        <template v-else-if="unit">
          <header><h3>{{ unit.unit.unitTitle }}</h3><span>已练 {{ unit.unit.practicedWords }} / {{ unit.unit.wordCount }} 词</span></header>
          <div class="direction-cards"><button v-for="item in unit.unit.directions" :key="item.direction" :aria-pressed="direction === item.direction" @click="direction = direction === item.direction ? '' : item.direction; page = 0; loadUnit()"><strong>{{ directionLabel(item.direction) }}</strong><span>{{ item.practiced ? `${item.independent}/${item.practiced} 独立正确` : !item.available ? '当前暂无审核题' : '尚未练习' }}</span><div class="direction-bar"><i :style="{ width: `${item.practiced ? item.independent/item.practiced*100 : 0}%` }" /></div><small v-if="item.practiced"><span>错误 {{ item.incorrect }}</span><span>提示后正确 {{ item.assisted }}</span><span>不会 {{ item.revealed }}</span><span>待确认 {{ item.unknown }}</span></small></button></div>
          <div v-if="!datasetId" class="unit-action"><button class="practice" :disabled="!learnableUnitCodes?.includes(unitCode)" @click="$emit('study', unitCode)">{{ studyLabel || (activeUnitCode === unitCode ? '继续学习' : '学习本单元') }}</button><p v-if="!learnableUnitCodes?.includes(unitCode)">{{ scope.lessons?.find(lesson => lesson.code === unitCode)?.locked ? '请先完成前面的单元。' : scope.lessons?.find(lesson => lesson.code === unitCode)?.contentPending ? '本单元教材词条待复核发布。' : '请先完成前面的单元。' }}</p></div>
          <div class="word-toolbar"><label>查找单词 <input v-model="search" type="search" placeholder="输入英文" @input="page = 0; loadUnit()" /></label></div>
          <div class="word-layout" :class="{ 'show-history': selectedWord }">
            <div ref="wordList" class="word-list"><p v-if="!unit.items.length">这个范围没有练习记录。</p><div class="word-grid"><button v-for="word in unit.items" :key="word.wordId" :aria-pressed="selectedWord?.wordId === word.wordId" @click="selectWord(word)"><i :style="{ background: color(word.score) }" /><strong>{{ word.word }}</strong><span>{{ word.errors ? `错过 ${word.errors} 次` : word.score === null ? '未练习' : scoreText(word.score) }}</span></button></div><nav class="pagination" aria-label="单词分页"><button :disabled="page === 0" @click="page--; loadUnit()">上一页</button><span>{{ page + 1 }} / {{ Math.max(1, Math.ceil(unit.total / 30)) }}</span><button :disabled="(page + 1) * 30 >= unit.total" @click="page++; loadUnit()">下一页</button></nav></div>
            <aside v-if="selectedWord" ref="historyDetail" class="word-history"><button class="history-back" @click="closeWord">← 返回单词</button><h3>{{ selectedWord.word }}</h3><div class="word-directions"><span v-for="(value, key) in selectedWord.directions" :key="key">{{ directionLabel(String(key)) }}：{{ outcomeLabel(String(value)) }}</span></div><p v-if="historyError" role="alert">{{ historyError }}</p><p v-else-if="historyLoading">正在读取作答…</p><p v-else-if="!history?.items.length">暂无作答记录。</p><ol v-else class="attempts"><li v-for="attempt in history.items" :key="attempt.id"><header><strong>{{ directionLabel(attempt.direction) }} · {{ attempt.isRetry ? '订正' : '首次作答' }}</strong><time>{{ new Date(attempt.createdAt).toLocaleDateString('zh-CN') }}</time></header><span :class="['verdict', attempt.verdict]">{{ verdictLabel(attempt.verdict) }}{{ attempt.excluded ? '（内容已失效，不计统计）' : '' }}</span><p>你的答案：<b>{{ attempt.evidence?.submittedAnswer || (attempt.direction === 'context' ? `原始选项序号 ${attempt.answer}（选项文字未留存）` : attempt.answer) }}</b></p><p>参考答案：<b>{{ attempt.evidence?.correctAnswer || (attempt.direction === 'chinese_to_english' ? attempt.word : attempt.direction === 'context' ? '历史记录未保存当时的语境答案' : attempt.meaning) }}</b></p><p>{{ errorLabel(attempt.evidence?.errorType) }}</p><p v-if="attempt.evidence?.spellingDifference">第 {{ attempt.evidence.spellingDifference.position }} 个字符起：应为「{{ attempt.evidence.spellingDifference.expected || '无字符' }}」，写成「{{ attempt.evidence.spellingDifference.actual || '漏写' }}」</p><small>{{ attempt.evidence ? `提示 ${attempt.evidence.hintLevel}/3${attempt.evidence.answerExposed ? ' · 已见答案' : ''}` : '历史记录：提示使用情况未知' }}</small></li></ol><nav v-if="history" class="pagination" aria-label="作答分页"><button :disabled="historyPage === 0" @click="historyPage--; loadHistory()">较新记录</button><button :disabled="!history.hasMore" @click="historyPage++; loadHistory()">较早记录</button></nav></aside>
          </div>
        </template>
      </section>
      <p v-else-if="book.units.length === 0">当前教材还没有已发布单词。</p>
    </template>
  </section>
</template>
<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import request from '@/api/request'
const props = defineProps<{ scope: { grade: string; edition: string; volume: string; lessons?: { code: string; locked?: boolean; contentPending?: boolean }[] }; datasetId?: string; activeUnitCode?: string; selectedUnitCode?: string; studyLabel?: string; learnableUnitCodes?: string[] }>()
const emit = defineEmits<{ study: [unitCode: string]; select: [unitCode: string] }>()
const book = ref<any>(), unit = ref<any>(), history = ref<any>(), selectedWord = ref<any>(null), unitDetail = ref<HTMLElement | null>(null), wordList = ref<HTMLElement | null>(null), historyDetail = ref<HTMLElement | null>(null)
const error = ref(''), unitError = ref(''), historyError = ref(''), unitCode = ref(''), direction = ref(''), search = ref('')
const page = ref(0), historyPage = ref(0), unitLoading = ref(false), historyLoading = ref(false)
let bookRequest = 0, unitRequest = 0, historyRequest = 0
const legend = [{ label: '80–100% 独立正确', color: 'var(--color-vocab-independent)' }, { label: '60–79%', color: 'var(--color-vocab-developing)' }, { label: '40–59%', color: 'var(--color-vocab-practice)' }, { label: '低于 40%', color: 'var(--color-vocab-weak)' }, { label: '未练习', color: 'var(--color-vocab-unpracticed)' }]
function color(score: number | null) { return score === null ? legend[4].color : score >= 80 ? legend[0].color : score >= 60 ? legend[1].color : score >= 40 ? legend[2].color : legend[3].color }
function scoreText(score: number | null) { return score === null ? '未练' : `${score}%` }
function directionLabel(value: string) { return ({ english_to_chinese: '认义', chinese_to_english: '拼写', context: '语境' } as Record<string,string>)[value] || value }
function outcomeLabel(value: string) { return ({ independent: '独立正确', assisted: '提示后正确', incorrect: '需要巩固', revealed: '不会', unknown: '待确认' } as Record<string,string>)[value] || value }
function verdictLabel(value: string) { return ({ correct: '正确', incorrect: '错误', partial: '部分正确', uncertain: '待确认', revealed: '查看答案' } as Record<string,string>)[value] || value }
function errorLabel(value: string) { return ({ spelling_mismatch: '拼写与参考答案不一致', choice_mismatch: '选择了不同的释义或语境选项', meaning_mismatch: '释义与参考答案不一致', revealed: '这次选择了查看答案' } as Record<string,string>)[value] || '' }
function point(angle: number, radius: number) { return [200 + Math.cos(angle) * radius, 200 + Math.sin(angle) * radius] }
function labelPoint(i: number, n: number) { return point(-Math.PI / 2 + (i + .5) * Math.PI * 2 / n, 143) }
function sector(i: number, n: number) { const a = -Math.PI / 2 + i * Math.PI * 2 / n + .015, b = -Math.PI / 2 + (i+1) * Math.PI * 2 / n - .015; const p = point(a, 190), q = point(b, 190), u = point(b, 91), v = point(a, 91); return `M${p} A190,190 0 ${b-a > Math.PI ? 1 : 0},1 ${q} L${u} A91,91 0 ${b-a > Math.PI ? 1 : 0},0 ${v} Z` }
function base() { return props.datasetId ? `/vocabulary-admin/demo/${props.datasetId}` : '/student/vocabulary/progress' }
function unwrap(value: any) { return value?.data ?? value }
function message(cause: any) { return cause?.response?.data?.message || '暂时无法读取，请重试' }
async function loadBook() { const seq = ++bookRequest; ++unitRequest; ++historyRequest; book.value = null; unit.value = null; selectedWord.value = null; error.value = ''; unitCode.value = ''; try { const value = unwrap(await request.get(props.datasetId ? `${base()}/progress` : base(), { params: { grade: props.scope.grade, edition: props.scope.edition, volume: props.scope.volume } })); if (seq !== bookRequest) return; book.value = value; const weakest = value.units.filter((item: any) => item.score !== null).sort((a: any, b: any) => a.score - b.score)[0] || value.units[0]; const selected = value.units.find((item: any) => item.unitCode === props.selectedUnitCode) || value.units.find((item: any) => item.unitCode === props.activeUnitCode) || weakest; if (selected) selectUnit(selected.unitCode, false) } catch (cause) { if (seq === bookRequest) error.value = message(cause) } }
function selectUnit(code: string, reveal = true) { unitCode.value = code; search.value = ''; direction.value = ''; page.value = 0; selectedWord.value = null; ++historyRequest; if (reveal) emit('select', code); void loadUnit().then(async () => { if (reveal && window.matchMedia('(max-width: 700px)').matches) { await nextTick(); unitDetail.value?.scrollIntoView({ block: 'start' }) } }) }
async function loadUnit() { const seq = ++unitRequest; unitLoading.value = true; unitError.value = ''; selectedWord.value = null; ++historyRequest; try { const value = unwrap(await request.get(`${base()}/units/${encodeURIComponent(unitCode.value)}`, { params: { grade: props.scope.grade, edition: props.scope.edition, volume: props.scope.volume, page: page.value, search: search.value, direction: direction.value || undefined } })); if (seq === unitRequest) unit.value = value } catch (cause) { if (seq === unitRequest) unitError.value = message(cause) } finally { if (seq === unitRequest) unitLoading.value = false } }
function selectWord(word: any) { selectedWord.value = word; historyPage.value = 0; void loadHistory(); if (window.matchMedia('(max-width: 700px)').matches) void nextTick(() => historyDetail.value?.scrollIntoView({ block: 'start' })) }
function closeWord() { selectedWord.value = null; if (window.matchMedia('(max-width: 700px)').matches) void nextTick(() => wordList.value?.scrollIntoView({ block: 'start' })) }
async function loadHistory() { const seq = ++historyRequest; historyLoading.value = true; historyError.value = ''; history.value = null; try { const value = unwrap(await request.get(`${base()}/words/${selectedWord.value.wordId}`, { params: { page: historyPage.value } })); if (seq === historyRequest) history.value = value } catch (cause) { if (seq === historyRequest) historyError.value = message(cause) } finally { if (seq === historyRequest) historyLoading.value = false } }
watch(() => [props.scope.grade, props.scope.edition, props.scope.volume, props.datasetId], loadBook, { immediate: true })
watch(() => props.selectedUnitCode, code => { if (code && code !== unitCode.value && book.value?.units.some((item: any) => item.unitCode === code)) selectUnit(code, false) })
</script>
<style scoped>
.word-map{display:grid;grid-template-columns:minmax(300px,390px) minmax(0,1fr);gap:24px;margin-top:24px;padding:28px;background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:20px;color:var(--color-text-primary)}
.word-map>header,.word-map>p{grid-column:1/-1}
header{display:flex;align-items:center;justify-content:space-between;gap:12px}
h2,h3,p{margin:0}h2{font-size:22px}h3{font-size:18px}
.demo-badge{padding:6px 10px;border-radius:8px;background:var(--color-primary-bg);color:var(--color-focus-ring);font-size:13px;white-space:nowrap}
.map-overview{grid-column:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:16px;position:sticky;top:80px;align-self:start;max-height:calc(100dvh - 220px);overflow-y:auto;scrollbar-width:thin}
.unit-wheel{display:block;width:100%;max-width:360px;margin:auto;overflow:visible}
.unit-wheel g{cursor:pointer;outline:none}
.unit-wheel path{stroke:var(--color-bg-card);stroke-width:2}
.unit-wheel g:focus path,.unit-wheel path.chosen{stroke:var(--color-text-primary);stroke-width:4}
.unit-wheel text{pointer-events:none;font-size:17px;font-weight:650;fill:var(--color-text-primary)}
.unit-wheel .dark text{fill:var(--color-bg-card)}
.unit-wheel .slice-score{font-size:15px}
.unit-wheel .center-number{font-size:40px;font-weight:700}
.unit-wheel .center-label{font-size:17px;font-weight:400}
.map-key{min-width:0;max-width:100%}.map-key h3{font-size:16px}.map-key ul{padding:0;list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:7px 10px;font-size:12px;margin:10px 0}
.map-key li{display:flex;gap:8px;align-items:center;line-height:1.4}
i{display:inline-block;width:12px;height:12px;border-radius:4px;flex-shrink:0}
.map-key details{font-size:13px;line-height:1.6;margin:12px 0}
summary{cursor:pointer;min-height:32px}
.unit-shortcuts{display:grid;grid-template-columns:1fr 1fr;gap:6px}
button,input{font:inherit}button{cursor:pointer;min-height:44px;background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:10px;padding:8px 12px;color:inherit}
button:disabled{opacity:.45;cursor:default}
button:focus-visible,input:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
button[aria-pressed=true]{border-color:var(--color-vocab-independent);background:var(--color-secondary-bg)}
.unit-shortcuts button{display:flex;justify-content:space-between;align-items:center;gap:5px;font-size:13px;text-align:left}
.unit-shortcuts span{color:var(--color-text-secondary)}
.unit-detail{grid-column:2;min-width:0;border-left:1px solid var(--color-border);padding-left:24px;align-self:start}
.unit-detail>header{flex-wrap:wrap}.unit-detail>header span{font-size:13px;color:var(--color-text-secondary)}
.direction-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:18px 0}
.direction-cards button{text-align:left;display:grid;gap:8px;align-content:start;padding:12px;min-width:0}
.direction-cards span{font-size:13px}.direction-cards small{display:grid;grid-template-columns:1fr;gap:2px 6px;font-size:11px;line-height:1.5}.direction-cards small span{font-size:inherit}
.direction-bar{height:6px;border-radius:4px;background:var(--color-vocab-unpracticed);overflow:hidden}
.direction-bar i{display:block;height:100%;background:var(--color-vocab-independent);border-radius:0}
.word-toolbar{display:flex;justify-content:space-between;gap:12px;margin:18px 0;align-items:center}
.word-toolbar label{display:flex;align-items:center;gap:10px;font-size:14px}
.word-toolbar input{width:150px;min-height:44px;border:1px solid var(--color-control-border);border-radius:8px;padding:8px}
.practice{background:var(--color-primary);color:var(--color-text-on-bright)}
.mobile-unit-action{display:none}
.unit-action{display:flex;align-items:center;gap:12px;margin:18px 0}.unit-action .practice{flex:1;font-weight:700}.unit-action p{color:var(--color-text-secondary);font-size:13px}
.word-layout{display:grid;grid-template-columns:1fr;gap:18px;min-width:0}
.word-layout.show-history{grid-template-columns:minmax(0,1fr) minmax(230px,1fr)}
.word-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
.word-grid button{text-align:left;display:grid;grid-template-columns:12px minmax(0,1fr);gap:7px;align-items:center;min-width:0}
.word-grid strong{overflow-wrap:anywhere}.word-grid span{grid-column:2;font-size:12px}
.pagination{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:18px;font-size:12px}
.word-history{padding:16px;background:var(--color-bg);border-radius:14px;min-width:0}
.history-back{margin-bottom:14px}.word-directions{display:grid;gap:5px;font-size:13px;margin:12px 0}
.attempts{list-style:none;padding:0;margin:0}.attempts li{padding:16px 0;border-top:1px solid var(--color-border);overflow-wrap:anywhere}
.attempts header{font-size:12px;flex-wrap:wrap}.attempts time{font-size:11px}
.attempts p{margin-top:8px;font-size:13px;line-height:1.5}.attempts small{display:block;margin-top:8px;color:var(--color-text-secondary)}
.verdict{display:inline-block;margin-top:8px;font-size:12px;color:var(--color-vocab-independent)}.verdict.incorrect,.verdict.partial{color:var(--color-danger)}
@media(max-width:1050px){.word-map{grid-template-columns:minmax(0,1fr);gap:18px}.map-overview{grid-column:1;position:static;max-height:none;overflow:visible}.unit-detail{grid-column:1;border-left:0;border-top:1px solid var(--color-border);padding:20px 0 0}.unit-wheel{max-width:320px}.map-key{max-width:680px;margin:auto;width:100%}}
@media(min-width:701px) and (max-width:1050px){.has-study-mode .mobile-unit-action{display:block;grid-column:1/-1}.has-study-mode .mobile-unit-action .practice{width:100%;font-weight:700}.has-study-mode .unit-detail .unit-action{display:none}}
@media(max-width:700px){.word-map{margin-top:16px;padding:16px;gap:14px;border-radius:14px}.mobile-unit-action{display:block;grid-column:1/-1}.mobile-unit-action .practice{display:block;width:100%;font-weight:700;background:var(--color-mobile-notebook-action,#326f5c);color:#fff}.unit-detail .unit-action{display:none}.unit-wheel{max-width:300px}.unit-wheel text{font-size:22px}.unit-wheel .slice-score{font-size:19px}.unit-wheel .center-label{font-size:19px}.map-key ul{font-size:12px}.unit-shortcuts{display:flex;width:100%;min-width:0;max-width:100%;overflow-x:auto;padding-bottom:4px}.unit-shortcuts button{min-width:96px;display:grid;gap:2px;font-size:13px;scroll-snap-align:start}.direction-cards{grid-template-columns:1fr;gap:8px}.direction-cards button{grid-template-columns:minmax(0,1fr) auto;gap:5px 10px}.direction-cards .direction-bar,.direction-cards small{grid-column:1/-1}.direction-cards small{font-size:12px;grid-template-columns:repeat(2,minmax(0,1fr))}.word-toolbar{align-items:stretch;flex-direction:column}.word-toolbar input{flex:1;min-width:0}.word-layout.show-history{grid-template-columns:1fr}.show-history .word-list{display:none}.word-history{padding:14px;min-height:calc(100dvh - 70px);scroll-margin-top:70px}.word-history h3{font-size:22px}.attempts p{font-size:14px}.verdict{font-size:14px}}
@media(max-width:360px){.word-map{padding:12px}.word-map h2{font-size:20px}.demo-badge{padding:4px 6px;font-size:12px}.unit-shortcuts button{min-width:84px;padding:8px;font-size:12px}.map-key ul{grid-template-columns:1fr 1fr;gap:5px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style>
