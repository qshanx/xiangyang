# 项目 Git 工作流

项目主目录只用于查看、排查和创建任务 worktree，不能在其中提交。每项改动必须从最新 `origin/main` 单开 worktree，推送任务分支，再通过 PR 合入 `main`。

## 初次启用钩子

PR 合入后，在任意已同步到最新 `main` 的干净 worktree 执行一次：

```bash
bash scripts/install-git-worktree-guard.sh
```

这会把钩子安装到本项目 `.git/hooks/xiangyang-worktree-guard`，并为本项目（包含其 linked worktree）启用两条本地 Git 钩子；不依赖桌面主目录是否干净：

- `pre-commit`：阻止在项目主目录提交；任务分支未包含已拉取的 `origin/main` 也不能提交。
- `pre-push`：阻止任何本机直接推送到 `main`。

钩子是本地防误操作保护，仍可被 `--no-verify` 绕过；不要使用该参数。私有免费仓库无法启用 GitHub 分支保护，因此 PR 审核和 CI 仍是必要的第二道防线。

## 每个任务的固定流程

```bash
git fetch origin main
git worktree add -b codex/<task-name> /private/tmp/xiangyang-<task-name> origin/main
cd /private/tmp/xiangyang-<task-name>
# 修改、测试、提交
git push -u origin HEAD:codex/<task-name>
# 创建 PR，合入 main 后才允许发布
```

提交前再次执行 `git fetch origin main` 并把任务分支 rebase 到最新 `origin/main`。遇到冲突时逐项检查 diff，不能直接选择旧的本地版本。
