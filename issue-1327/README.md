# #1327 本地界面验收

候选提交 `434628df8b50450254079fb69d99743e60ba24bd`，基线 `9897043c68b6cb4ee043cfdc86987d46cae06245`。环境为 Chrome 1440 × 900。

使用合成的 30 空英语练习。Chrome 实际打开电脑版的拍题和识别题目界面，通过模拟 API 回放两次识别结果。第一次返回 20 道题，重框剩余区域后返回第 21–30 题。

| 入口 | 修复前 | 修复后 |
| --- | --- | --- |
| 拍题 | 20 题时无提示 | 显示还可能有漏题及补识别操作，保留已有学习会话 |
| 识别题目 | 20 题时无提示 | 显示还可能有漏题及补识别操作，保留已录入题目与修改后的答案 |

本地验证的是提示、重框和续处理。使用原英语整页图片进行真实 OCR 验收留待生产。

![关键状态对照](comparison.png)

- A. Photo tutoring · [修复前](teacher-before.png) · [修复后](teacher-after.png)
- B. Question recognition · [修复前](collect-before.png) · [修复后](collect-after.png)

[拍题 21–30 题](teacher-remaining.png) · [识别题目 21–30 题](collect-remaining.png)

[打开实录](verification.mp4)
