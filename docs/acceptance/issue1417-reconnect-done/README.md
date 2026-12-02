# #1417 第二段已经上屏后的重连完成帧

基线 `6ebf811f49e2a41f6758d56ec32c6b5edc52dfda`，修复 `8ae15229c8411f997ef21dfab9fcb1bc165d0687`。桌面 Chrome 学生普通 AI 教练，合成账号、受控 SSE，使用实际前端页面。

1. 输入并发送「请讲一下三角形」。第一段显示「三角形有三条边。」后断线。
2. 重连一次，两个请求的幂等键相同。等重连新增的「三角形也有三个角。」实际显示，再发送最终完成帧。[第二段已上屏](second-fragment.png)
3. 正常帧追加正确的句子，回答完成。改写和截短帧保留已显示的两段正文，并显示回答未完成。[正常续接](normal-complete.png) · [截短后保留正文](truncated-kept.png)

左侧旧版把已经显示的三个角替换为四个角，并标记完成。右侧修复版保留三个角并标记未完成。

![旧版和修复版改写帧的终态](comparison.png)

[播放同一用例对照](reconnect.mp4?raw=true) · [修前修后回执](results.txt)

同一组新增 Chrome 用例修前 1/3、修后 3/3。原 Chrome 三条保护路径复跑 3/3，前端相关组件验证 45/45。前端构建通过。原角色切换和 PDF 引用证据仍见 [前次验收](https://github.com/qshanx/xiangyang/blob/763e134db94aceabad9e5d17640cc95eb66c3a35/docs/acceptance/issue1417-main-sync/README.md)。
