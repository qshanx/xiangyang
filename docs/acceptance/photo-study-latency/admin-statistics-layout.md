# AI 调用统计页双端验证

2026-10-06，使用本机 Chrome 打开正式路由 `/teacher/tokens`，以合成管理员身份和合成统计数据验证。执行 `frontend/test/ai-call-statistics.browser.integration.spec.mjs`，结果 1 通过、0 失败。

| 宽度 | 页面无横向溢出 | 刷新可触达 | 纵向滚动 | 表格横向滚动 | 返回管理工作区导航 | 拍题定位/识别标签 |
| --- | --- | --- | --- | --- | --- | --- |
| 320px | 通过 | 通过 | 通过 | 通过 | 通过 | 通过 |
| 390px | 通过 | 通过 | 通过 | 通过 | 通过 | 通过 |
| 430px | 通过 | 通过 | 通过 | 通过 | 通过 | 通过 |
| 1024px | 通过 | 通过 | 通过 | 通过 | 通过 | 通过 |
| 1440px | 通过 | 通过 | 通过 | 通过 | 通过 | 通过 |

手机：[首屏](admin-statistics-390-top.png)、[数据表](admin-statistics-390-table.png)。电脑：[首屏](admin-statistics-1440-top.png)、[数据表](admin-statistics-1440-table.png)。截图展示的是合成数据，不代表线上统计或模型性能。
