# #1399 桌面拍题查看原题图

从桌面拍题的「本次上传」进入同题辅导，切到「变式练习」。先选一个答案、留一段草稿，再点左侧「查看原题」下的缩略图。大图应能适应窗口、缩放和顺时针旋转 90°。关闭后仍处于同题的变式练习，答案和草稿都保留。再次打开时显示同一张图并恢复适应窗口。原图缺失或读图失败时仍可读文字题面。

![原题区修前修后对照](comparison.png)

两张对照图都在第 10 题的变式练习。基线截图采用合成整页图，候选截图采用合成单题图，对照原题区的展示方式。

[播放操作录屏](practice.mp4?raw=true) · [旋转后适应窗口](rotated-fit.png?raw=true) · [关闭后保留答案和草稿](returned.png?raw=true) · [重开同一原图](reopened.png?raw=true) · [原图缺失](fallback-404.png?raw=true) · [读图失败](fallback-503.png?raw=true)

录屏从进入变式练习后开始，展示缩略图、大图操作、关闭和重开。测试脚本从拍题上传入口进入同题，使用合成题和受控接口，桌面 Chrome 1440 × 900。

基线 `4e9ca62f30b44860a7057bc871e400833dbd5e30` 定向浏览器检查 11/12，目标断言在有图时仍显示长题干处失败。独立候选源码树 `83995f8fc1d1c5929344f0f2a05f8e630a76eafa` 的前端构建与定向浏览器 12/12 通过。PR head `218548953df4fc0230d2551177c35cbea08ecb6d` 与该独立候选树完全一致。

复跑命令为 `bash scripts/local-ci.sh --check-browser-file frontend/test/desktop-photo-study.browser.integration.spec.mjs`。合并前仍须按项目门禁在该 PR head 上取得真实登记原图的签名上传回执。线上验收由验收端接续。

[原 Issue 与验收标准](https://github.com/qshanx/xiangyang/issues/1399)
