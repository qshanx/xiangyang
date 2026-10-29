# #1082 组合卡片验证记录

合同：[组合卡片 Spec](../../specs/2026-10-28-coach-group-cards.md)。独立任务分支 `codex/coach-group-cards`，起点 `c62bf8cd2fc9dd8937c8a0061209729cf51e2009`。仅普通 AI 教练与原生错题对话，未重启52382、未修改生产或进行合并发布。

## 证据与版本边界

本目录保存合成数据的实际 Vue 页面截图，完整矩阵及原始 PNG 哈希见 [screenshots.json](screenshots.json)：两入口 × garden / smart-blue × 320 / 390 / 430 / 1024 / 1440，共20张。它们使用受控 HTTP API，不代表真实模型或真实数据库；实际 Controller / owner / PostgreSQL 浏览器另行记录。图像未编辑。

实现相对起点的 `backend/src backend/test frontend/src frontend/test` 二进制差异 SHA256：`512acf66f85061f661e3502fbcd3c752d889f2fcd44528aeeb5332f19805058a`。最终提交及正式 CI 的精确版本和结果追加 [Issue #1082](https://github.com/qshanx/xiangyang/issues/1082)，不把此差异哈希或工作区诊断当作提交通过证明。

## 首轮检查

入口 `CAPTURE_SCREENSHOTS=/tmp/coach-group-cards-screenshots bash scripts/local-ci.sh`，报告 `.runtime/local-ci/20261029-001314-71462/`，自动部分范围 backend / config / frontend，基线未验证；未检查 OCR、gateway 等未选择组件。

- 后端首轮3236项：3115通过、1失败、120按环境条件跳过。唯一失败是新增PG测试文件与旧用例的 `otherSession` 变量重名，已改为独立名称，不能将未重跑的该文件记为通过。
- 配置、配置归档、配置PostgreSQL、后端构建及测试中心数据库检查通过。
- 前端首轮1250项：771断言通过、0断言失败、479浏览器/环境条件跳过；运行期间补充了v2原话空格/换行保护及兼容断言，阶段快照发生变化，入口拒绝缓存/签证，须由最终稳定提交重验。
- 浏览器468项：466通过、2失败、0跳过；本期整组/未知结果/刷新/替换及语音用例均通过。两项公式截图在目录创建前写入而报ENOENT，已创建目录；未删除断言，最终稳定提交重验。原始[整组与语音结果](raw/first-run-selected-browser.tap)、[失败记录](raw/first-run-formula-capture-failures.tap)及[整组计数](raw/first-run-browser.json)保留。
- 实际Controller / owner / 隔离PG浏览器2/2通过、0失败/跳过，含两入口整组提交、保存后失败续答、相同消息重试、刷新完整回执，以及390/1440旧guide地图兼容。[原始结果](raw/first-run-owner-browser.tap)，截图及哈希列于清单的ownerScreenshots字段；模型仍为受控响应。
- [首轮汇总](raw/first-run-summary.txt)保留失败，最终稳定提交02f30fd4的部分CI已通过，原始结果与证据边界见[最终验证](final-verification.md)。未执行项目全量CI，未使用跳过/历史豁免当作本期通过依据。

## 证据路径注册复核

干净提交启动检查时，规划器尚不认识本目录的PNG/TAP/JSON；其选中的另一分支本地基线还带有本任务不存在的教材文件。只登记本目录实际归档的有限证据路径后，原规划器自动回到本任务相对main的已知差异，仍为 backend / config / frontend 部分范围，基线未验证。没有放宽整个目录、修改基线选择或允许全量。

`bash scripts/local-ci.sh --check config` 在 `.runtime/local-ci/20261029-004817-35636/` 通过，含新增精确路径/未知邻居/混合运行源码的分流回归、配置归档及配置PG检查；它仅为定向诊断，不是最终提交通过证明。最终同提交检查已通过，见[最终验证](final-verification.md)。

## 真实模型与语音边界

本期两条真实供应商合成样本已获阿磊明确授权并通过：自主工具出卡及纯聊天分别有实际结果，见[真实模型记录](actual-model.md)。此前自动审批拒绝与等待阶段保留在历史验证/评审记录；不以这两条样本代替完整owner、网关或线上验收，也不宣称模型每次都会生成同一种卡片。

语音浏览器回归已实际通过录音入口、multipart上传、转写回填、手动发送、取消/切阶段/离页的草稿保护与五档无语音重录；使用确定性ASR接收器，未调用真实识别服务，不能称真实ASR已验收。所有本地合成证明均不能代替线上专项验收或人工最终验收。
