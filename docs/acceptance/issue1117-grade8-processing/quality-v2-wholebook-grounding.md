# AC-13 整册 AI 整理依据复读

- 校验脚本：`backend/scripts/verify-textbook-quality-grounding.ts`
- 脚本 SHA256：`6265e7c39f386022a5d93db151e97eb20dd52e001cf746533a42384a2f7d34b9`
- 输入：固定八上 native-v3 批次的 `import-manifest.json`、`book-package.v3.json`、`question-cards.v3.json`
- 操作：经正式 `VerifiedTextbookImportService` 解码，同一 `DocumentVersionArtifactCompiler` 编译，再在实际 RAG blocks 中逐个解析 AI 整理知识点的 `sourceBlockRefs`；不读取 PDF、不 OCR、不输出教材正文或块键。
- 命令：`cd backend && node --require ts-node/register scripts/verify-textbook-quality-grounding.ts <manifest> <book-package> <question-cards>`
- 退出码：`0`

原始输出：

```json
{"schemaVersion":"textbook-quality-grounding-verification/v1","sourceHash":"aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7","bookPackageSha256":"5a25cb75d65db80838f03b90368b5f54874d6159e339f6fd785e506480cd0fa2","questionCardsSha256":"5439e65ece3eee742086c4b6b09936f2569559ee2bd677d65b5789a0bca6e642","manifestSha256":"2b20febd61dc4597f32c0adb6550324e7c323d354a632bb94db7dc91f5da4abe","ragBlocks":165,"expectedKnowledgePoints":79,"aiDerivedSummaries":79,"fullyGrounded":79,"missingGrounding":0,"result":"passed"}
```

该结果证明当前固定包的 79 个 AI 整理知识点均能在同一候选版本的实际 RAG blocks 中解析受信原书依据；不证明生产模型会批准、不构成人工核准，生产结果属于 AC-14。
