# 错题本 Eval（关联 #597）

已观察到的负数等价变形和无依据猜错因，使用 [教学关键错误回放](TEACHING_REPLAY.md)（关联 #1012）固定输入、独立事实和逐项证据。它与下方完整流程评测分别记录，关键教学错误直接阻断；模拟测试通过不代表真实模型或教师审核通过。

这是发布前在后台跑的验收工具，不修改学生界面。两道原图、三条路径：正常学习、答错纠正、中断恢复。选择题与填空题复用前端实际题卡解析器。默认各跑一次，共6次；`--repeat 3`为18次完整矩阵。

## 阿磊本机直接试

在项目根目录，Node.js 22，已安装 PostgreSQL 16 和后端依赖：

```bash
npm --prefix backend ci
npm --prefix backend run prisma:generate
# 不花模型调用费用：验证真实后端/数据库链路，上游模型受控
bash scripts/wrongbook-eval/local.sh controlled
```

会从本机 Downloads 读取已提供的两张同名原图。其他机器通过 `WRONGBOOK_FACTOR_IMAGE`、`WRONGBOOK_GEOMETRY_IMAGE`指定原图绝对路径。原图不提交 Git，不复制到公开报告。几何题笔迹不清楚，脚本明确设置 BD<CD 为测试错误答案，不声称识别出学生原始笔迹。

真实模型测试（产生现有模型调用费用；先单题单路径）：

```bash
export WRONGBOOK_EVAL_CONFIG_ENV='/本地项目/backend/.env'
export WRONGBOOK_EVAL_MODEL_ID=2  # 换成实际已启用的本地模型ID
export WRONGBOOK_EVAL_MODEL_LABEL='实际模型名称及配置版本'
bash scripts/wrongbook-eval/local.sh real --case factorization --path normal
# 完整18次
bash scripts/wrongbook-eval/local.sh real --repeat 3
```

`local.sh` 自动创建并销毁独立 PostgreSQL 数据库、合成测试学生和本地服务。只读 `.env` 指向的**本机配置数据库**中的指定模型，密钥仅在进程内使用，不复制到测试数据库或报告。测试数据不进入业务数据库。服务复用真实 Nest 控制器、业务服务和 Prisma；身份和模型路由为测试覆盖，因此不验证正式登录权限、部署代理或生产模型路由。schema push 用于全新临时库，不等同于生产迁移验收。需要随后打开浏览器操作同一批记录时，请使用下面的“直接测已有后端”入口，临时环境会在脚本退出时销毁。可设置 `WRONGBOOK_EVAL_PG_BIN` 指定 PostgreSQL bin 目录。

测试报告在 `.runtime/wrongbook-eval/<运行ID>/`。本地环境退出后数据库销毁，但报告保留本次合成测试的对话、消息ID和统计；不要把报告提交 Git 或把它误认为学生真实学习数据。

## 直接测已有后端

使用专用测试学生的 accessToken（不要把token贴进终端命令或提交文件；通过已有安全环境变量管理方式设置 `WRONGBOOK_EVAL_TOKEN`）。会在该学生下新增记录，原图会发给被测后端及其模型：

```bash
node --experimental-strip-types scripts/wrongbook-eval/run.mjs --execute \
  --base-url http://127.0.0.1:3000 --model-kind real \
  --model-label '实际部署模型及版本' --case geometry --path normal
```

`--base-url` 是服务 origin，接口统一从 `/api`开始。远端测试另外显式设置 `WRONGBOOK_EVAL_ALLOW_REMOTE=1`；只在已授权的测试环境使用。脚本不读取现有学生错题，不更改现有记录。后台整理默认等待180秒，可用`--collection-wait-ms`调整（1秒至10分钟）。未完成不会被标为通过。默认不自动重试失败，保留第一现场；中断恢复路径会故意在 accepted 后断开、暂停，再使用原 requestId 重试。

## 输出及退出码

