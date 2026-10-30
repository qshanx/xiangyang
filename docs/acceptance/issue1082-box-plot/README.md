# 箱线图本地验证记录

2026-10-30，基于 main `0a1bcc64` 和本 PR 工作区；测试期间工作区包含本次提交中的验证代码。真实模型、线上和人工手机验收未执行。

- `bash scripts/local-ci.sh --check coach-agent` 的原始输出见 `owner-backend.tap`、`owner-browser.tap`；命令通过，但诊断不签发 CI 证明。测试使用隔离 PostgreSQL、合成学生与受控模型；普通教练和错题辅导经实际 Vue、控制器、owner 保存、刷新，读取相同箱线图。浏览器测试在 1440px 普通教练与 390px 错题辅导检查五数表及双组箱体、中线、须和刻度位置，并验证单组；390px 验证表格最后一列可通过滚动看到。
- `ordinary.png` 与 `wrong.png` 为相同测试中的双组图截图。目视核对：50–100 共用刻度；甲组箱体 65–85、中线 75，乙组箱体 70–90、中线 80；表格各行数据一致。
- `boundaries.tap` 是直接运行 `node --experimental-strip-types --test frontend/test/coach-box-plot.spec.mjs` 的结果，覆盖非法、等值、负数和标签转义样本；这是单元验证，不代表模型质量。
- `legacy-replay.txt` 用 `owner-backend.tap` 里新 owner 回读的合成消息作为输入，运行 `1fc043c0` 版图形解析器和文字投影函数，记录两种旧版降级提示。这是旧版函数回放，未启动完整旧版服务；旧服务端不能保证输出五数。
- 排版方面，前一轮合成会话在电脑端通过 Chrome 人工目视正文、公式、表格、分割线与阅读宽度；本次截图重点核对箱线图，不能替代完整生产环境验收。
