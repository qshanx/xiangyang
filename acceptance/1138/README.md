# #1138 归档版本本地隔离验收

版本为 `a829f3076c902368cd1ceced47dac871054e2f3c`，源码树 `201c6573336fdd3252dc9b184b3e45d2c9db9c40`。Node 22.22.3。Pi core、AI 和 telemetry 均为 0.85.1，官方 npm 源包的 SHA-512 均与归档锁文件一致。

| 对照 | 结果 | 合成证据 |
| --- | --- | --- |
| Runner 回归 | 39/39 通过 | [日志摘录](receipts.txt) |
| Native 浏览器 | 1/1 通过 | [普通教练](native-ordinary.png) · [错题辅导](native-wrong-question.png) |
| Pi 浏览器 | 1/1 通过，断言核实 12 次进入 Pi | [普通教练](pi-ordinary.png) · [错题辅导](pi-wrong-question.png) |

两个浏览器场景均从普通 AI 教练和错题辅导的归档页面走真实 Controller，并分别使用一次性 PostgreSQL。四张截图都显示选择与补充说明已经保存，并已收到教练续答。普通教练截图中的较早失败提示来自测试固定注入的失败，后面的成功回合用于验证恢复。刷新、错题学习地图返回后保留卡片与草稿，以及只保存一次提交，由浏览器断言验证。两套临时数据库在各自用例结束后停止并清理。相同合成场景的 Native 与 Pi 截图分别独立采集，对应页面的 PNG 哈希相同。两次执行与 Pi 进入次数由回执确认。

## 复跑方法

1. 从上述 SHA 恢复前后端到独立临时目录。使用 Node 22、归档锁文件及专用空 npm 配置。安装时关闭 npm lifecycle scripts。在禁外网环境由归档 Prisma schema 生成 Client，只使用相符版本的本地引擎。
2. 在后端目录下，用只允许回环网络的系统隔离运行已有 Runner 用例。

   ```sh
   node --test --test-reporter=tap --require ts-node/register test/coach-agent-runner.spec.ts
   ```

3. 在归档根目录运行 `bash scripts/local-ci.sh --build frontend`，只为浏览器用例生成静态文件。按归档 fixture 的约束建全新的本地 PG16 测试库，套用归档 Prisma schema。使用 Chromium Headless Shell 1248 和独立浏览器 profile。保留对非回环 TCP/IP 的拒绝，只容许专用临时目录的 Unix socket。用例所需的数据库、浏览器路径、前端静态目录与截图目录采用本机隔离路径。
4. 在前端目录下，用普通 Native 跑一遍已归档的单用例。通过后新建隔离数据库，选择 Pi runtime 和回环监听，再执行同一命令。fixture 保持合成身份与合成模型回包。

   ```sh
   node --test --test-reporter=tap test/coach-agent-owner.browser.integration.spec.mjs
   ```

以 [SHA-256 清单](SHA256SUMS) 核对这个证据包。真实模型 staging 验收 AC03 与当前版本兼容性仍待验证。此轮未运行正式 CI 或发布流程。回执中的时间为单轮完成时长，样本量不足以比较性能。
