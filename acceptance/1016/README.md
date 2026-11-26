# 家长学习报告的日期与同刻分页验收

当前生产 `9897043c68b6cb4ee043cfdc86987d46cae06245`，代码树 `d1399c79edc997af7cac6d5354e89a552fd4601a`。同提交的可信 CI 证明覆盖后端，发布记录成功。[正式发布](https://github.com/qshanx/xiangyang/actions/runs/45739211148)

- 历史红绿验证证明，旧查询在 UTC 与 Asia/Shanghai 下会漏掉同一个跨午夜报告。修复后只返回目标上海业务日，同刻游标收齐 25 条，不重不漏。报告文本、发布状态、旧版本和家长授权保留。[原隔离数据库与纵向回执](https://github.com/qshanx/xiangyang/issues/1016#issuecomment-5956890117) · [修复合入及独立审查](https://github.com/qshanx/xiangyang/issues/1016#issuecomment-5991017614)
- 已发布提交的实际隔离 PostgreSQL 报告套件 38/38，零失败、零跳过。UTC、Asia/Shanghai 和 Asia/Kathmandu 都验证北京日界及同刻分页。纵向套件执行了 StudentService、恢复后的 worker、DOCX、家长 HTTP、旧版本和权限撤销。
- 证据源为现有运行 `20261126-092356-40999` 中的后端回执，已摘取实际独立报告进程运行的行号，排除普通进程的条件跳过。本次复核复用了正式回执。

[验收截图](local-ci-report.png) · [定向回执摘录](report-archive-receipt.txt) · [关联版本及范围](release-coverage.json)
