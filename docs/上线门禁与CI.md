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
bash scripts/pre-release-check.sh --ci
```

该命令不访问线上环境，包含仓库安全检查、后端/前端/OCR 构建与测试、教材 RAG 规则校验和 AI 网关协议测试。它是发布人员的本地责任，而非 GitHub 的远端强制门禁；本地失败时不得创建发布标签。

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

## 发布后真实验收

健康检查成功不等于教材问答可用。发布后必须运行以下任一种真实验收：

```bash
XIANGYANG_ACCEPTANCE_BASE_URL=https://xiangyang.rippa.com \
  bash scripts/pre-release-check.sh --live
```

或从 GitHub Actions 手工运行“上线 RAG 真实验收”，输入刚发布的完整 main SHA。验收会创建临时学生、选择教材、提问、验证模型回答和原文引用访问，并保存脱敏报告。

## 备份边界

发布前备份位于 `/data/xiangyang-backups/<UTC时间>-pre-<SHA>/database.dump`，只用于短期发布恢复。教材/uploads 和长期数据库备份必须另行加密同步到本地与 OSS，并定期执行隔离恢复演练。
