# PR #1316 AI 教练指令库适用范围

验收代码树 `2aeb0d18b70ae1afa91b27495c343b15b1c84acb`。电脑 Chrome、真实 Nest 和一次性 PostgreSQL 使用合成管理员、学生和教材。模型选择由受控服务响应。

1. 超管从管理登录页打开「指令库」，在一行点「配置」。
2. 选择学科，再选择当前学生目录中可用的已索引教材。保存后刷新，确认仍显示所选教材。
3. 学生换用对应教材和其他学科时，受控服务回读对应的教材、学科或全局指令版本。教师及学生的管理权限边界、未就绪教材和学科错配也已复验。

![刷新后回读适用范围](after-reload.png)

[实际录屏](recording.mp4) · [浏览器及真实服务回执](browser-receipt.json) · [原功能验收](https://github.com/qshanx/xiangyang/blob/001de35553988f3faa3f181200aa3c5a888c4aec/acceptance/494/README.md)
