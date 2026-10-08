# 原始诊断输出（仅本机工作区路径脱敏）

```text
TAP version 13
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 1 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 1461.109208
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 2 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 1344.759833
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 3 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 1179.45825
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 4 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 1258.090042
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 5 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 1205.746167
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 6 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 1157.417583
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 7 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 1232.283292
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 8 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 1215.221875
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
not ok 9 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 25001.425958
  type: 'test'
  location: '<workspace>/frontend/test/ai-coach-flow.browser.integration.spec.mjs:148:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 25000ms'
  code: 'ERR_TEST_FAILURE'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 10 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 1300.835208
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 11 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 1243.455041
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 12 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 1223.430542
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 13 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 1541.226125
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 14 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 1469.197042
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 15 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 1332.111083
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 16 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 1202.488542
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 17 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 1094.992125
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 18 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 967.932541
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 19 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 1327.766334
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 20 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 1232.364875
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 21 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 2061.677416
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 22 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 1171.525625
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 23 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 1340.367375
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 24 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 1307.562958
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 25 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 1362.688375
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 26 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 1281.582667
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 27 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 1171.491333
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 28 - 教材模块在空会话更新教材
  ---
  duration_ms: 1254.119583
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 29 - 教材模块在有历史时新建对话
  ---
  duration_ms: 1132.575625
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 30 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 1146.346333
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 31 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 1257.531084
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 32 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 1486.516125
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 33 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 1878.323209
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 34 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 2006.566917
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 35 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 1110.311417
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 36 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1538.658084
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 37 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 1091.10025
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 38 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 1129.252542
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 39 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 1109.096583
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 40 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 1236.890792
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 41 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 1541.429333
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 42 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 4315.696375
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2247.993875
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 3111.929958
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2189.529167
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1785.043459
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1627.993042
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1894.945834
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1801.925291
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 50 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 2122.770792
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 51 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1717.080417
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 52 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 1395.285208
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 53 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 1032.040459
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 54 - batch restore transient failure retries original solve
  ---
  duration_ms: 1340.625458
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 55 - batch restore transient failure retries original teacher
  ---
  duration_ms: 1246.805333
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
not ok 56 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 31536.740584
  type: 'test'
  location: '<workspace>/frontend/test/lesson-five-step-guided.browser.integration.spec.mjs:96:1'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 30000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    file://<workspace>/frontend/test/lesson-five-step-guided.browser.integration.spec.mjs:112:16
    async withFiveStepPage (file://<workspace>/frontend/test/lesson-five-step-guided.browser.integration.spec.mjs:80:5)
    async TestContext.<anonymous> (file://<workspace>/frontend/test/lesson-five-step-guided.browser.integration.spec.mjs:97:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 57 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 1356.523833
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 58 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 1044.889917
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 59 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 3622.852958
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 60 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 1350.857208
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 61 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 1528.104958
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1597.350542
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1858.412084
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 64 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 954.09975
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 65 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 2215.4745
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 66 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 2689.1885
  type: 'test'
  ...
# Subtest: 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
ok 67 - 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
  ---
  duration_ms: 3186.377958
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 68 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 3113.316166
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 69 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 4290.791125
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 70 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2821.052
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 71 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 2260.069333
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 72 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 2114.064042
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 73 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2526.935792
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 74 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2530.201583
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 75 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2481.42525
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 76 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 2096.67825
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 77 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 2204.406833
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 320
ok 78 - single intake card reaches existing review and four-step route without repeat recognition 320
  ---
  duration_ms: 1282.07225
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 390
ok 79 - single intake card reaches existing review and four-step route without repeat recognition 390
  ---
  duration_ms: 1272.037583
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 430
ok 80 - single intake card reaches existing review and four-step route without repeat recognition 430
  ---
  duration_ms: 1250.374083
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1024
ok 81 - single intake card reaches existing review and four-step route without repeat recognition 1024
  ---
  duration_ms: 1079.911292
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1440
ok 82 - single intake card reaches existing review and four-step route without repeat recognition 1440
  ---
  duration_ms: 1120.238959
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 83 - source page order capture page switching preserves original source order
  ---
  duration_ms: 1057.699125
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 84 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 1089.3515
  type: 'test'
  ...
# Subtest: explicit collection followed by protected merge and automatic recognition retains successor review workspace
ok 85 - explicit collection followed by protected merge and automatic recognition retains successor review workspace
  ---
  duration_ms: 3893.144541
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 86 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 1346.523625
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 87 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 1178.649708
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 88 - exclude wrong cropped region editable
  ---
  duration_ms: 1702.509875
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 89 - exclude wrong cropped region learned
  ---
  duration_ms: 1047.632791
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 90 - exclude wrong cropped region collected
  ---
  duration_ms: 1061.711667
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 91 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 1004.659166
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 3872.555833
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 93 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 1194.944583
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 94 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 1505.914584
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 95 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 1438.521083
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 96 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 2561.459375
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 97 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 1028.937
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 98 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 1150.340666
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 99 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 1281.630958
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 100 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1612.813667
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 101 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 1160.527125
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 102 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 1439.428875
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 103 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 1494.060416
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 104 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1426.908833
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 105 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 1260.482083
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 106 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1521.203458
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 107 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 1681.475916
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 108 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 1483.849667
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 109 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 2083.20025
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 110 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 1684.737542
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 111 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 1593.709667
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 112 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2493.591125
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 113 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1974.454125
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 114 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 2472.264084
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 115 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1943.39175
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 116 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1491.555625
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 117 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3338.911417
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 118 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 1388.024584
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 119 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 2382.817708
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 120 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3319.6565
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 121 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 2320.385
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 122 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3667.785084
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 123 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3862.730875
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 124 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 1548.244583
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 125 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 6370.254583
  type: 'test'
  ...
# Subtest: new WrongBook capture defaults to solving before and after choosing a notebook
ok 126 - new WrongBook capture defaults to solving before and after choosing a notebook
  ---
  duration_ms: 1526.116125
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection selected
ok 127 - WrongBook notebook survives teacher upload and collection selected
  ---
  duration_ms: 1484.045
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection unselected
ok 128 - WrongBook notebook survives teacher upload and collection unselected
  ---
  duration_ms: 1368.057333
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 129 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1599.760209
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 130 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 2005.871916
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 131 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1226.90875
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 132 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1414.88725
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 133 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1186.964917
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 134 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1129.861417
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 135 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1163.036792
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 136 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1322.112375
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 137 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1305.959875
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 138 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1345.12425
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 139 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1320.426125
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 140 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6905.439584
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 141 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 6973.030375
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 1 images
ok 142 - automatic crop layout desktop 1 images
  ---
  duration_ms: 1427.11225
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 3 images
ok 143 - automatic crop layout desktop 3 images
  ---
  duration_ms: 1604.214
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 1 images
ok 144 - automatic crop layout mobile 1 images
  ---
  duration_ms: 1491.08025
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 3 images
ok 145 - automatic crop layout mobile 3 images
  ---
  duration_ms: 1778.514292
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 146 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 862.133291
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 147 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1103.124834
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 148 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 877.427625
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 149 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 1002.268708
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 150 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 657.526583
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 151 - simple photo review teacher 320x700
  ---
  duration_ms: 877.405167
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 152 - simple photo review teacher 390x844
  ---
  duration_ms: 826.555542
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 153 - simple photo review teacher 667x375
  ---
  duration_ms: 1020.124875
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 154 - simple photo review teacher 1440x900
  ---
  duration_ms: 1338.984584
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 155 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 935.298291
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 156 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 881.28975
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 157 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 890.109125
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 158 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 836.049666
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 159 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 786.070708
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 160 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 893.800084
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 161 - simple photo review collect 320x700
  ---
  duration_ms: 765.753375
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 162 - simple photo review collect 390x844
  ---
  duration_ms: 797.605791
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 163 - simple photo review collect 667x375
  ---
  duration_ms: 789.879584
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 164 - simple photo review collect 1440x900
  ---
  duration_ms: 842.665458
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 165 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 945.740209
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 166 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 812.843416
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 167 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 801.723666
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 168 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 807.219959
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 169 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 743.976875
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 170 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 860.243208
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 171 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 884.801833
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 172 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 900.253833
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 173 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 925.348458
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 174 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1160.674708
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 175 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1162.701541
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 176 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1136.152083
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 177 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1148.824
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 178 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 934.234833
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 179 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 908.178292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 180 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 809.329334
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 181 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1235.120625
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 182 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 1899.271125
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 183 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 1835.420125
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 184 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1478.4755
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 185 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 1830.265209
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 186 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1356.7685
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 187 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 1605.991709
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 188 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 1759.12125
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 189 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 1817.271917
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 190 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 965.86425
  type: 'test'
  ...
# Subtest: photo wait state: delayed locating already shows the uploaded original, page count and its own progress
ok 191 - photo wait state: delayed locating already shows the uploaded original, page count and its own progress
  ---
  duration_ms: 1045.495584
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 192 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 838.479875
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 193 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 787.742959
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 194 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 736.96775
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 195 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 856.010291
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 196 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 698.542417
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 197 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 832.666042
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 198 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 951.269125
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 199 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 938.810708
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 200 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 948.248625
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 201 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 655.948666
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 202 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 892.722042
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 203 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 700.3665
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 204 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 764.099875
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 205 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 721.185125
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 206 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 748.062833
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 207 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 871.603958
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 208 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2552.941875
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 209 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2416.332667
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 210 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 689.770416
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 211 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 702.299167
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 212 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 628.099625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 213 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 707.02
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 214 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 644.244625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 215 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 638.493958
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 216 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 779.57425
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 217 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 647.121375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 218 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 650.60775
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 219 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 767.333125
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 220 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 617.283667
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 221 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 601.476833
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 222 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 1418.267208
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 223 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 690.696917
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 224 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 1944.255209
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 225 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 846.497917
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 226 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 1757.094625
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 227 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 831.625209
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 228 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 785.362416
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 229 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 908.28475
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 230 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 837.678583
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 231 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 945.88375
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 232 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 692.418667
  type: 'test'
  ...
# Subtest: 完整解答题按正文展示，可通过对话作答并刷新恢复
ok 233 - 完整解答题按正文展示，可通过对话作答并刷新恢复
  ---
  duration_ms: 1456.976
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 234 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 843.358334
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 235 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 812.426667
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 236 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 1007.658875
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 237 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 733.316916
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 238 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 764.337708
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 239 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 665.366542
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 240 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 721.945208
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 241 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 603.313375
  type: 'test'
  ...
# Subtest: 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
ok 242 - 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 817.2905
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 243 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 900.834375
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 244 - 首次进入变式直接出题
  ---
  duration_ms: 836.567125
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 245 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 780.929208
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 246 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 923.83675
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 247 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1294.981083
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 248 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3869.833875
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 249 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1357.76575
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 250 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 955.076333
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 251 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 864.218833
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 252 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 815.1845
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 253 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 750.549417
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 254 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 759.9515
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 255 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 634.383042
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 256 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3771.297917
  type: 'test'
  ...
# Subtest: 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 257 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
  ---
  duration_ms: 1768.426875
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 258 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
  ---
  duration_ms: 7054.9745
  type: 'test'
  ...
# Subtest: 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 259 - 拍题语音按钮转写禁用失焦不会取消已完成录音
  ---
  duration_ms: 1470.4865
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 260 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2215.896209
  type: 'test'
  ...
# Subtest: 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 261 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
  ---
  duration_ms: 3517.486417
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 262 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1699.4525
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 263 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1134.846542
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 264 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 752.846791
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 265 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 702.212542
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 266 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 1452.898584
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 267 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 741.736208
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 268 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 723.872417
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 269 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 1473.808
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 270 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 1744.931334
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 271 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 1748.525375
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 272 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 3827.086625
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 273 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 2977.618875
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 274 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 1319.642583
  type: 'test'
  ...
1..274
# tests 274
# suites 0
# pass 272
# fail 1
# cancelled 1
# skipped 0
# todo 0
# duration_ms 466638.622292
Core learning browser: FAIL — {"name":"browser","status":1,"signal":null,"tests":274,"passed":272,"failed":1,"skipped":0,"cancelled":1,"todo":0,"success":false}
```
