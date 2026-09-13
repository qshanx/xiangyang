# 数据飞轮与画像：数据库对抗性审查

阿磊，这轮结论：**现有“事实、事件、画像、计划、反馈”分层可以保留，但要优先修复画像写入倒退、强化结果未进入画像诊断，以及历史范围截断。** 增加画像字段不能解决这三类问题。

范围：沿用同会话上次核验的 `cc43f4d0d3817b15286aa152a574ab0df47a2327` 固定源码与其编译产物；本轮没有重新读取生产快照，也不把其他工作区未发布改动算入该基线。审查使用安全审查手册，不是运行扫描器。4 项合成服务级场景成功复现当前行为；数据库操作由内存桩替代，没有真实学生输入、数据库访问或模型调用。没有修改业务代码、数据库、生产配置或发布。

## 范围与资产

资产为学习事实、知识点诊断、画像快照、选题与计划依据、练习/复测结果。主要边界为：受信任业务写入到 Evidence；事件通知到权威事实读取；计算得到的画像到数据库提交；画像到推荐范围；历史结果到后续算法重建。

已有控制值得保留：学习事实幂等键、每学生提交序列、固定版本分页、消费凭证与画像同事务、按学生事务锁、显式重建的乐观并发检查、选题不可变快照。单进程 Outbox Pump 有防重入，dispatcher 在批内顺序消费；因此下述并发问题不等于当前线上单进程正常消费必然出错。

## 风险清单

| 编号 | 优先级 | 问题 | 证据状态与边界 | 建议责任模块 |
|---|---|---|---|---|
| F1 | P1，并发消费/扩容前 | 较旧的计算可以覆盖较新的画像，消费凭证仍显示两个事件都已处理 | 已确认，合成重现；需要交错的计算与提交，线上是否发生未检查 | LearnerInsight |
| F2 | P1，飞轮闭环 | 强化练习与强化复测成功不改变现有掌握诊断，也不计入测评次数 | 已确认，合成重现与生产实现源码；该周期是否应晋级到哪个阶段须明确教学口径 | ReinforcementCycle / LearnerInsight |
| F3 | P2，历史覆盖 | 最近 200 条记录的共享上限会遗漏较早薄弱知识点的课时范围 | 已确认，合成重现；未证明整个推荐系统无其他候选 | LearningPlan |
| F4 | P2，容量 | 每条事件甚至重复事件都先读全量历史并重建画像 | 已确认，源码及重复事件读次数；没有容量压测或线上延迟结论 | LearnerInsight / LearningEvents |
| F5 | P1，错误事实治理设计 | 当前 Evidence 协议未见通用的撤销、替代、纠正事实契约 | 已确认当前协议范围；全产品是否另有操作恢复流程待验证 | LearningEvidence 与事实来源模块 |
| F6 | P2，决策追溯 | 薄弱点计划候选保留分数依据摘要，却未携带完整画像版本与算法版本 | 已确认该候选路径；平台级实验/归因覆盖待验证 | LearningPlan / 后续效果分析 |

## F1：锁住写入，不等于保证画像版本不倒退

`LearnerInsightHandler.consume()` 先读取某一事实围栏下的全部记录，并在事务外计算 `derived`，再调用 `store.apply(..., () => derived)`。Prisma Store 在事务里获取学生锁和当前状态，但回调忽略当前状态；`validateState` 仅检查学生身份与 sourceVersion 是整数，没有拒绝较旧结果。

合成交错顺序：

1. A 固定只有 1 条事实的历史，读取暂停。
2. B 固定 2 条事实，计算并提交画像版本 2，写入 B 的消费凭证。
3. A 恢复，提交画像版本 1，写入 A 的凭证。
4. 再次投递 B，返回 duplicate，画像仍为版本 1。

实际 Store 方法返回的版本从 2 变为 1，凭证数为 2。测试的持久化操作按顺序执行，无需让两个写事务同时修改一行，所以学生锁本身不能阻止此场景。桩未验证 PostgreSQL 锁实现，但复现所需的旧计算提交路径确实调用了实际 Prisma Store 逻辑。

