# ADR-0016：旧教材回填必须经审计快照进入 DocumentVersioning

- 状态：accepted
- 日期：2026-08-31

## 背景

八年级数学上下册已经存在可用的 legacy source、content、block、chunk、outline 和 section，但尚无 `ready` 的不可变 generation。课程范围绑定只接受 ready stable refs，不能直接指向 legacy 数字 ID。

重新解析原文件可能改变现有已审核目录和 RAG 分块；直接复制数据库行并手工设置 current pointer，又会绕过 ADR-0013 的 attempt、CAS、质量门禁和投影更新。

## 决策

- 回填先运行默认只读的 policy/audit，冻结 source hash、完整 legacy artifact digest、候选数、失败数和 report hash；apply 必须另带备份引用，并由 `DOCUMENT_VERSIONING_CUTOVER_ENABLED=true` 显式开启。
- legacy source 只能在受信任根内按审核后的 hash/size复制到私有 staging；不得移动、删除或改写原文件。staging 再由现有 content-addressed source storage 固化。
- legacy artifact 在 repeatable-read 快照内读取并重新计算完整 digest。任何 source、artifact、策略、报告或计数漂移都在 generation 分配前失败关闭。
- legacy `FAILED` block 默认阻断 ready。唯一允许的确定性归一化是：同时属于 `noise`、不展示、不参与 RAG，且没有任何 chunk 引用其 block index 的 block；这些 block 从新 generation 排除，root quality 只由保留 block 重新派生。任一条件不满足都失败关闭。
- 通过验证的快照只转换成 version-private stable refs，随后调用 `DocumentVersioning.begin → writeArtifacts → promoteDocument`；不得直接创建 ready、更新 root current pointer 或复用 legacy outline/section ID。
- apply run 与每个 document 的结果写入既有 backfill audit 表。中断重放复用同一 generation 1；building attempt 由 `resumeBuilding` 续领，已写 artifact 只有结构 hash 一致时才可继续 promote。
- 整本书测试课程只从两个 ready generation 建立 Course/Unit/Lesson，并通过 `CourseContentScopeBinding` 绑定 outline/section stable refs。目录没有经过审核的原子知识点，因此本票不把 section title 自动写成 `KnowledgePoint`；知识点目录进入后续审核票。

## 后果

- 原 legacy 数据继续保留为兼容与回滚证据；新课程读取稳定版本范围，不依赖旧目录主键。
- 回填和课程 bootstrap 均默认关闭；缺审计报告、备份引用、ready source set 或任一绑定时，不发布课程。
- 一次成功回填不会自动把其他 legacy 文档版本化，也不会宣称已具备山东考情题库或已审核知识点库。

## 未采用方案

- 重新解析两册教材：会把“迁移既有已审核 RAG”变成一次内容重建，结果不可与审计候选逐行核对。
- 直接 SQL 克隆并更新 pointer：绕过 DocumentVersioning 生命周期和失败恢复。
- 用节标题自动生成知识点：节是内容范围，不等于经过审核的最小知识单元。
