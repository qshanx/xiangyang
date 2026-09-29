# AI 教练 Word 报告验证记录

日期：2026-09-29。关联 [#936](https://github.com/qshanx/xiangyang/issues/936)。

结论：已验证本地受控模型下的真实数据库、报告 worker、DOCX 与双方 HTTP 贯通；尚未达到设计要求的真实外部模型、完整登录页面和 Word 打印端到端验收。不得据此关闭 Issue。

## 环境与复现

使用集成工作树 `ai-coach-report-design/xiangyang`；Task 6 开始于 `bf390956`。运行环境为本机 PostgreSQL、Node 与仓库已有依赖。没有读取日常 `.env`，没有连接生产库或共享 staging，没有启动、同步、停止共享服务。

```bash
# 四组专项用例，创建独立随机 loopback 端口与 learning_report_test 数据库，退出销毁。
bash backend/scripts/test-learning-report-postgres.sh

# 只复现贯通用例；可选目录保留实际下载的 DOCX、JSON 与校验摘要。
REPORT_E2E_EVIDENCE_DIR=/tmp/report-e2e-evidence \
  bash backend/scripts/test-learning-report-postgres.sh test/learning-report-e2e.postgres.spec.ts

# 稳定提交的唯一正式门禁，自动选择整个分支实际影响范围。
bash scripts/local-ci.sh
```

runner 从报告持久化前的 `06641f7b` schema 建立基线，再应用实际 `20260929000100_learning_reports/migration.sql`，包含不可变版本触发器及归属/发布约束；不以仅 `db push` 代替迁移。四个测试文件串行运行。现有 `test-with-isolated-postgres.sh` 在常规和 `--ci` 回归成功后串行调用该 runner，报告 PostgreSQL 用例因此在正式门禁中实际执行。

## 实际结果

专项命令：**27 passed，0 failed，0 skipped**。新贯通用例独立复现：**1 passed，0 failed，0 skipped**。`bash -n` 与 `git diff --check` 通过。

正式 CI 首次在规划阶段因五个已知路径未分类退出 2。逐项审查实际差异后，补充准确路径映射：`.gitignore` 属 config；两个命名的 PostgreSQL runner 属 backend；`backend/.env.example` 与 `docker-compose.yml` 涉及私有存储/运行时配置，保守按 critical/full。未知相邻脚本、环境文件及 compose override 仍保持未知阻断。规划器回归 **18/18 通过**；重新规划为自动 `full`，`unknownFiles=[]`，可信本地基线 `d9ca3094`。没有使用强制全量参数或部分 CI 例外。

首轮实际 full 发现并修复两类本分支回归：

- 报告角色层新增 7 条内部 implementation/adapters 导入，违反 #474 棘轮。新增窄公共命令、已授权版本读取、文件读取 port 与 DI token，由原 Nest 组合根绑定既有实现。保持原授权顺序与文件哈希校验；没有扩大棘轮快照。原边界测试 **1/1 通过**，真实 HTTP 贯通使用正式组合根 token 绑定，报告数据库回归再次 **27/27 通过、0 skip**。
- 普通聊天被无条件 fallback 自动重发，导致“空流/部分文字应显示未完成且不自动重发”两个浏览器用例超时。恢复原先仅 learningMode 使用 fallback 的条件；报告成功事件和后端持久 job/key、轮询/刷新恢复保持不变。原两个浏览器用例 **2/2 通过**，前端流处理/附件 **21/21 通过**，受影响普通聊天、Gateway、报告生成回归 **42/42 通过**。

第一轮 full 的其余已执行组件均通过（后端构建、RAG、配置、前端测试/构建、OCR、Gateway 等）；核心浏览器总计 116 passed / 2 cancelled，对应上面两个已修复超时。随后按默认入口在修复后的干净提交重新执行门禁，最终结果以独立记录为准。

| 路径 | 实际验证 |
| --- | --- |
| 长对话与取材 | 在真实测试 DB 保存 32 条英语/数学消息，最早数学分数错题在第 1 条、英语 avoid 错题在第 3 条。正式 StudentService 接收自然语言请求，固定 cutoff=32；worker 分两段读取全部来源。之后插入第 35/36 条，未进入报告。来源 ID 与 32 条原始消息完全相等。 |
| 生成、恢复、文件 | 实际 DB job、ReportGenerator、ReportLifecycle、DOCX writer、私有文件与哈希。模拟 claim 后进程死亡，通过过期租约由新 worker 恢复；旧 lease 无法发布覆盖新版本。 |
| 两端一致 | 从家长 HTTP 读取的完整内容与发布版本 JSON 相等；学生和家长下载 v1/v2 的字节逐一相等，并与发布 contentHash 一致。配图通过授权 HTTP 返回真实 PNG。 |
| 修改与失败 | 正式 StudentService 再发“数学部分再详细一点”，沿用原范围和同一报告 ID。真实渲染后注入一次文件写入失败，v1 仍可读；同 retry key 两次调用只恢复同一个 v2 job；两 worker 并发仅发布一个版本。 |
| 家长版本与已读 | 生成前后列表始终一份报告；旧版正文和文件保留。v1 已读不会覆盖 v2 未读；读 v2 后回看 v1 不降级已读状态。 |
| 并发修改 | 对同一个 baseVersion 同时提交两个修改，一个接受、一个以 busy/version_conflict 拒绝；最终一份报告、三个 job、三个已发布版本。 |
| 授权与撤销 | 真实角色与 ParentChild 关系，shared_self 和 guardian_binding 均可读；未授权家长拒绝。实际删除监护关系后，曾有效的正文、旧版、文件、图片 URL 全部 403；shared_self 仍独立可读。 |
| 学习事实 | 待做练习与三天计划为 suggested；无独立作答记录的限制保留，不生成正确率。报告调用前后的 32 条原始消息逐字段相等。 |
| 文档结构 | 真实 ZIP/OOXML 包含早期双学科错题、参考答案、doing、未完成计划说明、原始图片、OMML 分式、表格和答案分页标记。此项不是 Word 排版验收。 |

此外，既有 store、student tool、parent HTTP 测试共同验证日期边界、范围规范化、幂等冲突、重试、租约 heartbeat、CAS、不可变版本、未授权访问在内容/文件读取之前被拒绝。

首轮新测试失败根因是测试图片 fixture 使用 `question.png` 作为私有存储 key；已有 blob adapter 只接受受控 key，导致 `report_asset_unavailable`。改为合法 `question-image` 后最小用例通过。没有为通过测试修改生产授权或校验规则。

## 证据与 CI

本地证据目录：`.superpowers/sdd/2026-09-29-ai-coach-word-report/task-6-evidence/`，包括真实 HTTP 下载的 `学习报告-v1.docx`、`学习报告-v2.docx`、两版 JSON、`summary.json` 与 PostgreSQL 日志。该忽略目录为本地验证材料，不属于生产交付文件。

正式 CI 的精确提交、自动规划组件、结果和任何失败边界记录在本地忽略材料 `.superpowers/sdd/2026-09-29-ai-coach-word-report/task-6-report.md`（不属于远端仓库交付），原始证明以 `.runtime/local-ci/coverage.json`、`success` 及运行日志为准。仅该记录成功且覆盖当前 HEAD 时才可进入 verified-pr 流程；专项测试不能冒充正式门禁。

## 未完成的验收

- 模型完成接口是确定性桩，意图、分段摘要、汇总、独立解答与答案核验均未调用真实外部模型。因此不能宣称真实模型的语义取材或答案质量已验收。
- HTTP 测试通过受控身份中间件注入测试用户，验证的是正式 controller/access/store 链路；未走真实登录 JWT/角色切换，也未通过真实 AI 教练页面产生 32 条对话。Task 4/5 的真实 Vue 浏览器组件/页面另有合成 API 验证，不能与本次拼接成完整页面端到端验收。
- Microsoft Word 已安装且启动到文件选择界面；原生工具首次获取状态约 641 秒，后续路径输入丢字、剪贴板等待返回 `-10005` 超时，界面出现非本任务路径后停止操作，避免共享桌面干扰。未确认 DOCX 实际在 Word 打开，未进行打印预览，中文/公式/图/宽表格的真实分页仍待验收。
- 未推送、建 PR、合并、部署或关闭 Issue。Issue 需保留以上未完成验收，并等待指定验收人独立确认。
