# 教材 RAG Benchmark

教材结构、正文分块、问答和溯源的验收方法及本机工具。

- [验收标准](TEST_PLAN.md)
- [执行步骤](RUNBOOK.md)
- [独立复核](ai-review/README.md)
- [现状评审与优化清单](REVIEW.md)
- [编码与线上交付验收流程](DELIVERY.md)
- [Agent 执行约定](AGENTS.md)
- [机器可读交付合同模板](contracts/delivery.example.json)
- [单册用例模板](cases/CASE_TEMPLATE.md)
- [结果模板](results/RESULT_TEMPLATE.md)

## GitHub 与部署

只上传标准、工具和模板。原教材、真实报告、SQLite 数据库和本机证据由 `.gitignore` 排除。

`benchmark/` 设置 `export-ignore`，不进入当前生产部署使用的 `git archive` 发布包。本次上传独立分支，不创建 release 标签、不调用部署。以后若改用完整 checkout 或 rsync 部署，必须保留同样的排除规则。

## 使用

这是项目内工具集，依赖 RUNBOOK 所列的 `backend/scripts` 及后端依赖。Python 工具需要 Python 3；PDF 自评需要 `pdfinfo` 和 `pdftotext`，教材根目录使用 `--source-root` 指定。

真实 API 测试会消耗模型额度；候选脚本会创建测试学生和会话。上传代码不会自动执行测试。

标题页码命中只能证明已列条目可定位，不能证明目录完整。请先查看 REVIEW.md，未覆盖项目必须标记待复核，不能视为整本验收通过。
