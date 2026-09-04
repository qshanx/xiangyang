<!--
  PROTOTYPE ONLY — 不接真实接口、不保存数据。
  问题：管理员如何在“指令库管理”中选择“按科目”或“按教材”配置 AI 学习教练指令？
  三个变体由 /prototype/prompt-scope-config?variant=A|B|C 切换。
-->
<template>
  <main class="prototype-page">
    <header class="topbar">
      <div class="brand"><span class="brand-mark">☀</span><strong>向阳学力</strong><span>教师端 · 指令库管理</span></div>
      <span class="prototype-badge">原型 · 不会保存真实配置</span>
    </header>

    <section class="shell">
      <aside class="sidebar" aria-label="教师端导航">
        <p>教学资源</p>
        <a>教材版本</a><a>知识库管理</a><a>题库管理</a>
        <p>AI · DATA</p>
        <a>AI 模型管理</a><a class="active">🔧 指令库管理</a><a>Token 统计</a>
      </aside>

      <section class="content">
        <div class="page-heading">
          <div><p class="eyebrow">HOME / PROMPTS / PROTOTYPE</p><h1>学习教练指令配置</h1><p>验证管理员选择“按科目”或“按教材”时，哪种交互最清楚。</p></div>
          <button class="outline-button" type="button" @click="reset">重置原型状态</button>
        </div>

        <template v-if="variant === 'A'">
          <section class="variant-note"><b>A · 范围优先表单</b><span>先选适用范围，再填写提示词；最接近现有“新建指令”弹窗。</span></section>
          <div class="two-column">
            <section class="panel form-panel">
              <div class="panel-heading"><div><p class="step">第 1 步</p><h2>这条指令在哪里生效？</h2></div><span class="required">必填</span></div>
              <div class="scope-cards">
                <button type="button" class="scope-card" :class="{ selected: scopeType === 'subject' }" @click="scopeType = 'subject'">
                  <span class="scope-icon">⌘</span><span><b>按科目配置</b><small>作为一个学科的默认学习教练</small></span><i>{{ scopeType === 'subject' ? '✓' : '' }}</i>
                </button>
                <button type="button" class="scope-card" :class="{ selected: scopeType === 'textbook' }" @click="scopeType = 'textbook'">
                  <span class="scope-icon">▤</span><span><b>按教材配置</b><small>覆盖某本教材的学科默认指令</small></span><i>{{ scopeType === 'textbook' ? '✓' : '' }}</i>
                </button>
              </div>
              <div class="divider"></div>
              <label class="field"><span>指令名称</span><input v-model="name" aria-label="指令名称" /></label>
              <template v-if="scopeType === 'subject'">
                <label class="field"><span>学科</span><select v-model="subject" aria-label="学科"><option v-for="item in subjects" :key="item" :value="item">{{ item }}</option></select></label>
                <p class="helper">学生学习 {{ subject }} 时，如没有教材专属指令，会使用这条默认指令。</p>
              </template>
              <template v-else>
                <label class="field"><span>教材</span><select v-model="textbook" aria-label="教材"><option v-for="item in textbooks" :key="item.id" :value="item.id">{{ item.label }}</option></select></label>
                <div class="linked-kb"><span>已关联知识库</span><b>{{ selectedTextbook.kb }}</b><small>学生进入该教材的知识点时自动命中</small></div>
              </template>
              <label class="field"><span>系统提示词</span><textarea v-model="prompt" rows="5" aria-label="系统提示词"></textarea></label>
              <button class="primary-button" type="button" @click="saved = true">保存并发布</button>
              <p v-if="saved" class="saved">✓ 原型已模拟保存；真实实现将写入所选范围。</p>
            </section>
            <MatchPreview :scope-type="scopeType" :subject="subject" :textbook="selectedTextbook" />
          </div>
        </template>

        <template v-else-if="variant === 'B'">
          <section class="variant-note"><b>B · 规则列表优先</b><span>把“默认”和“覆盖”看成一组可读的匹配规则，适合已有较多指令的管理员。</span></section>
          <section class="panel rule-workbench">
            <div class="rule-intro"><div><p class="step">当前配置</p><h2>先看谁会被覆盖，再新增规则</h2></div><button class="primary-button compact" type="button" @click="editing = !editing">{{ editing ? '收起新增面板' : '+ 新增一条规则' }}</button></div>
            <div class="rule-stack">
              <article class="rule-row subject-rule"><span class="priority">2</span><div><b>数学 · 学科默认</b><p>初中数学学习教练 · 当没有教材专属配置时生效</p></div><span class="tag">默认</span></article>
              <article class="rule-row textbook-rule"><span class="priority">1</span><div><b>八年级数学 · 鲁教版五四制</b><p>八年级数学学习教练 · 覆盖“数学”学科默认</p></div><span class="tag strong">教材覆盖</span></article>
            </div>
            <p class="priority-helper">数字越小，优先级越高。学生进入对应教材后，会先命中“教材覆盖”。</p>
            <form v-if="editing" class="quick-rule" @submit.prevent="saved = true">
              <h3>新增学习教练规则</h3>
              <div class="switch-line"><button type="button" :class="{ selected: scopeType === 'subject' }" @click="scopeType = 'subject'">学科默认</button><button type="button" :class="{ selected: scopeType === 'textbook' }" @click="scopeType = 'textbook'">教材覆盖</button></div>
              <select v-if="scopeType === 'subject'" v-model="subject" aria-label="学科"><option v-for="item in subjects" :key="item" :value="item">{{ item }}</option></select>
              <select v-else v-model="textbook" aria-label="教材"><option v-for="item in textbooks" :key="item.id" :value="item.id">{{ item.label }}</option></select>
              <textarea v-model="prompt" rows="4" aria-label="系统提示词"></textarea>
              <button class="primary-button compact" type="submit">模拟发布</button><span v-if="saved" class="saved">✓ 已写入原型状态</span>
            </form>
          </section>
          <MatchPreview :scope-type="scopeType" :subject="subject" :textbook="selectedTextbook" />
        </template>

        <template v-else>
          <section class="variant-note"><b>C · 自然语言配置器</b><span>管理员把规则读成一句话，适合第一次使用、减少“绑定知识库”术语。</span></section>
          <section class="panel sentence-builder">
            <p class="step">配置一句规则</p>
            <h2>当学生学习</h2>
            <div class="sentence">
              <select v-model="scopeType" aria-label="范围类型"><option value="subject">某个科目</option><option value="textbook">某本教材</option></select>
              <select v-if="scopeType === 'subject'" v-model="subject" aria-label="学科"><option v-for="item in subjects" :key="item" :value="item">{{ item }}</option></select>
              <select v-else v-model="textbook" aria-label="教材"><option v-for="item in textbooks" :key="item.id" :value="item.id">{{ item.label }}</option></select>
              <span>时，使用这条 AI 学习教练指令。</span>
            </div>
            <div class="result-sentence"><span>✓</span>{{ humanRule }}</div>
            <div class="prompt-editor"><label>系统提示词</label><textarea v-model="prompt" rows="7" aria-label="系统提示词"></textarea><div><button class="primary-button" type="button" @click="saved = true">保存并发布</button><span v-if="saved" class="saved">✓ 已写入原型状态</span></div></div>
          </section>
          <div class="two-column bottom-preview"><MatchPreview :scope-type="scopeType" :subject="subject" :textbook="selectedTextbook" /><section class="panel why"><p class="step">管理员能立即确认</p><h2>这条配置会怎样生效？</h2><ol><li>学生从知识点进入；</li><li>系统识别教材和学科；</li><li><b>教材配置优先，学科配置其次；</b></li><li>都没有时使用平台默认。</li></ol></section></div>
        </template>

        <details class="state-panel" open>
          <summary>原型当前状态（仅内存，用于讨论交互）</summary>
          <pre>{{ JSON.stringify({ variant, scopeType, subject, textbook: selectedTextbook.label, name, saved }, null, 2) }}</pre>
        </details>
      </section>
    </section>

    <nav class="variant-switcher" aria-label="原型方案切换">
      <button type="button" aria-label="上一个方案" @click="switchVariant(-1)">←</button><b>{{ variant }} · {{ variantName }}</b><button type="button" aria-label="下一个方案" @click="switchVariant(1)">→</button>
    </nav>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MatchPreview from './PromptScopeMatchPreview.vue'

