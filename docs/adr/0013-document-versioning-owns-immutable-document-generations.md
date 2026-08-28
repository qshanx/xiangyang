# ADR-0013：DocumentVersioning 拥有不可变教材文档 generation

- 状态：accepted
- 日期：2026-08-28

## 背景

现有 `KnowledgeDocument`、解析产物、章节树和 embedding 由 legacy 导入入口原地更新，并以旧表的删除链管理。完整解析、OCR 重跑、手工保存和文件替换都可能覆盖当前可用教材，无法稳定追溯某次教材内容或保证迟到 worker 不破坏旧结果。

本次 #106 B1 要先建立可回滚的 schema/读侧基础，但不能在没有审计回填、备份和入口集成的情况下改变生产写入或教材绑定。

## 决策

- 建立深 Module `DocumentVersioning`，它独占 document generation、版本策略快照、attempt、CAS、失败、document/retrieval promote 与 current pointer 的生命周期规则；不依赖课程、班级、教师 HTTP、ContentSupply 或角色端。
- `KnowledgeDocument` 继续作为 logical root/legacy 兼容根。每个 generation 的 source、content、block、chunk、outline、section、embedding generation/vector 都只归属版本私有表；ready version 和 ready retrieval generation 均为不可变终态。root/retrieval pointer 使用同根复合外键，避免跨 document 指向。
- generation 固化 `textbook|generic`、`lexical|vector` 和适用的 model alias/dimension；同一 idempotency key 只能重放相同 canonical input fingerprint。`building → ready|failed` 与 worker 续领均使用 attempt token、stateVersion 和 expected-current CAS，旧 worker 结果失败关闭。
- #106 B1 migration 只新增 nullable pointer 列、版本私有表、约束、触发器和审计表。回填脚本强制人工 policy manifest，默认 `--dry-run` 只读 legacy 数据并生成脱敏、可复核报告；B1 二进制拒绝 apply。B1 不创建 generation 1、不设 `ready`、不改 root pointer。
- B1 只公开三个受 `knowledge_base:view` 保护的管理读 API：版本分页、版本目录分页和同 logical document 的 ready 版本摘要比较。它们只返回 stable ref 与摘要，不返回正文、source path/object、向量或自动匹配结果。
- #107 才能消费审计批准的候选，执行 source staging/apply、切换所有教材写入口和激活 pointer。课程 content binding、教师发布范围与前端不属于本决策的 B1 交付。

## 后果

- B1 与 legacy 导入路径并存；上传、确认、重解析、OCR、reoutline、保存和替换继续走旧表，不能把版本私有表视为当前教学事实 owner。
- 新旧路径可在 schema expand 后独立验证：B1 可安全 dry-run 和读取尚未激活的版本记录；切流必须另行验证审计报告、备份、apply 幂等、生产入口集成与回滚兼容。
- versioned 内容的长期身份必须使用 stable ref，课程绑定不能复用 legacy outline/section 数字 ID。

## 未采用方案

- 直接给旧 artifact 表增加 nullable version 外键：旧唯一键、Cascade 和原地写入仍会把不可变 generation 与 legacy 生命周期混在一起。
- 在 B1 自动回填并激活 generation 1：缺少策略审批、source/hash 审计和备份时难以安全回滚。
- 让 Controller 或各解析 worker 分别维护 generation/pointer：会分散 CAS、失败恢复和不可变约束，迟到 worker 仍可能改写 current 结果。
