# 自动独立 PR 审查

关联 #1012。正式入口为 `bash scripts/verified-pr.sh create "标题" 正文文件`；合并需阿磊独立授权，使用同入口 `merge 编号`。

正文必须含如下可定位字段，验收范围只列本 PR 交付项，其余明确未完成并保留 Issue：

```text
关联 #1012
Spec: docs/specs/2026-10-02-collaboration-quality-gates.md
验收范围: AC-01, AC-02
```

入口先核对已提交、干净代码树和 local-ci 证明，再以现有 Codex 登录态自动运行两个新只读进程。Standards / Spec 各用独立上下文，包含固定 Git 差异、跟踪文件快照、Spec、Issue 全部分页评论和项目标准。沙箱限制文件写入，审查指令禁止运行 CI、推送、发送消息和读取快照外内容；它不构成仅能读取该目录的操作系统隔离。问题修复仍由实施 Agent 负责。

审查必须逐项有证据。无源、进程失败、无法解析、P0/P1、任一轴失败或验收项未验证均停止 PR。通过凭据绑定仓库、head、代码树、base、main 及需求内容 hash；PR 操作前再次核对。凭据和原始日志保存在 `.runtime/pr-agent-review/`，不是代码提交的一部分。此本地凭据防误用，不具备不可伪造的服务端签名。

Codex 原生 hook 的 `agent` / `prompt` handler 当前只被解析而跳过，长审查不能配置为该类型。原生 `command` hook 只拦常见直接 `gh pr create/merge`，同步长审查由入口完成。安装命令：`node scripts/install-pr-review-hook.mjs`，保留并备份其他钩子。用户必须在 `/hooks` 确认信任；配置写入和单测不代表当前会话已激活，Agent 不得伪造 trusted_hash。

这套入口和原生工具钩子不能强制网页或其他客户端遵守，不能宣称 GitHub 服务端已强制审查。服务端保护需另行配置可信状态和 ruleset；本次不更改平台策略。

官方依据：[Codex hooks](https://learn.chatgpt.com/docs/hooks)、[原生信任](https://learn.chatgpt.com/docs/hooks#review-and-trust-hooks)、[非交互执行](https://developers.openai.com/codex/noninteractive)。项目验收合同见 `spec-contract.md`，功能图见 `../product/function-map.md`。
