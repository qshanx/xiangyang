<template>
  <main class="answer-preview app-main-layout" data-student-meadow data-student-garden :data-student-style="studentStyleTheme">
    <header>
      <div class="shell">
        <div class="row masthead">
          <div class="row brand">
            <img :src="logo" width="38" height="36" alt="" />
            <strong>向阳学习</strong>
            <span>AI 回答排版对照</span>
          </div>
          <div class="row tools">
            <el-segmented v-model="width" :options="widths" aria-label="回答栏宽度">
              <template #default="{ item }"><el-icon><component :is="item.icon" /></el-icon> {{ item.label }}</template>
            </el-segmented>
            <el-button text :icon="InfoFilled" @click="about = true">样稿说明</el-button>
          </div>
        </div>
        <nav aria-label="回答场景">
          <button v-for="(item, i) in scenarios" :key="item.id" :aria-pressed="i === index" @click="index = i">
            <el-icon><component :is="item.icon" /></el-icon>{{ item.name }}
          </button>
        </nav>
      </div>
    </header>

    <div class="shell workspace" :class="{ compact, solo: !paired }">
      <div class="row question">
        <div>
          <p><b>{{ scene.coach }}</b> · 示例提问</p>
          <PageHeader :title="scene.question" />
        </div>
        <el-segmented v-model="mode" :options="modes" aria-label="对照方式" />
      </div>

      <div class="panels">
        <section v-show="paired || mode === 'baseline'" :aria-label="showOriginal ? '03C 原图' : 'GPT 风格参考'">
          <div class="row panel-heading">
            <el-segmented v-model="reference" :options="references" aria-label="参照版本" />
            <el-button v-if="showOriginal" text :icon="FullScreen" @click="zoom = true">放大原图</el-button>
            <span v-else>示意稿</span>
          </div>
          <div v-if="showOriginal" class="response original" :class="{ garden: scene.coach === '学习教练' }">
            <button aria-label="查看回答原图" @click="zoom = true">
              <img :src="imageUrl" :alt="imageLabel" />
            </button>
          </div>
          <AnswerSample v-else :key="scene.id" :scene="scene.id" variant="reference" class="response" />
        </section>
        <section v-show="paired || mode === 'proposal'" aria-label="向阳优化稿">
          <div class="row panel-heading">
            <h2><el-icon><MagicStick /></el-icon>向阳优化稿</h2>
            <el-switch v-model="layoutOnly" aria-label="只换排版" inactive-text="只换排版" />
          </div>
          <AnswerSample :key="scene.id + layoutOnly" :scene="scene.id" :variant="layoutOnly ? 'layout' : 'proposal'" class="response" />
        </section>
      </div>

      <div class="row focus">
        <p aria-live="polite">
          <el-icon><View /></el-icon><b>对照重点</b>{{ layoutOnly && mode !== 'baseline' ? scene.layout : scene.focus }}
        </p>
        <div class="row pager">
          <span>{{ index + 1 }} / {{ scenarios.length }}</span>
          <el-button aria-label="上一例" :icon="Back" @click="step(-1)" />
          <el-button @click="step(1)">
            {{ index === scenarios.length - 1 ? '回到首例' : '下一例' }}<el-icon><Right /></el-icon>
          </el-button>
        </div>
      </div>
      <footer class="row">
        <span>原图取自 03C 本地合成测试，随栏宽缩放。问题按图拟写，优化稿和 GPT 风格参考均为设计示例。</span>
        <el-button link @click="criteria = true">看验收标准 <el-icon><ArrowRight /></el-icon></el-button>
      </footer>
    </div>

    <el-dialog v-model="zoom" :title="imageLabel" align-center :width="compact ? 416 : 810" destroy-on-close>
      <img :src="imageUrl" :alt="imageLabel" class="enlarged" />
    </el-dialog>
    <el-dialog v-model="about" title="这份样稿怎么比" width="520" align-center>
      <div class="guide">
        <p><strong>先看原图。</strong> 截图只保留回答区域。并排时原图会缩小，比较字号时请放大原图，或选择单独查看。</p>
        <p><strong>再试只换排版。</strong> 打开后沿用原文与数据。关闭后，示例会重新组织表达顺序，按问题选择重点、图示与补充说明。</p>
        <p><strong>最后看参考。</strong> GPT 风格参考是按相同主题编写的示意稿。窄栏展示受限空间下的阅读效果。这些示例不调用真实模型，也不提交学习记录。</p>
      </div>
    </el-dialog>
    <el-dialog v-model="criteria" title="怎样判断比现版更好" width="520" align-center>
      <div class="guide">
        <p><strong>能否更快找到重点？</strong> 只读第一段，就知道结论或当前该做什么。只要提示时，不提前给出答案。</p>
        <p><strong>信息有没有损失？</strong> 逐一核对表头、数值、小数位、单位和公式。横滑宽表时仍能辨认组别，末列可见。</p>
        <p><strong>结构有没有帮助？</strong> 卡片要能解释关系。缺数据时留空，未经确认的结果不写成学情结论。</p>
        <p>本页只评审排版与表达。真实模型、流式生成、历史消息和正式业务仍需单独验收。</p>
      </div>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, Back, FullScreen, InfoFilled, MagicStick, Monitor, Right, View, Cellphone } from '@element-plus/icons-vue'
