# #984 当前 PDF 读取候选验证

关联 #984；Spec: `docs/specs/2026-10-09-grade9-current-pdf-coach.md`。本记录只证明 AC-01 / AC-02 后端行为，不代表 AC-03 生产 AI 或浏览器路径已通过。

## 固定对象与前置条件

基线12fd4d806e9a0deaa31ca181befe932e4add7676；候选代码字节见 [实现指纹](issue984-current-pdf-coach-evidence/implementation-sha256.md)。实际数据库必须为本机127.0.0.1:55497/xiangyang_staging，驱动只读取固定隔离配置，不输出连接串。禁止恢复/重置库。生产对象仍是 KB70 / Doc519 / Course78，PDF SHA28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75，既有 ready519:4；本次不重新识别或新建库。

## 执行与读回

1. `node --test --require ts-node/register test/document-versioning.service.spec.ts test/verified-textbook-import.service.spec.ts test/retrieval-document-scoped-version-read.spec.ts test/document-version-write-cutover.spec.ts`：61通过、0失败、6真实PG用例因未给环境变量跳过。随后单独配置同一隔离库，执行完整 cutover 文件，12/12通过、0跳过，覆盖前述6项。分别见 [定向原始输出](issue984-current-pdf-coach-evidence/pdf-coach-targeted-latest.log.md)、[真实回执原始输出](issue984-current-pdf-coach-evidence/pdf-coach-receipt-postgres.log.md)。分类身份/清单/目标/大小冲突、实际回执事务、fresh 导入门禁与 ready 重放不调用课程同步分别由该组检查证明；教师入口编排采用合成文件和依赖夹具，不是 HTTP 验收。
2. `node --test --test-name-pattern='current ready import projection' --require ts-node/register test/document-versioning-postgres.integration.spec.ts`：真实PG1/1通过，0跳过。创建本测试专属合成 ready PDF、legacy MD、存储回执、课程/知识点/binding/教师 problem 记录，连续修复两次仅 KB 投影变化；逐行比较 root/version/receipt/内容/块/chunk/lesson/point/binding/review，全部相同。错误用户被拒；数据库实际更新后注入异常并回滚 savepoint，parse状态恢复且各记录不变；重新修复成功。正常晋升后继版本后，旧回执拒绝且全部记录及投影不变。见 [PG原始输出](issue984-current-pdf-coach-evidence/pdf-coach-postgres.log.md)。内层服务事务使用现有测试 seam 加入外层真实 Serializable 事务；回执为合法存储形状的合成夹具，并非生产 multipart HTTP。该用例外层最终主动抛错整体回滚，未删除 immutable 产物或遗留 fixture。
3. 实际同库 Doc519/currentVersion18 有旧 Markdown 同库；以当前源码 `RetrievalService`、真实 Prisma、`SET TRANSACTION READ ONLY` 调用既有 `readConversationContext`，首问“反比例函数定义和自变量范围”、续问“确定表达式”。每轮背景6776字符，各返回5条 Doc519/version18内容；记录实际 legacy查询返回行数0。未 Mock retrieve/background；只用 lexical 配置和 readiness seam，不调用模型，不证明 UI/API 授权。见 [实际RAG输出](issue984-current-pdf-coach-evidence/pdf-coach-local-read.log.md)。源码断言缺 PDF、错误版本状态/指针/哈希/解析器失败关闭；另册仍兼容读取。
4. `node --test --require ts-node/register test/source-citation.service.spec.ts test/student-legacy-source-preview-adapter.spec.ts test/student-versioned-source-file.spec.ts`：23/23通过，旧合法来源访问与新版受控文件读取保持原行为，见 [历史来源输出](issue984-current-pdf-coach-evidence/pdf-coach-historical-source.log.md)。这是 Adapter 合成测试，生产实际 PDF 来源访问仍待 AC-03。

补证：独立 Standards 审查指出上述 savepoint seam 不能证明服务事务自动回滚，原报告保留于 [未通过审查](issue984-current-pdf-coach-evidence/d50d4bb2-standards-not-verified.md)。新增真实事务用例不替换事务边界、不手动回滚：真实 Prisma 服务事务内执行 KB 更新，确认 parse=2 后注入异常，待 Prisma 自动 rollback 完成，由独立 PrismaClient 连接逐行回读 KB/root/version/receipt/content/block/chunk，全部等于故障前。随后真实事务成功修复及重复修复，只有 KB 衍生状态变化。定向 PG 共2/2通过、0跳过，见 [真实事务输出](issue984-current-pdf-coach-evidence/pdf-coach-postgres-real-transaction.log.md)。该新增用例的不可变合成夹具保留于隔离库KB202，从创建即 isActive=0，账号无角色/项目/班级授权、无真实教材；后续CI运行可产生同类独立夹具，不进入实际学生教材列表。

## 失败及恢复证据