type ScopeType = 'subject' | 'textbook'
type Textbook = { id: string; label: string; kb: string }

const route = useRoute()
const router = useRouter()
const variants = ['A', 'B', 'C'] as const
const variant = computed<typeof variants[number]>(() => variants.includes(route.query.variant as typeof variants[number]) ? route.query.variant as typeof variants[number] : 'A')
const variantName = computed(() => ({ A: '范围优先表单', B: '规则列表优先', C: '自然语言配置器' })[variant.value])
const subjects = ['数学', '语文', '英语', '物理', '化学']
const textbooks: Textbook[] = [
  { id: 'math-lujiao-8', label: '数学 · 八年级 · 鲁教版五四制', kb: '【教材】八年级上册数学鲁教版（五四学制）' },
  { id: 'math-renjiao-7', label: '数学 · 七年级 · 人教版', kb: '【教材】七年级上册数学人教版' },
  { id: 'chinese-renjiao-8', label: '语文 · 八年级 · 人教版', kb: '【教材】八年级上册语文人教版' },
]
const scopeType = ref<ScopeType>('subject')
const subject = ref('数学')
const textbook = ref('math-lujiao-8')
const name = ref('初中数学 AI 学习教练')
const prompt = ref('你是我的 AI 学习教练，基于指定教材，以课前小测、苏格拉底引导、题型归纳和课后小测帮助学生学习。')
const saved = ref(false)
const editing = ref(false)
const selectedTextbook = computed(() => textbooks.find(item => item.id === textbook.value) ?? textbooks[0])
const humanRule = computed(() => scopeType.value === 'subject'
  ? `学生学习“${subject.value}”时，如没有教材专属规则，使用这条指令。`
  : `学生学习“${selectedTextbook.value.label}”时，优先使用这条指令。`)

