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

本地完整服务必须通过仓库入口 `bash scripts/local-staging.sh status` / `start` 管理；测试配置不启动或替换服务。本地模式默认只允许已确认连接隔离数据库的本机5181/3011环境；受管 `.local-staging/instance.env` 声明端口覆盖时，前端和后端会同时改用同一实例端口。复用正在运行的环境，不能为测试同步生产快照或重启其他任务依赖的服务。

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

若 E2E 脚本在独立 worktree、而隔离服务由主工作树启动，创建本地测试账号时可设置 `E2E_STAGING_ENV=/主工作树绝对路径/.local-staging/backend.env`。该变量只能指向受管的 `.local-staging/backend.env`；脚本从其同目录 `instance.env` 读取受限的 PostgreSQL、后端和前端端口覆盖，并强制核对 `DATABASE_URL` 仍是 `127.0.0.1:<该实例 PostgreSQL 端口>/xiangyang_staging`。它不会接受任意地址、数据库或端口环境变量。
真实本地运行还会核对该隔离服务的 `runtime/backend-build.json`：构建提交必须与 E2E 工作树 HEAD 完全相同，运行源码不得有未提交应用改动。`--list` 和纯单测不需服务版本。版本不符时先用本项目唯一 `scripts/local-staging.sh` 入口准备同版本服务，不跨版本下结论。

Chrome使用本机安装的Google Chrome。Node依赖只安装于本目录，不改前后端依赖。缺账号/浏览器/环境时失败，不跳过。登录通过真实页面；账号初始化是API注册，不伪造登录token。禁止使用已有真实学生账号运行批量测试。

错题本单题矩阵当前从“录入错题”进入拍题页的 `manual_single` 兼容路径，上传后先确认题框再进入四步辅导。整张试卷双入口 A/F/H 的首次识别质量与人工修复回归由 #995 独立覆盖，不能用本矩阵代替。

每条路径调用次数有限，无无限重试。首次失败的运行ID不可复用覆盖。截图仅在登录成功后取步骤证据；不保存请求头、Cookie或token。默认不启用原始trace，因其可携带认证信息；诊断需要时必须先处理脱敏与本地访问权限。

## 上线后官网验收

先从部署记录核对前后端实际发布提交，准备**专用合成学生账号**，并在部署完成后执行。生产模式仅接受 `https://xiangyang.rippa.com`，先检查 `/api/health` 和数据库连通，再通过真实登录页测试；不会在官网注册账号。密码只通过环境变量/可信密钥管理器传入，不能写入命令行、仓库或报告。以下变量在受保护的执行环境中设置：

```sh
export E2E_TARGET=production
export E2E_SUITE=smoke
export E2E_BASE_URL=https://xiangyang.rippa.com
export E2E_RELEASE_SHA="已核对的40位部署提交"
export E2E_USERNAME="专用合成学生手机号"
# E2E_PASSWORD 由密钥管理器注入，不在命令行明文设置
E2E_RUN_ID=postdeploy-YYYYMMDD-HHMM npm --prefix tests/e2e test
node tests/e2e/evals/report.mjs postdeploy-YYYYMMDD-HHMM
```

`smoke` 固定5条：数学正答、数学错答纠正、生物知识问答、地理方向判断，以及数学通用教练多轮对话；`matrix` 为九科27题错题本和九科9条教练，共36条。两档均上传新题图并产生真实模型调用、合成账号数据；故串行执行、无自动重试，失败单独留证。每次使用新运行ID。官网并未提供可核验部署SHA的公开接口，`E2E_RELEASE_SHA` 是从部署记录录入的标签，报告不会把它当作服务端已证明的版本。

脚本将目标、运行档位、发布日期和健康检查写入私有 `manifest.json`。完整报告必须完成 `review.json` 质量评审后才可能通过；未评是 pending（退出码2），流程或已确认质量失败退出码1。生产截图和对话可能含测试账号学习记录，仅保留在忽略的 `.runtime/`，按内部证据权限管理。不要把它们提交到GitHub。

## 怎么判断正确

正式环境的进入条件、停测条件和放行规则见 [官网验收合同](PRODUCTION-ACCEPTANCE.md)；逐题规则见 [评分合同](evals/RUBRIC.md)。流程断言只证明浏览器操作与持久化。质量必须读取首次讲解和批改证据后另行判定。首轮结果见 [2026-09-29基线](reports/2026-09-29-baseline.md)。固定变式用来测提交和判分；自动产生的第一道变式也保存在网络/对话证据中，但不能据此宣称自由出题质量通过。

当前是独立的真实模型验收入口，不默认在每次代码CI中调用付费模型，也没有自动修改部署放行条件。正式CI仍使用仓库 `scripts/local-ci.sh`，本目录单次运行不生成local-ci发布证明。上线硬门槛需在基线、失败复现和人工校准后接入。

当前题图包含计算、填空、二选一/三选一、短答等题面形式；上传接口目前把原题标为 `short_answer`，因此本批验证的是这些题面在开放作答链路中的表现，**尚不能证明选择题控件、判断题控件等原生交互题型已通过**。若后续产品识别出其他实际 `question.type`，脚本才按实际类型检查交互题卡；该缺口须独立补样本与验收。
