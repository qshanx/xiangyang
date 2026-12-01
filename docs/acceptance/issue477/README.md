# #477 错题回顾专项验收

[工单](https://github.com/qshanx/xiangyang/issues/477) · [首页补充](https://github.com/qshanx/xiangyang/issues/477#issuecomment-7311847045)

测试提交 `f563e3b11a2e562378973a0ee505ab02b48a9290`，源码树 `b686349c2511a9c843567c48c35098834c77bdf9`，工作树干净。使用真实 Chrome、NestJS、独立 PostgreSQL 和三道无知识点的合成原题，业务日期固定在 Asia/Shanghai。录屏已转为 H.264 并完整解码验证。

- 三道合成题的自动收录、重新登录、原题订正均通过。
- 提前答对只完成第 3 天，第 7 天日期保留。
- 到期时桌面与手机首页显示同一原题。核对题数、原题、到期理由、查看全部、首页和今日学习跳转，以及未判定、陈旧请求和刷新。
- 错过第 3 天到第 7 天时只显示一次。独立答对后完成欠下的两轮。
- 正常第 3 天答对后，第 7 天可完成第二轮。再次答错回到待订正，重新成功后从新日期排期。

[完整专项结果](result.json) · [首页与今日学习](477-home-and-today-due.png) · [全部到期题](477-all-due.png) · [手机首页](477-mobile-home-due.png) · [回顾录屏](477-wrong-question-review.mp4)

桌面诊断通过 9 项单测和 19 项浏览器用例。新迁移已接入现有 photo-study rehearsal，定向诊断和 PR 的部分 CI 以队列实际结果为准。

对照图左侧为同一候选到期前的首页，右侧为第 3 天到期后的首页。

![到期前后首页对照](comparison.png)
