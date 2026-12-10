# #1066 电脑版拍题题干核实

左图是旧版的题干核实提示，右图是修复后刷新页面读回的学习地图。两版均通过 Chrome、Nest 和隔离 PostgreSQL，从「错题本 → 拍题 → 解题」选择同一张合成英语题图。OCR 在本地实跑，模型响应受控。

候选提交 `93a934d69834c696dade64308591b07ef14dc735` 与原录像使用同一代码树 `99d3f8be5344d3f8e18f1bfdde0e529907522a80`。录像记录了选择题图、核实四个原选项、打开学习地图及刷新后讲解保留。

[改前改后](comparison.png) · [复测录屏](replay.mp4) · [工单证据](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-7582367422)
