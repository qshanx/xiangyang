# 教材 RAG 自动验收系统

## 目标

不通过 Computer Use 点击页面，直接调用与学生端相同的公开 API，对教材检索、AI 回答和原文溯源进行可重复验收。

## 验收链路

1. 创建全新学生会话并选中指定知识库。
2. 调用 `/api/student-v2/sessions/:id/query` 检查原始检索块。
3. 调用 `/api/student-v2/sessions/:id/messages` 获取真实 AI 回答。
4. 校验章节范围、跨页断块、串章、教材要点和来源。
5. 获取短期原文链接，校验 PDF Range、Content-Type 和文件 ETag。
6. 输出 0–100 分及失败证据。

## 评分

- API 完整性：10 分。
- 检索与分块完整性：30 分。
- AI 回答的教材要点：30 分。
- 教材溯源与原文链接：30 分。

默认 85 分通过。出现以下任一情况时为硬失败，总分必须低于通过线：

- 原文短语被拆到不同 chunk 或未入库。
- 章节 chunk 范围反向。
- 检索结果混入不允许的章节。
- 回答引用了错误教材/小节。
- 原文链接无法访问或文件哈希不匹配。

## 运行

先预览，不发起 API 请求：

```bash
cd backend
npm run rag:quality -- --cases test/fixtures/textbook-rag-quality-cases.json
```

使用临时学生账号执行云端试点：

```bash
cd backend
npm run rag:quality -- \
  --execute \
  --ephemeral-student \
  --base-url http://120.26.87.62:8081 \
  --cases test/fixtures/textbook-rag-quality-cases.json \
  --report reports/evidence/rag-quality/geo-458.json
```

验收账号也可通过环境变量传入：

- `XIANGYANG_ACCEPTANCE_TOKEN`
- 或 `XIANGYANG_ACCEPTANCE_USERNAME` + `XIANGYANG_ACCEPTANCE_PASSWORD`

禁止把 Token 和密码放在命令行。报告在写入前会脱敏 Token、Authorization、JWT 和原文 ticket。

## 新增教材用例

在 JSON 的 `cases` 中新增：

- 学科、知识库 ID、教材 documentId。
- 真实学生问题和原始检索问题。
- 从教材原文独立整理的 `answerMustContain` 和 `rawMustKeepPhrases`。
- 允许的章节、正确来源 documentId/sectionCode 和通过分。

预期值必须来自原 PDF 或人工确认的金标，不能从现有知识库回答反向生成。