import logo from '@/assets/brand/logo-mark.png'
import PageHeader from '@/components/PageHeader.vue'
import { useStudentStyleTheme } from '@/modules/student-style-theme'
import AnswerSample from './AnswerSample.vue'
import { scenarios } from './scenarios'

const { studentStyleTheme } = useStudentStyleTheme()
const widths = [{ value: 'desktop', label: '电脑', icon: Monitor }, { value: 'compact', label: '窄栏', icon: Cellphone }]
const modes = [{ value: 'paired', label: '并排对照' }, { value: 'baseline', label: '单看参照' }, { value: 'proposal', label: '单看优化稿' }]
const references = [{ value: 'original', label: '03C 原图' }, { value: 'gpt', label: 'GPT 风格参考' }]
const index = ref(0)
const width = ref('desktop')
const mode = ref('paired')
const reference = ref('original')
const layoutOnly = ref(false)
const zoom = ref(false)
const about = ref(false)
const criteria = ref(false)
const compact = computed(() => width.value === 'compact')
const paired = computed(() => mode.value === 'paired')
const showOriginal = computed(() => reference.value === 'original')
const scene = computed(() => scenarios[index.value])
const imageLabel = computed(() => '03C · ' + scene.value.name + (compact.value ? ' · 窄栏原图' : ' · 电脑原图'))
const imageUrl = computed(() => {
  const file = scene.value.id + (compact.value ? '-compact' : '')
  return new URL(`./baseline/${file}.png`, import.meta.url).href
})

function step(delta: number) {
  index.value = (index.value + delta + scenarios.length) % scenarios.length
}
</script>

