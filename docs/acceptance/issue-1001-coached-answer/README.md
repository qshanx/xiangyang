# #1001 拍题原作答纠正

桌面 Chrome、真实 Nest、隔离 PostgreSQL、合成题。代码提交 `743e15a9e8e47711f27a7fd27e060163a481e3b1`，候选源树 `fa0c0d036a3861fa7f56ba51b4a9ad06a5e51723`。

[播放实际操作录屏](correction.mp4) · [隔离验收记录](https://github.com/qshanx/xiangyang/issues/1001#issuecomment-7645340819)

1. 旧版已录入并开始辅导的题卡没有纠正入口。
2. 新版打开同一路径，点击「纠正原作答」，输入合成答案并确认建立后继。
3. 刷新仍显示「核对并录入」。明确再次录入后刷新，显示「已录入」和新的原作答。

![改前和改后入口，截图由上至下排列](comparison.png)

| 刷新后的待核对后继 | 再次录入并刷新 |
| --- | --- |
| ![待核对](pending.png) | ![已录入](restored.png) |
