# 原前端通用阶段未对应的 38 项

[返回评审页](README.md) · [原 PR](https://github.com/qshanx/xiangyang/pull/1520) · [结构化结果](results.json)

原运行 `20261213-003714-384` 的通用阶段缺少浏览器、专用开关或独立数据服务等条件，542 项按条件跳过。随后在浏览器组中按名称逐条对上 504 项。剩余 38 项里此前增跑了 7 项，4 项通过，3 项失败或超时，另 31 项原先未安排独立执行。

- B01–B31 均已运行。原路径通过 12 项，另 12 项调整测试入口或夹具后按当前流程通过，修复查看漏计后通过 1 项。6 项旧测试仍要求普通对话展示已撤的学习轮次面板。
- T01–T03 属于同一测试文件。修前 2 项读取空元素，另 1 项等待新窗口超时。修后 3 项均通过，保留单页校验、输入和模型切换等检查。
- A01–A04 为此前通过的 4 项，本次也复跑通过。立项时按顶层测试名称计数，嵌套子项和诊断重复次数不再计入总数。

| 编号 | 测试项 | 首次 | 最终 | 复验内容与限制 |
| --- | --- | --- | --- | --- |
| B01 | 登录表单与跳转 | 失败 | 现行路径通过 | 旧入口锚点已撤。改走当前登录页，核验身份、校验、密码显示、重复提交保护与登录会话。 |
| B02 | 网络失败后恢复 | 失败 | 现行路径通过 | 过期入口和提示文案挡住了断言。验证断网解除锁定、键盘与减少动画偏好。 |
| B03 | 受保护地址 | 通过 | 原路径通过 | 访问受保护页面后登录，保留回跳位置。 |
| B04 | 两个入口的 Agent 选择 | 通过 | 原路径通过 | 由项目的 browser-postgres 环境启动真实控制器与临时数据库，核对两处选择的持久化。 |
| B05 | 课时 Markdown | 通过 | 原路径通过 | 讲解结构正常，未显示编写标记。 |
| B06 | 登录与访客首页 | 通过 | 原路径通过 | 访客进入体验页，已登录和新注册用户进入正式页面。 |
| B07 | 普通会话内的轮次选择器 | 失败 | 原脚本未通过，现行隔离通过 | 旧测试依赖已撤的实验选择器。复验普通会话不会发起轮次请求。 |
| B08 | 首次选择课程和课时 | 失败 | 原脚本未通过，现行隔离通过 | 旧测试要求未选课时直接展示课程卡。复验普通对话能进入且不强制开课。 |
| B09 | 恢复旧轮次后重新选课 | 失败 | 原脚本未通过，现行隔离通过 | 旧测试依赖原轮次面板。复验传入旧数据不会把普通对话转成轮次。 |
| B10 | 知识点与教材自动绑定 | 失败 | 原脚本未通过，现行隔离通过 | 旧测试要求通过旧面板自动绑定。复验普通入口不发教学轮次或自动发言请求。 |
| B11 | 课前小测选择 | 失败 | 原脚本未通过，现行隔离通过 | 旧测试要求普通聊天出现昨日回顾。复验普通对话不触发小测或隐式发送。 |
| B12 | 确认昨日回顾再小测 | 失败 | 原脚本未通过，现行隔离通过 | 旧测试从已撤的普通聊天确认框进入。复验无隐式保存，另有教师任务正向启动对照。 |
| B13 | 小测成绩与补救 | 通过 | 原路径通过 | 单独启用测试开关，原流程按服务端结果展示成绩与补救。 |
| B14 | 家长登录 | 失败 | 现行路径通过 | 原脚本等待旧角色类名。按当前选中身份和登录完成后的实际路由核对。 |
| B15 | 家长报告 | 失败 | 现行路径通过 | 旧练习报告路由与旧指导面板已撤。复验家长首页与当前报告、统计、空数据和刷新失败清空，不计旧指导面板。 |
| B16 | 批次深链 | 通过 | 原路径通过 | 等待服务端确认收录方式，读取失败允许重试。 |
| B17 | 继续未完成的批次 | 通过 | 原路径通过 | 重进草稿后清理地址中的旧手动收录参数。 |
| B18 | 丢弃裁剪 | 通过 | 原路径通过 | 只有保存成功后才显示已收录操作。 |
| B19 | 手动框选和收录 | 失败 | 现行路径通过 | 原脚本预期自动打开地图。复验上传、保存、失败重试及主动加入错题本，未触发自动求解。 |
| B20 | 创建响应丢失 | 通过 | 原路径通过 | 核对已提交的候选题，无重复创建。 |
| B21 | 错题详情查看统计 | 失败 | 修复后通过 | 真实回归。抽屉显示成功却少记一次查看。补记成功且匹配的当前题，列表加载不计，重复打开去重，统计失败不挡操作。 |
| B22 | 自主学习课程书架 | 通过 | 原路径通过 | 验证筛选、游标、分页、授权失效和响应式布局。 |
| B23 | 学生导航 | 失败 | 现行路径通过 | 原脚本在桌面等移动抽屉，并依赖已撤评分环。验证现行桌面及手机入口、跳转、刷新与写入边界，含 7 个子项。 |
| B24 | 侧栏选中状态 | 失败 | 现行路径通过 | 原脚本锁定单像素边框。改验四边一致、左右内缩和选中背景可区分。 |
| B25 | 切换和保持主题 | 失败 | 现行路径通过 | 原脚本在桌面点击移动专属入口。按现有桌面主题选项核对跨页及刷新保持。 |
| B26 | 测评中心预览 | 通过 | 原路径通过 | 在独立 UI 预览模式验证教师与学生互动，不依赖真实模型。 |
| B27 | 测评中心端到端 | 通过 | 原路径通过 | 专用临时数据库和确定性模型，验证教师上传、订正、分发、学生回答和教师回看。 |
| B28 | 单词草稿、订正和复习 | 失败 | 现行路径通过 | 旧测试服务漏注册进度接口，返回 404。临时环境注册现有控制器，核对刷新恢复、输入、辨义、订正和复习日期。 |
| B29 | 错题题卡作答 | 失败 | 现行路径通过 | 原脚本找旧上传按钮。以合成图片题进入现有练习阶段，检查选择、填空、刷新、重复题卡号、失效题卡与继续对话。 |
| B30 | 错题流式链路 | 失败 | 现行路径通过 | 换用合成图片会话入口，核验图片可读、实际 HTTP、流式首段、三类耗时记录同一追踪号和数据库。 |
| B31 | 错题三阶段和归集 | 失败 | 现行路径通过 | 旧上传、旧重试和定时归集假设已变。验证学习地图、复述、变式、停止和重试、双窗口、重进与后台分批归集。测试主动触发到期，未等真实空闲周期。 |
| T01 | 五条高风险操作 | 失败 | 修复后通过 | 原脚本在欢迎页读取尚未渲染的历史回答。改为主动选择历史会话并校验会话地址，再验证新对话、输入、教材和模型切换。 |
| T02 | 历史区与站点主题 | 失败 | 修复后通过 | 原脚本同样在欢迎页读空元素，且仍依赖旧抽屉和固定蓝色。现核对历史栏收起与展开、正文宽度和当前主题。 |
| T03 | 同版原页预览 | 超时 | 修复后通过 | 原脚本等新窗口 60 秒超时。现检查页内预览、第 7 页可解码、同版哈希和版本号、关闭并刷新重开。无弹窗、无整本下载。 |
| A01 | 讲解正文 | 此前通过 | 原路径通过 | 四种宽度核对正文、公式、表格和滚动。 |
| A02 | 工作区排版 | 此前通过 | 原路径通过 | 保留原有富文本块及响应式工作区检查。 |
| A03 | 会话图片 | 此前通过 | 原路径通过 | 普通教练登录态预览，刷新同一会话后重新取图。 |
| A04 | 几何图示 | 此前通过 | 原路径通过 | 普通教练流式绘图、历史回放与手机宽度适配。 |

## 原名、位置与复验对应关系

复验标签是本次本机记录索引，原始测试日志保留在隔离目录。以下名称及结果供回查，文件链接对应本次受测提交。原入口已变化的 12 项使用隔离测试适配，未将跨模块适配作为产品改动提交。只记录原测试名、说明和校验值，不上传完整日志、账号、令牌或数据库。

### B01　登录表单与跳转

[frontend/test/auth-reference.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/auth-reference.browser.integration.spec.mjs)

- 原测试　reference login: validation, roles, password visibility, failure, pending lock, real session and redirect
- 本次记录　`auth-finalpg #1`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`auth-first #1`

### B02　网络失败后恢复

[frontend/test/auth-reference.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/auth-reference.browser.integration.spec.mjs)

- 原测试　reference login: network failure unlocks form, reduced motion and safe redirect
- 本次记录　`auth-finalpg #2`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`auth-first #2`

### B03　受保护地址

[frontend/test/auth-reference.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/auth-reference.browser.integration.spec.mjs)

- 原测试　reference login preserves a protected return location
- 本次记录　`auth-finalpg #3`
- 修前记录　`auth-first #3`

### B04　两个入口的 Agent 选择

[frontend/test/coach-agent-owner.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/coach-agent-owner.browser.integration.spec.mjs)

- 原测试　Agent actual pages persist choices through real controllers and PostgreSQL in both entries
- 本次记录　`pg-gate #1`
- 修前记录　`20261213-043114-20819 / browser-postgres`

### B05　课时 Markdown

[frontend/test/learning-lesson-markdown.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-lesson-markdown.browser.integration.spec.mjs)

- 原测试　learning lesson displays Markdown structure without raw authoring markers
- 本次记录　`final-other #6`
- 修前记录　`general-first #2`

### B06　登录与访客首页

[frontend/test/authenticated-home-entry.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/authenticated-home-entry.browser.integration.spec.mjs)

- 原测试　访客看体验页，已登录和注册成功进入正式页面
- 本次记录　`final-other #5`
- 修前记录　`general-first #1`

### B07　普通会话内的轮次选择器

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　opt-in browser integration keeps the learning-scope selector and switch confirmation usable at 1440 and 390
- 本次记录　`round-final #1`
- 复验内容　current contract for old fixture 13 — ordinary chat never initiates a retired round
- 在 `legacy-final` 中重新执行了原测试，旧面板仍未出现。对应的正反向复验单独记录。
- 修前记录　`round-first #1`

### B08　首次选择课程和课时

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　AI 教练在未选课时先以课程、课时卡片收集学习范围
- 本次记录　`round-final #2`
- 复验内容　current contract for old fixture 14 — ordinary chat never initiates a retired round
- 在 `legacy-final` 中重新执行了原测试，旧面板仍未出现。对应的正反向复验单独记录。
- 修前记录　`round-first #2`

### B09　恢复旧轮次后重新选课

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　AI 教练恢复旧轮次后仍允许学生重新选择课程和知识点
- 本次记录　`round-final #3`
- 复验内容　current contract for old fixture 15 — ordinary chat never initiates a retired round
- 在 `legacy-final` 中重新执行了原测试，旧面板仍未出现。对应的正反向复验单独记录。
- 修前记录　`round-first #3`

### B10　知识点与教材自动绑定

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　学生确认知识点后自动绑定教材，并把知识点传入苏格拉底对话
- 本次记录　`round-final #4`
- 复验内容　current contract for old fixture 16 — ordinary chat never initiates a retired round
- 在 `legacy-final` 中重新执行了原测试，旧面板仍未出现。对应的正反向复验单独记录。
- 修前记录　`round-first #4`

### B11　课前小测选择

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　entry assessment presents the server-issued previous-lesson choice at 1440 and 390
- 本次记录　`round-final #5`
- 复验内容　current contract for old fixture 17 — ordinary chat never initiates a retired round
- 在 `legacy-final` 中重新执行了原测试，旧面板仍未出现。对应的正反向复验单独记录。
- 修前记录　`round-first #5`

### B12　确认昨日回顾再小测

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　student-confirmed previous-lesson review opens the public saved answer card
- 本次记录　`round-final #6`
- 复验内容　current contract for old fixture 18 — ordinary chat never initiates a retired round
- 在 `legacy-final` 中重新执行了原测试，旧面板仍未出现。对应的正反向复验单独记录。
- 修前记录　`round-first #6`

### B13　小测成绩与补救

[frontend/test/learning-round-browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/learning-round-browser.integration.spec.mjs)

- 原测试　micro-assessment submission presents the server-issued score and remediation at 1440 and 390
- 本次记录　`legacy-final #7`
- 修前记录　`round-first #7`

### B14　家长登录

[frontend/test/parent-login.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/parent-login.browser.integration.spec.mjs)

- 原测试　登录页和首页弹窗按所选身份进入正式页面
- 本次记录　`final-general #1`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`general-first #3`

### B15　家长报告

[frontend/test/parent-practice-report.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/parent-practice-report.browser.integration.spec.mjs)

- 原测试　report: automatic learner, desktop, refresh failure clears facts, AI fallback and old report route
- 本次记录　`final-general #2`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`general-first #4`

### B16　批次深链

[frontend/test/photo-study-entry.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/photo-study-entry.browser.integration.spec.mjs)

- 原测试　batch-only manual deep link waits for authoritative style and offers retry on read failure
- 本次记录　`final-other #7`
- 修前记录　`general-first #5`

### B17　继续未完成的批次

[frontend/test/photo-study-entry.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/photo-study-entry.browser.integration.spec.mjs)

- 原测试　resuming a batch draft clears a stale manual collection style from the URL
- 本次记录　`final-other #8`
- 修前记录　`general-first #6`

### B18　丢弃裁剪

[frontend/test/photo-study-entry.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/photo-study-entry.browser.integration.spec.mjs)

- 原测试　crop discard shows collected actions only after its save succeeds
- 本次记录　`final-other #9`
- 修前记录　`general-first #7`

### B19　手动框选和收录

[frontend/test/photo-study-manual.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/photo-study-manual.browser.integration.spec.mjs)

- 原测试　manual crop uploads one page, saves and retries one rectangle, then opens the original map
- 本次记录　`final-general #3`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`general-first #8`

### B20　创建响应丢失

[frontend/test/photo-study-manual.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/photo-study-manual.browser.integration.spec.mjs)

- 原测试　lost create response reconciles the committed candidate without a second create
- 本次记录　`final-general #4`
- 修前记录　`general-first #9`

### B21　错题详情查看统计

[frontend/test/product-analytics.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/product-analytics.browser.integration.spec.mjs)

- 原测试　real student telemetry → database → admin dashboard, role isolation and responsive UI
- 本次记录　`auth-finalpg #4`
- 修前记录　`auth-first #4`

### B22　自主学习课程书架

[frontend/test/self-directed-navigation.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/self-directed-navigation.browser.integration.spec.mjs)

- 原测试　自主学习课程书架：完整游标集合、组合筛选、分页、响应式及授权失效
- 本次记录　`final-other #10`
- 修前记录　`general-first #10`

### B23　学生导航

[frontend/test/student-navigation-audit.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/student-navigation-audit.browser.integration.spec.mjs)

- 原测试　学生首页交互审查回归（本地浏览器 + 确定性接口夹具）
- 本次记录　`final-general #5`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`general-first #11`

### B24　侧栏选中状态

[frontend/test/student-sidebar-selection.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/student-sidebar-selection.browser.integration.spec.mjs)

- 原测试　学生侧栏选中项保持完整内缩，不使用贴边的单侧强调条
- 本次记录　`final-general #6`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`general-first #12`

### B25　切换和保持主题

[frontend/test/student-style-theme.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/student-style-theme.browser.integration.spec.mjs)

- 原测试　晴日绿只覆盖默认主题，切换蓝色后跨页面和刷新保持
- 本次记录　`final-general #7`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`general-first #13`

### B26　测评中心预览

[frontend/test/test-center-ui.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/test-center-ui.browser.integration.spec.mjs)

- 原测试　public test-center UI preview completes teacher/student interactions without production API requests
- 本次记录　`final-preview #1`
- 修前记录　`preview-first #1`

### B27　测评中心端到端

[frontend/test/test-center.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/test-center.browser.integration.spec.mjs)

- 原测试　teacher upload/correct/dispatch → student answer → teacher review → student published result
- 本次记录　`center-final #1`
- 修前记录　`test-center-first #1`

### B28　单词草稿、订正和复习

[frontend/test/vocabulary-review.postgres.browser.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/vocabulary-review.postgres.browser.spec.mjs)

- 原测试　真实数据库浏览器：草稿恢复、错题订正、一次辨义与复习日期
- 本次记录　`vocab-finalpg #1`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`vocab-first #1`

### B29　错题题卡作答

[frontend/test/wrong-question-cards.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/wrong-question-cards.browser.integration.spec.mjs)

- 原测试　错题本题卡可点选提交，刷新保留作答且聊天仍能继续
- 本次记录　`wrong-finalpg #1`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`wrong-first #1`

### B30　错题流式链路

[frontend/test/wrong-question-latency.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/wrong-question-latency.browser.integration.spec.mjs)

- 原测试　browser send -> real controller -> model stream -> PostgreSQL links latency without changing the learning UI
- 本次记录　`wrong-finalpg #2`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`wrong-first #2`

### B31　错题三阶段和归集

[frontend/test/wrong-question-natural.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/wrong-question-natural.browser.integration.spec.mjs)

- 原测试　real HTTP + PostgreSQL: image entry, three streamed stages, stop/retry/reload and background collection
- 本次记录　`wrong-finalpg #3`
- 原测试名仅供定位。临时测试环境验证的是当前流程，差异以上方矩阵的说明为准。
- 修前记录　`wrong-first #3`

### T01　五条高风险操作

[frontend/test/ai-teacher-interactions.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/ai-teacher-interactions.browser.integration.spec.mjs)

- 原测试　AI coach protects all five high-risk interaction paths
- 本次记录　`final-other #1`
- 修前记录　`old-first #1`

### T02　历史区与站点主题

[frontend/test/ai-teacher-interactions.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/ai-teacher-interactions.browser.integration.spec.mjs)

- 原测试　book-blue coach preserves readable layouts, both drawers and the shared site theme
- 本次记录　`final-other #2`
- 复验内容　coach history collapses and reopens without changing readable text or the site theme
- 修前记录　`old-first #2`

### T03　同版原页预览

[frontend/test/ai-teacher-interactions.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/ai-teacher-interactions.browser.integration.spec.mjs)

- 原测试　coach citation opens a short-lived same-version source URL and returns on five widths without a whole-file Blob request
- 本次记录　`final-other #3`
- 复验内容　coach citation previews its same-version page in place, restores after refresh and never fetches the whole PDF
- 修前记录　`old-first #3`

### A01　讲解正文

[frontend/test/ai-coach-presentation.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/ai-coach-presentation.browser.integration.spec.mjs)

- 原测试　当前讲解正文在四种宽度可读、公式与表格完整、可滚动且无横向溢出
- 本次记录　`earlier-final #1`

### A02　工作区排版

[frontend/test/ai-coach-presentation.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/ai-coach-presentation.browser.integration.spec.mjs)

- 原测试　teaching output has readable rich blocks and responsive workspace
- 本次记录　`earlier-final #2`

### A03　会话图片

[frontend/test/ai-teacher-interactions.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/ai-teacher-interactions.browser.integration.spec.mjs)

- 原测试　普通教练带登录预览新图，刷新同一会话后重取图片
- 本次记录　`final-other #4`

### A04　几何图示

[frontend/test/geometry-chat.browser.integration.spec.mjs](https://github.com/qshanx/xiangyang/blob/6e78d10a48a0f58d92980736f3186fbab494c291/frontend/test/geometry-chat.browser.integration.spec.mjs)

- 原测试　chat streams a geometry image, replays history and fits phones
- 本次记录　`earlier-final #3`
