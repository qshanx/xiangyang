# PR #613 本地合并验证

关联 #597。基于远端 #613 的 564850d9（已包含 main 的 #616），按阿磊明确要求以本地验证继续合并。GitHub Actions 因账号账单/支出限额未启动，本记录不将其标记为 CI 通过。

## 合并修正

- 保留 main 的课程五步入口，避免旧分支将课程直接改为普通教练。
- 移除合并产生的重复 HTTP close 监听，保证断线取消与清理一致。
- AI 教练采用共享 CoachAnswerOptions 题卡，回归测试按实际单选控件点击并验证刷新后的选中状态。
- 保留 main 的可配置教练、词汇学习与 #616 错题本自然对话实现。

## 本地结果

环境：Node 22.22.3、macOS、本地 Google Chrome；独立集成 worktree。

- 与 core-learning-ci.yml 相同的后端构建和协议测试：197/197。
- 补充 wrong-question-conversation.spec.ts：20/20。
- 与 core-learning-ci.yml 相同的前端重点单测：49/49；前端生产构建成功。
- Chrome 浏览器测试：14/14，无跳过。包括 ai-coach-flow、ai-call-statistics、wrong-question-coach-entry，以及额外的 learning-project-layout。
- git diff --check 通过。

浏览器检查使用模拟 API，覆盖真实 DOM 操作、题卡提交与刷新恢复、上传输入交互和项目布局；不等同于线上真实模型专项验收。此前全量前端测试的 10 项失败已在未修改的 main 复现，本次不声称全量套件通过。未部署上线，Issue 保持开放。
