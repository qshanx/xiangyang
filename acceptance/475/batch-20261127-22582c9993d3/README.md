# PR #1318 普通 AI 教练答错后自动入错题本

候选提交 `22582c9993d3dce46cc15307c58c35fb80699cb9`。测试用电脑 Chrome、真实 Nest 和一次性 PostgreSQL，题卡和模型回包为合成数据。

1. 从学生端「AI 教练」进入普通会话，请教练出一道单选题，选择错误选项并提交。回复出现「已加入错题本」。
2. 打开「错题本」的「待订正」，重新登录仍能找到同一题。点「开始订正」，选择正确答案并提交。
3. 重新登录打开「已订正」，确认仍是同一道原题。数据库记录回读通过，私有题保持未标为已掌握。

![答错后确认入本](after-coach.png)

![开始订正后保留原题](after-correction.png)

[实际录屏](recording.mp4) · [同版本浏览器回执](browser-receipt.json) · [原始基线对照](https://github.com/qshanx/xiangyang/blob/74ede09d7ff492a987a58310c5e08f803c2bdbc5/acceptance/475/README.md)
