# Pi Docker 报告服务统一设计 v1

关联 #936。2026-09-29。替代本文件旧版；方案评审通过，可进入执行计划，非代码验收、非生产发布批准记录。

## 评审依据与结论
评审对象为 Issue 评论 5888595184 的 v0.2，结合报告分支固定提交 `3ba3c17a956c1dd81e4aae6a9bf5fd062bac6d72` 阅读代码。此次为本任务技术评审，不冒充外部评审者再次批准。没有运行或宣称通过新的业务测试。

|意见|结论|代码证据与必要调整|
|---|---|---|
|复用一份主报告数据|接受，有增量|`public/v1/learning-report.interface.ts` 已有 ReportContent v1、动态 sections、items、段落/表格/图片及行内公式；块没有稳定 ID，用冻结内容中的 sectionId/itemId/blockIndex 派生 blockRef，不重建内容 schema。|
|Pi 自主组织与排版|接受，收窄首期执行方式|生产首期使用按 blockRef 的文档工具与允许的布局参数，由 Pi 决定版式；不允许布局阶段自由改写正文。任意 Python 生成方式仅保留在隔离实验，待 OOXML 校验覆盖后再评审扩大。不是固定八章模板，也不新增 renderer 微服务。|
|复用任务、重试、发布|接受，有缺口|`report-worker.ts` 目前每次 claim 都 generate；`prisma-report-store.ts` 的 content 到 publish 才保存。新增冻结候选内容，导出重试复用它。claim/heartbeat/publish 已检查 attempt 和有效 lease，继续复用。|
|隔离与固定 DeepSeek|接受，待实测|网关 `sanitizeRequestBody` 透传 tools 等字段是代码证据，不是实际兼容性证明；domestic 默认 coach-main=qwen-plus，Pi 需独立 DeepSeek 路由。|

原 v0.2 单独作为执行文件仍不够具体；以下 v1 解决这些缺口后设计层面通过。发布条件仍未满足。

## 目标与非目标
用户在既有 AI 教练请求报告；后端冻结学习材料；Pi 使用公共 DeepSeek 自主组织内容和布局；学生与获授权家长读取同版正文、下载 Word。容器服务先做本地验证，再正式发布。
不固定章节、不照抄样稿学生数据、不替换全部聊天、不再造家长权限/报告版本、不引入付费订阅、不自动关闭 Issue。另一个报告任务仍拥有既有模块；集成前核对其最新稳定提交，在一个集成工作区串行修改。

## 唯一权威与哈希
业务 PostgreSQL 继续拥有 reportId/version、候选内容、来源快照、发布指针、租约、已读和权限。
关键更正：旧 `LearningReportVersion.contentHash` 在 `report-lifecycle.ts` 接收 `file.sha256`，实际上是 DOCX 字节哈希，且用于原图读取校验。保留此字段兼容意义；新增 `canonicalContentHash` 标识规范 JSON 正文，manifest 中将旧值明确叫 docxHash。禁止不迁移就改变旧字段意义。
新增版本候选字段 `canonicalContentHash`、`sourceSnapshot`、`sourceSnapshotHash`、`assetManifest`、`artifactManifest`（可空兼容旧数据）；content 已存在，冻结时写入但 publishedAt 保持空。来源快照保存实际消息内容及精确素材引用；现有 ID+fingerprint 是变更检测，不能称持久化完整快照。后端授权读取素材、保存私有不可变副本及 SHA256，WebP 转换时同时记录原始和导出字节哈希；容器只得到必要副本。
canonical JSON 对对象键排序，保留数组顺序和文字，不合并空白或改数学符号。blockRef 为 `sectionId/itemId/index`，仅在对应 canonicalContentHash 范围稳定。

## 两阶段接口合同
HTTP 仅后端使用，callerId 来自服务认证；UUID/枚举/体积白名单验证，不接受宿主路径、命令、镜像或任意 URL。内部执行任务 ID 与业务报告 ID 分开。

内容阶段示例（source.messages 为实际冻结正文，下面为合成样本）：
```json
{"taskId":"job-uuid:attempt-1:content","phase":"content","reportId":"report-uuid","reportVersion":1,"attempt":1,"sourceSnapshotHash":"64位sha256","instruction":"整理今天学习情况","source":{"messages":[{"id":1,"sequence":1,"role":"user","content":"分数加法需要先通分"}],"assetIds":[],"limitations":[]}}
```
`POST /v1/report-jobs` → 202 `{jobId,status:"queued"}`；重复同 callerId/taskId 和 inputHash 返回原 jobId，不同 hash 返回 409。服务计算 inputHash，包含 phase、版本、attempt、源/内容哈希、指令、固定模型与协议版本。
`GET /v1/report-jobs/:jobId` → `{status:"succeeded",result:{content:ReportContent,executionManifest}}`。后端复用来源/范围/题答校验后，以有效 lease+attempt 原子写入候选 content 和 canonicalContentHash。不得提前让家长读取候选。

