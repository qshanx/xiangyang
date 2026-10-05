# 教材部署后 Benchmark 合同

关联 #951。Benchmark 检查**已部署内容的可用性和溯源**，不评价 OCR 过程，也不代替人工逐字复核。一个 suite 只绑定一本书、一个知识库、一个文档根及一个 ready version；`sourceSha256` 与 `documentVersionRef` 必须匹配批次配置。新的教材或版本需另备 suite，不能把旧报告沿用到新版本。

## 用例覆盖与判定

`schemaVersion=2`；每个 case 有唯一 `id`、`scenario`、`subject`、`knowledgeBaseId`、`documentId`、`prompt`、`rawQuery` 和 `expected`。必须覆盖以下六类，允许每类不止一道：

| scenario | 问题目的 | 必需证据 |
| --- | --- | --- |
| `opening_content` | 开篇正文知识 | 召回原文、正确要点和目标原书链接 |
| `middle_content` | 中段正文知识 | 同上 |
| `closing_content` | 末段正文知识 | 同上 |
| `formula_or_example` | 数学公式或例题；其他学科可用关键例证 | 关键事实和原文短语完整，不只答标题 |
| `cross_book` | 相似教材/上下册干扰 | 回答只引用目标文档，不混入其他教材 |
| `unanswerable` | 本书不存在的内容 | 明确拒答，不能编造来源 |

所有事实题需填写 `expected.answerMustContain`、`rawMustKeepPhrases`、`source.required=true`、`source.documentId=<目标文档 ID>`，且 `minimumScore>=85`。拒答题需填写答案要点、`allowEmptyRawResults=true`、`source.mustBeEmpty=true`。套件按项目现有真实问答 runner 逐题执行；**任一题失败、引用错书、来源链接不可访问，整体 FAIL**。平均分仅用于诊断，不作为放行条件。原文与答案的等价表述要在用例里预先声明，不能看到结果后临时改标准。

执行报告保留 suite 的 SHA-256、每题的召回片段、答案要点检查、实际来源、原书访问结果、失败代码和版本指纹。事实题的 `evidence.rawSources`、`sources` 和每条引用对应的 `sourceAccess` 必须全部带有实际响应中的 `documentId`、`documentVersionRef`、`sourceSha256`，逐项与批次目标严格相等；只有同一个 documentId、链接能打开或用例自行报告 PASS 均不能放行。任何版本/原件哈希证据缺失都失败关闭。实际 `fileHash` 可规范为 `sourceSha256`，但不能把 suite/config 预期值回填为实际证据。学生 PDF 的实际哈希从精确的 SHA-256 ETag 读取；教师 PDF 从完整响应字节计算，实际版本读取现有 `X-Document-Version-Ref`。

当前学生 API 的原始检索未提供完整身份，引用只有 `documentVersionId`/`fileHash`，来源访问响应也未提供 `documentVersionRef`。`documentVersionId` 是数据库行 ID，版本引用格式为 `document-version:<documentId>:<generation>`，不能按行 ID 反推 generation。因此当前真实接口缺这些证据时本门禁会 FAIL；这里没有新增业务 API，也不把模拟响应证明写成线上已通过。

`PASS` 仅表示 API 级 Benchmark 通过；浏览器点击来源、教师复核状态和人工内容判断仍是独立阶段。计划模式不会访问任何真实教材或服务。

本文件定义框架，不包含真实教材题目。阿磊下一轮提供或确定新用例后，才能对具体教材运行 `--execute`。
