# GitHub CI/CD 发布手册

## 结论

正式链路是：

```text
开发分支 -> Pull Request -> CI 门禁 -> main
-> production 人工审批 -> 国外 AI 网关
-> 国内业务服务（先备份数据库）
-> 真实学生教材问答与原文溯源验收
```

国内服务器保留网页、业务 API、数据库、教材和学生数据；国外服务器只保留 AI 网关和模型密钥，不连接业务数据库。

## Git 边界

私有仓库包含源码、Prisma 迁移、测试、CI/CD 和运维文档。以下内容禁止上传：

- 服务器 `.env`、API Key、SSH 私钥、数据库密码；
- 教材 PDF、用户上传文件、学生数据；
- PostgreSQL dump、运行日志、云解析报告和交付压缩包。

`scripts/repository-safety-check.sh` 会在 CI 中拦截超大文件、私钥和真实 `.env`。

GitHub CI 不上传教材原文、MinerU 派生文本或历史对话证据，因此只执行不依赖这些数据的代码回归。数据依赖的金标、教材问答和原文溯源用例，必须在部署后直接对生产数据执行，并保存脱敏验收证据。

## GitHub 一次性配置

1. 创建私有仓库，默认分支设为 `main`。
2. 为 `main` 开启 Pull Request 和 CI 必须通过的分支保护。
3. 创建 `production` Environment，配置必须审批人。
4. 在国内、国外服务器各生成一个只读 SSH key，将公钥添加为仓库 Deploy key，不允许写入。
5. 将 GitHub 发布公钥加入两台服务器 `authorized_keys`，私钥只保存为 GitHub Environment secrets。

> 当前账号的 GitHub Free 私有仓库不允许启用 `main` 分支保护。在升级 GitHub Pro 前，CI 和手工发布流程可运行，但 GitHub 不能强制阻止管理员绕过门禁直接推送。这是平台套餐限制，不得将当前状态标记为“已强制审批”。

生产发布仍会二次查询 GitHub Actions：只有所选 40 位 SHA 存在成功的 `CI` 运行记录时才继续，无 CI 或 CI 失败的旧版本不允许发布。

## 域名与服务器边界

- 学生/教师/管理员网站域名应指向国内业务服务器。
- AI 网关使用独立子域名或明确独立路径，只允许国内业务服务器访问。
- 国外网关不部署前端、业务 API、PostgreSQL、教材原文或学生历史记录。
- 每个 HTTPS 域名的证书 SAN 必须包含实际访问的主机名，证书不匹配时禁止上线。

Environment secrets（仅敏感值）：

| 密钥 | 用途 |
| --- | --- |
| `DOMESTIC_SSH_PRIVATE_KEY` | GitHub Actions 登录国内服务器 |
| `DOMESTIC_SSH_KNOWN_HOSTS` | 国内服务器主机指纹 |
| `FOREIGN_SSH_PRIVATE_KEY` | GitHub Actions 登录国外服务器 |
| `FOREIGN_SSH_KNOWN_HOSTS` | 国外服务器主机指纹 |

Environment Variables（无敏感值）：

| 变量 | 用途 |
| --- | --- |
| `DOMESTIC_SSH_HOST/PORT/USER` | 国内业务服务器 SSH |
| `FOREIGN_SSH_HOST/PORT/USER` | 国外 AI 网关 SSH |
| `PRODUCTION_BASE_URL` | 国内学生端基础地址 |
| `FOREIGN_AI_GATEWAY_URL` | 国外网关公网路径，不含 `/health` |

## 发布和回滚

CI 通过后，在 Actions 手工运行“生产发布”，输入 `main` 上已通过 CI 的 40 位 commit SHA。流水线按 SHA 拉取代码，不使用服务器上未提交的文件。

国内发布前自动生成 PostgreSQL custom dump 和应用文件备份。应用或健康检查失败时会自动回滚应用文件；数据库迁移不自动逆转，因为自动恢复数据库会覆盖发布期间的新业务数据，必须由人工确认后恢复 dump。

国外 AI 网关用 `current` 软链接切换 release，健康检查失败时自动切回上一版。

## 完成定义

一次正式发布只有同时满足以下条件才算完成：

1. CI 全部通过；
2. `production` 审批通过；
3. 国外网关和国内业务健康检查通过；
4. 真实临时学生能选择教材、让 DeepSeek 回答、并打开原文引用；
5. GitHub 保留验收 JSON 作为发布证据。
