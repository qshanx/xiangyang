关联 #597。前端旧测试直接截取并执行 `dialogueControl` / `post` 私有源码，要求变式必须走非流式 action，并测试被批准取消的 JSON 识别核对卡。这些旧行为断言与本次合同冲突。

旧 post-recovery 与 upload-inputs 测试替换为 `wrong-question-natural.browser.integration.spec.mjs` 的真实 HTTP/PostgreSQL 用户路径；涵盖上传、四阶段、暂停草稿、刷新、断流恢复、图片作答、后台收集、原图放大、桌面/手机及入口返回。不会把可选环境未运行的浏览器测试算作通过。

此前 `wrong-question-coach-entry.browser.integration.spec.mjs` 的固定结构化对话 Mock 也与新服务协议冲突，统一由该实际用户路径替代。共享原图、导航、数学渲染、错题路由和加载失败等独立模块测试继续保留。

旧浏览器文件末尾的管理员调用统计用例与本需求无关，已原样移至 `ai-call-statistics.browser.integration.spec.mjs`。上传的粘贴、拖放、拍照和移除图片功能仍保留。

原版控件适配新通道后，上传入口测试保留并改为断言保存原图、不等待 JSON；旧 post-recovery 的三条函数源码抽取测试依赖已经移除的结构化发送函数，由真实 HTTP/数据库浏览器里的同类暂停、失败保留、重复请求场景替代。管理员统计测试仍独立保留。

## 题卡恢复后的 CI 补充

`wrong-question-coach-entry.browser.integration.spec.mjs` 已恢复为新协议下的真实 Vue 页面 + HTTP 边界模拟测试，覆盖选择、填空、草稿刷新、提交刷新、损坏题卡继续对话；原 core-learning-ci 和 deploy-domestic-frontend 的必跑命令继续执行此文件。AI 教练现有 browser flow 文件增加选择与填空提交刷新两项，core-learning-ci 同时执行两入口。移除 core-learning-ci 对已删除源码抽取测试 post-recovery 的无效路径；对应真实服务恢复场景仍由 natural browser integration 验证。

`wrong-question-cards.browser.integration.spec.mjs` 另走本地真实 Nest/Prisma/PostgreSQL（仅模型使用确定性测试替身），覆盖重复模型题号、双窗口相同题卡提交幂等，以及未提交草稿刷新。该本地用例不冒充 CI 已运行。
