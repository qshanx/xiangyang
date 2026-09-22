# 测试中心确认成卷 500 复现与专项验收

关联 #780。用户截图显示已识别出四题，同时出现“服务器内部错误”。本轮复现的是后续“确认成卷”接口错误；未取得截图那一次生产请求的网络记录，不把本地复现表述为线上原请求已验收。

## 复现与根因

命令：`bash backend/scripts/test-test-center-postgres.sh`。

加载生产迁移 `20260830310000_add_question_authoring_phase_a` 中实际的 `questions_authoring_state_check` 后，旧实现的结果：

```text
首次确认一道合法填空题：HTTP 500: 服务器内部错误
PostgreSQL 23514: violates check constraint questions_authoring_state_check
```

一道人工校对好的 `36 × 25 =（ ）`、标准答案 `900` 即可复现，不依赖图片识别、并发或旧版本。生产成卷逻辑写入 `authoringState=published`，数据库只接受 draft / published_unbound / published_ready / retired。异常经真实 HTTP 异常过滤器转为截图中的通用 500。

旧专项环境仅用 Prisma db push 建表并运行测试中心自己的迁移，遗漏此前题库的 SQL CHECK。旧完整业务测试因此在本地通过，而生产确认成卷必然失败。本轮让三个专项入口共用建库脚本，显式加载权威迁移中的题目状态约束，并在 HTTP 回归中断言约束存在。该环境覆盖测试中心迁移及此次相关题库约束，不声称重放了生产全部历史迁移。尝试完整历史重放在既有 20260906100000_add_lesson_five_step_learning 处遇到独立错误，未为本次故障改写历史迁移。

修复：确认成卷保存为已审核但未绑定课程/知识点的 `published_unbound`，`contentVersion=1`、`placementVersion=0`，符合已有作者状态解码规则。不修改或放宽生产数据库约束，不添加虚假知识点。

## 实际结果

- 同一最小 HTTP 回归由 500 转为 201；重复确认返回同一试卷版本，不重复建题。
- 隔离 PostgreSQL 专项：9 项通过、0 失败、0 跳过，约 5 秒。
- `bash backend/scripts/test-test-center-browser-e2e.sh`：真实页面、HTTP、PostgreSQL，AI 使用确定性夹具，1 项完整流程通过，约 6.4 秒；覆盖桌面与手机布局。
- `TEST_CENTER_REAL_AI_ACCEPTANCE=1 bash backend/scripts/test-test-center-real-http.sh`：真实 CC Switch 模型，四题 PNG 与图片嵌入式 PDF 各跑一次，均通过。试卷由 `backend/scripts/fixtures/test-center-four-questions.svg` 生成，包含计算、选择、单位换算、应用解答四题，内容与用户截图中的四题相同；不包含真实学生数据。
- 每种格式都严格断言：四题独立且题型正确、选择题三个选项对应正确、题目来源指向上传文件、没有答案页时不把 AI 推算答案当标准答案、刷新后识别草稿保留。老师补答案时保留实际识别的题干、选项、ID 和出处，未替换成手写题目来跳过识别。
- 两种格式均完成上传 → 真实识别 → 校对保存 → 确认成卷 → 派发给指定学生 → 学生保存/重读/交卷 → 真实 AI 初评 → 教师复核公布 → 学生成绩和错题入库。排除的学生没有任务；公布前不展示分数或答案，错题未提前写入；公布后各 12.5 分、2 道错题，重复公布不重复入本。

第一次真实四题运行在结构化阶段返回 503／JSON 不完整，未计为通过。此前测试模型人为限制为 2000 tokens，本轮将验收配置调整到模块既有 16000 输出上限后，重新从上传开始跑完上述两个格式。不改变线上模型配置，不以此声明所有模型/年级/试卷都已通过。

后端 CI 增加独立 test-center-postgres 阶段，避免专项因缺少 TEST_CENTER_DATABASE_URL 被静默跳过；CI 契约测试验证该阶段失败会阻止签发发布证明。

## 同步 main 后的发布阻断

首次全量门禁通过后，main 新合入 #836。按合并门禁同步并重新验证时，前端构建复现三处 TS2339：新消费者访问 `auth.permissions`，但 Pinia store 中已维护的 permissions 未被 return 导出。最小修复为导出该现有状态，不改变权限判定或赋权。`npm --prefix frontend run build` 已由失败转为成功；同步后的真实 PNG/PDF 完整 HTTP 验收也已再次通过。最终提交继续走完整门禁，失败版本未部署。

同期新统计功能还使旧浏览器用例把 `/api/product-analytics/events` 上报误算为“修改对话”。已用 `projects remain visible above long history and composer stays compact` 单独复现（实际多出该请求），将独立统计请求从会话修改断言中排除后，同一用例通过；其余 POST/PATCH/PUT/DELETE 仍纳入原断言。此处修正验收边界，不更改线上交互或跳过用例。
