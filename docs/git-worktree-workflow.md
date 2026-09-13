# 项目 Git 工作流

项目主目录只用于查看、排查和创建任务 worktree，不能在其中提交。本地 `main` 是唯一集成主线：每项改动必须从最新 `origin/main` 单开任务 worktree，合并至本地 `main` 集成 worktree 后，再由它推送远端 `main`。

## 初次启用钩子

在任意已同步到最新 `main` 的干净 worktree 执行一次：

```bash
bash scripts/install-git-worktree-guard.sh
bash scripts/setup-main-integration-worktree.sh
```

这会把钩子安装到本项目 `.git/hooks/xiangyang-worktree-guard`，并为本项目（包含其 linked worktree）启用两条本地 Git 钩子；不依赖桌面主目录是否干净：

- `pre-commit`：阻止在项目主目录或本地 `main` 直接提交；任务分支未包含已拉取的 `origin/main` 也不能提交。
- `pre-push`：只有配置好的本地 `main` 集成 worktree 可以推送远端 `main`。

钩子是本地防误操作保护，仍可被 `--no-verify` 绕过；不要使用该参数。私有免费仓库无法启用 GitHub 分支保护，因此本地集成测试和 CI 仍是必要的第二道防线。

## 每个任务的固定流程

```bash
git fetch origin main
git worktree add -b codex/<task-name> /private/tmp/xiangyang-<task-name> origin/main
cd /private/tmp/xiangyang-<task-name>
# 修改、测试、提交
git fetch origin main
git rebase origin/main
INTEGRATION_WORKTREE="$(git config --get xiangyang.integrationWorktree)"
git -C "$INTEGRATION_WORKTREE" merge --ff-only codex/<task-name>
git -C "$INTEGRATION_WORKTREE" push origin main
```

本地 `main` 集成 worktree 位于项目目录旁的 `xiangyang-main`（可通过 `setup-main-integration-worktree.sh` 传入其他路径）。提交前再次执行 `git fetch origin main` 并把任务分支 rebase 到最新 `origin/main`。遇到冲突时逐项检查 diff，不能直接选择旧的本地版本。
