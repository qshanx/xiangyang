# 服务器教材上传 CLI（#1051）

关联 #1051、#1047、#1050。阿磊已批准固定 CLI 方案并授权合并；本期采用现有管理员服务器维护通道。

入口：`node scripts/textbook-upload.mjs <preflight|upload|status|verify> --config /absolute/batch-config.json`。

这是现有服务器教材维护流程的固定封装，供 Agent、教材 Skill 或人工命令行调用。调用不启动应用服务，不重新识别教材，不运行代码 CI 或部署。工具源码变化仍要经过受影响的配置 CI。当前没有安装 MCP；以后可把这四个入口映射为 MCP 工具，共用同一执行器。

## 使用顺序

1. 从已阅读教材的批次准备不可变 `book-package.json`、原 PDF、资产文件和配置；不把教师修改或未确认识别结果混入原文。
2. `preflight`：本机验证包和每个文件，服务器验证实际数据库、年级/学科、操作人、既有候选、版本服务契约与文件清单。返回缺失文件和阶段。
3. `upload`：补传缺失文件，在服务器调用 `begin / resumeBuilding / writeArtifacts / promoteDocument`，最后严格读回。已就绪的同包只验证并返回原版本，传输文件数为 0。
4. `status` 查询权威阶段；`verify` 独立读回结构、正文、实体关系、逐页兼容投影和不可变原件。

每个命令在配置的 `receiptDirectory` 原子保存脱敏 JSON；生产私有批次也保存写入阶段和验证回执。连接、目标、哈希或版本冲突时返回非零退出码，修正具体原因后再次 `upload`。

## 本地配置

配置放在非 Git 批次目录。密码只从 `credentialsFile` 指定文件程序加载，配置里不写密码或数据库 URL；SSH 严格核验已知主机密钥。

```json
{
  "schemaVersion": 1,
  "serverHost": "47.104.247.126",
  "serverPort": 22,
  "serverUser": "root",
  "expectedDatabase": "xiangyang_db",
  "expectedDatabaseUser": "xiangyang_db",
  "credentialsFile": "/absolute/project/backend/.env.local",
  "packagePath": "./book-package.json",
  "sourcePath": "./original.pdf",
  "assetDirectory": "../",
  "receiptDirectory": "./upload-receipts",
  "packageSHA": "此处填写book-package.json的64位SHA256",
  "candidateName": "教材名称【结构候选·人工待核】",
  "actorId": 1,
  "idempotencyPrefix": "textbook-upload-v1"
}
```

相对路径按配置文件目录解析。`assetDirectory` 对应批次原始资产根；清单 `assets/source/page-001.png` 从该目录的 `source/page-001.png` 读取。需要的凭据字段是 `XIANGYANG_PROD_SSH_HOST/PORT/USER/PASSWORD`；只程序加载这些字段，不输出真实值。当前目标限定既有向阳服务器和数据库，不能把这个命令当任意 SSH/SQL 工具。

维护已有候选时增加 `targetDocumentId`。修订同一 PDF 的识别包时，用新的 `batchId/serverBatchRoot` 保存新包，`candidateBatchId` 保留原候选批次名，并指定 `targetDocumentId` 和当前精确 `expectedCurrentVersionRef`；新源 PDF、更换来源及已启用/有课程绑定的正式教材不走此候选维护入口。同包重放保留原 `idempotencyPrefix`；七上语文历史批次采用 `agent-chinese`，对应 KB154/Doc521，不能以默认前缀另建版本。

## 包契约

支持 `textbook-maintenance-v1` 与已落地的 `grade7-chinese-maintenance-v1`。字段：`sourceSHA / sourcePages / sourceSizeBytes / sourceFileName / batchId / serverBatchRoot / grade{id,code} / subject{id,code} / humanReview / retrievalMode / localBundleSHA / assetInventory / blocks / entities / relations / chunks / figures / issues / directory`。

- `serverBatchRoot` 精确为 `/data/xiangyang/private-learning-assets/textbook-batches/<sourceSHA>/<batchId>`。
- `humanReview=pending`、`retrievalMode=lexical`。不接收伪造审核或客户端向量。
- blocks 保留 `key/role/text/sourceRefs`；来源必须是同哈希有效物理页。entities/chunks 的 `blockKeys`、relations 的 `fromKey/toKey`、目录中的实体/图引用必须有效。
- directory 使用 `units[{unit,physicalStart,physicalEnd}] / sections[{key,unit,title,physicalPageStart,order,blockKeys,entityKeys,figureKeys}]`。当前适配器使用该单元/栏目契约；其他学科需按该册实际结构准备兼容清单，不能仅改学科名声称已验收。
- `assetInventory[{path,sha256,sizeBytes}]` 只接收 `assets/` 下普通文件。拒绝路径逃逸、清单外引用和存储锚点以下的符号链接。

## 稳定性与恢复边界

同源操作在服务器通过内核 `flock` 互斥；进程结束自动释放，冲突返回 `BOOK_UPLOAD_BUSY`。传输按文件成帧，每个文件在临时文件校验哈希并同步后才原子发布；中断保留已验证的完整文件，下次只补缺失文件。发生强制终止时 `.part-*` 可能留在私有批次，但不作为完整文件使用；没有自动删除未知资产。大文件在文件级续跑，不声称支持字节偏移续传。

