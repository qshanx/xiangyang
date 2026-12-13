<template>
  <div class="sample-table" :class="kind">
    <div v-if="!reference" class="table-heading">
      <h3>{{ title }}</h3>
      <el-button text :icon="CopyDocument" @click="copyTable">复制表格</el-button>
    </div>
    <div ref="viewport" class="viewport" :tabindex="overflow ? 0 : undefined" @scroll="measure">
      <table :aria-label="title">
        <thead>
          <tr><th v-for="label in columns" :key="label" scope="col">{{ label }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row[0]">
            <th scope="row">{{ row[0] }}</th>
            <td v-for="(cell, i) in row.slice(1)" :key="i">
              <span v-if="kind === 'formula' && i === 0" v-html="renderRichInline(formulas[cell])" />
              <template v-else>{{ cell }}</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="overflow" class="scroll-controls">
      <span>左右滑动查看更多</span>
      <el-button v-if="kind === 'measures'" size="small" @click="jump">{{ end ? '回到开头' : '查看平均值' }}</el-button>
    </div>
    <details v-if="manual" open>
      <summary>浏览器未允许复制，可选中下方内容手动复制</summary>
      <textarea readonly aria-label="表格文本" :value="manual" @focus="selectText" />
    </details>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
import { renderRichInline } from '@/utils/richMarkdown'

const props = defineProps<{
  kind: 'measures' | 'words' | 'formula'
  reference: boolean
}>()
const tables = {
  measures: {
    title: '测量记录',
    columns: ['组别', '第一次', '第二次', '第三次', '最小值', '最大值', '平均值'],
    rows: [
      ['甲组', '12.30', '12.45', '12.60', '12.30', '12.60', '12.45'],
      ['乙组', '10.20', '10.50', '10.80', '10.20', '10.80', '10.50'],
    ],
  },
  words: {
    title: '常用词汇',
    columns: ['单词', '词性', '含义'],
    rows: [
      ['measure', 'v.', '测量'], ['unit', 'n.', '单位'], ['width', 'n.', '宽度'],
      ['average', 'n.', '平均值'], ['length', 'n.', '长度'], ['square', 'n.', '正方形'],
    ],
  },
  formula: {
    title: '常见公式',
    columns: ['图形', '面积', '单位'],
    rows: [['正方形', 'a²', '平方米'], ['长方形', 'ab', '平方米']],
  },
}
const formulas: Record<string, string> = { 'a²': '$a^2$', ab: '$ab$' }
const { title, columns, rows } = tables[props.kind]
const viewport = ref<HTMLDivElement>()
const overflow = ref(false)
const end = ref(false)
const manual = ref('')

function measure() {
  const box = viewport.value
  if (!box) return
  const limit = box.scrollWidth - box.clientWidth
  overflow.value = limit > 1
  end.value = box.scrollLeft >= limit - 0.75
}

const observer = new ResizeObserver(measure)
onMounted(() => {
  if (viewport.value) observer.observe(viewport.value)
})
onBeforeUnmount(() => observer.disconnect())

function jump() {
  const box = viewport.value
  if (box) box.scrollLeft = end.value ? 0 : box.scrollWidth
}

function selectText(event: FocusEvent) {
  (event.target as HTMLTextAreaElement).select()
}

async function copyTable() {
  const text = [columns, ...rows].map(row => row.join('\t')).join('\n')
  try {
    await navigator.clipboard.writeText(text)
    manual.value = ''
    ElMessage.success('已复制表格，可粘贴到电子表格')
  } catch {
    manual.value = text
  }
}
</script>

<style scoped>
.words { max-width: 458px; }
.table-heading, .scroll-controls { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.table-heading h3 { font-size: 16px; }
.table-heading .el-button { padding: 0 4px; font-size: 13px; color: var(--muted); }
.viewport { overflow-x: auto; scrollbar-width: thin; }
table { width: 100%; border-spacing: 0; font-variant-numeric: tabular-nums; font-size: 15px; }
tr > * { text-align: left; padding: 10px 9px; border-bottom: 1px solid var(--line); white-space: nowrap; }
tr > :first-child { padding-left: 0; }
tr > :last-child { padding-right: 2px; }
thead th { font-size: 14px; font-weight: 600; border-color: color-mix(in srgb, var(--ink) 12%, var(--line)); }
tbody th { font-weight: 400; }
.measures table { min-width: 410px; }
.measures tr > :not(:first-child) { text-align: right; }
.measures th:first-child { position: sticky; left: 0; background: var(--paper); }
.measures td:last-child, .words tbody th { font-weight: 620; }
.scroll-controls { font-size: 13px; color: var(--muted); margin-top: 8px; }
textarea { width: 100%; min-height: 95px; padding: 9px; font-size: 13px; }
@container (max-width: 500px) {
  tr > * { font-size: 14px; padding-inline: 5px; }
}
</style>
