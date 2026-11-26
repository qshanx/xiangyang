# #646 答错或接近答案后进入下一词

验收提交与当前已发布版本同为 `9897043c68b6cb4ee043cfdc86987d46cae06245`。真实桌面 Vue 页面、Nest HTTP、词汇业务、Prisma 和临时 PostgreSQL。学生、词条及用于产出「接近答案」的语义响应均为合成。[修复 PR](https://github.com/qshanx/xiangyang/pull/647) · [当前生产发布](https://github.com/qshanx/xiangyang/actions/runs/45739211148)

- 从学生 AI 教练点「词汇学习」，打开同一合成单元。答错 harvest 后点一次「下一词」，实际切到 parcel，旧词保留待复习。[答错状态](02-incorrect-before-next.png) · [已显示下一词](03-incorrect-next-parcel.png)
- parcel 显示「接近答案」，点一次「下一词」实际切到 valley。刷新仍是同一会话轮次和第 3 个词。[接近答案](04-partial-before-next.png) · [下一词](05-partial-next-valley.png) · [刷新后](06-reloaded-same-round.png)
- 完成显示三词、两词需复习。数据库中前两词各有一次首次作答，待复习日期及状态在推进和完成后保持。[完成与复习安排](07-complete-review-plan.png) · [HTTP 和持久化回执](receipt.json)
