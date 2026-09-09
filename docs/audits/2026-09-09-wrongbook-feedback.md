# 错题讲解、公式与流式阅读修复

关联 #557、#541、#558、#559。阿磊在确认修改方向后授权“修复吧”。工作区 `/private/tmp/xiangyang-wrongbook-feedback`，分支 `codex/wrongbook-feedback`，基线 `9cd71672`。仅本地修复，未提交、推送、发布。

## 验收范围

错题本进入辅导 → 原题完整讲解边生成边展示 → 追问边生成边展示 → 保存 → 刷新恢复。保留既有可选复述、单题变式与服务端状态所有权。选项已由阿磊确认解决，不重复修改；章节排版 #562 不在本次范围。

- 完整讲解实际调用模型，禁止把识别阶段短提示冒充解析。提示词明确术语、公式适用条件、本题代入和核验。
- 精确匹配旧短提示模板时可补生成；已有完整讲解复用，原对话、阶段和作答保留，失败不覆盖持久化内容。
- 题干、解析和历史作答的裸幂保守兼容，多位/负指数正确加组，不改判分值。流式半个公式不显示源码，闭合后排版。
- 追问增量显示，完整校验及保存后才返回 done；异常、未正常结束的 EOF、未闭合公式不算成功。失败保留输入，重试幂等。
- 完成后隐藏请求耗时，等待期间仍显示状态；后台统计保留。

## 已验证

- 两个原始症状有修前失败、修后通过的回归：短提示跳过完整生成；裸指数未渲染。
- 后端四文件定向测试 55/55，前端公式测试 10/10，前后端生产构建通过。
- Chrome 真实 Vue 页面连接本机真实 Controller/Service/模型适配器流程，使用合成题、受控流式模型和内存保存：首段文字先出现，半个公式不泄露，完整回复保存，刷新恢复，断流保输入且无半保存；320/390/1280 宽度无横向溢出。
- code-review 两轴审查发现并修复多位/负指数、静默 EOF、历史答案显示遗漏；复核无遗留发现。

## 证据边界

上述模型输出为合成内容，未测试真实模型教学质量与真实 PostgreSQL/线上上传全链路，不宣称线上修复完成。广义 `wrong-question-learning-map.spec.ts` 中事件预览和旧上下文断言两项既存失败在基线也可复现，本次未为变绿修改这些断言。共享 Gateway Port 的取消沿用既有超时；当前兼容模型流接收 AbortSignal。完整业务 issue 继续保持开启。

## 重现命令

从 backend 运行：

```sh
node --test --require ts-node/register test/student-uploaded-wrong-question.spec.ts test/student-wrong-question-ai-analysis.spec.ts test/wrong-question-learning-map-ai.spec.ts test/wrong-question-coaching.spec.ts
node --require ts-node/register test/fixtures/wrongbook-feedback-server.ts
```

后一个是仅监听 127.0.0.1:5328 的合成服务，不具备真实登录或数据库；仅用于本地验收。另从 frontend 启动：

```sh
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5327
node test/wrongbook-feedback.browser.mjs
```

浏览器脚本使用本机 Chrome；每轮运行前重启合成服务以清空内存状态。截图在 `artifacts/wrongbook-feedback/stream-mobile.png`。
