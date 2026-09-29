# 错题 AI 标签：本地验证与回填

关联 #905。当前阶段由 AI 从题图生成 1–3 个私有标签，不查询或写入知识点目录。标签仍为待确认，不代表课程知识点匹配或掌握结论。`uploadCoachCard.knowledgeTags.source` 区分 `ai` / `manual`；识别题干和学科保存在其中的 `recognizedQuestion`，仅用于错题本显示，不修改评分依据。

图片直接录入先保存原图并返回成功，后台识别。JSON 中的 `knowledgeTagRecognition=pending` 支持重启后扫描；每次至多处理 3 题。失败保留原图，可由已有识别接口或本地工具重试。当前后台互斥为单实例；多副本或中途重启可能重复模型调用，但版本比较阻止结果覆盖并发修改。正式多副本使用前需任务领取机制。

## 本地小批量工具

完整联调环境仍须通过 `bash scripts/local-staging.sh`，不能用此工具启动服务。工具不读取日常 `.env`，必须显式提供 `BACKFILL_DATABASE_URL`；只允许 `127.0.0.1` 的 `xiangyang_staging`、`xiangyang_regression` 或 `wrongbook_tags_test`，并再次查询实际数据库名。不得连接生产、使用生产代理或更名生产库绕过保护。

在 backend 目录运行（连接串通过环境注入，不提交到 Git）：

```sh
node -r ts-node/register src/learning-runtime/tools/backfill-wrong-question-ai-tags.ts --user-id 123 --ids 456,457
```

默认仅预览；确认测试记录范围后加 `--apply`。每次明确指定一个学生和最多 10 题，串行执行；失败停止，已保存结果保留，再次执行不会覆盖已有标签。调用模型需要本地测试配置中的可用官方识别模型及对应解密环境；此工具不覆盖启用的网关配置。

返回 `preserved` 表示保留已有结果；`needs-confirmation` 表示旧版已修订标签只有占位值且没有来源字段，无法判断是否人工修改，必须人工核对后从已有显式识别入口重试。不能将这些记录报告为已分类成功。

验证使用合成题图、独立 PostgreSQL、真实鉴权 HTTP 和模拟外部模型传输。不等同于真实模型质量验收或生产回填验收；生产数据本次不执行批量更新。