首次本机数据库访问被执行沙箱网络围栏阻断，未触及数据库；获准访问后测试夹具先后缺 ready terminalAt、年级代码过长、后继 promotion 缺 expectedCurrentVersionRef。修正合法夹具后仅重跑失败用例。失败事务全部回滚；原始日志保留 [回执字段](issue984-current-pdf-coach-evidence/pdf-coach-postgres-fixture-failure.log.md)、[代码长度](issue984-current-pdf-coach-evidence/pdf-coach-postgres-fixture-code-failure.log.md)、[指针CAS](issue984-current-pdf-coach-evidence/pdf-coach-postgres-fixture-pointer-failure.log.md)，这些是测试准备失败，不是已通过证据。

## 发布和剩余验收

当前尚未发布本候选。通过正式独立审查与自动规划的部分CI后，合并并发布精确 SHA；随后通过原认证导入入口重放同一清单/原PDF/actor/target，读回同一 ready519:4和回执，不生成新版本或覆盖教师记录。再按实际学生 learning-materials → learning-scope → 会话 → SSE → 同版来源做真实模型专项验收。不得直接 SQL 设生产状态。

旧内容留存可继续历史引用；本次只为新问答限定新版 PDF，未迁移历史会话事实。生产浏览器被工具政策禁止，不能绕过；API及本地截图不得称生产浏览器验收。Issue不关闭、教师pending不变、题库/评分不在本次范围。

发布检查首次被规划器阻断：新证据.txt扩展名未登记，未执行业务CI或发证明。仅将相同原始输出以 fenced text 保存为受支持的.md 文档，不更改规划器或缩减业务范围；源码及受测行为不变。

后端部分CI首次实际执行：2900项，2818通过、16失败、66跳过；16项均为旧通用/六八年级合成夹具误用生产KB70，受新的本册缺源保护拒绝，见 [完整失败输出](issue984-current-pdf-coach-evidence/first-backend-ci-failures.md)。为这些非九上数学夹具使用独立90070编号，问句、页码和行为断言不变，九上数学缺源负例保持。首次修正漏掉fixtureCase动态kbId，留下 [失败记录](issue984-current-pdf-coach-evidence/fixture-repair-first-failure.md)，随后5个相关检索测试文件73/73通过、0跳过，见 [修复输出](issue984-current-pdf-coach-evidence/fixture-repair-pass.md)。四份服务实现字节与fd1a0d47已通过审查的源码完全相同。正式部分CI与独立审查仍需对最新补证提交完成，不复用失败CI证明。
# 2026-10-10 来源文件续验

PR #1062 合并 SHA `47a35527c4e8d7434ea4c8b01f88c2a8b10e175a` 已通过生产发布 run `37954835420` attempt 2。首次 Pi 合成报告返回 `report_content_invalid`，失败保留；第二次通过备份及报告门禁。恢复点 `/data/xiangyang-backups/20261009T160326Z-pre-47a35527c4e8d7434ea4c8b01f88c2a8b10e175a`。

正式认证 API 重放当前 ready 回执复用 `document-version:519:4`；教师首节3点/20块/16题和56137394字节原书完整哈希通过，复核pending未改。学生目录可选，课程30点；真实模型两轮1127/1286字符，3条引用均为Doc519/version18及原书哈希。验收脚本首次误把合法SSE201当失败，已读回自己的会话并用原幂等键恢复，不重复生成首问。学生preview正文非空；原书文件仍503，因此来源访问未通过。

只读定位：持久locator为相对 `sha256/28/<PDF哈希>`；生产正式版本根已配置而显式学习根缺失。候选修复只在显式学习根未配置时复用正式版本根。真实合成文件、显式优先、空/缺失配置拒绝及原有文件Owner保护7/7通过、0跳过，Nest build通过。此为AC-04代码证据；正式部分CI、审查、发布和生产文件复验仍待执行。生产浏览器受策略限制未验收，不关闭Issue。

来源读取候选 `1afa606f` 默认后端部分CI已通过；原始执行与源码绑定见 [来源根补证](issue984-current-pdf-coach-evidence/source-root-validation.md)，[首次失败审查](issue984-current-pdf-coach-evidence/source-root-first-review-failed.md)保留。完整AC-04生产文件要求恢复，新增AC-05仅拆出发布前代码门禁，正式发布后必须继续V-04，本轮交付不延期。

第二次审查Standards通过，Spec的AC-05因范围/撤权/版本变化保护只有Mock证据而not_verified，原报告见 [第二次审查](issue984-current-pdf-coach-evidence/source-root-second-review-not-verified.md)。已补 [实际描述符与Owner保护原始记录](issue984-current-pdf-coach-evidence/source-root-real-protection.md)：实际绝对/后缀范围、不可满足范围、类型、哈希及首字节前撤权/版本变化7/7通过。仅文件/Owner集成，不称真实数据库或生产；服务源码不变，代码提交9789ead1及指纹已绑定。
