# 七上数学结构包：来源与图形关系验证

关联 #1074。此记录对应提交 `a8e17ab772596f76703e9699298d326cc0165339`，执行 `backend/test/structured-textbook-package-v2.spec.ts` 得到 [原始 TAP](structured-textbook-package-v2.tap)：16 通过、0 失败、0 跳过。

该测试只使用合成两页正文与临时 JSON sidecar，不读取原教材或生产数据。它覆盖：物理页和 `sourcePageRef` 一致性、单页正文块、正文原文包含关系、课时完整正文块集合、题目页/正文块/知识点/图形绑定、审核目录锚定、待核知识点不进入 RAG，以及有直接正文块支撑的知识点标记为候选 RAG。

本次新增的反例验证知识点不能引用另一物理页、或未出现在其 `sourceBlockRefs` 的图形；此类输入固定以 `STRUCTURED_TEXTBOOK_PACKAGE_KNOWLEDGE_POINT_FIGURE_BLOCK_LINK` 失败关闭。合成包摘要为 2 个物理页、1 个课时、1 个正文块、可选 1 个知识点、无题卡；它用于校验结构合同，并不等于 210 页 V17 包的生产导入或人工复核。
