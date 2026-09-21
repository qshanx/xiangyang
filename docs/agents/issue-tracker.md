# Issue tracker：GitHub

本仓库的研发 Spec 和票据统一保存为 GitHub Issues，使用 `gh` CLI 操作；仓库由当前目录的 `origin` 自动识别。

## 约定

- Spec 与 tracer-bullet 票据各自创建独立 Issue。
- 票据按阻塞关系创建；优先使用 GitHub 原生 dependencies，无法使用时在正文写 `Blocked by: #<issue>`。
- 可直接交给 Agent 实施的票据使用 `ready-for-agent` 标签。
- Pull Request 不作为需求或分流入口。
- 关闭票据前必须附上验证证据；不得仅因代码已写就关闭。

## Skill 操作映射

- 发布 Spec/票据：`gh issue create`
- 读取上下文：`gh issue view <number> --comments`
- 更新/分流：`gh issue edit <number>`
- 完成：先按 [关闭门禁](issue-closure-gate.md) 提交结构化证据和取得独立人工确认，再 `gh issue close <number>`；缺项会被自动重新打开。
