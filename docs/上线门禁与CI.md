# 本地预检与标签发布

## 发布原则

向阳不再对每次推送或 Pull Request 运行 GitHub CI。日常代码验证在本地完成；只有推送 `release-*` 标签才会触发国内生产发布。这样避免把 GitHub Actions 作为日常开发瓶颈，但不取消生产发布的受限权限、备份、构建和健康检查。

```text
本地验证 → 合并 main → 创建 release-* 标签 → 国内生产发布
→ 健康检查 → 真实教材问答与原文溯源验收
```

## 本地验证

发布前建议在干净工作树执行：

```bash
bash scripts/local-ci.sh
```

本地 CI 按受影响范围选择检查。兼容命令 `bash scripts/pre-release-check.sh --ci` 转交同一入口。发布前按[本地 CI 与发布门禁](local-ci.md)核对发布提交的可信检查记录。

## 创建发布标签

标签必须从已经合并到 `main` 的提交创建，格式为 `release-日期-序号`，例如：

```bash
git switch main
git pull --ff-only origin main
git tag -a release-20260901-1 -m "发布 2026-09-01"
git push origin release-20260901-1
```

同名标签不可复用。GitHub 的“国内生产发布”工作流会将标签解析为固定 commit SHA，并拒绝不属于 `main` 的版本。

## 国内发布保留的保护

触发标签后，工作流仍会：

1. 检查 GitHub `production` Environment 参数、主机指纹和受限 SSH 账号；
2. 检查当前 `https://xiangyang.rippa.com/api/health` 与数据库连接；
3. 在服务器创建应用恢复点和 PostgreSQL dump，并校验 dump 可读取；
4. 用固定 SHA 在隔离 release 目录构建，在切换前用本地 `3002` 端口启动验收；
5. 切换 PM2 服务并复查正式健康接口；应用失败自动回滚，数据库不自动恢复。

发布账号只能调用服务器上的固定发布脚本，不拥有 root shell。教材、用户上传和服务器 `.env` 不会写入 Git。

## 发布后健康检查和教材验收

对已发布版本执行只读健康检查，可手工运行 GitHub Actions 的「生产只读健康检查」，或使用本地兼容命令。

```bash
XIANGYANG_ACCEPTANCE_BASE_URL=https://xiangyang.rippa.com \
  bash scripts/pre-release-check.sh --live
```

健康检查核对 `/api/health`。真实教材问答、原页引用及浏览器路径按[教材部署与验收流程](textbook-deployment-workflow.md)执行，使用已授权的教材批次和专用验收账号，保留准确版本和报告。

## 备份边界

发布前备份位于 `/data/xiangyang-backups/<UTC时间>-pre-<SHA>/database.dump`，只用于短期发布恢复。教材/uploads 和长期数据库备份必须另行加密同步到本地与 OSS，并定期执行隔离恢复演练。
