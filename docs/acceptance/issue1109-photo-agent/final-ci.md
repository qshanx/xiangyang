# 最终代码部分 CI

运行 `20261026-201443-28112`；默认自动规划，非 --full。代码版本由该次 plan 和受测文件摘要共同限定。此后仅验收文档/合成截图提交变化经默认入口核对，不能据此声称线上验收。

## summary.txt

SHA256 `37ec45bc72e94d1dbdac62b91173329ccf09f9776cc5c0e6b45c0576a6278478`

````text
PASS repository-safety (10s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (0s)
PASS pi-report (0s)
PASS prisma (3s)
PASS photo-study-migration (91s)
PASS backend (474s)
PASS test-center-postgres (6s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (1s)
PASS install-backend (0s)
PASS configuration (196s)
PASS configuration-archive (1s)
PASS configuration-postgres (5s)
PASS install-frontend (0s)
PASS frontend (303s)
PASS frontend-build (0s)
PASS browser (699s)
PASS core-learning-browser-postgres (61s)

````
## plan.json

SHA256 `303c9b9308c0559ecc73bdaca7fc8896cc7a2ab7ae88f47a4dacec131f431994`

````text
{"scope":"partial","components":["backend","config","frontend"],"base":"92cef113af3dd24d8d10a63873a8a9560f43f4f9","source":"local","files":["ARCHITECTURE.md","CLAUDE_MAP.md","CONTRACT.md","REGRESSION.md","TESTS.md","backend/prisma/migrations/20261026140000_photo_page_agent/migration.sql","backend/prisma/schema.prisma","backend/scripts/test-learning-report-postgres.sh","backend/scripts/test-photo-study-postgres.sh","backend/src/ai-models/adapters/photo-official-chat-completion.adapter.ts","backend/src/ai-models/ai-models.controller.ts","backend/src/ai-models/ai-models.service.ts","backend/src/learning-core/coach-agent/coach-agent-capability.ts","backend/src/learning-core/correction/adapters/prisma-wrong-question-book-reader.ts","backend/src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state.ts","backend/src/learning-core/correction/implementation/photo-question-identity.ts","backend/src/learning-core/correction/public/v1/photo-collection-owner.interface.ts","backend/src/student/photo-study/photo-agent-contract.ts","backend/src/student/photo-study/photo-candidate-source.ts","backend/src/student/photo-study/photo-choice-options.ts","backend/src/student/photo-study/photo-collection.service.ts","backend/src/student/photo-study/photo-page-agent.service.ts","backend/src/student/photo-study/photo-recognition.service.ts","backend/src/student/photo-study/photo-reference.service.ts","backend/src/student/photo-study/photo-study.controller.ts","backend/src/student/photo-study/photo-study.service.ts","backend/src/student/photo-study/photo-study.types.ts","backend/src/student/question-coaching/prisma-question-coaching.store.ts","backend/src/student/student-uploaded-wrong-question.service.ts","backend/src/student/student-wrong-question-ai-analysis.service.ts","backend/src/student/student.module.ts","backend/src/student/wrong-question-conversation.ts","backend/test/fixtures/ai-provider-boundary-policy.json","backend/test/fixtures/photo-agent-official.ts","backend/test/photo-agent-contract.spec.ts","backend/test/photo-agent-model.postgres.integration.spec.ts","backend/test/photo-agent-model.spec.ts","backend/test/photo-batch-resume.browser.postgres.integration.spec.ts","backend/test/photo-page-agent.browser.postgres.integration.spec.ts","backend/test/photo-page-agent.postgres.integration.spec.ts","backend/test/photo-page-agent.real.postgres.integration.spec.ts","backend/test/photo-question-identity.spec.ts","backend/test/photo-study-collection.postgres.integration.spec.ts","backend/test/photo-study-revision.postgres.integration.spec.ts","backend/test/wrong-question-list-status.spec.ts","backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts","deploy/scripts/deploy-domestic-frontend.sh","deploy/scripts/frontend-build-context.spec.mjs","docs/acceptance/issue1109-photo-agent-evidence.md","docs/acceptance/issue1109-photo-agent.md","docs/acceptance/issue1109-photo-agent/counterexample-browser.md","docs/acceptance/issue1109-photo-agent/counterexample-postgres.md","docs/acceptance/issue1109-photo-agent/counterexample-version.md","docs/acceptance/issue1109-photo-agent/edit-focus-garden-1440.png","docs/acceptance/issue1109-photo-agent/edit-focus-garden-390.png","docs/acceptance/issue1109-photo-agent/edit-focus-smart-blue-1440.png","docs/acceptance/issue1109-photo-agent/edit-focus-smart-blue-390.png","docs/acceptance/issue1109-photo-agent/fixed-browser.md","docs/acceptance/issue1109-photo-agent/fixed-postgres.md","docs/acceptance/issue1109-photo-agent/real-provider-binding.md","docs/acceptance/issue1109-photo-agent/review-garden-1024.png","docs/acceptance/issue1109-photo-agent/review-garden-1440.png","docs/acceptance/issue1109-photo-agent/review-garden-320.png","docs/acceptance/issue1109-photo-agent/review-garden-390.png","docs/acceptance/issue1109-photo-agent/review-garden-430.png","docs/acceptance/issue1109-photo-agent/review-smart-blue-1440.png","docs/acceptance/issue1109-photo-agent/review-smart-blue-390.png","docs/acceptance/issue1109-photo-agent/screenshots.md","docs/acceptance/issue1109-photo-agent/tested-version.md","docs/agents/wrong-question-book/AGENTS.md","docs/product/README.md","docs/product/function-map.md","docs/product/product-function-map.json","docs/specs/2026-10-26-photo-page-agent.md","frontend/src/api/photo-study.ts","frontend/src/components/photo-study/PhotoBatchReview.vue","frontend/src/components/photo-study/PhotoWholePageReview.vue","frontend/src/modules/photo-study.ts","frontend/src/views/admin/AiModelManage.vue","frontend/src/views/student/PhotoStudy.vue","frontend/test/coach-agent-ui.browser.integration.spec.mjs","frontend/test/frontend-only-release.spec.mjs","frontend/test/photo-agent.browser.integration.spec.mjs","frontend/test/photo-protected-merge-navigation.browser.integration.spec.mjs","frontend/test/photo-two-entry.browser.integration.spec.mjs","scripts/local-ci-build.mjs","scripts/local-ci-frontend-suites.json","scripts/local-ci-plan.mjs","scripts/run-core-learning-ci.sh","scripts/test/core-learning-runner.spec.mjs","scripts/test/local-ci-build.spec.mjs","scripts/test/local-ci-plan.spec.mjs","scripts/test/local-ci-release-artifact.spec.mjs"]}

````
## configuration-archive.log

SHA256 `34676d660e521bbe973c42ee0f05baea5f04ae131e2e16ac7c307f4a08e91c35`

````text
TAP version 13
# Subtest: a frontend-only release archive reproduces the missing public type dependency
ok 1 - a frontend-only release archive reproduces the missing public type dependency
  ---
  duration_ms: 554.265583
  type: 'test'
  ...
# Subtest: the actual frontend release archive resolves external imports without backend runtime or private inputs
ok 2 - the actual frontend release archive resolves external imports without backend runtime or private inputs
  ---
  duration_ms: 504.49475
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1098.072083

````
## browser.log

SHA256 `20c1be3e6610a0cf86c74f740b7c35c26f4236faa1cf5bd254e24af8b606c122`

````text
CACHE MISS browser (no-record)
TAP version 13
# ADMIN_STATISTICS_LAYOUT [{"width":320,"noPageOverflow":true,"refreshReachable":true,"verticalScroll":true,"tableReachable":true,"tableScrollable":true,"returnNavigation":true,"labelsVisible":true},{"width":390,"noPageOverflow":true,"refreshReachable":true,"verticalScroll":true,"tableReachable":true,"tableScrollable":true,"returnNavigation":true,"labelsVisible":true},{"width":430,"noPageOverflow":true,"refreshReachable":true,"verticalScroll":true,"tableReachable":true,"tableScrollable":true,"returnNavigation":true,"labelsVisible":true},{"width":1024,"noPageOverflow":true,"refreshReachable":true,"verticalScroll":true,"tableReachable":true,"tableScrollable":true,"returnNavigation":true,"labelsVisible":true},{"width":1440,"noPageOverflow":true,"refreshReachable":true,"verticalScroll":true,"tableReachable":true,"tableScrollable":true,"returnNavigation":true,"labelsVisible":true}]
# Subtest: 管理员调用统计在手机宽度展示样本、筛选空态和错误重试
ok 1 - 管理员调用统计在手机宽度展示样本、筛选空态和错误重试
  ---
  duration_ms: 964.106708
  type: 'test'
  ...
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 2 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 880.507667
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 3 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 1293.811959
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 4 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 1041.254166
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 5 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 962.290542
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 6 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 845.528834
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 7 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 631.545917
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 8 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 873.514875
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 9 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 795.780792
  type: 'test'
  ...
# Subtest: AI 教练扩展题卡 multiple_choice 使用对应控件并恢复真实提交
ok 10 - AI 教练扩展题卡 multiple_choice 使用对应控件并恢复真实提交
  ---
  duration_ms: 766.823458
  type: 'test'
  ...
# Subtest: AI 教练扩展题卡 true_false 使用对应控件并恢复真实提交
ok 11 - AI 教练扩展题卡 true_false 使用对应控件并恢复真实提交
  ---
  duration_ms: 843.300542
  type: 'test'
  ...
# Subtest: AI 教练扩展题卡 multi_blank 使用对应控件并恢复真实提交
ok 12 - AI 教练扩展题卡 multi_blank 使用对应控件并恢复真实提交
  ---
  duration_ms: 944.176667
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
ok 13 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 1372.66875
  type: 'test'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 14 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 830.064042
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 15 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 845.595291
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 16 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 828.736583
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 17 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 994.329584
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 18 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 987.034584
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 19 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 1032.750292
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 20 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 968.954084
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 21 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 687.294542
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 22 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 1148.159208
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 23 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 744.458917
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 24 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 1046.439959
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 25 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 1579.153375
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 26 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 801.398833
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 27 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 753.412959
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 28 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 833.732916
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 29 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 791.168458
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 30 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 818.295208
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 31 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 814.599875
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 32 - 教材模块在空会话更新教材
  ---
  duration_ms: 777.407333
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 33 - 教材模块在有历史时新建对话
  ---
  duration_ms: 962.966541
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 34 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 741.894583
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 35 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 813.0355
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 36 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 1327.034875
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 37 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 1600.822583
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 38 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 4784.54175
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 39 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 1410.271792
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 40 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1736.238917
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 41 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 1617.595
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 42 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 1743.054917
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 43 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 1509.610583
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 44 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 1668.003
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 45 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 1784.9425
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 320
ok 46 - AI 教练无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2454.752625
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 390
ok 47 - AI 教练无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2068.637208
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 430
ok 48 - AI 教练无语音提示保留草稿并可重录 430
  ---
  duration_ms: 2081.210459
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1024
ok 49 - AI 教练无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 2170.333667
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1440
ok 50 - AI 教练无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1942.0285
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 51 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 4287.797125
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 52 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1903.511584
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 53 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1883.732083
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 54 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1848.473666
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 55 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1861.274875
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 56 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1748.8935
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 57 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1845.399375
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 58 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1863.727458
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 59 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1754.142917
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 60 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1236.481375
  type: 'test'
  ...
# Subtest: AI coach keeps one stable English read-aloud control across async responses and DOM updates
ok 61 - AI coach keeps one stable English read-aloud control across async responses and DOM updates
  ---
  duration_ms: 4952.519084
  type: 'test'
  ...
# Subtest: latest reply prepares audio in order, joins an early click, and replays without another request
ok 62 - latest reply prepares audio in order, joins an early click, and replays without another request
  ---
  duration_ms: 1376.147792
  type: 'test'
  ...
# Subtest: AI coach defaults to sentences and lets students explicitly reveal short words without preparing them
ok 63 - AI coach defaults to sentences and lets students explicitly reveal short words without preparing them
  ---
  duration_ms: 1569.690542
  type: 'test'
  ...
# Subtest: Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
ok 64 - Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
  ---
  duration_ms: 16556.619083
  type: 'test'
  ...
# Subtest: Cross-message replacement disables the old draft and keeps the new card submission independent
ok 65 - Cross-message replacement disables the old draft and keeps the new card submission independent
  ---
  duration_ms: 2508.287125
  type: 'test'
  ...
# Subtest: Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
ok 66 - Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
  ---
  duration_ms: 5896.680292
  type: 'test'
  ...
# Subtest: Model management verifies tool streaming and optional synthetic vision separately
ok 67 - Model management verifies tool streaming and optional synthetic vision separately
  ---
  duration_ms: 1663.75375
  type: 'test'
  ...
# Subtest: Model management keeps official photo proof separate and requires vision
ok 68 - Model management keeps official photo proof separate and requires vision
  ---
  duration_ms: 1788.714875
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: 真实题卡组件：多选、判断理由、多空、草稿刷新与提交锁定
ok 69 - 真实题卡组件：多选、判断理由、多空、草稿刷新与提交锁定
  ---
  duration_ms: 3942.552334
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 70 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 1773.992292
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 71 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 1375.581333
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 72 - batch restore transient failure retries original solve
  ---
  duration_ms: 1542.746667
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 73 - batch restore transient failure retries original teacher
  ---
  duration_ms: 1382.955709
  type: 'test'
  ...
# Subtest: 安卓手机首页不展示加桌入口，“我的”保留手动添加步骤
ok 74 - 安卓手机首页不展示加桌入口，“我的”保留手动添加步骤
  ---
  duration_ms: 12325.567708
  type: 'test'
  ...
# Subtest: 安卓首页捕获原生安装提示后，仅在“我的”复用同一提示
ok 75 - 安卓首页捕获原生安装提示后，仅在“我的”复用同一提示
  ---
  duration_ms: 11512.693791
  type: 'test'
  ...
# Subtest: 安卓“我的”原生添加保留用户手势、防重复点击，并区分取消与接受请求
ok 76 - 安卓“我的”原生添加保留用户手势、防重复点击，并区分取消与接受请求
  ---
  duration_ms: 11662.687416
  type: 'test'
  ...
# Subtest: 安卓原生安装调用失败显示可操作的错误与手动指引，不伪报取消或安装完成
ok 77 - 安卓原生安装调用失败显示可操作的错误与手动指引，不伪报取消或安装完成
  ---
  duration_ms: 11941.349084
  type: 'test'
  ...
# Subtest: 手机首页不保留加桌入口；手机退出不增加第二次安装提示
ok 78 - 手机首页不保留加桌入口；手机退出不增加第二次安装提示
  ---
  duration_ms: 12272.685541
  type: 'test'
  ...
# Subtest: 安装启动入口恢复学生会话；无 token 或失效 token 进入带回跳的登录页
ok 79 - 安装启动入口恢复学生会话；无 token 或失效 token 进入带回跳的登录页
  ---
  duration_ms: 12312.649417
  type: 'test'
  ...
# Subtest: Chromium 点击个人中心按钮后直接调起原生安装确认
ok 80 - Chromium 点击个人中心按钮后直接调起原生安装确认
  ---
  duration_ms: 12181.307542
  type: 'test'
  ...
# Subtest: iPhone 的个人中心入口展示系统操作步骤，不影响当前会话
ok 81 - iPhone 的个人中心入口展示系统操作步骤，不影响当前会话
  ---
  duration_ms: 11889.581167
  type: 'test'
  ...
# Subtest: 第一次主动退出时提示一次，暂不后正常退出且后续不再提醒
ok 82 - 第一次主动退出时提示一次，暂不后正常退出且后续不再提醒
  ---
  duration_ms: 12457.717334
  type: 'test'
  ...
# Subtest: 退出期间浏览器确认安装会完成退出，旧安装回调不会清除新会话
ok 83 - 退出期间浏览器确认安装会完成退出，旧安装回调不会清除新会话
  ---
  duration_ms: 11930.306375
  type: 'test'
  ...
# Subtest: 原生安装接受、取消或异常后都完成本次退出
ok 84 - 原生安装接受、取消或异常后都完成本次退出
  ---
  duration_ms: 13311.817792
  type: 'test'
  ...
# Subtest: Safari 退出指引确认后清除会话并进入登录页
ok 85 - Safari 退出指引确认后清除会话并进入登录页
  ---
  duration_ms: 12039.93675
  type: 'test'
  ...
# Subtest: macOS Safari 在我的页提供添加到程序坞指引
ok 86 - macOS Safari 在我的页提供添加到程序坞指引
  ---
  duration_ms: 11972.495875
  type: 'test'
  ...
# Subtest: 不支持浏览器和 standalone 环境都不显示无效安装入口
ok 87 - 不支持浏览器和 standalone 环境都不显示无效安装入口
  ---
  duration_ms: 13603.844458
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: 学习地图分步真实组件：刷新位置、身份隔离、双主题与安全退回
ok 88 - 学习地图分步真实组件：刷新位置、身份隔离、双主题与安全退回
  ---
  duration_ms: 9921.116583
  type: 'test'
  ...
# Subtest: 访客看体验页，已登录和注册成功进入正式页面
ok 89 - 访客看体验页，已登录和注册成功进入正式页面
  ---
  duration_ms: 3962.478583
  type: 'test'
  ...
# Subtest: desktop return remains visible with history collapsed and restores student navigation
ok 90 - desktop return remains visible with history collapsed and restores student navigation
  ---
  duration_ms: 2020.462209
  type: 'test'
  ...
# Subtest: one new-chat action creates in the selected folder and folder links open the composer
ok 91 - one new-chat action creates in the selected folder and folder links open the composer
  ---
  duration_ms: 3029.487375
  type: 'test'
  ...
# Subtest: projects remain visible above long history and composer stays compact
ok 92 - projects remain visible above long history and composer stays compact
  ---
  duration_ms: 5850.8675
  type: 'test'
  ...
# Subtest: one composer instruction entry separates conversation preferences from project defaults
ok 93 - one composer instruction entry separates conversation preferences from project defaults
  ---
  duration_ms: 2525.974542
  type: 'test'
  ...
# Subtest: guest home offers trial and redirects after login
ok 94 - guest home offers trial and redirects after login
  ---
  duration_ms: 14655.920625
  type: 'test'
  ...
# HTTP 503 http://127.0.0.1:59628/api/student/learning-lessons/lesson%3A92735/animation/checkpoint
# HTTP 503 http://127.0.0.1:59628/api/student/learning-lessons/lesson%3A92735/animation/checkpoint
# HTTP 503 http://127.0.0.1:59628/api/student/learning-lessons/lesson%3A92735/animation/checkpoint
# HTTP 503 http://127.0.0.1:59628/api/student/learning-lessons/lesson%3A92735/animation/checkpoint
# HTTP 503 http://127.0.0.1:59628/api/student/learning-lessons/lesson%3A92735/animation/checkpoint
# Subtest: actual MP4 player: five viewports, guarded seek, choice/confirm/continue, save failure and owner reset
ok 95 - actual MP4 player: five viewports, guarded seek, choice/confirm/continue, save failure and owner reset
  ---
  duration_ms: 5218.482
  type: 'test'
  ...
# Subtest: native course entry embeds animation without changing coach session or formal completion
ok 96 - native course entry embeds animation without changing coach session or formal completion
  ---
  duration_ms: 5607.939542
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
ok 97 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 2412.201625
  type: 'test'
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 98 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 1166.838666
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 99 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 1399.426166
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 100 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 3295.830583
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 101 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 1126.391542
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 102 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 1352.466208
  type: 'test'
  ...
# Subtest: 手机我的普通信息一屏显示，学籍和设置按需打开
ok 103 - 手机我的普通信息一屏显示，学籍和设置按需打开
  ---
  duration_ms: 1830.758791
  type: 'test'
  ...
# Subtest: 相邻课时保留返回目录但不继承上一课时的计划任务
ok 104 - 相邻课时保留返回目录但不继承上一课时的计划任务
  ---
  duration_ms: 1161.757666
  type: 'test'
  ...
# Subtest: 手机课程返回来源目录，测试读取失败可重试且不显示空列表
ok 105 - 手机课程返回来源目录，测试读取失败可重试且不显示空列表
  ---
  duration_ms: 1183.518167
  type: 'test'
  ...
# Subtest: 游客错题登录返回保留错题入口
ok 106 - 游客错题登录返回保留错题入口
  ---
  duration_ms: 1121.573292
  type: 'test'
  ...
# Subtest: 手机账号入口集中到我的，资料失败不阻断退出，桌面保留顶栏
ok 107 - 手机账号入口集中到我的，资料失败不阻断退出，桌面保留顶栏
  ---
  duration_ms: 2146.603833
  type: 'test'
  ...
# Subtest: 手机变式先看当前题，讲解按需展开，紧凑输入与原题入口保留
ok 108 - 手机变式先看当前题，讲解按需展开，紧凑输入与原题入口保留
  ---
  duration_ms: 1309.095709
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 109 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1530.972375
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 110 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 2615.527667
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 111 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 1018.913375
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 112 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1696.439625
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 113 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 2277.425125
  type: 'test'
  ...
# Subtest: 手机错题本进入单题收录，独立多图拍题保持原图和刷新恢复可用
ok 114 - 手机错题本进入单题收录，独立多图拍题保持原图和刷新恢复可用
  ---
  duration_ms: 3293.376375
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 320px
ok 115 - whole-page review, explicit collection and refresh at 320px
  ---
  duration_ms: 2442.9385
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 390px
ok 116 - whole-page review, explicit collection and refresh at 390px
  ---
  duration_ms: 2346.297666
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 430px
ok 117 - whole-page review, explicit collection and refresh at 430px
  ---
  duration_ms: 2370.196583
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 1024px
ok 118 - whole-page review, explicit collection and refresh at 1024px
  ---
  duration_ms: 2152.185125
  type: 'test'
  ...
# Subtest: whole-page review, explicit collection and refresh at 1440px
ok 119 - whole-page review, explicit collection and refresh at 1440px
  ---
  duration_ms: 1948.652959
  type: 'test'
  ...
# Subtest: failed whole-page recognition stays manual until the user explicitly adds a frame
ok 120 - failed whole-page recognition stays manual until the user explicitly adds a frame
  ---
  duration_ms: 1359.638375
  type: 'test'
  ...
# Subtest: editing a whole-page source clears its old answer and retains the original model judgment after review
ok 121 - editing a whole-page source clears its old answer and retains the original model judgment after review
  ---
  duration_ms: 2251.49275
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request
ok 122 - refresh restores an in-flight whole-page run and cancel binds its existing request
  ---
  duration_ms: 1260.929625
  type: 'test'
  ...
# Subtest: a fully reviewed page with no wrong answers completes without collecting anything
ok 123 - a fully reviewed page with no wrong answers completes without collecting anything
  ---
  duration_ms: 1640.772917
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
ok 124 - 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
  ---
  duration_ms: 37180.365541
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
ok 125 - 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
  ---
  duration_ms: 13996.084625
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
ok 126 - 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
  ---
  duration_ms: 1568.908042
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
ok 127 - 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
  ---
  duration_ms: 4021.337292
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
ok 128 - 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
  ---
  duration_ms: 13506.8675
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
ok 129 - 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
  ---
  duration_ms: 2851.497917
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 130 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 3044.03875
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 131 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 5254.235708
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 132 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 3219.265958
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 133 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 3015.163417
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 134 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 2938.592208
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 135 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 3316.874458
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 136 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 3817.136083
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 137 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 3285.259792
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 138 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 2836.14225
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 139 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 2965.820791
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 320
ok 140 - single intake card reaches existing review and three-step route without repeat recognition 320
  ---
  duration_ms: 1862.961125
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 390
ok 141 - single intake card reaches existing review and three-step route without repeat recognition 390
  ---
  duration_ms: 2049.163
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 430
ok 142 - single intake card reaches existing review and three-step route without repeat recognition 430
  ---
  duration_ms: 1946.701416
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1024
ok 143 - single intake card reaches existing review and three-step route without repeat recognition 1024
  ---
  duration_ms: 1537.3245
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1440
ok 144 - single intake card reaches existing review and three-step route without repeat recognition 1440
  ---
  duration_ms: 1650.357292
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 145 - source page order capture page switching preserves original source order
  ---
  duration_ms: 1541.838333
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 146 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 1698.61675
  type: 'test'
  ...
# PHOTO_CARD_CONTRAST {"width":320,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":320,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 147 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 16330.8625
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization preserves independent composer
ok 148 - review \#1057: closed conflict synchronization preserves independent composer
  ---
  duration_ms: 1575.762042
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization clears submitted composer
ok 149 - review \#1057: closed conflict synchronization clears submitted composer
  ---
  duration_ms: 1575.890167
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization preserves independent composer
ok 150 - review \#1057: unclear conflict synchronization preserves independent composer
  ---
  duration_ms: 1555.691875
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization clears submitted composer
ok 151 - review \#1057: unclear conflict synchronization clears submitted composer
  ---
  duration_ms: 1604.401042
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed card reconciles the exact assessed request
ok 152 - review \#1057: pause recovery assessed card reconciles the exact assessed request
  ---
  duration_ms: 1383.35625
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed composer reconciles the exact assessed request
ok 153 - review \#1057: pause recovery assessed composer reconciles the exact assessed request
  ---
  duration_ms: 1533.811875
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed card reconciles the exact assessed request
ok 154 - review \#1057: pause recovery unassessed card reconciles the exact assessed request
  ---
  duration_ms: 1531.631792
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed composer reconciles the exact assessed request
ok 155 - review \#1057: pause recovery unassessed composer reconciles the exact assessed request
  ---
  duration_ms: 1618.824667
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy card reconciles the exact assessed request
ok 156 - review \#1057: pause recovery legacy card reconciles the exact assessed request
  ---
  duration_ms: 1531.59775
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy composer reconciles the exact assessed request
ok 157 - review \#1057: pause recovery legacy composer reconciles the exact assessed request
  ---
  duration_ms: 1718.506125
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery race card reconciles the exact assessed request
ok 158 - review \#1057: pause recovery race card reconciles the exact assessed request
  ---
  duration_ms: 1722.52925
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery race composer reconciles the exact assessed request
ok 159 - review \#1057: pause recovery race composer reconciles the exact assessed request
  ---
  duration_ms: 1876.533917
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves nonempty discussion draft through refresh
ok 160 - main integration: unassessed card preserves nonempty discussion draft through refresh
  ---
  duration_ms: 1581.568
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves empty discussion draft through refresh
ok 161 - main integration: unassessed card preserves empty discussion draft through refresh
  ---
  duration_ms: 1412.646834
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
ok 162 - upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
  ---
  duration_ms: 1431.149083
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
ok 163 - upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
  ---
  duration_ms: 1482.723583
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy local retry keeps safe discussion in the card
ok 164 - upgrade recovery: legacy local retry keeps safe discussion in the card
  ---
  duration_ms: 1258.692583
  type: 'test'
  ...
# Subtest: upgrade recovery: server pending retry keeps safe discussion in the card
ok 165 - upgrade recovery: server pending retry keeps safe discussion in the card
  ---
  duration_ms: 1251.16175
  type: 'test'
  ...
# Subtest: protected merge and explicit whole-page supplement retain successor review workspace
ok 166 - protected merge and explicit whole-page supplement retain successor review workspace
  ---
  duration_ms: 4519.551708
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 167 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 1640.668125
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 168 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 1364.519292
  type: 'test'
  ...
# Subtest: splitting a merged automatic frame replaces it with two editable successor frames
ok 169 - splitting a merged automatic frame replaces it with two editable successor frames
  ---
  duration_ms: 1489.819917
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 170 - exclude wrong cropped region editable
  ---
  duration_ms: 1800.0075
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 171 - exclude wrong cropped region learned
  ---
  duration_ms: 1404.84375
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 172 - exclude wrong cropped region collected
  ---
  duration_ms: 1421.19275
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 173 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 1326.996458
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 174 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 4464.026625
  type: 'test'
  ...
# Subtest: 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
ok 175 - 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
  ---
  duration_ms: 2065.974792
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
ok 176 - 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
  ---
  duration_ms: 1540.010625
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
ok 177 - 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
  ---
  duration_ms: 2084.279542
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
ok 178 - 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
  ---
  duration_ms: 1367.857958
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
ok 179 - 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
  ---
  duration_ms: 1723.8425
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
ok 180 - 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
  ---
  duration_ms: 2035.864792
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
ok 181 - 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
  ---
  duration_ms: 1360.044333
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 182 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 1369.795125
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 183 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 1476.834167
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 184 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 1628.554208
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 185 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 3070.853458
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 186 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 1415.400125
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 187 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 1967.091333
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 188 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 1284.930333
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 189 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 2223.813542
  type: 'test'
  ...
# Subtest: 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
ok 190 - 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
  ---
  duration_ms: 1458.574375
  type: 'test'
  ...
# Subtest: 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
ok 191 - 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
  ---
  duration_ms: 1308.031042
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 192 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 1195.318083
  type: 'test'
  ...
# Subtest: 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
ok 193 - 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1922.244333
  type: 'test'
  ...
# Subtest: 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
ok 194 - 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 2026.654458
  type: 'test'
  ...
# Subtest: 拍题开放题历史版本只读，不允许显式提交或完成
ok 195 - 拍题开放题历史版本只读，不允许显式提交或完成
  ---
  duration_ms: 1078.604292
  type: 'test'
  ...
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 196 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 2530.423084
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 197 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 2139.157625
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 198 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 2076.09675
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 199 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1984.3715
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 200 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 2122.119541
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 201 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1818.799833
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 202 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 2280.587709
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 203 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 2143.067917
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 204 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 2171.502417
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 205 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 2171.173542
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 206 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 2023.46425
  type: 'test'
  ...
# Subtest: 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
ok 207 - 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
  ---
  duration_ms: 1371.279417
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 208 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2879.425458
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 209 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 2262.523125
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 210 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 2399.662125
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 211 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1600.152417
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 212 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1476.683083
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 213 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3526.052708
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 214 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 1551.232292
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 215 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 2366.451459
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 216 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3890.495
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 217 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 2464.392375
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 218 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3647.2415
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 219 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3655.4775
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 220 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 1542.512167
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 221 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 6908.595
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 garden
ok 222 - multiline rich question keeps reading order 320 garden
  ---
  duration_ms: 2266.221042
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 garden
ok 223 - multiline rich question keeps reading order 390 garden
  ---
  duration_ms: 1888.718208
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 garden
ok 224 - multiline rich question keeps reading order 430 garden
  ---
  duration_ms: 1746.216584
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 garden
ok 225 - multiline rich question keeps reading order 1024 garden
  ---
  duration_ms: 1411.713
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 garden
ok 226 - multiline rich question keeps reading order 1440 garden
  ---
  duration_ms: 1812.338292
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 smart-blue
ok 227 - multiline rich question keeps reading order 320 smart-blue
  ---
  duration_ms: 2039.163958
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 smart-blue
ok 228 - multiline rich question keeps reading order 390 smart-blue
  ---
  duration_ms: 2102.140917
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 smart-blue
ok 229 - multiline rich question keeps reading order 430 smart-blue
  ---
  duration_ms: 2221.829041
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 smart-blue
ok 230 - multiline rich question keeps reading order 1024 smart-blue
  ---
  duration_ms: 1713.089834
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 smart-blue
ok 231 - multiline rich question keeps reading order 1440 smart-blue
  ---
  duration_ms: 1576.430583
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 garden
ok 232 - five independent choice questions keep their own option cards 320 garden
  ---
  duration_ms: 3717.93275
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 garden
ok 233 - five independent choice questions keep their own option cards 390 garden
  ---
  duration_ms: 3990.707542
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 garden
ok 234 - five independent choice questions keep their own option cards 430 garden
  ---
  duration_ms: 3681.297042
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 garden
ok 235 - five independent choice questions keep their own option cards 1024 garden
  ---
  duration_ms: 3628.886917
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 garden
ok 236 - five independent choice questions keep their own option cards 1440 garden
  ---
  duration_ms: 3936.961833
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 smart-blue
ok 237 - five independent choice questions keep their own option cards 320 smart-blue
  ---
  duration_ms: 5217.064667
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 smart-blue
ok 238 - five independent choice questions keep their own option cards 390 smart-blue
  ---
  duration_ms: 4559.816833
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 smart-blue
ok 239 - five independent choice questions keep their own option cards 430 smart-blue
  ---
  duration_ms: 3921.487375
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 smart-blue
ok 240 - five independent choice questions keep their own option cards 1024 smart-blue
  ---
  duration_ms: 3705.511667
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 smart-blue
ok 241 - five independent choice questions keep their own option cards 1440 smart-blue
  ---
  duration_ms: 3890.562833
  type: 'test'
  ...
# Subtest: new WrongBook capture enters manual collection before and after choosing a notebook
ok 242 - new WrongBook capture enters manual collection before and after choosing a notebook
  ---
  duration_ms: 2023.7525
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection selected
ok 243 - teacher photo-study keeps notebook through upload and collection selected
  ---
  duration_ms: 2587.406708
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection unselected
ok 244 - teacher photo-study keeps notebook through upload and collection unselected
  ---
  duration_ms: 2488.163416
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 245 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 2516.358583
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 246 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 2833.421791
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 247 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 2202.222625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 248 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 2285.2625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 249 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 2839.574
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 250 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 2208.219958
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 251 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 2041.423125
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 252 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 2363.621083
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 253 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 2202.992416
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 254 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 2295.369375
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 255 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 2060.306541
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 256 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 7664.40175
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 257 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 8730.066708
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 1 images
ok 258 - saved region crop layout desktop 1 images
  ---
  duration_ms: 2079.46975
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 3 images
ok 259 - saved region crop layout desktop 3 images
  ---
  duration_ms: 1842.979375
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 1 images
ok 260 - saved region crop layout mobile 1 images
  ---
  duration_ms: 2476.308291
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 3 images
ok 261 - saved region crop layout mobile 3 images
  ---
  duration_ms: 2144.052417
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 262 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 2054.702083
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 263 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 2664.997625
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 264 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 1865.3865
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 265 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 2201.091792
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 266 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 2474.033791
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 267 - simple photo review teacher 320x700
  ---
  duration_ms: 1875.31325
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 268 - simple photo review teacher 390x844
  ---
  duration_ms: 1815.358334
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 269 - simple photo review teacher 667x375
  ---
  duration_ms: 1748.187167
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 270 - simple photo review teacher 1440x900
  ---
  duration_ms: 1819.849084
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 271 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 1414.01175
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 272 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 1478.741792
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 273 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 1611.604875
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 274 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 2343.627625
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 275 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1692.166667
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 276 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 1647.770375
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 277 - simple photo review collect 320x700
  ---
  duration_ms: 1739.433083
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 278 - simple photo review collect 390x844
  ---
  duration_ms: 1618.262542
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 279 - simple photo review collect 667x375
  ---
  duration_ms: 1835.387709
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 280 - simple photo review collect 1440x900
  ---
  duration_ms: 1725.541667
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 281 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 1735.519041
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 282 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 1536.965167
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 283 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 1542.522334
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 284 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 1658.690958
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 285 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1551.560875
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 286 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 1539.822459
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 287 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 1747.773833
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 288 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 2214.387541
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 289 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 1870.977083
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 290 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 2472.452292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 291 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 2215.188167
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 292 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 2502.608209
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 293 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 2599.763709
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 294 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 1955.81025
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 295 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 2535.132333
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 296 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 1847.012292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 297 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 2421.930708
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 298 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2589.017042
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 299 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 2536.008958
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 300 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 2279.478959
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 301 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 2847.588166
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 302 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 2035.979958
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 303 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 2439.160667
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 304 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 2735.375667
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 305 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 2650.866458
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 306 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 2362.624583
  type: 'test'
  ...
# Subtest: photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
ok 307 - photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
  ---
  duration_ms: 1654.560958
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 308 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 1148.539417
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 309 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 1780.00525
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 310 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 1194.433583
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 311 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 1480.278125
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 312 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 1497.395917
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 313 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 1496.136209
  type: 'test'
  ...
# Subtest: 今日学习独立读取来源、接续指定教材、返回刷新且不假完成
ok 314 - 今日学习独立读取来源、接续指定教材、返回刷新且不假完成
  ---
  duration_ms: 4749.365625
  type: 'test'
  ...
# Subtest: 教师任务主建议与折叠复测保留各自 taskRef，不被课程入口替换
ok 315 - 教师任务主建议与折叠复测保留各自 taskRef，不被课程入口替换
  ---
  duration_ms: 2775.506625
  type: 'test'
  ...
# Subtest: 课程已绑定教材但无知识点时仍可进入，共享会话切换保留历史与草稿
ok 316 - 课程已绑定教材但无知识点时仍可进入，共享会话切换保留历史与草稿
  ---
  duration_ms: 1777.92875
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 317 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 1848.502166
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 318 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 1619.34725
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 319 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 1581.588333
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 320 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 1324.761708
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 321 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 1395.360625
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 322 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 1088.994417
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 323 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 1215.346584
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 324 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 1157.692334
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 325 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 1361.766625
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 326 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 1531.4705
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 327 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 3621.197917
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 328 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 3583.879042
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 329 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 1416.893125
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 330 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 1136.811167
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 331 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 1347.753416
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 332 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 2283.539375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 333 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 1214.612583
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 334 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 1394.725584
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 335 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 1485.460959
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 336 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 1358.688958
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 337 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 1254.562208
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 338 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 1400.471916
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 339 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 1306.467083
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 340 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 1017.70675
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 341 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 2826.731625
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 342 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 1163.475125
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 343 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 3441.431083
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 344 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 1655.339709
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 345 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 3771.9875
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 346 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 1725.20075
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 347 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 1568.79325
  type: 'test'
  ...
# Subtest: 学生从单元地图进入学习，英译中四选一按点击逐层显示提示
ok 348 - 学生从单元地图进入学习，英译中四选一按点击逐层显示提示
  ---
  duration_ms: 2428.178125
  type: 'test'
  ...
# Subtest: 连续学习经过第五词直接进入第六词，学生可随时返回
ok 349 - 连续学习经过第五词直接进入第六词，学生可随时返回
  ---
  duration_ms: 1713.146667
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
ok 350 - \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
  ---
  duration_ms: 8598.677583
  type: 'test'
  ...
# Subtest: 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
ok 351 - 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
  ---
  duration_ms: 2599.973083
  type: 'test'
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
ok 352 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 29610.029083
  type: 'test'
  ...
# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
ok 353 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 31497.488375
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 354 - 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1430.024042
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 355 - 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1376.234791
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 356 - 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1393.165
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 357 - 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1435.485375
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 358 - 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1640.175167
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 359 - 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1432.623041
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 360 - 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1674.34875
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 361 - 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1371.544041
  type: 'test'
  ...
# Subtest: 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 362 - 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 2154.93475
  type: 'test'
  ...
# Subtest: 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 363 - 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 2251.696083
  type: 'test'
  ...
# Subtest: 拍题旧开放题拒绝纯空白，保留非空答案原字节
ok 364 - 拍题旧开放题拒绝纯空白，保留非空答案原字节
  ---
  duration_ms: 1709.007334
  type: 'test'
  ...
# Subtest: photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 365 - photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 18970.229
  type: 'test'
  ...
# Subtest: photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 366 - photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 18104.128041
  type: 'test'
  ...
# Subtest: natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 367 - natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 17785.694458
  type: 'test'
  ...
# Subtest: natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 368 - natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 19101.244917
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Port 5174 is in use, trying another one...
# Subtest: prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
ok 369 - prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
  ---
  duration_ms: 1983.852458
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Port 5174 is in use, trying another one...
# Subtest: 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
ok 370 - 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
  ---
  duration_ms: 2861.020459
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Port 5174 is in use, trying another one...
# Subtest: 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
ok 371 - 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
  ---
  duration_ms: 1578.939125
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Port 5174 is in use, trying another one...
# Subtest: missing prepared attachment blocks text fallback until explicit discard
ok 372 - missing prepared attachment blocks text fallback until explicit discard
  ---
  duration_ms: 2942.405416
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 373 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 1348.01825
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 374 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1718.070958
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 375 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1560.836167
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 376 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 954.408125
  type: 'test'
  ...
# Subtest: 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
ok 377 - 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
  ---
  duration_ms: 1570.61775
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 378 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 1050.852459
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 379 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 1110.571209
  type: 'test'
  ...
# Subtest: 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
ok 380 - 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
  ---
  duration_ms: 1050.5445
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 381 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 1243.457667
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 382 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 978.919459
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 383 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 952.652041
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 384 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 993.606791
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 385 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 1464.113708
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 386 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 1020.5125
  type: 'test'
  ...
# Subtest: 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
ok 387 - 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 1566.497625
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 388 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 1316.623625
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 389 - 首次进入变式直接出题
  ---
  duration_ms: 1503.239875
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 390 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 1282.290625
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 391 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 1523.80475
  type: 'test'
  ...
# Subtest: 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
ok 392 - 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
  ---
  duration_ms: 1662.151458
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 393 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 2155.602875
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 394 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2301.577375
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 395 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2200.933959
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 396 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 2502.209625
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 397 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 2229.167584
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 398 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 2300.856041
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 399 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 4222.277417
  type: 'test'
  ...
# Subtest: 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 400 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
  ---
  duration_ms: 1885.206167
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 401 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 2230.858209
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 402 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 1711.104417
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 403 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 1509.566041
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 404 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 1520.941459
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 405 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 1402.102084
  type: 'test'
  ...
# Subtest: 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
ok 406 - 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
  ---
  duration_ms: 1465.862
  type: 'test'
  ...
# Subtest: 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
ok 407 - 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
  ---
  duration_ms: 2946.471167
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 408 - 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1799.318667
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 409 - 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1657.210542
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 410 - 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1603.239625
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 411 - 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1704.212125
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 412 - 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1586.243167
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 413 - 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1614.004459
  type: 'test'
  ...
# Subtest: 错题题卡提交不上传或清除聊天待发送图片
ok 414 - 错题题卡提交不上传或清除聊天待发送图片
  ---
  duration_ms: 1365.986084
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
ok 415 - 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 1262.550167
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 已有pending刷新不反填聊天草稿
ok 416 - 复合题卡 true_false 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 1372.778583
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
ok 417 - 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 1173.20575
  type: 'test'
  ...
# Subtest: 题卡接收后中断重试不改变原请求的聊天图片语义
ok 418 - 题卡接收后中断重试不改变原请求的聊天图片语义
  ---
  duration_ms: 1327.700709
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 419 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 1572.676791
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 420 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 1304.131625
  type: 'test'
  ...
# Subtest: 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
ok 421 - 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
  ---
  duration_ms: 1728.745791
  type: 'test'
  ...
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 422 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 2598.730375
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 423 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2204.452625
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 424 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2095.434792
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 425 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 2048.697583
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 426 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 2043.851167
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 427 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 2177.563375
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 428 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 4198.90075
  type: 'test'
  ...
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 429 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 7235.895
  type: 'test'
  ...
# Subtest: 拍题空格录音结束后转写期间失焦仍保留回填
ok 430 - 拍题空格录音结束后转写期间失焦仍保留回填
  ---
  duration_ms: 1564.7755
  type: 'test'
  ...
# Subtest: 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 431 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 3357.767667
  type: 'test'
  ...
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 432 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 9513.772209
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 433 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 2032.690541
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 434 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1346.677583
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 435 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 1128.321542
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 436 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 955.228417
  type: 'test'
  ...
# Subtest: 历史题卡显示真实题型及已存答案，所有控件只读
ok 437 - 历史题卡显示真实题型及已存答案，所有控件只读
  ---
  duration_ms: 2350.852208
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 438 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 2233.057584
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 439 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 1340.425792
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 440 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 1336.4845
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 441 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 2435.522416
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 442 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 3367.489834
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Subtest: 错题本录入进入学生单题拍题路径并保留上下文
ok 443 - 错题本录入进入学生单题拍题路径并保留上下文
  ---
  duration_ms: 3318.127209
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 444 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 3354.737167
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 445 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 4560.233333
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 446 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 3700.907542
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 447 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 2313.635584
  type: 'test'
  ...
# Subtest: 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
ok 448 - 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
  ---
  duration_ms: 26442.197917
  type: 'test'
  ...
# Subtest: 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
ok 449 - 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
  ---
  duration_ms: 2778.696708
  type: 'test'
  ...
# Subtest: 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
ok 450 - 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
  ---
  duration_ms: 1970.740375
  type: 'test'
  ...
# Subtest: 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
ok 451 - 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
  ---
  duration_ms: 2120.47675
  type: 'test'
  ...
# Subtest: 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
ok 452 - 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
  ---
  duration_ms: 5566.794625
  type: 'test'
  ...
1..452
# tests 452
# suites 0
# pass 452
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 696177.108166
Core learning browser: PASS — {"name":"browser","status":0,"signal":null,"tests":452,"passed":452,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}

````

## 运行版本与源码绑定

本地成功覆盖记录的公开字段及当前文件摘要；不输出机器标识。

```json
{
  "sha": "d786a5e436afe9031586394fb1ad869aca0ce7f8",
  "tree": "8fb6fe4fb5f9ab35affbf89b97e785ba7e052344",
  "node": "v22.22.3",
  "scope": "partial",
  "components": [
    "backend",
    "config",
    "frontend"
  ],
  "base": "92cef113af3dd24d8d10a63873a8a9560f43f4f9",
  "sourceSha256": {
    "backend/prisma/migrations/20261026140000_photo_page_agent/migration.sql": "d01fb024301138c603b86cafd1744b88420f61e63df4bf7411992af41871c2a1",
    "backend/prisma/schema.prisma": "a59351900ec709de913da14cbe643efa748f1d0edff993fd3b47f3f1324ea2be",
    "backend/scripts/test-learning-report-postgres.sh": "e221369946dd1ce9e2d485c931782446f5f9eee2b5978de7d5f20f953e6a979a",
    "backend/scripts/test-photo-study-postgres.sh": "1a77201c23af1656bb267d94a76fc1baee0c3a82df9ee9bdc97e267b678a4726",
    "backend/src/ai-models/adapters/photo-official-chat-completion.adapter.ts": "e22fa1b0d75c024f77507dd5e568c079c2d062c96e67fba3ab7f4c77385ee64d",
    "backend/src/ai-models/ai-models.controller.ts": "4378de478df1c372604685d903865c76db55eed61e2fd2aefb2d55e7f8dfcf6f",
    "backend/src/ai-models/ai-models.service.ts": "9ffcb0d6fafae592eb32b1a15ddd20f177c4886ff19e1a3638f2207cdd0ed66a",
    "backend/src/learning-core/coach-agent/coach-agent-capability.ts": "f6364b3a7de6cb556ea2875dbcf9b1b357a4e7ff8ad99a381159955c1c739b22",
    "backend/src/learning-core/correction/adapters/prisma-wrong-question-book-reader.ts": "03196df3540d2ff6f93ef3face274db500dabf50b5f6cc4acf8f2491a6456ffa",
    "backend/src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state.ts": "f4105c3c3555f47e348b26c54d7f5f0cfc70d7d9e2d9ddbc865f7d66621d275e",
    "backend/src/learning-core/correction/implementation/photo-question-identity.ts": "aa8f66f00682e600fa9a2952ad7d11ede4d991ab814659a843e409be4b5513f4",
    "backend/src/learning-core/correction/public/v1/photo-collection-owner.interface.ts": "d8e70f542c79df0e37fcab935d5b8b5c2ae02957f3edd013821060f2edda11d6",
    "backend/src/student/photo-study/photo-agent-contract.ts": "3a8a91acee2d8a49ba265de482cb321b29b0a0ce6b1cf35d1c2d322ab03b5499",
    "backend/src/student/photo-study/photo-candidate-source.ts": "1daab0c0fbbeaf31203f7df5e9d561c487246abee242479a707360afdda6d5e0",
    "backend/src/student/photo-study/photo-choice-options.ts": "b62406e5d271dbddbf561c46683feb5776ebc503c96fd1329dfa017c81773ef8",
    "backend/src/student/photo-study/photo-collection.service.ts": "c29a2f8b290909a0f5f2f7ceb805380baf5eccb9396ec1f8a51b0735e01dedf7",
    "backend/src/student/photo-study/photo-page-agent.service.ts": "c7d762cf3a6eda46020b898d5df1b36c8e8433f00ad8e0d64f6bf0366105b2d6",
    "backend/src/student/photo-study/photo-recognition.service.ts": "a58154f675b6d1088f6f449d254f89ca628ac99a449dc58ae3d8c715fbbcfb97",
    "backend/src/student/photo-study/photo-reference.service.ts": "5de10a6e454319d303f4fdc25732c10618c837c80b14f8ed2abb3afd3e33a46a",
    "backend/src/student/photo-study/photo-study.controller.ts": "77a97312c8fce5f30792cfffa668209585c2678c222de96327c861fdd88fe19b",
    "backend/src/student/photo-study/photo-study.service.ts": "d522dfc53037a7d2f14c33bdb8e2970a5b46f023d81f82557a826e0212f91be3",
    "backend/src/student/photo-study/photo-study.types.ts": "1e81a2186d798000c4e175a643ca846cf0315de20743b1acfadd4b21aed951c9",
    "backend/src/student/question-coaching/prisma-question-coaching.store.ts": "8ed3e93eb06eb819b21c9bc26a8ee6027bf5c6f860917d84d9a9a62f07275da3",
    "backend/src/student/student-uploaded-wrong-question.service.ts": "c95eef48160c69d337aaa44a8c594a4b02b62621d1864d3d2de62a398db46ac0",
    "backend/src/student/student-wrong-question-ai-analysis.service.ts": "f10a09c25e4f604bef69cabaf58d7d34d49418e5cff5f40833e7b454e377dea1",
    "backend/src/student/student.module.ts": "35cbd140597e5e4abf733409934886150d0927cae8ee4163632f23a93394deda",
    "backend/src/student/wrong-question-conversation.ts": "729e2e744ec37cb6c4430b7f8787bfc55e2654b095a5286d973046ba3e99d514",
    "backend/test/fixtures/ai-provider-boundary-policy.json": "b448731855db204fb91f473bee83e31fa8ef211f254804ea1ffa5560daf8db3f",
    "backend/test/fixtures/photo-agent-official.ts": "1aac465bc180054c23c24a52a3f4a2846c78674fab04608393d3e6d6531f4115",
    "backend/test/photo-agent-contract.spec.ts": "8d5ee286f06573570a6000817fb9dfd2556bc97b493b008d54e4fb859f8820d8",
    "backend/test/photo-agent-model.postgres.integration.spec.ts": "16cbc7c889d3de2cbbce2b43b9e88a5713e2b8d2460b9354411df3153b6cfd60",
    "backend/test/photo-agent-model.spec.ts": "5364347032c6a988202589370d4ea9943a927b5e7f68081051fddb87098f8a51",
    "backend/test/photo-batch-resume.browser.postgres.integration.spec.ts": "167021a9332148ba549b518d10004f178bcee67ce014013077eff9d203820287",
    "backend/test/photo-page-agent.browser.postgres.integration.spec.ts": "5eecbeb8623bb3f91f59bd4fadda65ca547fb9dd9fd82f4932cac7c1c4ddcdea",
    "backend/test/photo-page-agent.postgres.integration.spec.ts": "130d96c0231b45bf6612ecfc3d2451b958493670f09d0cc2f04fef2253307f12",
    "backend/test/photo-page-agent.real.postgres.integration.spec.ts": "6e9323c133109ade8e04f418ab399cbd6e40643ebaf719788e7e7caf0a401895",
    "backend/test/photo-question-identity.spec.ts": "74eb9ce536650d22284c9ff64dcb6dffc40f8785e776aeeb4effb7f417fa53f6",
    "backend/test/photo-study-collection.postgres.integration.spec.ts": "731f158528ad72e5225a96d8f725342d2b43d6f1cd0d25bf0ebae2660c119a4b",
    "backend/test/photo-study-revision.postgres.integration.spec.ts": "f930905a3aecfbd992eb2bd4340a45b5307583fe4e153bdfa7ecbacb0e53e814",
    "backend/test/wrong-question-list-status.spec.ts": "c65065025fb6a6ced321f64ccf7ce18348c9ae93626407a3903a26e6788dcc92",
    "backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts": "ae272f315602fd531e19eb73fd8099bab3fdd1c2426987ed1f9c3e535c8f5e7d",
    "deploy/scripts/deploy-domestic-frontend.sh": "11bf514c8e1d1eecc9286c08d9b2ebfa3878a2dd9b25849e6eb6e6f3560a1d3c",
    "deploy/scripts/frontend-build-context.spec.mjs": "9e54ff929340f452dde73447429e3b4c2290a89420cf916662a2031c28c42855",
    "frontend/src/api/photo-study.ts": "4566894bdd2326e4c7b1f1e8ed67ec5822211cecb88e5f677a1f69d280afc6be",
    "frontend/src/components/photo-study/PhotoBatchReview.vue": "a7f52d891031aadbc16af5f244c7b663ef6db9f6385c71b11dcd780c7429b0a4",
    "frontend/src/components/photo-study/PhotoWholePageReview.vue": "d846c4a6296d9209ff532ecf34756c39662443ed14ec880c1a98b13e7b4d0693",
    "frontend/src/modules/photo-study.ts": "71991b749e7f797347fb4f0a9d6d8749774948319b57c20fd68a4ba22a5374c8",
    "frontend/src/views/admin/AiModelManage.vue": "c695726f3af2714af2bc031391cdb259524580d4d6e342d9edf9409641a43752",
    "frontend/src/views/student/PhotoStudy.vue": "30f9e87b508e254116687e38c4d2648e594293698d5c8cc518f2403a7e695cae",
    "frontend/test/coach-agent-ui.browser.integration.spec.mjs": "afa40d0cb2b86b254db7262297abc972ce6642a71064fa4087dd9a74fd04785a",
    "frontend/test/frontend-only-release.spec.mjs": "7df7044418623fb77c057b6056594ab26159664a4e88b1e2f386d357634d0c65",
    "frontend/test/photo-agent.browser.integration.spec.mjs": "eebae10d8f9339f3776effa28c4566816b7b3a2ccaf33b69f6e9c0a20e5fe413",
    "frontend/test/photo-inline-study.browser.integration.spec.mjs": "3152ba20ff2f3ee718bd49e1b9f9979346a25f2f80bdeb070656595f82d646c2",
    "frontend/test/photo-protected-merge-navigation.browser.integration.spec.mjs": "bfabe248fb6c75fb4c58776ab513e04407f8081d37bc38c0508dc94837748fd3",
    "frontend/test/photo-two-entry.browser.integration.spec.mjs": "cbf4fb35a7596794534dfb1b8a31dd20c1b1f232fd3c7d9c12c937b74b313fed",
    "scripts/local-ci-build.mjs": "b1adb14167ba06e6b83db5e2a99fa5b4a2dbeb9d0400a4e17c71766d9a992b2c",
    "scripts/local-ci-frontend-suites.json": "dac44276edfc8ad12e22dbe732e659d2dfd1a2c3c29198d91217a4c2eb801a58",
    "scripts/local-ci-plan.mjs": "497bdd5ed03c08d8c2d7b82f739bbe4c23127511c36b6c9c1e12ccab2ba3ba3a",
    "scripts/run-core-learning-ci.sh": "6df5f6f0e8111f2f0fbb6af497841cf3e9da85246c6232f9d0d42632fb7b084d",
    "scripts/test/core-learning-runner.spec.mjs": "5c5f88eaa788410121a79d2c882cb880742086a2d4449430d13144b56f1dba0a",
    "scripts/test/local-ci-build.spec.mjs": "cffff23d0975ec62669cfc1da3c881df4fe3aa912d4654d88fed1bf63e123abb",
    "scripts/test/local-ci-plan.spec.mjs": "7b4f3739a379b557cfcc587c8d5fa0602dce4f4710c2972ad07b40afdcbd884e",
    "scripts/test/local-ci-release-artifact.spec.mjs": "567df92e90d2de81a24ddf2dd9efee9a4164e92f105c2b5fc466fb27610a9fe6"
  }
}
```
