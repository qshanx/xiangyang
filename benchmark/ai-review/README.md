# 教材 Benchmark 独立 AI 复核

这套本机流程把“系统回答”和“独立裁判”分开：

1. 学生端 RAG 先回答问题，生成原始 Benchmark 报告；
2. `review_store.py import-report` 把问题、回答、来源和原 PDF 的哈希写入 SQLite；
3. 独立 Agent 只读取待复核记录与原 PDF，不读取原 Benchmark 金标；
4. Agent 给出 `PASS`、`FAIL` 或 `REVIEW`，并必须留下 PDF 页码和理由；
5. 复核结论写回 SQLite，供控制台或人工抽查。

数据库仅在本机：`benchmark/ai-review/benchmark-review.sqlite`。脚本和说明进入 Git；数据库、真实报告与证据仍被忽略。

## 试点命令

```bash
STORE=benchmark/ai-review/benchmark-review.sqlite
python3 benchmark/ai-review/review_store.py --database "$STORE" init

python3 benchmark/ai-review/review_store.py --database "$STORE" import-report \
  --suite benchmark/cases/2026-09-16-grade7-biology-upper/rag-quality-cases.json \
  --report benchmark/results/local-ui/<run>.json \
  --source-pdf /absolute/path/to/original.pdf \
  --run-id grade7-biology-upper-<run>

python3 benchmark/ai-review/review_store.py --database "$STORE" pending \
  --run-id grade7-biology-upper-<run>
```

复核 Agent 不得仅以系统回答或同一套 RAG 结果作为依据；结论必须能回到原 PDF 页码。

## 全教材候选问答队列

没有人工金标的教材可先运行统一提问，答案全部标记为 `PENDING_REVIEW`，不能作为通过结论：

```bash
node benchmark/ai-review/run-universal-candidates.mjs \
  --base-url http://127.0.0.1:3001 \
  --report benchmark/results/local-ui/universal-candidates.json

python3 benchmark/ai-review/review_store.py --database benchmark/ai-review/benchmark-review.sqlite \
  import-candidates --report benchmark/results/local-ui/universal-candidates.json \
  --batch-id universal-<timestamp>
```

审阅 Agent 通过 `pending-candidates --batch-id ...` 读取待判记录；它必须自己打开对应原 PDF，再把页码、结论和理由写回队列。

```bash
python3 benchmark/ai-review/review_store.py --database benchmark/ai-review/benchmark-review.sqlite \
  add-candidate-review --queue-id 12 --reviewer pdf-independent-agent --reviewer-kind agent \
  --source-pdf /absolute/path/to/original.pdf --verdict PASS --confidence 0.95 \
  --evidence-pages '[4,7]' --reasons '["目录与回答章节树一致"]'
```

## 本机自评（严格目录页码门槛）

`self_review_candidates.py` 使用系统记录的源文件 SHA-256 找回原 PDF，并逐项检查回答中的目录标题是否确实位于其声称的 PDF 物理页。只有 **全部** 目录项和页码均可定位时才会给出 `PASS`；原件缺失、OCR 不可读或仅部分匹配均为 `REVIEW`。

```bash
python3 benchmark/ai-review/self_review_candidates.py \
  --database benchmark/ai-review/benchmark-review.sqlite \
  --batch-id universal-2026-09-19 \
  --source-root /absolute/path/to/textbooks \
  --commit
```

若需重新运行同一位自评员的结论，使用 `--replace-own-reviews --commit`；该选项不会删除人工或其他 Agent 的复核记录。