新建根以数据库事务和批次标记防重复；版本使用原有幂等键、attempt、stateVersion 和 ready-pointer CAS。同包重放不写业务表。building 版本失败后以同一版本继续；receipt-bound 或 failed 版本拒绝裸接管。晋升与逐页兼容投影在同一事务提交；当前指针、候选状态、课程绑定或正文发生漂移时拒绝覆盖，原有版本保留。不会替用户自动归档候选或实施全库恢复。

完整包哈希保持原字节；读回仅 bbox 浮点数按 1e-6 PDF point 规范比较，正文、键、关系和页码不放宽。页覆盖、文件哈希和 JSON 合法性只证明传输/数据一致，不证明教材内容正确、真正逐页阅读或人工核准。

## 验证边界

`production_draft_data_verified` 表示服务器真实数据与不可变原件读回通过。页面、原 PDF HTTP 打开、语文关系展示、真实 AI 和向量分别报告，不能由该状态推导成功。七上语文原 PDF 网页入口已知仍有兼容问题（#1048），本工具不修改共享开关或应用代码。

定向测试覆盖文件中断、坏哈希、非法引用、并发拒绝、数据库编排的事务故障与同版本续跑；事务故障使用模拟 Store 及独立真实 PostgreSQL/来源存储检查，不冒充生产故障演练。生产验证使用已有 KB154/Doc521 的预检、同包重放和独立读回，不创建测试教材，也不主动制造生产数据库故障。


## 本期验收合同

问题：教材内容增改被重复识别、全包传输及应用发布拖慢，临时维护脚本写死教材且难以可靠重试。

用户路径：执行 Agent 或管理员准备本册已阅读产物和配置，运行预检、上传、查询与读回；同包重试沿用同一候选和版本。复用现有 DocumentVersioningService、不可变来源存储和知识库预览数据投影。本期不创建新的界面、MCP、数据库结构或学生发布路径。

| AC | 最低保证与受保护行为 | 验证合同、层级与失败判据 |
| --- | --- | --- |
| AC-01 | Skill默认先判断新增/修订/失败续跑；纯数据调用不触发应用CI/PR/构建/部署，复用仍有效原件与章节成果 | 对照Skill和执行入口；确认CLI四命令均不调用应用发布或识别。无效来源/正文证据不得复用；文档检查不等于教材内容验收 |
| AC-02 | 整理规范保留本册实际目录、正文/实体/图题/来源关系，原文、AI组织和人工复核区分；不把规范写成已有UI/多学科接口 | 核对结构阅读合同的字段、映射、学科调整、具体来源与后续页面验收步骤；检查链接及差异。仅交付规范；本文不验收页面AC |
| AC-03 | 预检锁定目标服务器/数据库、年级/学科、操作人、包/原件哈希、文件路径和引用；错误在教材写入前阻断 | 确定样本为合规小包及坏哈希/错库/越界/孤立引用样本；定向测试阻断负样本，生产既有Doc521预检回读正确身份和缺失清单。拒绝被当通过、开始写业务表后才发现已知坏输入均失败 |
| AC-04 | 上传按文件校验原子发布；同包幂等、同源互斥，失败仅补缺失文件；版本创建/失败回滚/同版本续跑通过原服务，修订以精确旧版本CAS保留旧代 | 文件中断测试验证完整文件保留、半文件不发布、重试仅补缺失；独立真实PostgreSQL和实际来源存储验证首建、晋升故障回滚、原generation续跑、重放、同源修订保留旧代。生产Doc521重放为原KB/版本、0教材文件传输；实际同册锁冲突与自动释放。重复根/代、错误正文覆盖、失败部分晋升均失败 |
| AC-05 | 只维护准确标记的未启用且无默认/版本级课程绑定的候选；保护教师正文与当前指针，保持人工pending，词法/向量不混称 | 权威候选状态、版本和正文读回；覆盖已启用、两类课程绑定、教师编辑、旧指针和runtime漂移拒绝。旧正文/绑定/学生事实被覆盖或隐式启用均失败 |
| AC-06 | 独立核对私有正文、结构、实体关系、逐页投影及不可变原件；回执脱敏且区分数据、页面、人工和模型效果 | 逐条正文直接比较及哈希、原件stream哈希、关系/键规范比较；损坏正文而存量hash未变时仍拒绝。真实Doc521的166页及结构读回。密码/URL泄漏、hash/计数冒称全文正确或ready冒称人工/网页/AI成功均失败 |

异常处理：返回非零退出码和明确错误码，保留仍有效文件与building版本；修正原因后同包再次upload。failed或receipt-bound版本、来源替换、正式启用教材及全库恢复不自动处理。数据库与文件失败证据和实际操作回执分别保存，不代写人工验收。

记录要求：给出精确提交/树、环境身份、输入哈希、命令和原始结果；生产只读/重放与独立测试库故障演练分开。每次实际代码变动执行相称的部分CI；日常教材调用不重新执行该CI。页面、全部学科、真实向量/模型及教材语义质量未完成项保留在Issue，不因合并关闭。

原始回归、源码SHA256及生产脱敏回执见 [上传验证证据](textbook-upload-evidence.md)。
