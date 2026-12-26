# 当前 UI 设计系统与开发流程

关联 [Issue #1006](https://github.com/qshanx/xiangyang/issues/1006)。本文件是主题与验收入口；组件 API、消费者和示例见 [组件使用合同](../frontend/src/components/README.md)。根目录 [design.md](../design.md) 保留 Meadow 历史设计，遇到当前学生/角色主题差异，以本文件、组件合同和实际源码为准；新业务选择仍须先记入对应 Issue。

> 以已确认的设计和用户目标为准。下表提供实现参考，组件选择可调整；共享接口、权限和状态含义仍须保持。设备范围遵循[根规则](../AGENTS.md#电脑端-ui-与手机端范围)，暂停期间不执行手机测试。

## 从需求到组件

| 要做的事 | 正式入口 / 页面范例 | 适用边界 |
| --- | --- | --- |
| 按钮、表单、表格、抽屉等基础控件 | Element Plus；`src/assets/styles/global.scss` 的控件映射 | 保留控件原有键盘、禁用、校验语义，避免新增通用封装 |
| 普通标题与描述 | `PageHeader`；`LearningCourses.vue`、`Notifications.vue` | 不替换学习教练的返回栏、阶段导航或已批准的手机页头 |
| 学生页面页宽与正文 | `StudentPageHeader`；`StudyAnalysis.vue`、`StudyRecords.vue` | 是页头加默认 slot 容器，没有 actions slot；现有消费者也可只显示页头 |
| 对话题卡选择 | `student/CoachAnswerOptions`；`AiTeacher.vue`、`WrongQuestionCoach.vue`、`PhotoSessionCoach.vue` | 选择组件不提交答案、不批改；调用方保存草稿并决定禁用 |
| 英文朗读入口与播放 | `ReadAloudOptions` + `useEnglishReadAloud`；同上三页 | 展开控制不等于播放能力；必须使用已保存来源与服务端块引用 |
| 长按/空格语音输入、录音反馈与可用性 | `useVoiceInput`、`VoiceRecordingFeedback`、`VoiceInputAvailability` | 按生产消费者接入范围使用，具体差异见组件合同 |
| 学习完成反馈 | `GrowthFeedback` + `learning-completion-feedback`；`LessonReading.vue` | 生产当前只有 lesson；practice 是展示合同，不能声称所有练习已接入 |
| 学生导航与资料弹层 | `StudentLayout`、`MobileBottomNavigation`、`StudentProfileDrawer` | 保留现有导航、数据来源、账号版本校验与弹层主题 |
| 其他业务局部模块 | `components/photo-study/`、`test-center/`、`learning-report/`、`student/` 及 `views/student/components/` | 按现有业务消费者复用，不提升为全站基础组件；新增共享范围需记录合同 |

`StudentCard` 是未接入生产的遗留包装，不作为新页面标准；`useLearningCoach(createPrototypeLearningCoachGateway())` 只供 `LearningCoachDemo.vue` 使用，不替代正式教练会话、流式回复、草稿与权限处理。

## 主题由作用域与加载顺序共同决定

真实入口为 [index.scss](../frontend/src/assets/styles/index.scss)：`variables → reset → global → student-meadow → student-garden → student-garden-learning → student-sage`。禁止只读某一层颜色就判断最终外观，修改前检查实际元素的 computed style 与选择器作用域。

| 层 / 作用域 | 当前责任 | 必须保留 |
| --- | --- | --- |
| `variables.scss`、`global.scss` | 全局文字、色彩、间距、圆角、焦点及 Element Plus 基础映射 | 教师 `:root[data-workspace-theme='teacher']` 青蓝、管理端 `admin` 靛蓝与公共基础 |
| `[data-student-meadow]` | 学生基础布局和既有控件适配 | 不把 Meadow 历史色当成所有学生主题的最终色 |
| `[data-student-garden]` 与 `data-student-style` | 学生主题；`StudentLayout` 携带作用域，`useStudentStyleTheme` 管理选择 | 电脑端无有效偏好时默认 `smart-blue`（智能少年蓝），手机端仍默认 `garden`（向阳绿）。沿用 `xy-student-style-theme`，仅主动切换时保存，已选主题优先 |
| `student-garden-learning.scss` | 学习页局部适配 | 仅按影响范围修复，不扩大页面选择器 |
| 最后的 `student-sage.scss` | `garden` 主题使用晴日配色，黄色表示主行动，绿色表示选中或正向反馈 | 只覆盖 garden；smart-blue、教师、管理端保持各自主题 |

按语义取变量，不按颜色名称机械替换：

| 用途 | 变量 / 规则 | 通过标准 |
| --- | --- | --- |
| 主行动 | `--color-primary` / `--color-primary-dark`，亮底文字用 `--color-text-on-bright` | garden 黄色底配深色文字；smart-blue 保持蓝色主题；实际文字可读 |
| 选中、答题勾选 | `--color-secondary` / `--color-secondary-bg` / `--color-secondary-dark` | garden 保留绿色，smart-blue 跟随蓝色；选中不是“答对” |
| 成功、风险、错误 | `--color-success` / `--color-warning` / `--color-danger` | 表达真实状态，不只用色彩传达结果 |
| 文字、面板、边框 | `--color-text-*`、`--color-bg-*`、`--color-border*` | 切主题后无旧硬编码色漏出；长文字、公式不撑破布局 |
| 键盘焦点 | `--color-focus-ring` | Tab 操作可见，不能因禁用/hover 样式遮蔽 |
| Element Plus 原生控件 | 当前作用域的 `--el-*` | garden 原生选中强调仍是绿；主行动需按页面现有批准规则使用，不能全局改 `--el-color-primary` 为黄 |

允许的例外必须能指出源码和已批准范围：`BrandLogo` / 品牌图片保留品牌色；真实 recording 状态使用 `--gradient-voice-recording`、`--color-voice-recording-*`；手机错题本使用 `--color-mobile-notebook-*`，不覆盖桌面；教师/管理端与专用业务图例保留语义。例外不能成为新共享控件写死旧主题色的理由。

Element Plus 抽屉/弹层可能 Teleport 到 `body`，不能假定继承学生布局变量。[StudentProfileDrawer](../frontend/src/components/StudentProfileDrawer.vue) 通过 `student-garden-drawer` + `student-style-${studentStyleTheme}` 在真实抽屉根恢复双主题，是资料抽屉范例。不要给所有弹层盲加这个 class：先确认当前组件的 Teleport 根、作用域、已批准角色样式与实际 computed style。`VoiceRecordingFeedback` 的专用变量在 `:root`，适用其现有 Teleport 录音光晕。

## 待核查与后续迁移清单

以下已定位到源码挂载点，属于 Issue #1006 的后续收口清单；本轮没有修改，也尚未完成双主题实际弹层验收。Teleport/append-to-body 与局部 class 存在主题继承风险，不能只凭源码判定已经发生视觉缺陷。

| 对象 / 真实入口 | 当前源码事实 | 下一步核查与保护边界 |
| --- | --- | --- |
| [LearningProjectEditor](../frontend/src/views/student/components/LearningProjectEditor.vue)，由 [AiTeacher](../frontend/src/views/student/AiTeacher.vue) 打开 | el-dialog 带 `student-garden-drawer`，未带当前 `student-style-*`；按钮/勾选/焦点消费 primary | 检查真实弹层根 garden/smart-blue 变量与选择/行动语义后再决定迁移；保留创建、教材选择、项目指令、保存中关闭限制与 API |
| [AiTeacher](../frontend/src/views/student/AiTeacher.vue) 的模型、对话指令、轮次切换弹层 | `teacher-picker`、`coach-instruction-dialog` 使用 append-to-body；轮次确认显式 Teleport 到 body | 分别检查实际主题、焦点返回、busy/取消与双端滚动；保留模型切换、指令保存、暂停/切换轮次语义，不套用资料抽屉 class |
| [NotebookCreateDialog](../frontend/src/views/student/components/NotebookCreateDialog.vue)，由 [WrongBook](../frontend/src/views/student/WrongBook.vue) 消费 | 新建弹窗 append-to-body；放弃未保存名称时还调用 ElMessageBox 确认 | 同时核查新建与二次确认弹层的变量、焦点和错误；保留名称校验、保存防重入、放弃确认与真实创建请求 |
| [WrongBook](../frontend/src/views/student/WrongBook.vue) 错题详情；[WrongQuestionUploadDialog](../frontend/src/views/student/components/WrongQuestionUploadDialog.vue) | 详情 drawer 为 `notebook-detail-drawer` + append-to-body，手机还有专用错题本色；上传框由 [DesktopPhotoStudy](../frontend/src/views/student/DesktopPhotoStudy.vue) 消费且 Teleport 到 body | 按各自入口核查详情/上传/图片预览的主题和焦点；保留手机错题本局部方向、详情关闭、上传/核对与原图查看，不把资料抽屉主题类盲推到这些弹层 |

只有实际浏览器证实差异并明确目标语义后才做局部迁移；相关页面交互/后端结果另行保留证据。此表不代表以上业务已修复或已完成专项验收。

## 每次修改的交付合同

1. 在对应 Issue 记录目标页面、入口和用户步骤，参考生产页面；写清最低功能、受保护行为、允许例外与不做范围。发现合同与源码不符，先更新事实；新增业务选择先更新 Issue。
2. 在主题与公开契约范围内自主选择实现。样式收口不得重构会话 API、流式回复、权限、草稿/历史记录、完成计算或路由，也不进行全站重做。
3. 在真实页面检查布局和交互；修改共享组件时补验受影响状态，涉及后端行为时验证真实请求和结果；记录精确版本、步骤、结果、截图及未覆盖内容。
4. 稳定提交后由 `bash scripts/local-ci.sh` 默认自动规划实际受影响的部分 CI；覆盖哪些组件及依据写入 Issue。遵守现有 PR 流程，不自行新增 CI/PR 门禁，不把本文件当作合并、部署或人工验收授权。

## 验证层与通过标准

| 层 | 步骤 | 能证明什么 / 通过标准 |
| --- | --- | --- |
| 源码与单测 | 核对正式 import/props/events、主题变量、消费者条件；跑受影响测试与部分 CI | API 与受保护逻辑不变，选择/禁用/反馈计算等契约通过；不能证明真实外观或服务可用 |
| 真实浏览器 | 运行 `frontend` 的 `npm run preview:student-ui`，打开 `/prototype/ui-components`；切 garden / smart-blue，检查默认、选中、禁用、焦点和完成弹层 | 使用真实组件；无旧配色、遮挡或横向溢出；键盘/关闭/导航行为符合合同。此入口只在 ui-preview 模式注册，普通 dev 和生产均无入口 |
| 真实页面外观与交互 | 在受影响页面检查双方主题，电脑 1024/1440px，手机恢复专项后再验 320/390/430px；检查首屏主操作、返回、滚动、焦点和弹层 | 保留手机简约与电脑独立布局；展示示例通过不能替代页面继承/业务交互 |
| 真实后端路径 | 整套联调只经 `bash scripts/local-staging.sh`；使用真实账号、会话与已保存来源，核对录音转写、朗读、题卡提交或课时完成的实际请求和恢复结果 | 数据和权威状态正确；真实草稿不被覆盖，错误可恢复；涉及的路径才能称为本地端到端通过 |

组件示例的录音/可用性/完成状态为受控展示，不上传录音、不代表真实服务成功、不提交学习记录；真实后端未验证时明确写“未覆盖”。本地、模拟、线上证据分别记录，Issue 关闭仍需独立人工验收门禁。
