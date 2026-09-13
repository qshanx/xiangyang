# 数据库修复进度

2026-09-05，接续数据库架构对抗性审查及阿磊“连接生产库，修复一下”的授权。

## 当前结果

已通过本地 backend/.env.local 中 XIANGYANG_DB_ADMIN_URL 完成生产认证。阿磊确认后，修复版本已通过既有国内生产工作流成功发布；没有手工修改 Evidence 或清空队列，应用自动完成恢复消费。密码和连接串未输出。

生产为 PostgreSQL 16.15 主库，public 176 张表、18 个自定义触发器，触发器均启用。维护身份非超级用户，不继承现有表的 owner 权限；不能据此擅自改表归属或提权。既有受限 SSH 数据库隧道已恢复。

生产 340 条 learning-evidence.recorded.v1 事件 pending，其中 200 条反复失败、最高已重试约 6 万次，140 条未尝试。只读聚合核验确认：340 条事件关联 Evidence 均存在，learner、behavior、时间、关联标识、source、contentRefs、knowledgePointRefs、result 均一致，且均在已提交流围栏内。未读取业务正文到日志或报告。

实际故障根因：LearnerInsightHandler.matchesEvent 用 JSON.stringify 比较 source/result 对象。PostgreSQL JSONB 重排键顺序后，内容一致仍被拒绝，错误为“学习画像无法重建提交的学习事实”。固定到期重试与 occurredAt 优先排序进一步使旧失败事件阻塞后续事件。

## 已发布的修复

独立副本：/private/tmp/xiangyang-db-fix.dowwRt/repo。
基线 main：2aa85a80840d2c337cfee67b16795650410e3f7f。
已发布提交：cc43f4d0d3817b15286aa152a574ab0df47a2327。
分支：codex/fix-learning-event-jsonb-retry，已获阿磊批准，以本地验证为本次依据按既有国内生产流程发布；候选已快进推送 main，发布及线上验收均已完成。

1. source/result 使用严格结构比较，忽略对象键顺序，保留值、类型、额外字段与数组顺序校验。
2. Outbox 按 availableAt、occurredAt、id 排序，失败重试从默认 5 秒指数退避，封顶 5 分钟。保留事件与既有至少一次投递语义，无表结构变更。
3. 两个回归测试文件覆盖正常 JSON 往返、幂等、篡改拒绝、失败批次公平性、退避与恢复。

六文件补丁：2026-09-05-learning-event-fix.patch。四个源码修复和两个测试已同步至用户工作区；逐一确认原文件未被他人修改后再同步。其他已有未提交工作保留。

## 验证证据

- 最终 main 基线上的定向回归测试：18/18，通过，无跳过。新 JSON 重排测试先在旧实现复现失败，再验证修复通过；负例保持拒绝。
- 真实本地 PostgreSQL 16 合成数据：Evidence → JSONB Outbox → Insight 全链路通过，重复消费被抑制；确认字符串比较失败而结构比较相等。
- 100 条失败 + 1 条健康事件：修复后健康事件第二轮被选中并成功投递；修复前连续三轮未被选中。
- 双分发器仍可能重复投递，消费端幂等负责去重。
- 后端构建通过；完整 Nest 后端在隔离库与合成配置上启动成功，/api/health 返回 200、database=connected。依赖复用现有安装，不等同于干净 npm ci、完整 CI 或线上业务验收。

- 发布前迁移校验：候选 76 项迁移均已在生产完成，SHA-256 校验和全部一致；待应用 0 项、差异 0 项。

## 发布核验

“自动化部署”任务只读确认：现网运行目录 /data/xiangyang/backend 不是 Git 工作区，没有可靠 SHA 标记，不能把服务器源码 checkout 当作实际运行版本。main 已含错题服务 DI 修复 0a3e919d；本任务的隔离完整启动检查也通过。

最近发布 run 33941121446 因固定入口提示“已有发布任务在运行”而退出；不是 Actions 配额或数据库认证故障。协作任务确认随后发布锁无持有者。仓库没有普通 push/PR CI 工作流；现有标准通道为 deploy-domestic-production.yml → xiangyang-release domestic <精确 main SHA>，包含备份、迁移及启动验收。阿磊确认后，本任务已触发 run 33942456919：https://github.com/Seekers2001/xiangyang/actions/runs/33942456919。发布标签 release-20260905-learning-event-jsonb-cc43f4d0，严格指向已批准 SHA。

## 其他审查项与限制

- 本地补充 20260905120000_add_chat_instruction_version 迁移已通过合成表增量升级及外键验证；该字段对应的未提交功能不在 main，生产也无此列，不能认定为现网缺列。本次六文件发布候选不包含它。
- 生产迁移历史已核对；前六项以 resolve 基线方式登记，错题迁移有一条已回滚失败记录及后续成功记录，不删除或重写历史。
- 从空库重放缺基础迁移、db push 丢失手工约束、RAG 读取成本、数据库与附件联合恢复演练仍是待处理项。生产已有 18 个自定义触发器，不能把 schema-only 测试库的缺失等同于生产缺失。
- 本次学习事件积压故障已通过线上聚合计数、消费凭证与画像事实计数一致性验收。数据库长期架构问题仍按上文单独跟踪。

## 本次发布执行记录

发布前聚合基线：342 条 pending（期间新增 2 条），200 条反复失败、142 条未尝试、最高 60254 次尝试，画像快照及消费凭证均为 0。版本校验、通道预检、备份/迁移/发布、发布后健康检查全部成功。

## 发布结果与线上验收（2026-09-05 11:45 北京时间）

- GitHub run 33942456919：completed / success，四个 job 全部通过。
- 数据库备份：/data/xiangyang-backups/20260905T034001Z-pre-cc43f4d0d3817b15286aa152a574ab0df47a2327/database.dump。大小 3563094 bytes，SHA-256 bd93371f8418ced047e432e6334fb6e2dbcef41232ea594b85d1c81a4458fb4a。备份脚本完成归档目录可读性验证；未将备份数据下载或输出。未演练完整恢复。
- Prisma migrate deploy：No pending migrations to apply；没有新表结构变更，无应用回滚。
- 固定脚本完成切换前启动、正式服务健康、前端入口资源及 AI 教练消息冒烟验收；未另行执行完整真实教材 RAG 质量门禁或更改境外网关。
- 发布后 344 条学习事实事件全部 published（包含发布期间新增事件），pending=0、parked=0、published_with_error=0。344 条消费凭证齐全，无已投递但缺凭证的事件。
- 48 个有 Evidence 的学习者均有画像；画像 source_version 与权威 Evidence 条数不一致的学习者为 0。
- 公开 /api/health 为 operational、database=connected。redis=not_configured 为既有状态，不属于本次修复。
- 用户原工作区仍保留未提交功能；本次仅六文件修复提交发布，其他本地迁移与审查文档没有混入发布。