导出阶段：
```json
{"taskId":"job-uuid:attempt-1:layout","phase":"layout","reportId":"report-uuid","reportVersion":1,"attempt":1,"canonicalContentHash":"64位sha256","content":{"schemaVersion":1,"title":"今日复习","learnerName":"测试学生","scope":{"sessionId":1,"cutoffSequence":1,"subjects":[],"from":null,"to":null},"sections":[{"id":"s1","title":"复习重点","kind":"other","subject":null,"items":[{"id":"i1","title":"复习重点","basis":"observed","evidenceRefs":["chat-message:1"],"questionIds":[],"answerFor":[],"blocks":[{"kind":"paragraph","content":[{"kind":"text","text":"分数加法需要先通分。"}]}]}]}],"limitations":[]},"assets":[]}
```
真实请求的哈希必须匹配后端冻结内容。成功结果返回受认证下载路径以及 `canonicalContentHash,docxHash,generatorImageDigest,layoutToolVersion,modelAlias,resolvedModel,attempt,sourceSnapshotHash`；不得凭 manifest 自述接受正文一致。
Pi 内容阶段可调用提交结构工具；导出阶段只看到冻结内容及允许的文档布局工具，不再看到原始聊天。工具提供章节/块渲染、分页、字号(10–24pt正文)、表宽、边距和图片尺寸等参数；不接受新增正文、HTML、Python、shell。章节顺序沿用冻结内容，不能在导出时改语义顺序。模型可规划工具动作，固定工具实现复用现有 docx writer，产物在容器外验证。

## 可验证一致性及盲区
可信校验器从冻结内容生成预期的有序语义序列，独立读取最终 DOCX 的 OOXML，核对标题、learnerName、limitations、段落、表格单元格、题答关联和块覆盖。工具生成的 blockRef 标记只是定位线索，仍比较实际文字和结构；重复、缺失、多余文字均拒绝。仅允许明确的同名 item 标题省略、工具生成页码与目录，首期不启用目录和任意页眉文字以缩小校验面。
图片比对实际 embedded bytes 的导出哈希、关系指向和 alt；拒绝 external relationships、宏、嵌入对象、altChunk、文本框、批注/修订和未支持部件。公式使用现有支持子集，比较解析得到的数学 AST；无法解析即失败，不能只比纯文本。
限制 ZIP 展开量、文件数、压缩比，XML 禁止 DTD/外部实体。拒绝隐藏文字、白字、零字号、不可见对象等不在布局工具允许范围内的样式。布局工具限制图片不裁剪、表格不固定高度、正文不浮动，避免内容存在但不可见。
程序能证明支持子集内的内容对应及结构安全，不能证明学习结论正确或所有 Word 客户端视觉一致；真实材料人工复核、全页渲染/Word 打印预览仍是独立验收。未知结构明确报 unsupported_docx_structure，不降级为通过。

## 状态、恢复与原子点
复用业务 collecting/rendering/completed/failed 和 claim attempt。候选为空：生成并校验，CAS 冻结；候选存在：跳过内容模型，只导出。同一次业务 retry 不分配新 reportVersion；用户改变要求才新建版本。
冻结 CAS 检查 jobId+attempt+未过期 lease+候选为空；已有候选只能读取不能覆盖。发布顺序：临时产物→独立校验→私有文件原子落盘与重读哈希→事务锁报告与任务→确认有效 attempt/lease、baseVersion、候选哈希→更新产物及发布指针→completed。事务失败遗留文件由现有清理规则延迟处理；旧版始终可读。
内部服务单实例 SQLite WAL 只持有执行记录，UNIQUE(callerId,taskId)，并保存 inputHash、phase、状态、容器ID、manifest及脱敏错误。启动时认领事务原子更新 queued→running；重启先终止/确认旧受管容器再标失败，旧进程不可 finalize。新的业务 attempt 使用新内部 taskId。内部 succeeded 只说明执行完成，不能触发家长发布。产物和输入保留24小时；有效运行和尚未提取任务不清理；超期 GET 返回 expired，由业务按候选重建导出。

## 容器与网络
HTTP 调度器无通用 Docker socket；宿主固定 launcher 通过权限受限 Unix socket 提供 start/kill/status，只接受预先创建的 job UUID。固定镜像 digest、entrypoint、挂载路径、网络、uid和资源参数；拒绝 symlink、任意宿主路径及调用方配置。执行容器无 socket、密钥和数据库连接。
首期并发1；每阶段最长180秒、内存1GiB、CPU1、PID64、输入8MiB、DOCX20MiB、展开100MiB、最多40次工具动作和合计32000输出token。超限失败，不静默截断材料。资源值为初始运维默认，不是新增付费授权。
每任务独立 internal network，只连接执行器与受控模型代理；代理另连外网，固定 DeepSeek 路由、禁重定向、限请求大小/轮次/并发，不提供任意转发。网桥对宿主访问另用实际防火墙/运行时策略封禁并测试，不能仅靠 internal 标志宣称安全。Linux目标环境必须重做网络负测；本机虚拟机成功不等同服务器成功。rootless 可用则使用；不可用不自动放宽边界，保留固定 launcher 和负测门禁。
公共 DeepSeek 端点和实际模型上线前只读核实，服务端凭据注入代理；不复制本机 auth.json，不改现有 qwen 默认路由。服务认证不得借用上游密钥。

## 分阶段与放行
A：冻结数据/布局工具/内容校验；B：本地 Docker+真实公共 DeepSeek；C：接入 #936 学生家长路径；D：精确 SHA 正式发布。每阶段单独验收，不能把 A/B 称为上线。
必须通过：恶意素材不越权；增一句建议/删题/换图/改公式/隐藏字被拒；同请求幂等不同输入409；导出失败重试不再生成正文；旧attempt迟到拒绝；重启和崩溃不误发布；长对话、跨天素材、撤权、历史版本、移动端及Word打印预览。
已有本地 Pi0.85.1+DeepSeek 样本只证明裸机生成能力。当前无 Docker、网关、服务器或产品专项成功证据。正式 CI 遵守仓库自动规划和已有次数限制；不足以覆盖最终提交时明确阻断，不复用旧证明。发布前提供精确版本和真实结果，遵守既有发布审批。
