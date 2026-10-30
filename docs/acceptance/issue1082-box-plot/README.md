# 箱线图本地验证记录

2026-10-30，基于 main `0a1bcc64` 和本 PR 工作区；测试期间工作区包含本次提交中的验证代码。真实模型、线上和人工手机验收未执行。

- `bash scripts/local-ci.sh --check coach-agent` 的原始输出见 `owner-backend.tap`、`owner-browser.tap`；命令通过，但诊断不签发 CI 证明。测试使用隔离 PostgreSQL、合成学生与受控模型；普通教练和错题辅导经实际 Vue、控制器、owner 保存、刷新，读取相同箱线图。浏览器测试在 1440px 普通教练与 390px 错题辅导检查五数表及双组箱体、中线、须和刻度位置，并验证单组；390px 验证表格最后一列可通过滚动看到。
- `ordinary.png` 与 `wrong.png` 为相同测试中的双组图截图。目视核对：50–100 共用刻度；甲组箱体 65–85、中线 75，乙组箱体 70–90、中线 80；表格各行数据一致。
- `boundaries.tap` 是直接运行 `node --experimental-strip-types --test frontend/test/coach-box-plot.spec.mjs` 的结果，覆盖非法值、等值标记、负数/小数坐标与同源表格，以及标签转义；这是单元验证，不代表模型质量。`existing-diagrams.tap` 记录现有几何图、坐标图及题卡浏览器回归通过。
- `legacy-replay.txt` 用新 owner 回读的合成消息运行 `1fc043c0` 版图形解析器和文字投影函数。`legacy-service.tap` 记录额外的隔离 PostgreSQL 测试：新服务保存消息后，归档的 `1fc043c0` 旧控制器和服务直接读取同一个数据库，旧客户端收到新版页面提示，声明 v1 的客户端保留原始五数。此测试未启动完整旧版 Nest 服务器或旧版浏览器；旧服务端不能保证输出五数文字。
- `legacy-replay.txt` 另记录主题修复前 `027da7dd` 和修复后同一个渲染器断言：旧代码因硬编码颜色失败，新代码通过。该对照不是同一浏览器用例的旧版执行；修复后的 garden/smart-blue 实际切换通过记录在 `owner-browser.tap`，不能据此声称旧版浏览器测试已运行。
- `reading.tap` 记录 `ai-coach-presentation.browser.integration.spec.mjs` 对 1920、1440、390、320 宽度的合成会话检查，使用本地构建和隔离预览，包含公式、表格、正文、滚动、输入及导航。`reading-top.png` 和 `reading-bottom.png` 为 1440px 实际页面滚动前后截图，目视核对标题、居中公式、段落、轻分隔表格与输入入口。截图构建源为 `dc48b5d6`，此后仅修改测试和证据，未改变页面实现；本验证不代表生产环境验收。
