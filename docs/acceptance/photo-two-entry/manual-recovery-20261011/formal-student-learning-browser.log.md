TAP version 13
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 1 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 1652.652791
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 2 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 997.145375
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 3 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 1083.15
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 4 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 956.715125
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 5 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 763.664917
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 6 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 751.815125
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 7 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 935.329959
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 8 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 1009.069791
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
ok 9 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 1759.254375
  type: 'test'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 10 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 966.698333
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 11 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 1064.088625
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 12 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 998.818583
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 13 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 1573.497166
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 14 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 1744.10075
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 15 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 1430.302584
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 16 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 1174.516417
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 17 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 1125.662708
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 18 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 879.957375
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 19 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 939.862833
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 20 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 975.236416
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 21 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 1607.725666
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 22 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 1244.447583
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 23 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 922.789166
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 24 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 925.301625
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 25 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 898.516333
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 26 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 935.214334
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 27 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 962.154917
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 28 - 教材模块在空会话更新教材
  ---
  duration_ms: 855.689917
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 29 - 教材模块在有历史时新建对话
  ---
  duration_ms: 918.264209
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 30 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 818.980375
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 31 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 875.28525
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 32 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 1241.519209
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 33 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 1636.280042
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 34 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 1835.486666
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 35 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 951.321125
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 36 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1269.9695
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 37 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 1078.63425
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 38 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 1073.066458
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 39 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 1165.835791
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 40 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 1159.608792
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 41 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 1083.802125
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 42 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 5544.046791
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1791.7035
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1655.032792
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1646.032583
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1468.374792
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1394.786375
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1311.4705
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1505.695791
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 50 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1299.601417
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 51 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1175.664625
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 52 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 999.596625
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 53 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 640.472916
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 54 - batch restore transient failure retries original solve
  ---
  duration_ms: 824.734666
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 55 - batch restore transient failure retries original teacher
  ---
  duration_ms: 724.859416
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
ok 56 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 2146.354459
  type: 'test'
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 57 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 1014.69225
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 58 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 999.274791
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 59 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 2815.043584
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 60 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 936.540166
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 61 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 1137.157292
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1155.822959
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1558.18775
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 64 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 709.148417
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 65 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1284.879417
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 66 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1652.254875
  type: 'test'
  ...
# Subtest: 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
ok 67 - 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
  ---
  duration_ms: 3137.810666
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 68 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2400.6525
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 69 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3684.308834
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 70 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2277.665417
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 71 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 1530.417875
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 72 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 1793.74
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 73 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2360.221291
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 74 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2349.906625
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 75 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2192.602084
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 76 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1713.235667
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 77 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1622.17025
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 320
ok 78 - single intake card reaches existing review and four-step route without repeat recognition 320
  ---
  duration_ms: 1121.867625
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 390
ok 79 - single intake card reaches existing review and four-step route without repeat recognition 390
  ---
  duration_ms: 1034.551917
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 430
ok 80 - single intake card reaches existing review and four-step route without repeat recognition 430
  ---
  duration_ms: 1061.962041
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1024
ok 81 - single intake card reaches existing review and four-step route without repeat recognition 1024
  ---
  duration_ms: 905.546
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1440
ok 82 - single intake card reaches existing review and four-step route without repeat recognition 1440
  ---
  duration_ms: 1000.134458
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 83 - source page order capture page switching preserves original source order
  ---
  duration_ms: 981.590583
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 84 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 879.738083
  type: 'test'
  ...
# Subtest: explicit collection followed by protected merge and automatic recognition retains successor review workspace
ok 85 - explicit collection followed by protected merge and automatic recognition retains successor review workspace
  ---
  duration_ms: 3636.012584
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 86 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 1071.776792
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 87 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 744.578875
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 88 - exclude wrong cropped region editable
  ---
  duration_ms: 1126.886834
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 89 - exclude wrong cropped region learned
  ---
  duration_ms: 739.61725
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 90 - exclude wrong cropped region collected
  ---
  duration_ms: 835.109041
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 91 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 688.50975
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 2692.041
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 93 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 902.315541
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 94 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 1144.585041
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 95 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 1078.0785
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 96 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 2274.242292
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 97 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 808.721958
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 98 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 912.674666
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 99 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 817.302583
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 100 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1300.60325
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 101 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 841.373708
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 102 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 1109.613084
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 103 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 1011.961
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 104 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1076.383833
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 105 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 962.353167
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 106 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1187.679792
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 107 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 1043.593292
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 108 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 1137.161667
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 109 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 1163.963833
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 110 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 1044.220583
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 111 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 1116.297542
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 112 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2396.9235
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 113 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1805.266792
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 114 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1873.18425
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 115 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 928.934083
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 116 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1048.409542
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 117 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3066.856583
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 118 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 977.163875
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 119 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1870.216542
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 120 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3741.576833
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 121 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1772.568791
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 122 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3136.90525
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 123 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3126.353875
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 124 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 790.39625
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 125 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 5305.352208
  type: 'test'
  ...
