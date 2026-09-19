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

## 内容完整性试点（非官方 OmniDocBench 评分）

`node benchmark/scripts/check-page-evidence.mjs gold.json candidate.json result.json`

独立金标输入：`sourceHash`（原 PDF SHA-256）、`evidence`（原图复核证据说明）、`units`（每项有 `id`、完整 `text`、按顺序排列的物理页码 `pages`，从 1 开始）。候选输入：同一 `sourceHash`、`units`，每项 `id` 对应按阅读顺序排列的 `parts: [{page, text}]`。结果文件禁止覆盖。

以原图为依据建立知识单元，不能从待测解析结果复制答案。脚本只校验已提供的金标单元；未标注内容、图片关联、完整目录、线上回答均未验收。`evidence` 字段是来源声明，不是独立性证明，仍需复核原图和标注过程。

- 比较分块拼接后的完整内容，不要求知识点必须放在一个块中。
- 检查缺单元、缺跨页续文、顺序、页码、串册、重复标识和符号变化。
- 仅忽略空白，不删除标点、数学符号或上下标；严格转录匹配不用于评价问答释义。忽略空白不适合检验英文词界或代码缩进。
- `SAMPLE_PASS` 仅代表所标注样本通过；空金标为 `REVIEW_REQUIRED`；整本质量固定为 `NOT_EVALUATED`。
- `node --test benchmark/tests/*.test.mjs` 检验评测器本身，包括 8 种合成故障。它不是实际教材准确率。

接入路线参考 [OmniDocBench](https://github.com/opendatalab/OmniDocBench)：后续应保存逐页 `layout_dets`、`page_info`、版面坐标和关系标注，并固定上游版本运行官方指标。当前仅完成独立金标内容门禁与跨页试点，官方格式适配、官方评分及整册标注尚未接通，不能将本脚本结果称为 OmniDocBench 分数。公式故障检查只验证字符是否变化，不证明数学命题正确。
