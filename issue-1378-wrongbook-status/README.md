# #1378 错题本订正筛选验收

本轮候选为 `1f5a0dca0aa98a5866d9b62deda0f6f9dc275055`。在隔离 Chrome 1440 × 900 与 390 × 900 的两个视口实测，使用同一本的两道合成题与受控 API。

从学生端错题本进入数学个人本，切到「已订正」，打开同一道题的详情再关闭，随后刷新。两个视口关闭后和刷新后均保留原个人本、已订正筛选和同一道题。

左侧对照沿用基线 `4e9ca62f30b44860a7057bc871e400833dbd5e30` 同一场景截图。右侧取本次候选实际刷新后的截图。

![关闭详情并刷新后的修前修后对照](comparison.png)

录屏依次展示桌面和手机视口上的实际操作，每段结尾定格该轮刷新后的截图。此候选也在 Chrome、真实 Nest HTTP 与隔离 PostgreSQL 中上传登记原图，结果与本次 head 绑定在验收清单中。

[播放浏览器实际操作](practice.mp4?raw=true) · [两视口关闭和刷新回读](recording-result.json) · [原 Issue](https://github.com/qshanx/xiangyang/issues/1378)
