# v0.2 方案评审记录

结论：v0.2 方向通过；补齐统一设计 v1 的实施约束后，允许编制执行计划。不是实现验收或外部复审通过。

固定核对版本：报告分支 3ba3c17a956c1dd81e4aae6a9bf5fd062bac6d72。源码工作区当次 git status 干净。未修改报告分支。

## 发现与处理
1. P1：contentHash 名称混淆。report-lifecycle.ts 在 makeFile 返回 file.sha256；private-report-files.ts 用此值检验 DOCX 字节。v1保留旧语义，新增 canonicalContentHash，禁止原地改语义。
2. P1：导出重试会重写主报告。report-worker.ts runOnce 每次调用 generate，store.publish 才持久化 content。v1增加受租约保护的候选冻结，重试复用候选。
3. P1：现有来源冻结是ID和fingerprint校验。report-source-reader.ts 31–96仍读取活消息；不能称完整 immutable snapshot。v1增加私有快照和素材哈希，保留授权检查。
4. Important：不受限Python导出无法仅凭哈希证明一致。v1首期用Pi可调用的块级布局工具和独立OOXML校验，不用固定章节模板；任意脚本留在实验。
5. Important：Docker internal网络并不独自证明宿主隔离。v1增加宿主访问封禁和Linux目标负测；调度器不持有通用socket。

## 可复用证据
ReportContent支持动态section kind=other；PrismaReportStore拥有requestKey唯一约束、数据库锁、attempt和lease检查以及baseVersion发布CAS；PrivateReportFiles临时写入、fsync、独占安装、重读哈希；现有图像读取以已发布DOCX为稳定来源。上述是源码检查，不等于新服务运行验证。

## 审查边界
未使用其他任务的作者自评代替本次检查。未核验服务器实际DeepSeek凭据或路由。未启动Docker、数据库、CI。v1新增能力均为计划工作，不声称已实现。
