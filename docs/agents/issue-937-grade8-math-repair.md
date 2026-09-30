# 八上数学复核修复边界（关联 #937）

## 代码修复

历史引导脚本写入的固定正文“本课历史教材 RAG 的学习主题，用于定位学习轮次和可保存答题卡。”只是定位说明。复核服务统一把该文字（忽略空白）视为缺少可复核正文：

- 列表计入 missingBody；详情 bodyState=missing、canPass=false，仍返回原 description 以便审查。
- “通过”操作在预检查及写入事务内均拒绝占位说明。
- 旧占位正文即使已有相同哈希的 pass，也展示 needs_re_review；不删除原审计事件。
- 正常短正文不按长度屏蔽；有问题/待复核仍可记录。
- 这是已知占位文本过滤，不是自动判断所有教学正文完整或正确的 AI 评分器。

## 教材数据状态

依据 2026-09-27T11:16:01Z 生产快照只读盘点，非当前生产查询：课程 58、KB 56 有 5 章、18 课时、18 知识点；18 条 description 均为上述占位说明，实质正文覆盖 0/18，active 小节绑定 0/18。

本地 PDF 与旧文档 391/392 同 SHA-256：`aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7`，188 页。Markdown 与文档 413 同 SHA-256：`d86e4c57615e857b94d4bd89ec8535ae76f95b733e2272a7e25d94bc7b3d6059`。三份文档 currentReadyVersionId 均空，不能从旧 chunk_status 推断新版本已 ready。

## 原图核准的页码修正候选

仅用于下一次同 SHA 原书版本构建，尚未写入数据库；不得直接把旧 section ID 当成 sectionVersionRef。

| 课时 | 小节 | 旧 section ID | 旧物理页 | 原图核准物理页 | 印刷页 |
|---|---|---|---|---|---|
|589|1-1 因式分解|1035|3|4|2|
|602|4-1 图形的平移|1045|93|94|92|

2026-09-29 对原 PDF 的物理 4、94 页分别渲染并目视核对标题和印刷页码；原图证据保留在本机 `/private/tmp/937-grade8-p4.png` 与 `/private/tmp/937-grade8-p94.png`。两页均清楚显示小节“1”的标题。18 个小节完整清单和一个课时的五项正文候选见 [Issue 原始盘点](https://github.com/qshanx/xiangyang/issues/937#issuecomment-5891762893)。其他小节不得仅凭固定页差自动认定已核准。

## 正文候选与后续安全步骤

课时 590“提公因式法”已有五个待人工复核候选：公因式含义、提公因式与常数项 1、负因式变号、多项式整体公因式、统一相反因式。原书物理 7–11 页已逐页目视检查，候选正文和具体页码已记录上述 Issue。未确认图片绑定、未提供练习的原书答案，其他 17 课时正文未完成。

1. 在独立环境取得当前课程/来源快照，不恢复或修改共享 staging。
2. 使用既有版本化教材导入流程建立同 SHA 不可变 PDF 来源及经过核验的小节；不要继续使用旧根路径充当 ready 来源。
3. 获得真实 versionRef/sectionVersionRef 后生成精确绑定计划，复查版别、页码和课程归属。
4. 人工逐点确认正文与版本后，才能调用已有 reviewed catalog 受控写入。旧文档 467 的 approved 清单不能迁移到 392/413 或新版本。
5. 数据迁移及学生发布另走验收授权；本次代码修复不写生产、不发布、不代写 /accept。

本文件与代码测试通过都不是整本教材人工验收通过证明。

## 2026-09-30 原位发布切片补充

`manifest-import.json` 中 `review.status=approved` 的语义是 188 个物理页完成页序、目录/小节边界、章节归属和高风险 OCR 页核对（`checkedPageNumbers=1…188`，`failedPageNumbers=[]`）；它**不代表 18 个知识点正文已人工逐点验收**。导入产物明确标记 `parserVersion=codex-page-reviewed-textbook/v1`，页元数据仍记录 `knowledgePointReviewStatus=pending`。知识点人工复核继续在上线后进行，不伪装为已完成。

最小发布路径：管理端 `/knowledge-admin/:kbId/documents/verified-import` 可以传入 `targetDocumentId`；后端要求目标是该知识库中的 PDF 根文档，且根文档 SHA-256 与上传源及 manifest 中声明的 SHA-256 三者完全相同。成功复用旧文档根，在版本化流水线完成质量/向量门禁后原子切换 ready 指针；旧版本及 legacy chunk 不删除。失败时旧 ready 指针不动。生产代码仅对 `codex-page-reviewed-textbook/v1`、版本源 SHA 与文档根 SHA 均匹配批准 SHA 的目标文档自动切读新版本；这条固定 SHA 规则不依赖 `DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS`，也不会被清空该变量关闭。回退该文档须恢复不含此规则的旧二进制（或发布移除映射的代码）；若需恢复到旧 version pointer，当前尚无专用管理 API，发布负责人必须事先记录并执行核对过的恢复步骤，不能声称已有一键回滚。

服务器发布后可使用无 TypeScript 开发依赖的 CLI：`node scripts/import-verified-textbook.cjs --knowledge-base-id <已核实KB ID> --target-document-id <已核实原 PDF 文档 ID> --source <PDF路径> --manifest <JSON路径>`。它运行发布包内 `dist` 服务并复用同一导入校验；目标 ID、知识库归属和 PDF SHA 不匹配会在版本写入前拒绝。旧 TS 入口也接受 `--target-document-id`，供保留开发依赖的环境调用。目标生产 KB/doc ID 与旧指针/备份仍须发布负责人从目标生产库只读核实。

课程建课服务已取消对八上数学教材名的“仅作格式参照”硬编码拦截；仍要求七/八年级数学或英语及至少一个有目录的 ready 来源。生产 KB/doc ID、当前 ready version、备份点必须从目标生产库只读核实，不可用 staging 的 392 或历史快照中的 467 替代。`scripts/textbook-promotion-preflight.mjs` 在当前仓库版本不存在，因此不能据此声称完成其环境隔离校验。