- `report.md`：可读结果，分题/路径的失败项、短回复/学习地图/其他回复的首字P50/P95与总耗时P95。
- `report.json`：结构化测量、每轮 requestId/消息ID/完整状态、上传耗时、退出后的整理等待时间、整条路径耗时。
- `review-packet.json`：固定题目、参考答案、评分标准和本次证据；与 report.json 的 SHA256 绑定。
- 退出码 `1`：测试失败；`2`：后端通过但整体验收未完整；只有最终完整矩阵、真实模型、教学/浏览器证据齐全且达标，评分命令才返回`0`。

首字时间指**非空 SSE delta 到达测试客户端**，不是 HTTP200/accepted、不是浏览器绘制，也不等于内容有用。空回复、失败状态、串题、流和保存内容不一致、同requestId重复作答、退出丢记录、整理未覆盖消息/原始错答均失败。真实模型失败和超时也记录耗时，不在成功速度均值里隐去失败数。P95只有少量样本时接近最大值，必须同时看样本数。第一次短回复目标3秒，地图8秒、其他5秒；这些是待校准的体验目标，不是已实现的速度承诺。

后台用真实30秒调度周期；整理通过要求状态complete、through覆盖全部消息、原始错误答案入项、所有item的题目/会话/消息ID和引用文本匹配。结果仍是待核对错因，语义正确性由评审验证。错误不能被高平均分抵消。

## Codex 评审打分

```bash
# 只导出可发给 Codex / codex1 的评审提示，不调用模型
node scripts/wrongbook-eval/review.mjs .runtime/wrongbook-eval/运行ID/review-packet.json
# 使用本机已登录的 Codex CLI 默认模型，独立只读评审
node scripts/wrongbook-eval/review.mjs .runtime/wrongbook-eval/运行ID/review-packet.json --execute
# 或导入另一位 Codex 输出的JSON
node scripts/wrongbook-eval/review.mjs .runtime/wrongbook-eval/运行ID/review-packet.json --import /绝对路径/judge.json
```

`codex1`作为评审角色名称，不假定它是一个可调用的模型标识。CLI不指定虚构模型，使用当前默认配置；可以把 `review-prompt.txt`交给指定的 Codex 评审。模型不能改变后端事实；评分必须逐项引用本次真实消息ID，缺证据记null，越界分数/虚构引用/遗漏路径会被拒绝。没有运行评审时绝不自动给教学满分。受控模型不计性能和教学分。首轮需人工核对评分与数学参考答案。

100分：速度20、流程25、教学30（读题6/推理10/纠错6/变式5/反思3）、交互15（后端10/浏览器5）、保存10；85分为初始建议门槛。未完成18次矩阵或存在未评项时总体验收仍pending；硬性错误直接fail。

浏览器5分需要实际操作后写 `browser.json`，不可仅从后端结果推断：

```json
{
  "evidenceSha256": "review-packet.json内的哈希",
  "tester": "实际测试人或浏览器自动化任务",
  "checks": [
    {"id":"choice_click","passed":true,"evidence":"操作与截图/日志路径：ABCD实际点击并提交"},
    {"id":"fill_submit","passed":true,"evidence":"填空输入提交与回显证据"},
    {"id":"stream_visible","passed":true,"evidence":"增量内容实际显示，无需刷新"},
    {"id":"upload_and_composer","passed":true,"evidence":"原图/上传入口/输入框布局证据"},
    {"id":"steps_and_reload","passed":true,"evidence":"四步切换、刷新、退出重进证据"}
  ]
}
```

上面只是填写格式，不是已通过证明。导入时：`review.mjs .../review-packet.json --import .../judge.json --browser .../browser.json`。输出`scored-report.json`，记录评分及原始证据引用。

## 测试工具自身的回归

```bash
node --experimental-strip-types --test scripts/wrongbook-eval/eval.test.mjs
```

`backend/test/wrongbook-eval-runner.spec.ts`会在后端常规测试中执行这组回归。它验证SSE分片/空成功/幂等/关联/评分证据，并不在每次CI中自动调用付费模型。真实模型18次验收是独立手动入口；本版没有自动修改发布门禁。
