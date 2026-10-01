# Codex 全量 CI 命令钩子

关联 #898。`scripts/hooks/local-ci-guard.py` 是 Codex `PreToolUse` 钩子，
用于防止多个会话误跑全量。本机用户级 `~/.codex/hooks.json` 的 `Bash`
匹配器通过绝对路径调用主工作区的脚本，同仓库 worktree 无需复制脚本。
已有其他钩子保留，安装前备份原配置。

## 行为

- 显式 `bash scripts/local-ci.sh --full --reason ...` 被拒绝；原因文字不能充当人工授权。
- 默认入口先运行只读规划器；full、blocked 或无法读取计划时拒绝启动。
- `--plan`、`--verify`、`--check`、`--partial` 放行，实际范围仍由现有 CI 入口校验。
- 正常部分 CI 已有持续授权，不要求人工确认或用户在终端执行。外层钩子不重复规划 `--partial`，不使用另一工作区的模块规则拒绝已知部分范围；入口升级、范围核对和证明补齐由 AI 负责。
- 按 Git common directory 限定本仓库；覆盖绝对路径、常见 shell 包装、换行及 `cd` 调用。
- 不终止已运行或已排队的 CI，不改变 CI 证明，不把 full 自动降级为 partial。

另有 Git `pre-push` 钩子（`.githooks/pre-push`）。Git 在 Codex 工具调用结束后运行它，
因此 Codex 命令前钩子不会拦住 Git 内部的 CI。该钩子也会先读取计划；
无有效证明时只自动补跑明确的非全量范围，full/blocked 直接停止推送。

全量仍需阿磊对本次任务明确同意，`--reason` 不代表授权；当前钩子不自动识别聊天中的全量授权。
Agent 不得改写命令或关闭钩子绕过，也不能将正常部分 CI 的入口问题转交阿磊手工执行。
这是常见命令的误操作防护，不是任意 shell 的安全沙箱；间接脚本、Git push 内部启动的 CI
仍由原有入口及队列控制。

## 激活与验证

Codex 要求用户对新钩子定义进行原生信任确认。安装配置不代表已经生效：
在 `/hooks` 中找到“检查向阳 CI 全量误跑”并确认信任；若当前会话未列出新钩子，
重新打开/恢复会话后检查。不要手工伪造 `trusted_hash`。

轻量回归：`node --test scripts/test/local-ci-hook.spec.mjs scripts/test/local-ci-plan.spec.mjs`。
用真实临时 Git 仓库和 worktree，输入 hook JSON，验证 deny/放行结果；测试不启动 CI。
该回归不等于完整 config CI 或发布证明。