# Subtest: new WrongBook capture defaults to solving before and after choosing a notebook
ok 126 - new WrongBook capture defaults to solving before and after choosing a notebook
  ---
  duration_ms: 1216.502209
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection selected
ok 127 - WrongBook notebook survives teacher upload and collection selected
  ---
  duration_ms: 1371.1445
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection unselected
ok 128 - WrongBook notebook survives teacher upload and collection unselected
  ---
  duration_ms: 1387.086084
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 129 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1594.538
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 130 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 2019.396041
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 131 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1554.074625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 132 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1591.447291
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 133 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1384.8135
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 134 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1415.061625
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 135 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1330.181667
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 136 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1547.572583
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 137 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1311.713208
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 138 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1502.573417
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 139 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1213.773583
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 140 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 7020.221708
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 141 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 7141.440667
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 1 images
ok 142 - automatic crop layout desktop 1 images
  ---
  duration_ms: 1499.644666
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 3 images
ok 143 - automatic crop layout desktop 3 images
  ---
  duration_ms: 1496.956208
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 1 images
ok 144 - automatic crop layout mobile 1 images
  ---
  duration_ms: 1783.752583
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 3 images
ok 145 - automatic crop layout mobile 3 images
  ---
  duration_ms: 1927.359584
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 146 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 1213.656541
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 147 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1143.621917
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 148 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 959.168958
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 149 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 1125.352833
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 150 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 806.317834
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 151 - simple photo review teacher 320x700
  ---
  duration_ms: 919.02225
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 152 - simple photo review teacher 390x844
  ---
  duration_ms: 996.970917
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 153 - simple photo review teacher 667x375
  ---
  duration_ms: 1068.871666
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 154 - simple photo review teacher 1440x900
  ---
  duration_ms: 998.844667
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 155 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 795.681083
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 156 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 802.948042
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 157 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 879.105
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 158 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 791.66175
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 159 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 873.22675
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 160 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 872.858416
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 161 - simple photo review collect 320x700
  ---
  duration_ms: 940.488041
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 162 - simple photo review collect 390x844
  ---
  duration_ms: 1042.409167
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 163 - simple photo review collect 667x375
  ---
  duration_ms: 964.496375
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 164 - simple photo review collect 1440x900
  ---
  duration_ms: 1365.192084
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 165 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 1125.605458
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 166 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 911.7485
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 167 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 1046.369333
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 168 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 901.86075
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 169 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 974.0715
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 170 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 1245.874583
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 171 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 1097.552
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 172 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1157.721708
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 173 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 1286.083041
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 174 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1655.856583
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 175 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1543.119291
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 176 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1507.141416
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 177 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1274.455584
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 178 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 1204.307167
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 179 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 1014.214375
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 180 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 1090.513041
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 181 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1372.427083
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 182 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2113.244292
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 183 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 1876.184125
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 184 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1732.625875
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 185 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 1926.821625
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 186 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1523.930291
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 187 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 1646.672875
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 188 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 2008.493542
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 189 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 1916.188625
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 190 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 1200.09675
  type: 'test'
  ...
# Subtest: photo wait state: delayed locating already shows the uploaded original, page count and its own progress
ok 191 - photo wait state: delayed locating already shows the uploaded original, page count and its own progress
  ---
  duration_ms: 982.436542
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 192 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 1070.854792
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 193 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 1075.656209
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 194 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 1068.535625
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 195 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 1126.019833
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 196 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 1056.938375
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 197 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 1050.614333
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 198 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 989.596708
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 199 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 933.24025
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 200 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 1098.9025
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 201 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 763.276041
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 202 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 911.7325
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 203 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 761.467
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 204 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 1064.306709
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 205 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 730.121458
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 206 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 900.242083
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 207 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 1046.306459
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 208 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2718.24425
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 209 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2695.35775
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 210 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 831.880833
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 211 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 979.090625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 212 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 896.936458
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 213 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 947.327625
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 214 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 851.628333
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 215 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 1118.33425
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 216 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 813.858125
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 217 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 800.620416
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 218 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 779.623125
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 219 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 880.681042
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 220 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 1465.637542
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 221 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 1119.294708
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 222 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 2063.180667
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 223 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 1497.222666
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 224 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 2628.90275
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 225 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 1001.614167
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 226 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 2672.448416
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 227 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 1467.882416
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 228 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 1093.755542
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 229 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 1251.900542
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 230 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 2218.866958
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 231 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1255.523209
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 232 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 935.86825
  type: 'test'
  ...
# Subtest: 完整解答题按正文展示，可通过对话作答并刷新恢复
ok 233 - 完整解答题按正文展示，可通过对话作答并刷新恢复
  ---
  duration_ms: 1071.550708
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 234 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 1085.445
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 235 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 836.78525
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 236 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 1117.910791
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 237 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 780.985333
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 238 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 852.329833
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 239 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 687.458958
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 240 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 904.163083
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 241 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 1002.407292
  type: 'test'
  ...
# Subtest: 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
ok 242 - 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 1121.306042
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 243 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 1403.808625
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 244 - 首次进入变式直接出题
  ---
  duration_ms: 1189.95575
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 245 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 1185.612541
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 246 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 1297.885584
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 247 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1820.989083
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 248 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 4309.186125
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 249 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1998.477917
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 250 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 2129.757583
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 251 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 1154.32325
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 252 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 934.4645
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 253 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 1597.558792
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 254 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 1046.696292
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 255 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 973.439125
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 256 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 4039.916084
  type: 'test'
  ...
# Subtest: 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 257 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
  ---
  duration_ms: 2185.064542
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 258 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
  ---
  duration_ms: 7439.98125
  type: 'test'
  ...
# Subtest: 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 259 - 拍题语音按钮转写禁用失焦不会取消已完成录音
  ---
  duration_ms: 1712.353166
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 260 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2488.833125
  type: 'test'
  ...
# Subtest: 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 261 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
  ---
  duration_ms: 4606.49125
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 262 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1739.374417
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 263 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1390.880666
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 264 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 872.946541
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 265 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 984.49575
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 266 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 2036.645291
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 267 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 942.75975
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 268 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 763.632958
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 269 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 1739.889792
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 270 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 1997.12575
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 271 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 1807.578167
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 272 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 3557.334083
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 273 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 3600.982166
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 274 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 1816.094375
  type: 'test'
  ...
1..274
# tests 274
# suites 0
# pass 274
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 406082.134042
Core learning browser: PASS — {"name":"browser","status":0,"signal":null,"tests":274,"passed":274,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
