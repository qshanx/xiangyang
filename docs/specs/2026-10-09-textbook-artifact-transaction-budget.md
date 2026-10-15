# 教材版本私有产物写入的事务预算

关联 #984。2026-10-09 正式认证导入九上数学修正稿时，服务返回500；Prisma报告私有产物事务默认5000ms，执行到5063ms已过期。回执和候选版本处于building，生产current pointer仍指向旧ready版本。

本次仅修复DocumentVersioningService.writeArtifacts的执行预算。整册内容、block、chunk、目录、小节及版本/回执状态仍在同一事务内写入，原来的内容哈希、attempt/stateVersion、receipt lease和数据库约束保持。显式设置该事务timeout为60000ms，不改变全局Prisma默认值、不分拆事务、不改状态或pointer绕过保护。

## 验收

- AC-01：真实PostgreSQL中，模拟产物写入超过默认5秒；原默认预算必须出现P2028且没有留下产物，修复后的同一写入在有限预算内完成，current pointer仍不提前切换。
- AC-02：过期attempt拒绝、私有写入回滚和既有promotion/receipt保护继续通过原有定向测试。失败回执由现有lease/reclaim流程续跑，不新建文档、不手工改pointer。

## 可执行验证合同

身份与环境：本地受信任服务调用，使用同一已隔离的PostgreSQL staging；Schema包含既有版本与回执迁移。仅创建随机名称的合成用户/KB及1字节来源，结束时清理，不使用真实教材或生产数据。测试分别从ISSUE107_DATABASE_URL和ISSUE_B2B_DATABASE_URL取得同一隔离库；缺任一变量、连接失败或相关用例skip均不能判定完成。

V-01对应AC-01：运行document-versioning-postgres.integration.spec.ts的新事务预算用例。先在插入1条正文后延迟6秒，强制使用Prisma默认预算，回读正文数量0且stateVersion不变；再用服务显式预算提交同一输入，回读正文/block/chunk各1条、stateVersion只前进1且current pointer保持null。重放旧attempt必须抛ConflictException。默认分支未报P2028、留下部分数据、修复分支超时、数量/状态不符、pointer提前变化或旧attempt被接受均算失败。该层级必须为真实PostgreSQL，Mock和CI中跳过不替代；失败事务回滚，保留同一building尝试供合法重试。

V-02对应AC-02：运行document-version-write-cutover.spec.ts的六条真实PostgreSQL契约及非数据库契约，并运行document-versioning.service.spec.ts与原PostgreSQL版本契约。步骤由夹具依次建立同KB/hash的重复命令、回执绑定building、过期lease、单侧CAS冲突、promotion末步回执失败和模拟重启。回读要求：同来源仅一个root；receipt/version/source原子建立；reclaim只替换过期lease且旧worker拒绝；单侧CAS或终态回执失败时所有产物/root/pointer回滚；重启复用持久回执成功且裸resume拒绝。任何额外root、部分状态、旧worker成功、pointer提前切换、回执未复用、失败或skip都算失败；恢复只复用现有reclaim服务，不直接改状态。

命令映射（两个变量由私有本地配置程序加载，不在日志输出连接串）：在backend目录执行`node --require ts-node/register --test --test-concurrency=1 test/document-versioning-postgres.integration.spec.ts test/document-versioning.service.spec.ts test/document-version-write-cutover.spec.ts`。两AC合计33项必须实际通过且零skip。保留修复前失败、首次部分skip及补测原始输出，记录执行提交、四个源码/测试SHA256和前后不变校验；脱敏日志放在docs/acceptance/issue984-artifact-budget-logs，供独立快照读取。

## 范围与复用

管理员仍从现有认证verified-import入口提交同教材修订；本次交付仅使私有产物原子写入拥有有限预算，不增加UI/API或改变身份权限。复用既有版本/回执/promotion模块。生产发布、同回执续跑、绑定和页面/实际AI验收另记Issue，不属于这份代码修复的通过声明；不能因此宣称生产教材已完成或人工核准。

只运行受影响backend及docs的默认部分CI。正式生产发布与519修正稿续跑、确切版本/结构/绑定读回另记Issue；测试通过不代表生产数据已切换或AI教练已验收。原书、清单、认证和生产日志不提交Git或独立审查。
