# 初中多学科端到端与 AI eval

关联 [#938](https://github.com/qshanx/xiangyang/issues/938)。现有 `scripts/wrongbook-eval` 保留，那里是服务层专项；本目录通过 Playwright 操作真实 Vue 页面、后端和模型，不 Mock 网络结果。

## 目录

- `fixtures/cases.json`：九科27道人工编写的合成题，含独立参考答案、推理、错答、固定变式和判分预期。
- `fixtures/render.mjs`：从题干生成PNG，只包含原题和模拟学生错答，不包含参考答案。生成图及清单位于忽略的 `fixtures/images/`。
- `specs/wrongbook.spec.mjs`：27条上传→地图→费曼→变式作答→批改→反思→退出重进；依据实际题型选择开放对话或可操作题卡。
- `specs/ai-coach.spec.mjs`：九科各1条通用教练提问→坚持错答→纠错反馈→提交正答→刷新恢复，共9条。
- `evals/score.mjs`：独立质量评分校验和汇总；不能依据“有回复”给质量通过。
- `.runtime/`：忽略的私有账号、逐步骤截图、原始回答、JSON与HTML报告。包含模型合成内容，不提交Git。

## 执行

完整服务必须通过仓库入口 `bash scripts/local-staging.sh status` / `start` 管理；测试配置不启动或替换服务。只能在已经确认连接隔离数据库的本机5181/3011环境运行。复用正在运行的环境，不能为测试同步生产快照或重启其他任务依赖的服务。

```sh
npm --prefix tests/e2e ci
npm --prefix tests/e2e run fixtures
# 在已核对的本机隔离环境创建独立测试学生，或复用该脚本以前创建的账号。
node tests/e2e/helpers/account.mjs
npm --prefix tests/e2e run test:unit
# 每次使用唯一运行ID，真实模型会产生调用费用；先试点。
E2E_RUN_ID=pilot-YYYYMMDD npm --prefix tests/e2e test -- --grep 'wrongbook:math-01'
# 完整矩阵：27条错题本+9条教练，串行、无自动重试。
E2E_RUN_ID=baseline-YYYYMMDD npm --prefix tests/e2e test
node tests/e2e/evals/report.mjs baseline-YYYYMMDD
```

Chrome使用本机安装的Google Chrome。Node依赖只安装于本目录，不改前后端依赖。缺账号/浏览器/环境时失败，不跳过。登录通过真实页面；账号初始化是API注册，不伪造登录token。禁止使用已有真实学生账号运行批量测试。

每条路径调用次数有限，无无限重试。首次失败的运行ID不可复用覆盖。截图仅在登录成功后取步骤证据；不保存请求头、Cookie或token。默认不启用原始trace，因其可携带认证信息；诊断需要时必须先处理脱敏与本地访问权限。

## 怎么判断正确

见 [评分合同](evals/RUBRIC.md)。流程断言只证明浏览器操作与持久化。质量必须读取首次讲解和批改证据后另行判定。首轮结果见 [2026-09-29基线](reports/2026-09-29-baseline.md)。固定变式用来测提交和判分；自动产生的第一道变式也保存在网络/对话证据中，但不能据此宣称自由出题质量通过。

当前是独立的真实模型验收入口，不默认在每次代码CI中调用付费模型，也没有自动修改部署放行条件。正式CI仍使用仓库 `scripts/local-ci.sh`，本目录单次运行不生成local-ci发布证明。上线硬门槛需在基线、失败复现和人工校准后接入。