修改建议：在事务内比较当前画像覆盖的事实围栏与候选围栏，禁止旧结果覆盖新结果；只有证实当前画像已经覆盖该事件时，才能记录它已被覆盖。使用明确的已提交序列比较，不能按不透明版本字符串字典序判断。算法升级还需明确投影代次，避免同一事实范围下旧算法覆盖新算法。可采用条件写入/CAS 和重算重试，保留现有事务与锁。

已有 `rebuild()` 的 expectedSourceVersion 检查不自动保护 `consume()`。也不能仅通过调度器单实例掩盖写入契约缺失；今后的多实例、管理端重建与消费并行仍需正确。

验收：较旧计算晚提交、乱序投递、重复投递、重建与消费交错、同一事实围栏的算法升级；画像不能倒退，消费凭证与实际覆盖范围必须一致。再用真实 PostgreSQL 双连接验证。

源码：[计算发生在提交前](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/insight/implementation/learner-insight-handler.ts#L24)、[事务内无单调性检查的 apply](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/insight/adapters/prisma/prisma-learner-insight-store.ts#L54)。

## F2：强化学习结果落库了，画像诊断却未使用

强化周期生产实现写入 `reinforcement_practice_submitted` 和 `reinforcement_recheck_submitted`。画像归约中的活动计数和知识点测评计数只识别普通 practice/retest；诊断只从三题 micro-assessment、匹配的费曼与普通复测链推导。

合成例：某知识点三题初测正确 1 题，掌握指数为 25、状态 needs_reinforcement；追加成功的强化练习与强化复测结果后，证据数从 1 变为 3，但掌握指数仍为 25，测评次数仍为 1。只有证据数量与最近观察时间改变，学习效果没有进入诊断。

这会影响以 needs_reinforcement 生成候选的路径；是否最终重复派发仍受计划去重和任务状态影响，本轮没有做 HTTP 全流程复现。不能直接把强化全对改成“稳定掌握”，那需要新的教学规则。

修改建议：给每个 Evidence 行为类型建立明确的消费清单：是否计入活动、测评、掌握、推荐效果，还是明确不影响。强化周期应保留可核验的题目/评分快照、关联的初测与调度、答题轮次、复测时间窗口。诊断根据批准的规则处理这些证据，至少准确表达强化结果，不能仅增加 evidenceCount。当前 Evidence assessment 明细校验仅支持普通 practice/retest；需要一起修订契约，不能只在 reducer 添加一个分支或改名混用。

验收：初测薄弱 → 五题完成 → 延迟三题复测的成功、失败、超期、重复提交、错误因果链；分别核对任务结果、活动次数、画像变化及下次推荐。教学阶段映射由产品/教学口径确定。

源码：[强化事实写入](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/implementation/reinforcement-cycle-handler.ts#L74)、[画像归约](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/insight/implementation/reduce-learner-insight.ts#L152)、[诊断限定的事实链](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/insight/implementation/reduce-learner-insight.ts#L213)。

## F3：历史越多，较早薄弱点可能越难进入推荐

`PrismaReinforcementScopeReader` 为多个知识点一起查询最近 200 条 practice/teachback 事实，再在内存中为每个知识点找课时。若知识点 B 占据这 200 条，较早但仍薄弱的知识点 A 会找不到课时并被静默跳过。

合成例：请求 A、B 两个点，B 有 200 条较近记录，A 有 1 条较早记录；实际只解析到 B。减少 B 的重复历史后，A、B 都能解析。这是共享截断造成的覆盖缺失，不是学生已掌握 A。

修改建议：按每个目标知识点取得最近一条有效关联，或按游标分批读到覆盖目标集合；优先使用权威知识点—课时映射，并以学生授权和学习事实确认范围。达到预算上限但尚未覆盖时应明确不完整，不能伪装成不存在。不能简单把 200 改成更大的常量。

验收：201/1000 条不均匀历史、同点反复练习、多课时同点、已撤销授权；每个仍有效的薄弱点要么得到合法范围，要么返回明确原因。

源码：[薄弱点候选及范围解析](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate.ts#L105)。

## F4：画像计算成本会随个人历史增长

每次 consume 都在固定事实围栏下分页读完整历史、排序并按知识点诊断；是否重复事件是在后面的 Store 中才判断。合成重复投递增加了 1 次全历史读取，但最终返回 duplicate。当前分页大小 500 控制单页，不控制总工作量。

建议先按学生合并同一批事件，计算到一个明确围栏，保持事件覆盖凭证的正确性；后续引入可重建的检查点与按受影响知识点更新。提前识别重复事件只能作为优化，事务内的重复与归属校验仍必须保留。全量重建保留作算法升级和定期一致性校验。

验收分别使用每学生 1 千、1 万、10 万条合成历史，测读取量、计算耗时、内存和队列延迟；逐条增量结果应与同一算法全量重建相等。未做上述压测，当前不能声称数据库已到容量瓶颈。

## F5：需要明确“错误事实如何更正”

当前 Evidence v1 行为列表、事实结构和 schema 未见通用撤销/替代关系；`correction_completed` 表示学生订正错题，不等于运营发现原评分错误后纠正学习事实。事实可重建的前提是原始依据本身可信，否则重建会再次得到错误画像。

建议设计受授权的事实更正命令，追加原事实引用、更正原因、操作者、发生时间与记录时间及替代内容，限制同学生、允许的来源类型及版本；保留原始记录。画像与下游推荐使用统一的有效事实解释规则，并能按更正来源找到受影响结果。算法升级和事实更正应分开记录。

这是需要设计与验证的治理缺口，不代表本轮确认了真实评分错误，也不授权直接修改或删除 Evidence。

验收：答案勘误、错误知识点关联、重复历史导入、撤销人工评分；更正重放不能重复生效，旧决定可追溯，新画像可重算，跨学生更正被拒绝。

源码：[当前事实协议](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/evidence/public/v1/learning-evidence.interface.ts#L1)。

## F6：补足“当时为什么这样推荐”的可复现依据

薄弱点计划候选 sourceSnapshot 保存 knowledgePointRef、stage、evidenceCount、lastObservedAt、lessonRef、chapterRef，但没有携带该画像的完整事实围栏与 masteryAlgorithmVersion。现有 LearningPlanVersion 是计划自身版本；QuestionSelectionDecision.policyVersion 是选题策略版本，不能替代画像版本。

建议复用这些现有记录，关联决定时的画像引用/事实围栏、算法版本、课程与题目快照及稳定 decisionRef；将展示、接受、执行、延迟效果关联到同一决定。前台点击只能作为行为，不直接作为掌握证据。效果比较需要保留未完成/拒绝等情况，不能只分析成功完成者；采用对照评估前仍需定义范围和指标。

这不等于已经证明全系统没有曝光、反馈或实验机制。本轮确认的是这一候选路径的版本信息不足，平台级归因链仍待核验。

验收：修改画像算法、题库或课程后，仍能恢复旧推荐当时的依据；同一 decisionRef 的展示/完成重放不重复计数；中途未完成不能算学习改善。

源码：[候选依据快照](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate.ts#L38)、[计划版本与条目](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/prisma/schema.prisma#L2547)。

## 修改顺序与不应丢失的控制

1. 先让画像写入满足事实覆盖不倒退、消费幂等、算法代次明确；用真实 PostgreSQL 并发测试补充当前合成证据。
2. 完成一个知识点的强化周期到画像/计划更新的纵向验收，并修复历史范围截断。
3. 明确事实更正协议与推荐的版本引用，之后再扩大行为采集。
4. 根据合成容量测量决定合批与增量实现，不急于拆 PostgreSQL 或新增独立画像服务。

更正权限、强化复测如何影响掌握阶段、画像新鲜度与数据用途由阿磊及教学口径确定。存储层应支持规则，但不替人决定教学结论。普通产品行为分析与权威学习事实分开；真实学生内容不自动转成训练材料。

本轮没有覆盖生产实时状态、真实用户操作、所有角色授权、更正运营流程、完整删除/保留链、真实数据库并发或容量测试。仅提供修改意见与复现证据，不把方法级行为复现写成线上事故。

## 复现

```sh
node docs/audits/2026-09-05-data-flywheel-adversarial-repro.cjs /path/to/cc43f4d0/backend/dist
```

同目录 JSON 保存 4 项复现结果。脚本只使用合成事实和内存持久化桩，调用基线实际 Handler、Prisma Store、画像归约器与范围读取器。所有断言是确认当前风险行为，不能当作修复后的通过记录。
