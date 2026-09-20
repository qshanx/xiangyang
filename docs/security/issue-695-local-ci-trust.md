# #695 本地 CI 可信发布证明

## 风险与边界

旧门禁只读取目标提交上最新的 `local-ci=success` commit status。任何拥有 status 写权限的身份都能写入同名状态，因此名称和成功值不能证明测试由受控环境完成。

新的证明使用 Ed25519 签名，并同时绑定仓库、40 位提交 SHA、Git tree、CI 范围、受控 runner、签发人和有效期。发布门禁从 GitHub 读取目标 SHA 的代码树和按时间倒序返回的全部 status，只验证最新一条 `local-ci`；较新的 `pending`、`failure`、`error` 或无效成功状态都会撤销历史成功证明，完成同 SHA 重跑后必须写入新的签名成功状态。错 SHA、错代码树、篡改、过期、未知签发人、未签名同名状态和未完成状态都拒绝发布。

私钥只属于受控的本地 CI runner，不进入仓库、GitHub secret、CI 日志或开发者日常凭据。写入 commit status 的 GitHub 凭据与签名私钥必须分开保管；只有二者同时存在，才能登记可发布证明。公钥及其仓库、范围、runner 和有效期位于 `.github/local-ci-trusted-signers.json`。

这项代码改动不能保护可直接修改 `main`、工作流或可信公钥配置的身份。完整发布边界仍要求 GitHub 平台强制保护 `main` 和 release 标签，并在 `production` 环境配置必需审批、部署来源限制及禁止管理员绕过。平台条件未满足时，#695 不能关闭。

## 签发配置

2026-09-20 经阿磊明确授权，登记本机签发人 `mac-20260920`，限定仓库 `qshanx/xiangyang`、runner `daoer-mac-ci`，有效期至 2027-09-20 UTC。私钥只存于本机受限目录，文件权限为 `0600`，不进入仓库。该登记不代表下方记录的平台保护缺口已解决。

本机使用前加载 `~/.config/xiangyang/local-ci/signer.env`，随后运行官方登记脚本。更换 runner 或续期时，生成独立 Ed25519 密钥，经授权更新可信公钥及其范围，不复制现有私钥。配置格式如下：

```json
{
  "version": 1,
  "signers": [{
    "id": "mac-ci-2026-01",
    "publicKey": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----\n",
    "repositories": ["qshanx/xiangyang"],
    "scopes": ["full", "partial", "docs", "config", "frontend", "backend", "ocr", "gateway", "coach-prompts"],
    "runners": ["trusted-mac-01"],
    "notBefore": "2026-09-20T00:00:00Z",
    "notAfter": "2027-09-20T00:00:00Z"
  }]
}
```

```bash
export LOCAL_CI_SIGNER_ID='<registry signer id>'
export LOCAL_CI_RUNNER_ID='<registry runner id>'
export LOCAL_CI_SIGNING_KEY_FILE='<absolute private-key path>'
bash scripts/publish-local-ci.sh
```

`publish-local-ci.sh` 会先运行 `local-ci.sh --verify`，确认当前干净提交已有完整本地证明，再生成默认 7 天、最长 30 天的签名证明并登记 status。`--check`、未完成测试、脏工作区或与远端不一致的提交不能签发。

历史上的纯 `local-ci=success` 状态不会自动迁移，也没有兼容开关。需要重新发布旧代码时，必须在新的受保护发布提交上重跑可信本地 CI 并签发新证明，不能把旧状态加入白名单。

## 平台核验记录

2026-09-20 使用 GitHub API 只读核验 `qshanx/xiangyang`：

- `main` 分支保护和 repository rulesets API 均返回 403，提示私有仓库当前套餐不支持对应保护能力；因此无法证明主分支和 release 标签受强制规则保护。
- `production` 与 `发布` 环境的 `protection_rules` 都为空，`deployment_branch_policy` 为空，并允许管理员绕过。
- Actions 允许所有 action，且未要求 SHA 固定。

可重复运行 `bash scripts/audit-release-protection.sh qshanx/xiangyang`。脚本只读；API 不可读、release 标签规则存在排除项或绕过者、`production` 缺少有效 required reviewers、部署来源不只限于 `release-*` 标签或允许管理员绕过时返回非零。

代码交付与平台配置分别验收：签名脚本及拒绝用例通过，只能证明 status 伪造已被拦截；平台审计通过后，才能证明发布保护完整。
