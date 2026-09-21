# 工具隔离验证

本轮将基线移至 backend/scripts/fixtures/initial-baseline.sql，仅向演练自建临时目录注入；正式 backend/prisma/migrations 与执行时 main 逐字节相同，发布配置未引用 fixture 或演练工具。

- Prisma 5.22.0 固定快照重建逐字节检查通过。
- 输出隔离测试通过。
- 真实临时 PostgreSQL 演练返回 1；postgres.txt 明确记录重复建表，full-chain.txt 记录停止位置。
- 没有 result.txt、replay.txt、status.txt、applied-sha256.txt、objects.txt：未把失败冒充全链通过。
- 同目录重跑返回 2，既有证据文件 SHA-256 全部不变。
- 临时集群由脚本退出清理；未查询或修改线上数据库。

本目录证明工具能够隔离并准确报告现有故障，不证明迁移链已修复。后续冲突修复和存量库采用继续关联 #728。
