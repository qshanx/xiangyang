# Domain Docs

本仓库采用单上下文域文档布局。

## 开始工程任务前

- 读取根目录 `CONTEXT.md`，使用其中定义的业务术语，避免同义词漂移。
- 读取 `docs/adr/` 中与当前改动相关的 ADR。
- 如果实现选择与 accepted ADR 冲突，必须明确指出并先更新决策，不得静默绕过。

## 布局

- 稳定领域词汇：`CONTEXT.md`
- 系统级难回退决策：`docs/adr/`
- 当前架构事实：`ARCHITECTURE.md`
- 外部兼容契约：`CONTRACT.md`
