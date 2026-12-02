# #682 今日学习到期词复习

本次验收版本 `2908d67a658dbe658b6a91a2daf395c53f960300`，同步主线 `2b346add513054ded49ecd6f63279c6c622ffa0c`。Chrome 1440×900 使用该版本构建的前端，词汇请求由真实 Nest 控制器和独立 PostgreSQL 处理。首页摘要和学生身份使用合成夹具。

1. 首页「今日学习 → 背词 → 开始复习」进入整册到期词预览，进入时数据库为零轮次、零作答。[预览](review-preview.png)
2. 明确开始后取得上一单元的唯一到期词，刷新回到原轮原卡。正确提交后完成整册复习，数据库为一轮、一题、一次正确作答，下一单元新词进度为零。[完成](review-complete.png)
3. 无到期词时，「进入背词」仍预选教材顺序。打开存在新到期词的首页入口，已有暂停的 Unit 2 原轮优先。重开仍为暂停，手动继续才显示已答卡。轮次与作答均为 2 → 2。[原轮次](paused-original-round.png) · [恢复已答卡](resumed-answered-word.png)

[本次实操录屏](recording.mp4?raw=true) · [数据库与浏览器回执](browser.json) · [主线差异](alignment.txt)

原候选 `26f1f746df879644c06d4a6a0762f12a3efa3bfd` 已有同用例旧版红、候选专项 4/4。签名前端部分 CI `20261201-230344-91878` 的前端单测 780 通过、522 配置跳过，综合浏览器 519/519。该签名属于原候选，本次只执行前端构建及上述定向实操。[原候选证据](https://github.com/qshanx/xiangyang/blob/bc1a7bace7a9daade02d6fec4ecceb4f1f42a1fd/acceptance/682/README.md) · [原候选 CI 状态](https://github.com/qshanx/xiangyang/commit/26f1f746df879644c06d4a6a0762f12a3efa3bfd/checks)

5/8/10 硬额度、时段推荐和家长摘要仍在 #682 跟踪。
