# 教材版本私有产物写入的事务预算

关联 #984。2026-10-09 正式认证导入九上数学修正稿时，服务返回500；Prisma报告私有产物事务默认5000ms，执行到5063ms已过期。回执和候选版本处于building，生产current pointer仍指向旧ready版本。

本次仅修复DocumentVersioningService.writeArtifacts的执行预算。整册内容、block、chunk、目录、小节及版本/回执状态仍在同一事务内写入，原来的内容哈希、attempt/stateVersion、receipt lease和数据库约束保持。显式设置该事务timeout为60000ms，不改变全局Prisma默认值、不分拆事务、不改状态或pointer绕过保护。

## 验收

- AC-01：真实PostgreSQL中，模拟产物写入超过默认5秒；原默认预算必须出现P2028且没有留下产物，修复后的同一写入在有限预算内完成，current pointer仍不提前切换。
- AC-02：过期attempt拒绝、私有写入回滚和既有promotion/receipt保护继续通过原有定向测试。失败回执由现有lease/reclaim流程续跑，不新建文档、不手工改pointer。

只运行受影响backend及docs的默认部分CI。正式生产发布与519修正稿续跑、确切版本/结构/绑定读回另记Issue；测试通过不代表生产数据已切换或AI教练已验收。原书、清单、认证和生产日志不提交Git或独立审查。