<style scoped>
.answer-preview {
  --ink: var(--color-text-primary);
  --muted: var(--color-text-secondary);
  --accent: var(--color-secondary-dark);
  --paper: var(--color-bg-card);
  --line: var(--color-border);
  --soft: color-mix(in srgb, var(--line) 22%, var(--paper));
  display: block;
  height: 100%;
  overflow-y: auto;
  color: var(--ink);
  background: var(--soft);
}
.shell { width: min(92%, 1460px); margin: auto; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
header { background: var(--paper); border-bottom: 1px solid var(--line); }
.masthead { min-height: 78px; }
.brand strong { font-size: 20px; }
.brand span { padding-left: 16px; border-left: 1px solid var(--line); color: var(--color-text-regular); }
nav { display: flex; gap: clamp(16px, 2.6vw, 44px); overflow-x: auto; }
nav button, h2 { display: flex; align-items: center; gap: 8px; }
nav button {
  font-size: 15px; white-space: nowrap; color: var(--muted); padding: 11px 1px 15px;
  border-bottom: 3px solid transparent;
}
nav button[aria-pressed="true"], nav button:hover { color: var(--accent); border-color: currentColor; }
nav button[aria-pressed="true"] { font-weight: 650; }
nav button:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: -3px; }
.answer-preview :deep(.el-segmented) {
  flex: none; padding: 4px; height: 39px;
  --el-segmented-bg-color: var(--soft);
  --el-segmented-color: var(--muted);
  --el-segmented-item-selected-bg-color: var(--paper);
  --el-segmented-item-selected-color: var(--ink);
  --el-segmented-item-selected-disabled-bg-color: var(--line);
  --el-segmented-item-hover-bg-color: var(--color-secondary-bg);
  --el-segmented-padding: 4px;
  border: 1px solid var(--line); border-radius: 10px;
}
.answer-preview :deep(.el-segmented__item-selected) { border-radius: 7px; box-shadow: 0 1px 4px rgb(0 0 0 / 12%); }
.answer-preview :deep(.el-segmented__item-label) { display: flex; align-items: center; gap: 6px; }
.answer-preview :deep(.el-button) { margin: 0; border-radius: 8px; color: var(--color-text-regular); }
.answer-preview :deep(.el-switch) {
  --el-switch-on-color: var(--accent);
  --el-switch-off-color: color-mix(in srgb, var(--muted) 48%, var(--paper));
}
.answer-preview :deep(.el-switch__label) { font-size: 13px; color: var(--muted); }
.question { align-items: flex-end; padding: 32px 0 24px; }
.question p { font-size: 13px; color: var(--muted); margin-bottom: 8px; }
b, h2 { color: var(--accent); }
.question .page-header { margin-bottom: 0; }
.question :deep(h1) { font-size: clamp(22px, 1.8vw, 28px); font-weight: 620; line-height: 1.45; }
.panels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.panels section { border: 1px solid var(--line); border-radius: 16px; background: var(--paper); overflow: hidden; display: flex; flex-direction: column; }
.panel-heading { padding: 12px 20px; min-height: 65px; border-bottom: 1px solid var(--line); }
.panel-heading span { font-size: 13px; color: var(--muted); }
.panel-heading h2 { font-size: 16px; }
.response { flex: 1; min-height: 300px; padding: clamp(20px, 2.2vw, 34px); }
.original.garden { background: #f8faf4; }
.original button { display: block; width: 100%; max-width: 752px; margin: auto; cursor: zoom-in; }
.enlarged { margin: auto; }
.solo { max-width: 846px; }
.solo .panels { grid-template-columns: minmax(0, 1fr); }
.compact { max-width: 900px; }
.compact .panels { max-width: 840px; margin-inline: auto; }
.compact .panel-heading { padding-inline: 14px; }
.compact .response { padding: 23px 16px; }
.compact .original button { max-width: 362px; }
.compact.solo .panels { max-width: 392px; }
.focus { margin: 21px 2px 29px; font-size: 15px; color: var(--color-text-regular); }
.focus b { margin: 0 10px; font-size: 14px; }
.focus .el-icon { vertical-align: middle; color: var(--accent); }
.pager { flex: none; font-size: 13px; gap: 9px; color: var(--muted); }
.pager .el-button:last-child .el-icon { margin-left: 7px; }
footer { border-top: 1px solid var(--line); padding: 18px 1px 28px; font-size: 13px; color: var(--muted); }
.guide p { line-height: 1.8; }
.guide p + p { margin-top: 14px; }
@media (max-width: 1060px) {
  .shell { width: 95%; }
  .panel-heading { padding-inline: 14px; }
  .focus { font-size: 14px; }
}
@media (max-width: 880px) {
  .panels { grid-template-columns: minmax(0, 1fr); }
  .compact .panels { max-width: 392px; }
  .masthead, .question, .focus, footer { flex-wrap: wrap; }
  .masthead { padding: 14px 0; }
}
</style>
