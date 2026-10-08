# 原始输出（仅本机工作区路径脱敏）

```text
TAP version 13
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 1 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 1712.555833
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 2 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 1408.029333
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 3 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 1541.912541
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 4 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 1326.681166
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 5 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 1118.175542
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 6 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 997.881542
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 7 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 1567.83025
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 8 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 1542.462375
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
ok 9 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 1412.511708
  type: 'test'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 10 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 1260.66575
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 11 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 1314.11575
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 12 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 1232.377042
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 13 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 1379.261292
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 14 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 1743.725
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 15 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 1439.701291
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 16 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 1832.862709
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 17 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 1622.456375
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 18 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 1517.337459
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 19 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 1322.817834
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 20 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 1518.505833
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 21 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 2153.148875
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 22 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 1334.512375
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 23 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 1663.394625
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 24 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 1566.843
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 25 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 1755.914208
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 26 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 1676.075542
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 27 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 1429.194125
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 28 - 教材模块在空会话更新教材
  ---
  duration_ms: 1453.701209
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 29 - 教材模块在有历史时新建对话
  ---
  duration_ms: 1478.987333
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 30 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 1435.999959
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 31 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 1579.208834
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 32 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 2007.273834
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 33 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 2129.084
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 34 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 2327.106459
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 35 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 984.223
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 36 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1257.913333
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 37 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 769.638
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 38 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 1537.669833
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 39 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 1314.979875
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 40 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 1616.977916
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 41 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 1506.86925
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 42 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 5415.493583
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2237.0015
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2658.36425
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2060.446667
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2083.579208
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1720.317167
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2284.998875
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 2094.655209
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 50 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 2351.896709
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 51 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1835.498042
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 52 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 1329.957875
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 53 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 1063.581416
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 54 - batch restore transient failure retries original solve
  ---
  duration_ms: 1071.521
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 55 - batch restore transient failure retries original teacher
  ---
  duration_ms: 1139.917
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
ok 56 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 2213.517417
  type: 'test'
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 57 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 1226.979834
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 58 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 1253.875875
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 59 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 3911.619042
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 60 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 1394.613166
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 61 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 1950.629334
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1579.274625
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 2236.466208
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 64 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 1380.891584
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 65 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1923.94
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 66 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 3062.662917
  type: 'test'
  ...
# Subtest: 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
not ok 67 - 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
  ---
  duration_ms: 11600.56025
  type: 'test'
  location: '<workspace>/frontend/test/mobile-release.browser.integration.spec.mjs:290:1'
  failureType: 'testCodeFailure'
  error: 'Navigation timeout of 8000 ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new Deferred (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/util/Deferred.js:57:34)
    Deferred.create (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/util/Deferred.js:18:16)
    new LifecycleWatcher (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/cdp/LifecycleWatcher.js:70:46)
    CdpFrame.waitForNavigation (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/cdp/Frame.js:198:29)
    CdpFrame.<anonymous> (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForNavigation (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:607:43)
    CdpPage.reload (file://<workspace>/frontend/node_modules/puppeteer-core/lib/puppeteer/cdp/Page.js:751:18)
    TestContext.<anonymous> (file://<workspace>/frontend/test/mobile-release.browser.integration.spec.mjs:489:16)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 68 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 3203.115792
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 69 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 4889.857209
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 70 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2992.322917
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 71 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 2946.421417
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 72 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 2492.945167
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 73 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 3236.390792
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 74 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2880.76575
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 75 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 3580.901042
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 76 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 4521.328208
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 77 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 2854.357375
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 320
ok 78 - single intake card reaches existing review and four-step route without repeat recognition 320
  ---
  duration_ms: 1912.054208
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 390
ok 79 - single intake card reaches existing review and four-step route without repeat recognition 390
  ---
  duration_ms: 1532.095583
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 430
ok 80 - single intake card reaches existing review and four-step route without repeat recognition 430
  ---
  duration_ms: 1733.424209
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1024
ok 81 - single intake card reaches existing review and four-step route without repeat recognition 1024
  ---
  duration_ms: 1393.081959
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1440
ok 82 - single intake card reaches existing review and four-step route without repeat recognition 1440
  ---
  duration_ms: 1849.902541
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 83 - source page order capture page switching preserves original source order
  ---
  duration_ms: 1332.487625
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 84 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 1267.97625
  type: 'test'
  ...
# Subtest: explicit collection followed by protected merge and automatic recognition retains successor review workspace
ok 85 - explicit collection followed by protected merge and automatic recognition retains successor review workspace
  ---
  duration_ms: 3955.795291
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 86 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 1643.8025
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 87 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 1865.1935
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 88 - exclude wrong cropped region editable
  ---
  duration_ms: 1919.717916
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 89 - exclude wrong cropped region learned
  ---
  duration_ms: 1298.353292
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 90 - exclude wrong cropped region collected
  ---
  duration_ms: 1393.318166
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 91 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 1051.17275
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 4176.36975
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 93 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 1271.292
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 94 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 1688.333125
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 95 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 1594.772834
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 96 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 2799.380125
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 97 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 1198.27
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 98 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 1208.090375
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 99 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 1330.211084
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 100 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 2033.790167
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 101 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 1927.311458
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 102 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 2040.094625
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 103 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 2117.8815
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 104 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1843.567667
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 105 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 1483.788708
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 106 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1756.834334
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 107 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 1927.422917
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 108 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 1672.036542
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 109 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 1517.486959
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 110 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 1562.313292
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 111 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 1479.283041
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 112 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2782.303541
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 113 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 2248.241584
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 114 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 2143.782625
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 115 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1331.402917
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 116 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1474.744625
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 117 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3525.415667
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 118 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 1485.394333
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 119 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 2568.560834
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 120 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3450.451292
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 121 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 2288.157
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 122 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3480.060958
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 123 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3669.438209
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 124 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 1473.989459
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 125 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 6561.403542
  type: 'test'
  ...
# Subtest: new WrongBook capture defaults to solving before and after choosing a notebook
ok 126 - new WrongBook capture defaults to solving before and after choosing a notebook
  ---
  duration_ms: 1863.719208
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection selected
ok 127 - WrongBook notebook survives teacher upload and collection selected
  ---
  duration_ms: 2220.169375
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection unselected
ok 128 - WrongBook notebook survives teacher upload and collection unselected
  ---
  duration_ms: 2085.144125
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 129 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 2331.923834
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 130 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 2366.257333
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 131 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1804.996792
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 132 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1945.771125
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 133 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1670.207625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 134 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1822.159959
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 135 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1682.028791
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 136 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1781.398584
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 137 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1924.66525
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 138 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 2092.925209
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 139 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1786.464709
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 140 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 7482.480959
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 141 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 7661.469541
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 1 images
ok 142 - automatic crop layout desktop 1 images
  ---
  duration_ms: 2083.280208
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 3 images
ok 143 - automatic crop layout desktop 3 images
  ---
  duration_ms: 2150.557417
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 1 images
ok 144 - automatic crop layout mobile 1 images
  ---
  duration_ms: 2366.160667
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 3 images
ok 145 - automatic crop layout mobile 3 images
  ---
  duration_ms: 2554.405042
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 146 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 1454.62375
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 147 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1632.188958
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 148 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 1307.45975
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 149 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 1633.9995
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 150 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 1729.88275
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 151 - simple photo review teacher 320x700
  ---
  duration_ms: 1563.099167
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 152 - simple photo review teacher 390x844
  ---
  duration_ms: 1458.981459
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 153 - simple photo review teacher 667x375
  ---
  duration_ms: 1693.742708
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 154 - simple photo review teacher 1440x900
  ---
  duration_ms: 1465.462583
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 155 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 1348.052958
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 156 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 1163.930833
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 157 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 1522.386667
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 158 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 1368.593542
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 159 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1712.711834
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 160 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 1449.397208
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 161 - simple photo review collect 320x700
  ---
  duration_ms: 1406.704958
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 162 - simple photo review collect 390x844
  ---
  duration_ms: 1214.125333
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 163 - simple photo review collect 667x375
  ---
  duration_ms: 1478.287209
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 164 - simple photo review collect 1440x900
  ---
  duration_ms: 1582.288166
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 165 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 1310.489458
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 166 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 1268.472208
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 167 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 1516.101583
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 168 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 1457.600709
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 169 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1717.813
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 170 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 1621.113084
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 171 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 1559.970958
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 172 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1361.858416
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 173 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 1326.247333
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 174 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1598.110875
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 175 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1934.750041
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 176 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1690.889084
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 177 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1584.745166
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 178 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 1301.212125
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 179 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 1216.310875
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 180 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 1148.906125
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 181 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1681.395125
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 182 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2223.912042
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 183 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 2242.432833
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 184 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1805.386708
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 185 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 2615.375208
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 186 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1691.894459
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 187 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 1919.399917
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 188 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 2157.410667
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 189 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 2131.91275
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 190 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 1696.426
  type: 'test'
  ...
# Subtest: photo wait state: delayed locating already shows the uploaded original, page count and its own progress
ok 191 - photo wait state: delayed locating already shows the uploaded original, page count and its own progress
  ---
  duration_ms: 1540.965917
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 192 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 1102.321
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 193 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 1147.60525
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 194 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 1155.174833
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 195 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 1300.199541
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 196 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 1043.157459
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 197 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 1143.113916
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 198 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 1202.138708
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 199 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 1204.8645
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 200 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 1341.236167
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 201 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 1074.452291
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 202 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 1098.985125
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 203 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 1187.196042
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 204 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 1133.880667
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 205 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 997.567041
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 206 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 1185.786375
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 207 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 1278.740375
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 208 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 3308.712959
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 209 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 3195.318542
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 210 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 1083.606917
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 211 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 1195.762333
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 212 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 982.991125
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 213 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 1123.044916
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 214 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 932.519375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 215 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 1107.839583
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 216 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 982.266291
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 217 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 1051.314208
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 218 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 1131.227667
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 219 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 1104.623208
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 220 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 1114.746417
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 221 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 994.563084
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 222 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 2138.413625
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 223 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 1096.843
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 224 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 2926.902916
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 225 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 1282.410167
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 226 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 2668.535208
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 227 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 1220.199459
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 228 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 1258.893917
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 229 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 1324.7585
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 230 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1578.729916
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 231 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1179.932166
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 232 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 945.212542
  type: 'test'
  ...
# Subtest: 完整解答题按正文展示，可通过对话作答并刷新恢复
ok 233 - 完整解答题按正文展示，可通过对话作答并刷新恢复
  ---
  duration_ms: 1338.456
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 234 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 1245.631208
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 235 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 1319.650917
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 236 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 1409.860042
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 237 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 961.424375
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 238 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 1312.086167
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 239 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 945.720125
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 240 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 959.067584
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 241 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 969.11025
  type: 'test'
  ...
# Subtest: 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
ok 242 - 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 1163.064875
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 243 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 1237.682208
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 244 - 首次进入变式直接出题
  ---
  duration_ms: 1006.385417
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 245 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 1076.01475
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 246 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 1275.710083
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 247 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1859.150917
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 248 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 4159.792583
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 249 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1934.940917
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 250 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 1320.567333
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 251 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 1281.121375
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 252 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 1204.0875
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 253 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 1333.219375
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 254 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 1299.015708
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 255 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 989.191333
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 256 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 4495.570708
  type: 'test'
  ...
# Subtest: 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 257 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
  ---
  duration_ms: 2308.419291
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 258 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
  ---
  duration_ms: 7680.686042
  type: 'test'
  ...
# Subtest: 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 259 - 拍题语音按钮转写禁用失焦不会取消已完成录音
  ---
  duration_ms: 1910.012083
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 260 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2732.636917
  type: 'test'
  ...
# Subtest: 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 261 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
  ---
  duration_ms: 5748.738125
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 262 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 2085.371584
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 263 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1718.728375
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 264 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 1208.601041
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 265 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 1056.290125
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 266 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 2171.484916
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 267 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 1279.499875
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 268 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 1290.656833
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 269 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 2420.696792
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 270 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 3505.206417
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 271 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 2238.9525
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 272 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 3755.733792
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 273 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 3768.384042
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 274 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 2892.11275
  type: 'test'
  ...
1..274
# tests 274
# suites 0
# pass 273
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 526553.469917
Core learning browser: FAIL — {"name":"browser","status":1,"signal":null,"tests":274,"passed":273,"failed":1,"skipped":0,"cancelled":0,"todo":0,"success":false}
```
