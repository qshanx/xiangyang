# #1145 合并前专项证据

2026-11-01，本地独立 worktree `/private/tmp/xiangyang-1145-review`。
命令：`bash scripts/local-ci.sh --check browser-postgres`。
原始报告：`.runtime/local-ci/20261101-122510-58345`，该目录保留在实施机器；本文件为去除无关日志后的可审阅验收摘录，不是发布证明。

被测测试 SHA256：`a99a9435ff235d62d0052e83f2d9adbbc50c998ec2ef69bf470e9d66cfaeb6c6`（`backend/test/photo-page-agent.browser.postgres.integration.spec.ts`）；共享契约 SHA256：`4d1ff733fc484903ab8ebfa4144fc84d09353af12716d20c4af722301618c6a8`。

环境：真实 Vue/Chrome、Nest Controller、业务 owner、隔离 PostgreSQL；身份、试卷及上游模型响应是合成夹具，无生产账号/教材/学生数据。

执行后原始 TAP 摘录：

```text
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
# tests 2
# pass 2
# fail 0
# skipped 0
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
# mixed ready/uncertain pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
# tests 1
# pass 1
# fail 0
# skipped 0
```

本轮全部走完的断言及动作（见同哈希测试源码）：

- garden 320/390/430/1024/1440、smart-blue 390/1440：实际上传、键盘修改保存、刷新回读、收录及错题详情/辅导原图恢复；另有两端框选单题保护。
- garden 1440：第1题成功收录后，明确在收藏 HTTP 入口注入一次503；显示合成失败后刷新，权威回读第1题仍 collected、第2题仍 selected 且未收藏；点击继续核对剩余2题，只提交1道后完成。既存错题不重复。
- 同场景第2题人工保留 pending 判定，以收藏写入；列表原判定、数据库收藏数=1、WrongQuestion 无增加、原请求重放、异用户列表/辅导会话拒绝均断言。
- 从收藏列表进入辅导，浏览器实际加载原图100×140，源图接口字节与原上传相同；发送“收藏辅导恢复验证”，受控 Provider 请求断言含 originalVerdict/pending，响应落库后刷新，原消息仍显示，仍为同会话。
- 收藏与错题同时收录同题，两个实际 HTTP 请求并发，成功数=1，数据库及 GET 重读总记录数=1；旧记录及归属保持。

截图直接来自上述实际浏览器，不是设计图：

![320px核对](review-320.png)
![1440px核对](review-1440.png)
![待判断收藏辅导刷新恢复](pending-favorite-coach.png)

历史失败闭环：早期迁移脚本漏登记已补；本轮补测最初停在刷新后的收录结果页，证据显示已加入1题/继续核对剩余2题，修正测试为实际点击恢复入口后本轮通过；该失败未当作产品成功。首次正式 CI 因审核发现共享契约及验证缺口主动停止，不能计通过。正式提交后的自动 CI 与复核仍由统一入口另行执行。

旧行为同测红绿对照未执行：本增量新增收藏端点、存储和最终提交协议，当前完整测试不能直接运行于缺少这些协议的旧版本；不把缺端点或编译失败称为目标复现。旧截图为问题证据，上述操作后断言为当前行为证据。真实模型质量、真机及线上实际试卷人工验收未执行；发布后阿磊试用，Issue 不自动关闭。