function reset() { scopeType.value = 'subject'; subject.value = '数学'; textbook.value = 'math-lujiao-8'; name.value = '初中数学 AI 学习教练'; saved.value = false; editing.value = false }
function switchVariant(step: number) { const index = variants.indexOf(variant.value); const next = variants[(index + step + variants.length) % variants.length]; router.replace({ query: { ...route.query, variant: next } }) }
function onKeydown(event: KeyboardEvent) { const tag = (event.target as HTMLElement | null)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || (event.target as HTMLElement | null)?.isContentEditable) return; if (event.key === 'ArrowLeft') switchVariant(-1); if (event.key === 'ArrowRight') switchVariant(1) }
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

</script>

<style scoped>
:global(*) { box-sizing: border-box; }
.prototype-page { min-height: 100vh; background: #f4f8ed; color: #29432c; font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif; padding-bottom: 86px; }
.topbar { height: 72px; background: #fff; border-bottom: 1px solid #dde8ce; display: flex; align-items: center; justify-content: space-between; padding: 0 36px; }
.brand { display: flex; align-items: center; gap: 11px; font-size: 14px; color: #71836e; }.brand strong { color: #315131; font-size: 20px; }.brand-mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: #e9f7c9; color: #6b9e16; font-size: 23px; }.prototype-badge { border: 1px dashed #d89614; color: #9a6500; background: #fff7e7; border-radius: 999px; padding: 7px 12px; font-size: 12px; }
.shell { display: grid; grid-template-columns: 220px minmax(0, 1fr); }.sidebar { min-height: calc(100vh - 72px); background: #fff; padding: 30px 19px; border-right: 1px solid #e2ead7; }.sidebar p { margin: 18px 13px 8px; color: #99a997; font-size: 11px; letter-spacing: .12em; }.sidebar a { display: block; padding: 12px 13px; margin: 3px 0; border-radius: 9px; color: #527052; font-size: 14px; }.sidebar a.active { background: #eef8d7; color: #4f8700; font-weight: 700; }
.content { max-width: 1160px; width: 100%; margin: 0 auto; padding: 42px 40px; }.page-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 25px; margin-bottom: 24px; }.eyebrow, .step { color: #7b9d3d; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; font-size: 11px; margin: 0 0 8px; }.page-heading h1, h2, h3 { margin: 0; color: #29432c; }.page-heading h1 { font-size: 28px; }.page-heading p:not(.eyebrow) { color: #789074; margin: 8px 0 0; font-size: 14px; }.outline-button { background: #fff; border: 1px solid #9abf60; color: #527d21; border-radius: 8px; padding: 10px 14px; cursor: pointer; }
.variant-note { display: flex; gap: 12px; align-items: baseline; padding: 12px 15px; background: #fffbe8; border: 1px solid #f3dda3; border-radius: 10px 10px 0 0; color: #856517; font-size: 13px; }.variant-note b { color: #6f5512; }.two-column { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(310px, .8fr); gap: 18px; }.panel { background: #fff; border: 1px solid #deead3; border-radius: 13px; box-shadow: 0 7px 20px rgba(61, 93, 38, .05); }.form-panel { padding: 28px; }.panel-heading, .rule-intro { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; }.panel h2 { font-size: 20px; }.required { font-size: 12px; color: #cc6914; background: #fff1e6; border-radius: 6px; padding: 4px 7px; }
.scope-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 22px; }.scope-card { display: flex; align-items: center; text-align: left; gap: 11px; background: #fff; border: 1px solid #d9e6cd; border-radius: 10px; padding: 15px; cursor: pointer; color: #365139; }.scope-card.selected { border: 2px solid #6fa30b; background: #f4fbe7; }.scope-card span:nth-child(2) { display: grid; gap: 4px; flex: 1; }.scope-card small { color: #7b8b77; line-height: 1.35; }.scope-card i { color: #5e9100; font-style: normal; font-weight: 800; }.scope-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; background: #ebf7d4; color: #608f11; font-weight: 800; }.divider { height: 1px; background: #e8eee1; margin: 24px 0; }
.field { display: grid; gap: 7px; margin: 17px 0; }.field > span, .prompt-editor label { font-weight: 700; font-size: 13px; color: #405a41; } input, select, textarea { width: 100%; border: 1px solid #cdddc2; border-radius: 8px; padding: 11px 12px; font: inherit; color: #2f4831; background: #fff; outline-color: #76a628; } textarea { resize: vertical; line-height: 1.55; }.helper { font-size: 12px; background: #f5f9f1; color: #71886f; padding: 10px; border-radius: 7px; margin: -8px 0 10px; }.linked-kb { background: #eff8e1; border: 1px solid #d5e7bd; display: grid; grid-template-columns: 110px 1fr; gap: 7px 12px; padding: 13px; border-radius: 9px; font-size: 13px; }.linked-kb span { color: #6f846d; }.linked-kb small { grid-column: 2; color: #75935a; }.primary-button { border: 0; border-radius: 8px; padding: 11px 17px; cursor: pointer; color: #fff; background: linear-gradient(135deg, #74a900, #5d8c00); font-weight: 700; }.primary-button.compact { padding: 9px 13px; font-size: 13px; }.saved { margin-left: 10px; color: #5d9200; font-size: 13px; }
.preview-panel { padding: 28px; align-self: start; }.preview-panel h2 { font-size: 19px; margin-bottom: 22px; }.student-context { display: grid; gap: 7px; padding: 13px; border-radius: 9px; background: #f7faf4; border: 1px solid #e1ebd7; font-size: 13px; }.student-context span, .match-result span { color: #778b74; font-size: 12px; }.match-flow { margin: 20px 0; }.match-flow > div { display: grid; grid-template-columns: 25px 1fr auto; align-items: center; gap: 8px; padding: 11px 0; border-bottom: 1px solid #edf1e9; font-size: 13px; }.match-flow i { font-style: normal; display: grid; place-items: center; background: #e9eee4; color: #70836d; width: 22px; height: 22px; border-radius: 50%; font-size: 11px; }.match-flow b { color: #899a86; font-size: 12px; }.match-flow b.hit { color: #5c9000; }.match-result { border-left: 3px solid #75ab16; padding: 11px 0 11px 12px; display: grid; gap: 5px; }.match-result small { color: #8a9a86; font-size: 11px; }
.rule-workbench { padding: 30px; }.rule-stack { margin: 26px 0 10px; display: grid; gap: 10px; }.rule-row { display: grid; grid-template-columns: 35px 1fr auto; align-items: center; gap: 14px; padding: 16px; border-radius: 9px; }.subject-rule { background: #f5f7f2; border: 1px solid #e4eadf; }.textbook-rule { background: #f1fae1; border: 1px solid #cde7ab; }.priority { display: grid; place-items: center; width: 27px; height: 27px; border-radius: 8px; background: #fff; color: #638b21; font-weight: 800; }.rule-row p { color: #7a8d76; margin: 4px 0 0; font-size: 12px; }.tag { color: #71866d; font-size: 12px; }.tag.strong { color: #5a9000; font-weight: 700; }.priority-helper { color: #738871; font-size: 13px; margin: 13px 0 0; }.quick-rule { margin-top: 28px; padding-top: 23px; border-top: 1px dashed #cbdac0; }.quick-rule h3 { font-size: 16px; margin-bottom: 14px; }.switch-line { display: flex; gap: 8px; margin-bottom: 10px; }.switch-line button { border: 1px solid #cdddc2; padding: 8px 10px; border-radius: 7px; background: #fff; cursor: pointer; color: #638061; }.switch-line button.selected { color: #558900; border-color: #77a81b; background: #f4fbe7; font-weight: 700; }.quick-rule select, .quick-rule textarea { margin: 7px 0; }
.sentence-builder { padding: 36px; }.sentence-builder h2 { font-size: 26px; margin-bottom: 10px; }.sentence { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 18px; line-height: 2.1; }.sentence select { width: auto; min-width: 135px; font-size: 16px; border: 2px solid #86b334; background: #f7fbe9; font-weight: 700; }.result-sentence { margin: 26px 0; padding: 16px; border-radius: 10px; background: #f4f8ee; color: #476543; }.result-sentence span { color: #5e9600; margin-right: 7px; font-weight: 800; }.prompt-editor { display: grid; gap: 9px; max-width: 760px; }.bottom-preview { margin-top: 18px; }.why { padding: 28px; }.why ol { padding-left: 22px; color: #61785e; line-height: 2; }.why b { color: #4d8200; }
.state-panel { margin-top: 18px; background: #233826; border-radius: 10px; color: #e5f1df; padding: 12px 15px; }.state-panel summary { cursor: pointer; font-size: 13px; }.state-panel pre { overflow: auto; font-size: 11px; line-height: 1.5; margin: 12px 0 0; color: #b8e678; }.variant-switcher { position: fixed; z-index: 10; bottom: 22px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 9px; padding: 7px; background: #1e3021; color: #f4faed; border: 1px solid #5a785d; border-radius: 999px; box-shadow: 0 10px 30px rgba(15, 34, 15, .3); }.variant-switcher b { min-width: 150px; text-align: center; font-size: 12px; }.variant-switcher button { width: 31px; height: 31px; border-radius: 50%; border: 0; background: #eff7db; color: #365d20; cursor: pointer; font-size: 16px; }
@media (max-width: 850px) { .shell { display: block; }.sidebar { display: none; }.content { padding: 25px 18px; }.topbar { padding: 0 18px; }.brand span:last-child { display: none; }.page-heading { display: grid; }.two-column { grid-template-columns: 1fr; }.scope-cards { grid-template-columns: 1fr; }.sentence { font-size: 16px; }.linked-kb { grid-template-columns: 1fr; }.linked-kb small { grid-column: auto; } }
</style>
