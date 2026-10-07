# #984 七上数学教材候选复核：当前脱敏验收证据

关联 #984。本证据包对应隔离教师复核路径；不含教材正文、OCR 原文、原书页、候选具体内容、运行地址、账号或鉴权信息。

## 当前版本和证据边界

- **教师复核、权限、浏览器矩阵与会话连续性：** 在 `947bfbed09acce43f1acf78b105e93ffa9e6228a` 的隔离 staging 实测。四段候选、三角形结构、原书定位、当前激活角色读取边界、五种视口和受保护写侧均为该次执行的读回。
- **四段提交后资源断开恢复：** 在 `8de2fe4cd0f2de6a172b54ad0a97d1af87cab753` 的隔离私有文件系统实测；该提交是当前运行版本的祖先。此场景不能替代教材人工复核。
- **三角形回执恢复：** 在 `013857bb8adfb2dab187bb221c489957842b31c6` 的隔离私有文件系统采集；该提交也是当前运行版本的祖先，覆盖回执建立和回执删除两个失败窗口。
- **共享 PDF 的完成回滚重试：** 在 `dc51ed5cf7b76e2868d2a25f14ddbdf8af303667` 的一次性私有文件系统实测。当前四段导入器经存储适配器写入后，完整的第二候选仅共享 PDF、使用不同 manifest 身份，并经真实 `readPrivateStructureCandidate` 读回；回滚保留共享 PDF、删除本次 manifest，并由同一 receipt/backup 零写入重试。没有连接应用或生产数据库。

任何结论都不证明 OCR 正确率、知识点教学质量、教材完整性、人工审核通过、学生可见性或生产环境状态。

## 当前证据入口

- [覆盖读回](readback-coverage.redacted.json)：四段的固定输入合同、来源页、顺序承诺、候选状态、当前激活角色读取边界和前后快照。四段均为 `pending_human_review`，题目均 `scoreable:false`；正式/RAG 19 项、私有 sidecar 和 83 项学习/AI 教练/练习/词汇受保护写侧的 `{rowCount,rowSetDigest}` 前后相同。
- [浏览器像素遮蔽清单](visual-capture-manifest.redacted.json)：当前版本的 16 张真实浏览器截图派生物，采用逐区域不透明像素遮蔽，不裁剪、不缩放、不重绘布局。每个 320、390、430、1024、1440 宽度都保留“切换候选”和“刷新详情”两张；1024 与 1440 另保留 OCR 展开和原书来源同屏的遮蔽图；1440 另保留三角形的知识点聚焦、全节、来源页切换和 PDF 打开四个状态。原始截图只留在私有临时目录。
- [浏览器矩阵独立读回](current-browser-matrix-readback.redacted.json)：独立核对 16 张遮蔽 PNG 的哈希和文件块，其中 12 张覆盖五种宽度的矩阵，4 张覆盖三角形结构流程；确认五种宽度均完成切换、刷新与重载；同一临时多角色账号完成实际 UI 退出重进和 `admin_super → admin_authorized → admin_super` 切换，每一阶段 API 与 DOM 都读回人工复核状态及不可评分。
- [四段恢复账本](recovery-steps.redacted.json) 与 [恢复读回](recovery-readback.redacted.json)：注入“提交已持久化后 `disconnect` 失败”，确认 marker、四个 sidecar、receipt、backup 和本次创建素材均保留；同一 receipt/backup 恢复后，四段回到导入前状态，重试为 `fileWrites=0`、`databaseWrites=0`。
- [三角形恢复账本](triangle-recovery-steps.redacted.json)：回执建立失败和回执删除失败均保持失败关闭；半素材状态拒绝恢复，补齐同一 receipt 条件后才清理，重试零写入。
- [共享 PDF 回滚读回](shared-asset-recovery-steps.redacted.json)：真实临时私有文件系统依次读回当前 sidecar、共同 marker、receipt、backup、recovery、共享 PDF、当前 manifest 和候选引用关系。第二候选是完整结构化 envelope，经过真实读取器接受；它只共享 PDF、其 manifest 身份不同。完成回滚后四个当前 sidecar 与 marker 均不存在、receipt/backup 保留、recovery 已清理；PDF 仍被第二候选引用而保留，本次 manifest 无引用而删除；使用相同 backup/receipt 重试为 `fileWrites=0`、`databaseWrites=0`。红线账本不含路径、源哈希、教材正文、候选内容或原始素材。
- [顶层清单](screenshot-manifest.redacted.json)：绑定上述当前证据的运行版本、文件摘要和适用范围。

## 当前可复核结论

| 验收面 | 当前脱敏证据所证明的范围 |
|---|---|
| 四段回顾候选 | `1-6`、`2-5`、`3-4`、`5-4` 分别绑定原书物理页 46、75、97、158；内容块/题目为 7/7、5/5、5/5、5/5，顺序由固定整包合同和运行时 `orderAndRelationDigest` 共同约束。 |
| 人工复核边界 | 全部保持 `pending_human_review` 且不可评分；没有写入正式知识点、题库、知识库、RAG、AI 教练或学生侧。 |
| 浏览器矩阵和会话连续性 | 五种宽度各自完成候选切换、详情刷新和重载；1024 与 1440 下 OCR 展开和原书来源同时可见；1440 下三角形完成知识点聚焦、全节、来源页切换和 PDF 打开。同一临时多角色账号实际退出重进后，再从 `admin_super` 切到 `admin_authorized` 并切回；每个阶段 API 与 DOM 都读回候选人工复核且 `scoreable:false`。 |
| 当前激活角色和受保护写侧 | 有效复核角色可读取全部四段；无全局权限或无对应知识库授权的有效角色保持拒绝。正式/RAG 19 项、私有 sidecar 和 83 项受保护写侧在读回前后均相同；浏览器仅允许读取、登录和临时角色切换请求，临时鉴权夹具已清理。 |
| 失败关闭与续跑 | 四段任一 sidecar 不完整时整组隐藏；提交后的清理失败可由同一回执恢复；真实读取器接受的另一完整候选共享 PDF 时保留 PDF，而本次无引用 manifest 删除且同回执重试零写入；三角形的两个回执失败窗口均不暴露半套候选。 |

## 历史材料

`readback.redacted.json`、`visuals/final-3dfec66e/`、`visuals/final-3dfec66e-pixel-mask/`、`visuals/final-013857bb-pixel-mask/` 及早期布局图均保留其原始历史身份，只用于追溯早期方案，不能作为当前授权、浏览器、快照或恢复结论的依据。

原始教材页、OCR 和未遮蔽截图不进入 Git。人工验收人仍需逐条对照原书确认 OCR、知识点归属、题目边界、图文关系和教学解释，才可另行决定是否进入正式知识库或学生侧。
