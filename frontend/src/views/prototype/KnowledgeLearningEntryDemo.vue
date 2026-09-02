<!-- PROTOTYPE: three ways to show two entry points converging into one learning session. -->
<template>
  <main class="entry" :class="`variant-${variant}`">
    <header><b>向阳学力</b><span>知识学习入口 · 本地交互原型</span><em>小满同学</em></header>
    <section class="intro"><small>同一学习会话，不新增侧边栏入口</small><h1>从哪里开始，都进入同一个知识学习环节</h1><p>已有计划时从「今日学习」进入；需要陪伴和推荐时从「AI 学习教练」进入。</p></section>

    <section v-if="variant==='guided'" class="cards compare">
      <article><span>入口 1</span><h2>今日学习</h2><p>今天已安排：八年级数学 · 勾股定理</p><ul><li>带入当天任务与课程定位</li><li>直接开始该知识点学习</li></ul><button @click="enter('today')">按今日计划学习</button></article>
      <div class="merge">同一<br><b>知识学习会话</b><br>↓</div>
      <article><span>入口 2</span><h2>AI 学习教练</h2><p>“我们开始学习吧”</p><ul><li>先选学科与知识点</li><li>带着教练陪伴进入学习</li></ul><button @click="enter('coach')">让 AI 带我开始</button></article>
    </section>

    <section v-else-if="variant==='workspace'" class="workspace">
      <aside><small>已有上下文</small><b>今日学习</b><p>八年级数学<br>勾股定理</p><button @click="enter('today')">继续任务</button></aside>
      <section class="flow"><small>知识学习环节</small><h2>不是第三个入口，而是两条入口的共同落点</h2><div><span>课前对话小测</span><span>引导学习</span><span>题型归纳</span><span>课后测试中心</span></div><button @click="enter('coach')">从 AI 教练定位知识点</button></section>
    </section>

    <section v-else class="focus">
      <small>今天想怎么开始？</small><h2>开始知识学习</h2><button @click="enter('today')"><b>按今日计划</b><span>已为你定位到勾股定理</span></button><button @click="enter('coach')"><b>让 AI 带我开始</b><span>先通过对话选择学科和知识点</span></button>
    </section>

    <section class="scope"><small>课程定位</small><b>沿用现有六层课程上下文，最终落在当前知识点</b><span>学习过程、测试记录与错因都归属同一个知识点会话。</span></section>
    <details><summary>查看原型状态</summary><pre>{{ JSON.stringify({variant,entryPoints:['today','coach'],destination:'同一知识学习会话',externalSoftware:'未接入'},null,2) }}</pre></details>
    <nav v-if="isDev" class="switcher"><button @click="shift(-1)">←</button><b>{{ labels[variant] }}</b><button @click="shift(1)">→</button></nav>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
const route=useRoute(),router=useRouter(),variants=['guided','workspace','focus'] as const
const labels={guided:'A · 双卡汇合',workspace:'B · 学习工作台',focus:'C · 极简选择'}
const variant=computed(()=>variants.includes(route.query.variant as typeof variants[number])?route.query.variant as typeof variants[number]:'guided')
const isDev=import.meta.env.DEV
function enter(entry:'today'|'coach'){router.push({name:'AiQuestionBankConversationPrototype',query:{variant:'guided',entry}})}
function shift(n:number){router.replace({query:{...route.query,variant:variants[(variants.indexOf(variant.value)+n+3)%3]}})}
function key(e:KeyboardEvent){if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;if(e.key==='ArrowLeft')shift(-1);if(e.key==='ArrowRight')shift(1)}
onMounted(()=>window.addEventListener('keydown',key));onUnmounted(()=>window.removeEventListener('keydown',key))
</script>

<style scoped>
.entry{--ink:#23402d;--line:#dbe9d2;--wash:#f6fbf1;--green:#58911f;--orange:#ef8500;min-height:100vh;background:var(--wash);color:var(--ink);font:14px "PingFang SC","Microsoft YaHei",sans-serif}.entry>header{display:flex;gap:14px;align-items:center;padding:16px max(20px,7vw);background:#1f3b2a;color:#cce0be}.entry>header b{font-size:19px;color:#fff}.entry>header em{margin-left:auto;font-style:normal}.intro,.cards,.workspace,.focus,.scope,.entry>details{max-width:980px;margin-left:auto;margin-right:auto}.intro{margin-top:48px;text-align:center}.intro small,.scope small{color:#59931e;font-weight:800}.intro h1{margin:7px 0;font-size:30px}.intro p{margin:0;color:#718a69}.cards{display:grid;grid-template-columns:1fr 130px 1fr;gap:18px;align-items:center;margin-top:34px}.cards article,.workspace aside,.flow,.focus,.scope{border:1px solid var(--line);border-radius:16px;background:#fff}.cards article{padding:24px}.cards article span{color:#59931e;font-size:12px;font-weight:800}.cards h2{margin:7px 0}.cards p,.cards li,.scope span{color:#718a69}.cards ul{min-height:52px;padding-left:18px;line-height:1.8}.cards button,.workspace button,.focus button{border:0;border-radius:9px;padding:10px 13px;background:var(--orange);color:#fff;font:inherit;font-weight:800}.merge{text-align:center;color:#718a69}.merge b{color:#4d7d24}.workspace{display:grid;grid-template-columns:250px 1fr;gap:16px;margin-top:34px}.workspace aside,.flow{padding:24px}.workspace aside small,.flow small{color:#59931e;font-weight:800}.workspace aside b{display:block;margin:7px 0;font-size:21px}.workspace aside p{line-height:1.8;color:#718a69}.flow h2{margin:7px 0 20px}.flow div{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:22px}.flow span{border-radius:99px;padding:7px 10px;background:#eef7e6;color:#507847;font-size:12px}.focus{max-width:560px;margin-top:48px;padding:32px;text-align:center;border:1px solid var(--line);border-radius:16px;background:#fff}.focus h2{margin:7px 0 20px}.focus button{display:block;width:100%;margin-top:10px;text-align:left;background:#f5faef;color:#31572a}.focus button:last-child{background:#fff3e0;color:#9d5c0b}.focus button b,.focus button span{display:block}.focus button span{margin-top:4px;font-size:12px;font-weight:400}.scope{display:grid;gap:5px;margin-top:24px;padding:16px 20px;border-radius:14px;background:#fff}.scope b{font-size:14px}.entry>details{margin-top:16px;margin-bottom:80px;color:#71866a}.entry pre{overflow:auto;padding:12px;border-radius:10px;background:#223b2b;color:#d8ebca}.switcher{position:fixed;z-index:3;bottom:18px;left:50%;display:flex;align-items:center;gap:13px;transform:translateX(-50%);border-radius:999px;padding:7px 10px;background:#213b2b;color:#fff;box-shadow:0 10px 25px #18311c44}.switcher button{border:0;border-radius:50%;width:30px;height:30px;background:#fff;color:#26452e;font-size:18px}@media(max-width:720px){.entry>header{padding:14px 16px}.entry>header span{display:none}.intro{margin:28px 16px 0}.intro h1{font-size:25px}.cards,.workspace{display:flex;flex-direction:column;margin:24px 16px}.merge{transform:rotate(90deg)}.focus,.scope,.entry>details{margin-left:16px;margin-right:16px}.entry>details{margin-bottom:80px}}
</style>
