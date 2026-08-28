# 上线门禁与 CI

## 目的

每次上线前必须证明三件事：

1. 学生端不会把已解析的教材知识库误判为不可选。
2. 教材问答能给出答案和来源，来源链接可打开原始文件。
3. 前后端与 OCR 服务可构建、可通过回归测试。

## 两道门禁

| 门禁 | 触发时机 | 命令/工作流 | 通过条件 |
| --- | --- | --- | --- |
| 代码门禁 | 每次推送、合并请求 | `.github/workflows/ci.yml` / `bash scripts/pre-release-check.sh --ci` | 后端全量测试、教材 RAG 规则测试、教材用例校验、前后端构建、OCR 测试全部通过 |
| 真实教材门禁 | 每次部署到预发或生产前 | `.github/workflows/release-gate.yml` / `bash scripts/pre-release-check.sh --live` | 仅接受 main 上已通过当前 `.github/workflows/ci.yml` 的 `CI`、且该 run 的 `head_branch=main` 和 `head_sha` 精确匹配的 40 位 SHA；目标地址健康、临时学生选中教材、真实问答、可点击原文链接均通过 |

真实教材门禁不会使用管理员 Token。它会创建临时学生账号，通过学生端公开 API 完成会话、选择知识库、检索、问答和原文件 Range 请求校验；报告会自动脱敏。

## 本地执行

```bash
# 代码门禁：不访问线上环境
bash scripts/pre-release-check.sh --ci

# 真实教材门禁：部署到预发环境后执行
XIANGYANG_ACCEPTANCE_BASE_URL=http://120.26.87.62:8081 \
  bash scripts/pre-release-check.sh --live
```

`--live` 不允许缺少目标地址；任一步失败都会返回非 0 状态码，不能继续发布。验收报告默认写入 `.runtime/release-gate/`，不进入 Git。

## GitHub 真实教材门禁

在 Actions 手工运行“上线 RAG 真实验收”时，必须从默认分支 `main` 启动，并输入已通过 `CI` 的 main 分支 40 位完整 commit SHA。无 `production` Environment 的 `validate` job 会先显式拒绝 tag、非 main 分支、非 40 位 SHA、非 main 祖先，以及不存在当前 `.github/workflows/ci.yml`、`head_branch=main`、同一 `head_sha` 的 completed/success `CI` 运行；只有它成功后，真实验收 job 才会进入 `production` 审批并使用该已验证 SHA checkout。

保存证据时，同时核对运行使用 `.github/workflows/release-gate.yml`、`headBranch=main` 和输入 SHA；历史 tag、其他分支或自定义 workflow 版本的运行不计为本门禁证据。GitHub 会执行操作者所选 ref 中保存的 workflow，默认分支的 YAML 不能反向约束旧版本。

真实教材门禁的 success 只证明该 SHA 的验收结果，**不是生产部署授权**。运行“生产发布”仍须按现有规则独立查询目标 40 位 SHA 的成功 `CI`；该生产发布查询目前按工作流名称、SHA 和成功结论校验，不包含本票给真实验收新增的 workflow path 与 `head_branch` 绑定。不得以任何 release-gate 的成功、尤其是历史或非 main 的运行，替代生产发布自身的查询。

## GitHub 强制配置（一次性）

仓库推送到 GitHub 后，管理员需要在 **Settings → Branches → Branch protection rules → main** 配置：

1. 勾选 `Require a pull request before merging`。
2. 勾选 `Require status checks to pass before merging`，并选择 `代码与教材质量门禁`。
3. 勾选 `Require branches to be up to date before merging`。
4. 将 `production` Environment 配置为需要审批；“上线 RAG 真实验收”只允许从 `main` 手工触发。
5. 发布人员在部署前从 `main` 启动真实教材门禁，输入已通过当前 `.github/workflows/ci.yml` 的完整 SHA，并核对该 `CI` 的 workflow path、`head_branch=main`、`head_sha` 精确匹配；保存带 SHA 的 `rag-release-gate-report-<SHA>` 后，“生产发布”仍按其现有名称、SHA 和成功结论规则独立校验。

没有完成以上平台配置时，工作流虽然存在，但不能从技术上阻止人工绕过部署；因此不得将其视为已启用的强制门禁。
