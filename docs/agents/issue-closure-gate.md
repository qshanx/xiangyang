# Issue 关闭验收门禁

关联 #825。此工作流只检查票据与现有本地 CI 证明，不运行云端业务 CI，不调用付费模型，不部署，不读取生产业务数据。

## 规则

1. AI 先读取当前 Issue 正文、后续决定和相关 PR，逐项核实要求，提交下面格式的验收评论。链接必须指向真实可核查的记录；不得编造结果。
2. 人工验收人查看入口、版本和证据后，在 GitHub 独立评论明确口令。AI 不得代写、伪造、复制该确认，聊天里的“可以继续开发”不等于最终验收。
3. 维护者关闭 Issue；GitHub Actions 在关闭后核验。不合格则重新打开并评论原因；这不是关闭按钮点击前拦截。
4. 功能交付至少包含 real-integration 或 live 证据。仅构建、健康页、模拟 API 不算完整路径通过。无需线上验收的本地交付按本次批准范围验收；不能机械要求所有修复都上线。
5. SHA 必须有现有签名机制认可的 local-ci 成功证明；最新失败/撤销、过期或伪造签名不能放行。部分证明只说明部分 CI，不能替代需求中的专项测试。
6. 保持分层：程序验证结构、明确确认和 CI 签名；AI/人工核查每项业务证据。程序不读取任意证据链接，也不能证明写在评论里的“通过”一定属实。
7. 对 delivered，PR 使用“关联 #编号”，不要用 Closes/Fixes 提前关闭总需求。取消、重复、不再处理使用 not_planned 路径及人工确认，不要求编造测试。
8. 通过后向 parents 列出的同仓库总单写入该子任务状态，重复事件更新同一条机器人评论；不自动勾选总单所有要求、不自动关闭总单。若 later 校验失败，会将该子任务状态更新为重新打开。

## 验收评论格式

评论第一行是以下标记，之后为纯 JSON（不要加 Markdown 代码围栏）：

```text
<!-- xiangyang-acceptance:v1 -->
{
  "kind": "delivered",
  "scope": "functional",
  "summary": "已逐项核对本单最新规则，完成作答保存及刷新恢复",
  "requirementsHash": "只读预检输出的64位摘要",
  "revision": "实际已测试的40位提交SHA",
  "requirements": [
    {"name": "保存后刷新恢复原答案", "result": "passed", "evidence": "https://github.com/仓库/issues/编号#issuecomment-真实证据ID"}
  ],
  "tests": [
    {"command": "实际执行的测试命令", "kind": "real-integration", "result": "passed", "evidence": "https://github.com/仓库/issues/编号#issuecomment-真实证据ID"}
  ],
  "remaining": [],
  "parents": []
}
```

- `scope`: functional / non-functional；文档或纯治理改动可用 non-functional，但需真实检查。
- `tests.kind`: unit / mock-browser / real-integration / live / document。失败、跳过、未运行不得写成 passed。
- `requirementsHash` 绑定当前标题和正文；AI 还必须核对评论中的后续决定。范围变更要先更新正文及验收记录。
- parents 明确列出所有需要回写的总单编号；没有总单填空数组，不猜测任意提及的 Issue 都是父项。
- 维护者身份的最新结构化验收记录生效；错误的新记录不能回退使用旧确认。修改记录会使此前确认失效。

指定验收人（`.github/issue-closure-policy.json`，初始 `qshanx`）自行评论：

```text
/accept #Issue编号 完整SHA 验收评论ID
```

必须精确一致且发布时间晚于验收记录最后编辑。机器人的口令、其他账号、旧 SHA、其他评论 ID 或“看起来可以”均不能替代。

取消/重复/不再处理时，记录用 `kind: "not_planned"`，写具体 summary、requirementsHash、remaining: []、parents；不需要 revision/tests/requirements。人工口令：

```text
/accept #Issue编号 not-planned 验收评论ID
```

之后使用 `gh issue close 编号 --reason 'not planned'`。不是绕过入口：仍需明确人工决定。

## 只读预检

在仓库根目录用已有 gh 登录读取，无需把凭据写进文件：

```sh
GH_TOKEN="$(gh auth token)" GITHUB_REPOSITORY=qshanx/xiangyang ISSUE_NUMBER=825 node scripts/issue-closure-gate.mjs --check
```

会输出 requirementsHash、缺项与需要的确认口令；失败退出码为 1，不修改 Issue。也可在 Actions 手动运行本工作流，只填编号，始终只读。普通评论、关闭事件中的内容不会作为 shell 执行。

## 边界与恢复

- 自动化需要该工作流合入默认分支且 GitHub Actions 可运行、GITHUB_TOKEN 具有 issues:write。远端 API 故障可能导致检查执行失败；应查看失败的 Actions，恢复后重新触发关闭检查，不能称为已通过。
- 本机制不扫描或批量重新打开历史票据；只处理触发事件的关闭单。编辑已关闭单的验收评论/正文会重新核验。
- 同一 GitHub 账号的人与 AI 共用令牌时，平台不能区分谁键入确认口令。此处是明确流程约束，不是独立身份认证。更强隔离需要单独的 AI 账号或受保护的人工审批通道。
- GITHUB_TOKEN 触发的关闭通常不会启动另一个 Actions。其他机器人不得靠自身 token 直接关票，必须在其流程中显式执行同一门禁。关闭后重开也依赖 Actions 正常运行，仓库管理员有能力修改/禁用机制。
- 本次不新增 Playwright、不替换 Puppeteer、不补写全部模块 E2E；关票时要求证据，不自动宣称业务测试已补齐。
