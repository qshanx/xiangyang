# UI 组件使用合同

涉及主题或共享组件时参考 [当前设计系统](../../../docs/ui-design-system.md)。本目录按现有生产代码登记，示例只展示已有 API；组件没有登记的能力不可凭名称推断。关联 [Issue #1006](https://github.com/qshanx/xiangyang/issues/1006)。

> 本文按需查阅。优先复用，允许按已确认的设计选择其他实现，保护公开接口、业务语义和可用性。以下手机尺寸只供手机专项恢复后使用，执行范围遵循[根规则](../../../AGENTS.md#电脑端-ui-与手机端范围)。

## 选用地图

| 分类 | 推荐组件 / 范例 | 边界 |
| --- | --- | --- |
| 基础 | Element Plus 的按钮、表单、表格、抽屉等 | 优先原生组件及当前 `--el-*` 映射，不新增一层万能封装 |
| 页头 / 容器 | `PageHeader`、`StudentPageHeader` | 普通页头可复用；学习教练返回/阶段栏、批准的手机头部允许局部形式 |
| 业务共享 | `LearningInsightCard`、`CoachAnswerOptions`、`ReadAloudOptions`、`GrowthFeedback`、录音/可用性组件 | 使用下方 API 和生产消费者，保留业务状态与权限边界 |
| 布局 / 账号 | `MobileBottomNavigation`、`StudentProfileDrawer`；`layout/StudentLayout.vue` | 沿用已确认导航与账号操作，不能因为样式统一更改入口 |
| 业务局部 | `photo-study/`、`test-center/`、`learning-report/`、`student/`、`views/student/components/` | 先看当前消费者；例如题卡选择不能替代测评完整作答卡 |
| 遗留 | `StudentCard.vue` | 当前无生产消费者，仅默认 slot 和透传 attrs，旧色/圆角写死；不推广、不顺带删除 |
| Demo / Mock | `composables/useLearningCoach.ts`、`views/prototype/LearningCoachDemo.vue` | Demo Gateway 消费，不能充当生产教练的统一会话层 |

默认合同：保留公开 props、slots、events 和业务 API；按语义消费主题。garden 黄色是行动、绿色是选中；smart-blue、角色主题、品牌与录音专用色的范围见设计系统。每项验证还须遵守本页末尾的三层证据规则。

## PageHeader / StudentPageHeader

源码：[PageHeader.vue](PageHeader.vue)、[StudentPageHeader.vue](StudentPageHeader.vue)。

| API | PageHeader | StudentPageHeader |
| --- | --- | --- |
| props | `title: string` 必需，`description?: string` | 同左 |
| slots | 无 | 默认 slot 放正文；没有 actions slot |
| events | 无 | 无 |
| 生产消费者 | `LearningCourses.vue`、`Notifications.vue`、`Report.vue` 等 | `StudyAnalysis.vue`、`StudyRecords.vue`；当前也有只显示页头的用法 |

```vue
<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import StudentPageHeader from '@/components/StudentPageHeader.vue'
</script>
<template>
  <!-- 在已有页面容器中，只需要标题时使用。 -->
  <PageHeader title="我的课程" description="只显示当前已授权的课程。" />
  <!-- 独立页面需要统一页宽并放入正文时使用；两种形式选其一。 -->
  <StudentPageHeader title="学习足迹" description="查看你的学习与练习记录">
    <section aria-label="学习记录">页面现有业务内容</section>
  </StudentPageHeader>
</template>
```

最低保证：标题/可选描述一致，`StudentPageHeader` 正文不丢失且保持现有 1120px 页宽限制。受保护行为：不添加组件级数据请求、路由、操作事件；调用方仍负责业务正文。主题/例外：标题跟随主题，已批准的手机页头或教练阶段栏不强制替换。验证：长中文标题与无 description、默认 slot、双主题、手机/电脑布局；不得发生重复标题或横向溢出。

## LearningInsightCard：只读学习画像

源码：[LearningInsightCard.vue](LearningInsightCard.vue)，状态与汇总：[learning-insight.ts](../modules/learning-insight.ts)。生产消费者：[Dashboard](../views/student/Dashboard.vue)、[StudyAnalysis](../views/student/StudyAnalysis.vue)、学生 [Report](../views/student/Report.vue)、教师 [Analytics](../views/teacher/Analytics.vue)。开发专用组件示例也展示状态，不代表新增生产消费者。

| API / 状态 | 合同 |
| --- | --- |
| props / slots / events | 必需 `state: DeepReadonly<LearningInsightViewState>`；无 slot/event |
| `loading` | 展示画像骨架，不填造阶段计数 |
| `failed` | 展示局部失败提示；不阻断页面其他学习数据，不内置重试请求 |
| `loaded` | 由 `summary` 展示 title、可选 freshnessLabel/evidenceNote、groups；空 groups 且 state 为 observed 时提示暂无额外阶段 |
| summary | `state` 为 insufficient_data / observed；groups 为 stage / label / count。保留模块产生的状态、证据与更新标记；组件当前不渲染 summary.description |

```vue
<script setup lang="ts">
import { onMounted } from 'vue'
import LearningInsightCard from '@/components/LearningInsightCard.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createLearningInsightPageResource } from '@/modules/learning-insight'
const insight = createLearningInsightPageResource(() => learningInsightHttpAdapter.read({ role: 'student' }))
const insightState = insight.state
onMounted(insight.refresh)
</script>
<template><LearningInsightCard :state="insightState" /></template>
```

数据责任：生产页面选择当前学生或已授权教师 learner，resource 请求/校验来源并用 `summarizeLearningInsight` 汇总；卡片只呈现传入状态。最低保证与受保护行为：加载、失败、证据积累、画像更新与有阶段计数分别表达，不从聊天或页面本地计数计算掌握结论，不把失败/无证据写成已掌握；重试/切学生仍由页面负责。

主题/例外：面板、文字与阶段颜色消费主题变量；needs_reinforcement、awaiting_teachback、mastery 等状态保留对应风险/成功/辅助语义，不统一成行动色。验证：上述状态、更新/证据说明、有/无 groups、长标签、garden/smart-blue 与教师主题、两端布局；真实页面请求使用正确授权身份，局部画像失败不破坏其他学习区块。

## CoachAnswerOptions：选择题卡

源码：[student/CoachAnswerOptions.vue](student/CoachAnswerOptions.vue)。生产消费者：`AiTeacher.vue`、`WrongQuestionCoach.vue`、`PhotoSessionCoach.vue`；`WrongQuestionLearningHistory.vue` 用于禁用历史展示。

| API | 合同 |
| --- | --- |
| props | `options: Array<{ label: string; content: string }>` 必需；`modelValue?: string`、`multiple?: boolean`、`judgment?: boolean`、`disabled?: boolean`；`preferContentLabel?: boolean` 默认关闭，工具卡开启后仅在正文已有对应字母标记时隐藏自动编号，不删除正文 |
| events | `update:modelValue(value: string)` |
| slots | 无 |
| 值格式 | 单选是标签；多选用逗号连接标签，始终按 `options` 顺序输出 |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
const answer = ref('')
const options = [{ label: 'A', content: '$x=1$' }, { label: 'B', content: '$x=2$' }]
const busy = ref(false)
</script>
<template>
  <CoachAnswerOptions v-model="answer" :options="options" :disabled="busy" />
  <!-- 多选使用同一 API：multiple；历史回看由调用方传 disabled。 -->
</template>
```

最低保证：原生 radio/checkbox、题型 legend、独立组名、富文本/公式、单选与多选、禁用和键盘焦点。受保护行为：禁用不发更新；组件只选答案，不发送、不批改、不改变选项标签或历史草稿；调用方保留已作答/阶段/历史版本禁用条件。主题/例外：选中消费 secondary，焦点消费 focus-ring，不能把选中强制改成黄色行动或成功色；数学内容自身滚动允许，不能撑破卡片。验证：两组单选互不干扰、多选输出顺序/撤销、disabled 不更新、Tab/空格、长公式、双主题及真实题卡提交恢复。

`judgment` 只将题型提示改为判断题并隐藏重复标签；正确/错误选项仍由调用方提供，选择不是判分，不增加提交动作。

## CoachAgentContent / CoachAgentCard：工具生成的教学内容

源码：[student/CoachAgentContent.vue](student/CoachAgentContent.vue)、[student/CoachAgentCard.vue](student/CoachAgentCard.vue)、[student/CoachAgentFlow.vue](student/CoachAgentFlow.vue)，本地草稿与事件解码见 [coach-agent-ui.ts](../modules/coach-agent-ui.ts)。唯一机器契约直接复用 [coach-agent-ui.ts](../../../backend/src/learning-core/public/v1/coach-agent-ui.ts)。关联 #1082。

| API | 合同 |
| --- | --- |
| Content props | `content: string`、`agentUi: unknown`、`conversation: string`、`submit: (CoachUiSubmission) => Promise<void>`；可选 `disabled` |
| Content slot | `text` 暴露 `{ text }`，页面继续使用原富文本、朗读和选中文本交互 |
| Card props | `presentation: CoachUiPresentation`，其余 `conversation`、`submit`、`disabled` 同上 |
| 数据责任 | 完整数据经共享 decoder 校验；`afterTextOffset` 按原始正文顺序混排，UI 回执及有效状态由服务端提供 |
| 提交与草稿 | 动态单选、补充输入、填空；稳定 option ID 提交，显示字母不参与身份。仅主动提交创建请求；同窗口按用户、会话、卡片及版本保存草稿（v1 再按块隔离，v2 为整组），失败重试保留请求 ID，服务端回执才表示已保存 |

v2 每个呈现使用一个原生 form，所有可答块填写完整后一次提交；不同呈现独立。纯只读内容无提交按钮，v1 旧卡保留逐块行为。页面负责提交前权威回读和原消息恢复，组件不把网络异常视为未保存。历史同步与后续发送使用同一操作代次，旧回读失效后保留原组草稿与请求身份；自由聊天不因预读被锁定。小组选项可紧凑排列，长文本换行；原共享选项组件的其他消费者保留默认布局。详见 [组合 Spec](../../../docs/specs/2026-10-28-coach-group-cards.md)。

最低保证：普通 AI 教练与错题 ID 自然会话共用流程图、步骤卡、选择和填空输入、受控数学图形；纯 UI 回答可见，正文与 UI 有序混排；诊断卡不因原题是证明题而被禁用，不发正式判分或完成命令。自由文字仍通过原聊天入口发送，不自动转换为题卡作答。已保存回执只读回显，失效卡不提交，换版本不套用旧草稿。新 UI 文案不加载模型提供的外部图片；共享文字投影中转义 Markdown 图片起始符，提交回显及旧端回退遵守同一限制，原卡与原始收据不变。

受保护行为：旧 `CoachQuestionAnswer` 多选、判断、多空、题图及答案协议仍可使用；页面返回、语音、取消、会话 epoch 和 PhotoSessionCoach 的独立阶段路径保持。两个页面保留自己的状态 owner，不由组件创建会话、学习阶段或完成事实。`CoachAnswerOptions` 新增可选 `legend` 供诊断提示、`allowImages=false` 供工具文本去除图片，其余消费者默认行为不变。

主题：行动使用 primary，选中使用 secondary；图中连线和节点文字使用正文/辅助色，不把选中当作正确。手机 320/390/430px 与电脑 1024/1440px 独立核查，步骤网格在窄屏收为单列。

验证合同：`coach-agent-ui.spec.mjs` 覆盖协议混排、身份与恢复及两条 SSE；`coach-agent-ui.browser.integration.spec.mjs` 在真实生产页面拦截全部 API，覆盖五宽、双主题、草稿刷新、自由聊天、失败幂等重试及收据回显。此浏览器层使用合成数据，不构成真实后端、真实模型或线上验收；实际运行结果归 Issue #1082 与本次 CI 记录。

`coach-agent-owner.browser.integration.spec.mjs` 另走实际 Controller、业务 owner 与隔离 PostgreSQL，先确认流完成、数据库终态和回答身份，再刷新回读收据；身份与模型为合成夹具，不覆盖完整 Nest Guard/ValidationPipe。诊断日志和可审阅截图见[本地验证记录](../../../docs/acceptance/2026-10-23-issue1082-local-agent.md)。

## CoachScene · 电脑端通用交互画布

[CoachScene.vue](student/CoachScene.vue) 由 [coachAnswerLayout.ts](../views/student/coachAnswerLayout.ts) 挂载到普通 V1 与错题单题的已完成讲解。模型可直接给出声明，或在 Agent 流中选择一次完成图文答复的工具。[compileScene](../../../backend/src/learning-core/coach-agent/diagram/coachScene.ts) 校验变量、算式和图元，[projectView](../utils/coachSceneLayout.ts) 决定视口与静态轨迹。页面不改写模型的数学解释。资格、字段与回退见[教练只读呈现扩展](../../../CONTRACT.md#教练只读呈现扩展)。

场景只在本地响应播放、拖动、键盘和标记，不自动播放或发网络请求。重进按模型给出的初始参数显示。浏览器回归见 `ai-coach-natural-layout.browser.integration.spec.mjs`。

打开变量数值可精确输入，回车提交，Esc 取消。定长构造的长度不可调。与画布并列的 [CoachIllustration.vue](student/CoachIllustration.vue) 只按已保存的本人引用读取情境插图。等待时先读讲解，可点击放大或缩小。授予资格、读取和撤回见[情境插图契约](../../../CONTRACT.md#双教练的可选情境插图)。

## CoachQuestionAnswer：共享题卡输入

源码：[student/CoachQuestionAnswer.vue](student/CoachQuestionAnswer.vue)。生产消费者：`AiTeacher.vue`、`WrongQuestionCoach.vue`、`PhotoSessionCoach.vue`；`WrongQuestionLearningHistory.vue` 只读展示。

| API | 合同 |
| --- | --- |
| props | 必需 `question: AiCoachQuestion`；可选 `modelValue?: string`、`disabled?: boolean` |
| events / slots | `update:modelValue(value: string)`、`submit()`；无 slot |
| 值格式 | 沿用 `aiCoachQuestion.ts` 的编码/解码；多空和理由不拼成选项标签，历史输入保持可恢复 |

最低保证：单选、多选、正确/错误判断和逐空输入；按题目要求显示理由。选择复用 CoachAnswerOptions，填空 Enter 仅发提交意图。受保护行为：组件不发请求、不判分、不创建收据；页面校验完整性、当前题身份及忙/历史禁用条件后才提交。可靠绑定的开放题使用下节独立作答区，不凭下划线猜造空位；底部“问教练”仅讨论。主题：文字、面板、边框、选中和焦点消费现有语义变量，无固定配色例外。验证：四类输入、理由、多空恢复、禁用不更新、超长保留提示、Enter防重入及双主题/双端；真实作答保存与重试在对应消费者单独验证。

## CoachOpenAnswer：开放题独立作答区

源码：[student/CoachOpenAnswer.vue](student/CoachOpenAnswer.vue)。生产消费者：`PhotoSessionCoach.vue`、`WrongQuestionCoach.vue`；普通 `AiTeacher.vue` 未接入，不扩大覆盖声明。确认来源：#1066 的题卡作答与底部讨论分离规则。

| API | 合同 |
| --- | --- |
| props | `modelValue?: string`、`disabled?: boolean`、`maxlength?: number`（默认2000；拍题会话传4000） |
| events / slots | `update:modelValue(value: string)`；无 slot、无提交事件 |
| 基础控件 | Element Plus `ElInput type="textarea"`，标签“答案与解题过程”、可访问名称“题卡答案” |

最低保证：原开放题/原出题消息可靠绑定后才展示独立输入；已填与空输入分别提示下一步；保留文字、长度上限、禁用和主题焦点。组件只呈现受控值，不猜题型、不判分、不发请求、不新建学习状态。页面的唯一“提交答案”动作继续负责当前题身份、阶段、忙/历史禁用、图片、pending请求与收据；底部“问教练”及语音回填属于独立讨论草稿，不能自动解锁完成。失败、刷新及旧待提交请求按原身份恢复到本题，不能串入另一题或讨论草稿。

主题与验证：输入沿用现有 `--el-*` 映射，无固定配色例外；覆盖空/已填/禁用、两消费者、garden/smart-blue与手机/电脑、显式提交及讨论隔离、503/刷新/同request重试。真实后端持久化按消费者另验；合成批改通过不是实际模型效果或人工验收。

## LearningMapSteps：学习地图阅读方式

源码：[student/LearningMapSteps.vue](student/LearningMapSteps.vue)。生产消费者：`WrongQuestionCoach.vue`、`PhotoSessionCoach.vue`。

| API | 合同 |
| --- | --- |
| props | 必需 `content: string`；可选 `steps?: Array<{title:string;content:string}>`、`disabled?: boolean`、`loadSteps?: () => Promise<void>`、`storageKey?: string`、`entryTarget?: HTMLElement \| null`、`accordion?: boolean` |
| events / slots | 无 event；默认 slot 保留完整地图及原有朗读绑定 |

最低保证：首次点击按需整理步骤，可上一步/下一步及返回完整地图；内容切换重置阅读位置。受保护行为：不自行请求、判分或改学习阶段；父页面沿当前会话加载并持久化步骤，失败保留全文和安全提示，不阻塞普通地图展示。`storageKey` 复用父页面会话草稿隔离键，sessionStorage 仅记阅读方式、位置及对应地图正文；身份失效时随草稿清理，跨题/正文变化不能继承，不是第二学习状态。图、公式及原会话仍由既有消费者保留；disabled/loading 阻止重复准备，不限制只读翻阅。主题：提示用 text-secondary；组件自身保证按钮至少 44×44px，边框、底色、文字和焦点消费语义主题，禁用态保留原生 disabled 及不可点击提示，不依赖父页面 scoped 样式；公式/图片自身可滚动或缩放而不撑破布局。验证：已保存/首次加载/失败/重复点击/切内容、刷新位置/跨scope/存储损坏、前后边界、全文恢复、公式题图、garden/smart-blue及手机电脑布局；真实服务端持久化与刷新恢复另行验证。

可选 `entryTarget` 将既有入口放进消费者的输入区操作行，未提供时仍在组件内显示。两种辅导页的入口均在输入框上方，不重复显示、不藏入更多菜单，点击后聚焦并定位步骤阅读区。

`accordion` 由电脑端拍题核对页进入的会话使用。全部标题始终可见，每次展开一步，可全部收起。同题刷新恢复当前展开或收起位置；切入逐步翻页时，全部收起的位置按第一步显示。父页面仍通过既有按钮推进学习阶段。

同一非空 `storageKey` 整理步骤期间，仅字面量换行规范化保持首次点击；换身份、换题或正文实际变化继续取消旧请求。验证首次正文与步骤同时返回、五种宽度的可达性、草稿保护及异步取消；规格见 `docs/specs/2026-10-12-学习地图分步解题-Spec.md`。

## ReadAloudOptions 与 useEnglishReadAloud：朗读入口与来源

源码：[ReadAloudOptions.vue](ReadAloudOptions.vue)、[useEnglishReadAloud.ts](../composables/useEnglishReadAloud.ts)。生产消费者：`AiTeacher.vue`、`WrongQuestionCoach.vue`、`PhotoSessionCoach.vue`。

| API | 合同 |
| --- | --- |
| 组件 props / events / slots | 必需 `expanded: boolean`，可选 `playbackRate?: 1 \| 0.8`，事件为 `toggle()` 和 `toggleSlow()`。 |
| composable 配置 | `scope: () => string \| null`；`sourceType: 'assistant_message' \| 'wrong_question'`；`sourceRef`、`blockPath`、`messages`、`reload`；可选 `context` |
| composable 返回 | `vReadAloud`、`readAloudBlocksFor`、`readAloudBlocksFailedFor`、`stopReadAloud`、`readAloudExpanded`、`hasReadAloudContent`、`toggleReadAloudExtras`、`readAloudRate`、`toggleReadAloudSlow` |

```vue
<!-- 使用页面已创建的 useEnglishReadAloud 返回值。 -->
<ReadAloudOptions
  v-if="hasReadAloudContent"
  :expanded="readAloudExpanded"
  :playback-rate="readAloudRate"
  @toggle="toggleReadAloudExtras"
  @toggle-slow="toggleReadAloudSlow"
/>
<!-- 内容节点继续沿用生产页的 v-read-aloud 绑定与 renderRichMarkdown。 -->
```

最低保证：展开状态通过 `aria-expanded` 表达，按钮可键盘操作；可读块、加载/播放/暂停/重试等由 composable 管理，组件自身不生成音频。受保护行为：不改来源引用、服务端 contentVersion、请求/缓存、取消和跨会话停止逻辑；流式未完成文本不得当作稳定已保存来源。收起会停止当前朗读，不将按钮包装成任意文本播放器。

桌面展开后提供慢速切换，初始为正常速度，慢速设置为 0.8 倍。速度仅作用于当前页面的播放实例，沿用已准备或已播放的音频。进入窄布局后回到正常速度并隐藏该控件。

当前生产边界：AI 对话使用 `assistant_message` 和真实会话/消息；错题教练用 `wrong_question`；拍照教练已接入，但 scope 依赖 `snapshot.wrongQuestionId`，来源为 `photo:<sessionId>:<ref>`，不能宣传未关联错题 ID 的拍照会话一定可播放。主题/例外：普通入口按主题文字、边框、选中层消费，音频状态保留现有语义。验证：展开/收起、可读块、播放暂停、切会话/阶段停止、失败重试与来源更新；真实播放必须有后端来源及音频证据。

## VoiceRecordingFeedback / VoiceInputAvailability / useVoiceInput

源码：[VoiceRecordingFeedback.vue](VoiceRecordingFeedback.vue)、[VoiceInputAvailability.vue](VoiceInputAvailability.vue)、[useVoiceInput.ts](../composables/useVoiceInput.ts)。

| 项目 | API / 正式消费者 |
| --- | --- |
| `VoiceRecordingFeedback` | 必需 `keyboardHeld: boolean`，可选 `anchor?: HTMLElement \| null`；无 slot/event；`AiTeacher`、`WrongQuestionCoach`、`PhotoSessionCoach` |
| `VoiceInputAvailability` | 必需 `status: 'unchecked' \| 'loading' \| 'ready' \| 'disabled' \| 'error'`，可选 `message?: string`；`retry()`；无 slot；当前仅 `WrongQuestionCoach`、`PhotoSessionCoach` |
| `useVoiceInput` | 三页均接入；`surface` 为 `ai_coach` / `wrong_question` / `photo_session`；必需 `contextId`、`onTranscript`、`onError`，可选 `ensureContext`、`targetKey`、`draft`、`draftRevision` |
| 返回状态 / 事件方法 | `available`、`availabilityStatus`、`state`、`keyboardHeld`、`holdHint`、`begin` / `finish` / `cancel`、`keydown` / `keyup` / `cancelKeyboard`、`refreshAvailability` |

```vue
<!-- 使用正式页面已接入的 voiceInput；模板把嵌套 ref 明确取 .value。 -->
<VoiceInputAvailability
  :status="voiceInput.availabilityStatus.value"
  @retry="voiceInput.refreshAvailability"
/>
<VoiceRecordingFeedback
  v-if="voiceInput.state.value === 'recording'"
  :keyboard-held="voiceInput.keyboardHeld.value"
  :anchor="composerInput"
/>
```

这不是完整输入框集成范例；新消费者应读三页的 gesture/keydown、busy、历史版本、阶段与草稿修订条件，不能只复制两段展示标签。`AiTeacher` 有语音输入/录音展示，但目前未消费可用性提示组件，不扩大该提示的覆盖声明。

最低保证：availability 仅 error 时提示重试且文字输入可继续；录音光晕仅 recording 时展示，pointer 与 keyboard 文案不同、`role=status`、不拦截点击并适配 viewport/输入框锚点。录音专用变量 `--gradient-voice-recording`、`--color-voice-recording-*` 是已批准的局部例外，保留 reduced-motion；不能改成每种主题主色。

拍题辅导仅在确认长按后检查语音可用性。检查失败时，输入框旁的重试只重新检查；恢复后仍由学生再次长按发起录音。[#1398](https://github.com/qshanx/xiangyang/issues/1398)

错题辅导和拍题辅导只保留输入框语音入口：电脑聚焦后按住空格、松开回填，手机长按空输入框；不再增加独立“按住说话”或话筒按钮。识别文字仅回填草稿，须手动发送。确认来源：[#1066 输入区纠正](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6379011293)。

受保护行为：短空格正常输入、输入法/修饰键不触发录音；长按松开结束；准备/转写状态不误显示光晕；上下文或阶段切换取消；结果只合入原草稿，不能覆盖已更新草稿；已有字数上限与发送语义不变。真实权限、安全上下文、麦克风与 availability/transcription 请求继续由 composable 负责，展示组件不授予能力。

验证：error→retry、其他 status 隐藏、文字降级；真实 pointer/空格、取消、麦克风权限失败、键盘弹出、双端定位、reduced-motion；真实后端转写与会话/草稿不串写。仅展示录音动画不能证明实际录音可用。

## GrowthFeedback：完成反馈

错题辅导仍使用原有非阻塞文字提示，不接入课时的 GrowthFeedback 弹层。`WrongQuestionCoach.vue` 与 `PhotoSessionCoach.vue` 在服务端确认本次完成并返回成功后调用局部 `views/student/components/coaching-completion-fireworks.ts`，播放两秒无声音、不拦截操作的烟花；减少动态效果时保留文字而不播放。失败、刷新和重入不触发。开发专用 `/prototype/ui-components#growth-title` 提供“预览两秒完成烟花”，仅展示效果，不提交学习记录。

源码：[GrowthFeedback.vue](GrowthFeedback.vue)、[learning-completion-feedback.ts](../modules/learning-completion-feedback.ts)。生产当前仅 `LessonReading.vue` 以 `taskType='lesson'` 消费；practice 为现有展示合同，暂无生产接入。

| API | 合同 |
| --- | --- |
| 必需 props | `visible: boolean`、`subject: string`、`task: string`、`taskType: 'lesson' \| 'practice'` |
| 联合类型 | lesson 不传计数；practice 必需 `correctCount: number`、`totalCount: number` |
| 可选 props | `sourceId?: number` 兼容现有调用；展示模块不解释/持久化来源 ID |
| events / slots | `close()`；无 slot |

```vue
<!-- LessonReading 的正式调用形态。 -->
<GrowthFeedback
  :visible="showFeedback"
  subject="课时学习"
  :task="lesson.title || '本课时'"
  task-type="lesson"
  :source-id="lesson.id"
  @close="showFeedback = false"
/>
<!-- 仅作展示合同，不代表练习已接入： -->
<GrowthFeedback
  :visible="showPracticeExample"
  subject="数学" task="练习示例" task-type="practice"
  :correct-count="3" :total-count="5"
  @close="showPracticeExample = false"
/>
```

最低保证：visible 控制展示、关闭回调、内容与下一步一致。lesson 引导 `/student/practice`；practice 按 `Math.round(correctCount / totalCount * 100)` 得到正确率，低于 60% 继续练习，至少 60% 去 `/student/wrong-book`，不合法计数显示结果未同步；“查看成长档案”关闭后去 `/student/report`，“继续”仅关闭。受保护行为：不编造能力提升、不持久化完成、不代替课时完成请求，不更改计算阈值/路由/按钮语义；点击遮罩关闭仍有效。

主题/例外：面板/文字/边框、主行动与前景、成功/风险、建议区跟随语义变量，不保留 Meadow 硬编码色；庆祝图标保留。验证：lesson、practice 的 59%/60% 与无效计数、三个按钮和遮罩、长任务名、双主题/双端与 reduced-motion；lesson 的真实完成记录由页面路径另外验证。

## 布局、资料与未登记组件

`MobileBottomNavigation` props 为 `items: MobileNavigationItem[]`、可选 `activeTo`；item 为 `label`、`to`、`icon`、可选 `activePaths`，无公开 slot/event。生产 `StudentLayout` 决定当前导航及隐藏条件。最低保证与受保护行为：激活/aria-current、原路由跳转、现有手机主入口及拍照/教练专注布局不变；验证各入口和安全区域/遮挡，不能只看组件孤立截图。

`StudentProfileDrawer` props 为 `modelValue: boolean`、可选 `showAccountFacts`，event 为 `update:modelValue(boolean)`，无公开 slot。生产 `StudentLayout`、`Profile.vue` 消费。最低保证与受保护行为：加载/失败重试、真实头像/昵称更新、账号事实显示条件、保存禁用与版本校验、取消关闭不变。主题例外：其真实抽屉根用 `student-garden-drawer` + `student-style-${studentStyleTheme}` 恢复 Teleport 后的双主题；不能把这套资料抽屉 class 推广给其他弹层。验证两主题真实 drawer computed style、双端遮挡/滚动/焦点、取消，以及真实保存后重新读取账号；本次不重构其数据/API。

### 复杂业务组件地图

下列组件沿现有生产路径登记；本轮首批配色修改仍只涉及已约定共享组件，不扩大为复杂业务重做。旧样式或硬编码不因登记而自动成为获准主题例外；新增消费者先核对当前合同与实际页面。

| 正式组件 / 源码 | 生产消费者 | 数据责任与最低边界 |
| --- | --- | --- |
| [TodayLearningSection](TodayLearningSection.vue) | [Dashboard](../views/student/Dashboard.vue) | 页面传入 plan、planStatus、startingItemRef、todayStudyMinutes、可选 vocabularyTiming；组件发 start(item)/refresh，并自己读取错题 summary 与词汇 overview。保留安排加载/失败/空态、独立区块重试、账号切换失效、教材范围及原入口；不能当成纯展示通用卡片 |
| [AssessmentAnswerCard](student/AssessmentAnswerCard.vue)；[LearningAssessmentWorkspace](student/LearningAssessmentWorkspace.vue) | [AiTeacher](../views/student/AiTeacher.vue) 直接消费卡片或通过 Workspace | 卡片用真实 assessmentRef 自读答题卡、恢复/保存草稿、完整作答后提交并发 completed；close/continue 由页面接续，主观题待过程批改不能说成已自动批改。Workspace 负责准备课前/课后测评引用；不能用 CoachAnswerOptions 替换完整测评状态与保存合同 |
| [PhotoCamera](photo-study/PhotoCamera.vue) / [PhotoCameraCrop](photo-study/PhotoCameraCrop.vue) | [PhotoStudy](../views/student/PhotoStudy.vue)；Crop 由 Camera 消费 | 相机经 usePhotoCamera 管理设备与捕获，向页面发文件/裁剪坐标；页面负责上传/失败队列/批次。保留权限失败后的相册选择、busy/捕获禁用、手机取景与手动单题裁剪，不把拍到图等同识别完成 |
| [PhotoRegionPicker](photo-study/PhotoRegionPicker.vue) / [PhotoBatchReview](photo-study/PhotoBatchReview.vue) | [PhotoStudy](../views/student/PhotoStudy.vue) | 页面提供权威 batch/candidate/原图/保存状态；组件处理题框或本地编辑并发修改/识别/学习/收录等意图，页面负责持久化与版本。保留 dirty/busy、已有会话/收录后的范围只读、人工核对和不同采集模式；不能将前端 ready/选择状态当作已收录 |
| [TestDialog](test-center/TestDialog.vue) / [CropSelection](test-center/CropSelection.vue) | 教师 [TestManagement](../views/teacher/TestManagement.vue) | TestDialog 为原生 modal + 默认 slot，open/title/busy 由页面控制，busy 时关闭受限；CropSelection 读取教师材料并输出裁剪参数，页面保存配图。保留焦点/取消与正在提交限制，不使用资料抽屉 class 替换测试弹层 |
| [PrivateAsset](test-center/PrivateAsset.vue) | [TestManagement](../views/teacher/TestManagement.vue)、学生 [TestCenter](../views/student/TestCenter.vue) | 按 id/role 从对应受保护 API 读取 Blob，组件维护对象 URL、错误与卸载清理；页面负责可访问引用与测试状态。保留教师/学生角色边界，预览 fixture URL 不证明真实私有材料授权 |
| [LearningReportAttachment](learning-report/LearningReportAttachment.vue) | [AiTeacher](../views/student/AiTeacher.vue) | 校验消息附件，轮询真实 job/version，处理失败重试、限流、下载与失权清理；服务端负责生成 Word/版本。保留切会话、可见性/取消、报告 ID 与版本一致，不从展示标签推断文档已生成 |
| [LearningReportContent](learning-report/LearningReportContent.vue) | 家长 [LearningReportDetail](../views/parent/LearningReportDetail.vue) | 纯呈现 content 与 imageUrls，区分学习记录/AI 归纳/建议，安全公式渲染、表格滚动、缺图说明；页面负责授权读取、报告版本/图片 URL/下载与已读。保留资料限制与来源标记，不让组件请求或生成报告 |

地图项最低验证：源码核对消费者和状态责任；真实浏览器检查关键状态、两端焦点/溢出/关闭；涉及修改时沿相应真实上传、保存、提交、授权或下载路径检查恢复结果，分别记录证据。只登记地图不表示本轮已重新验收所有业务链路。

其他业务组件不因置于本目录就自动成为全站标准。新增共享消费时补：生产消费者、真实 props/slots/events、最低保证、受保护行为、主题规则与例外、验证步骤和通过标准。业务局部展示保留已批准方向；品牌 Logo 固定品牌色、手机错题本局部色和专用业务图例依设计系统处理。

## 查看真实组件与验收

在 `frontend/` 运行 `npm run preview:student-ui`，打开 `http://127.0.0.1:5198/prototype/ui-components`。开发专用页面导入真实组件，展示双主题、选择/禁用/焦点、朗读开关、受控录音/可用性和完成反馈；仅 ui-preview 模式注册，普通 dev 与生产无此入口，也不加到产品导航。它使用示例数据，无法替代真实录音/朗读或学习完成记录。

组件浏览器专项可在 `frontend/` 直接运行；测试自行启动临时端口的 ui-preview 服务并在结束后关闭，无需先手动启动预览：

```bash
CHROME_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
UI_COMPONENTS_EVIDENCE_DIR="/tmp/xiangyang-ui-components" \
node --experimental-strip-types --test test/ui-components.browser.integration.spec.mjs
```

浏览器路径按本机实际 Chrome/Chromium 调整；`UI_COMPONENTS_EVIDENCE_DIR` 可省略，设置后保存组件截图。该检查覆盖真实组件展示与事件，不能代替真实后端或线上证据；缺少浏览器时必须报告未验证。正式发布证明仍由 `scripts/local-ci.sh` 入口产生。

| 证据层 | 最低步骤 | 通过标准 |
| --- | --- | --- |
| 源码/单测 | 核对 API、消费者与语义变量，跑受影响测试和现有部分 CI | 合同与保护行为通过；记明实际组件/范围，不能写成浏览器或后端成功 |
| 浏览器外观/交互 | 实际示例与受影响生产页；garden / smart-blue，手机 320/390/430px、电脑 1024/1440px | 正式组件状态正确，焦点可见、无溢出/遮挡，主操作/返回/弹层符合两端批准布局；保留截图与版本 |
| 真实后端路径 | 整套环境经 `scripts/local-staging.sh`，真实账号与已保存题目/消息/课时 | 正确请求、结果与恢复记录；只对实际覆盖的题卡、转写、朗读、课时等路径报告通过 |

在 Issue 记录适用层的证据、版本和未覆盖范围。纯视觉改动核对真实页面；改变交互时验证操作，涉及服务端行为时核对真实后端结果。保留现有强制检查；不把 Mock/预览、源码断言、构建或健康页称为功能验收。本轮样式收口不授予关闭 Issue、合并或部署权限，继续遵守现有门禁。

## 教材学习册：知识库管理预览局部组件

`textbook/StructuredTextbookReader.vue` 只消费既有授权文档响应中的同代 `textbook` 与 `contents`，按章节及知识点、思考交流、例题原解、练习复习四栏呈现；`source-page(pageNumber)` 交给 KnowledgeBase 页面已有 PDF 读取器处理。`TextbookQuestion.vue` 与递归 `TextbookParts.vue` 仅由阅读器内部使用，保留题干、各级分问、选项、真实题图、知识点关系及前置材料；前置材料不自动带出原解，原解单独折叠。

原书转录经 `textbookOriginal.ts` 按原字符安全呈现，保留填空连续空格、横线和数学符号；结构片段未覆盖原文时按完整 originalText 呈现，保留前导语与原编号而不重复分问；AI 文章沿用 `richMarkdown`。同一物理页拆出的栏目片段按顺序还原为一个原页对照。组件不请求数据、不写审核或评分，不把本地预览作为线上教材验收；图像缩放复用 Element Plus。验证入口为 `structured-textbook-v3-reader.spec.mjs`、`textbook-original.spec.mjs` 及现有知识库授权/PDF 读取回归。
