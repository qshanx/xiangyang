# #477 合入教材引用修复后的复验

[工单 #477](https://github.com/qshanx/xiangyang/issues/477) · [PR #1420](https://github.com/qshanx/xiangyang/pull/1420) · [同步前独验与签名](https://github.com/qshanx/xiangyang/issues/477#issuecomment-7318154670)

本次复验提交为 `00aa785e21c86a7cc335980b7001d7eca47cead8`，已包含 `main` 的 `2b346add513054ded49ecd6f63279c6c622ffa0c`。#1431 的教材引用修复和 #477 的错题回顾各自的完整补丁未改变。三处共享文件中，普通教练保留最终保存正文覆盖已流式呈现草稿的 `done.content`，错题回顾继续由独立订正入口处理。两份文档均保留两项变更。

- `bash scripts/local-ci.sh --check photo-desktop-postgres` 在隔离 Chrome、真实 Nest HTTP 和一次性 PostgreSQL 中运行，桌面拍题专项通过 20 项。登记样本 `WX-20261125-1888-Q23` 经过正常选图上传，`uploadRegisteredPhoto` 收到业务上传页回执后签发。主干登记哈希、当前完整 head 和签名均通过 `verifyPhotoSource`。模型在本机受控。
- `bash scripts/run-coach-card-wrongbook.sh scheduled-review` 在同一提交的两端与隔离 PostgreSQL 上复跑三道合成题，验证收录、重进、订正、第 3/7 天回顾和三入口状态同步。此次复跑覆盖 #1431 引入共享聊天收尾变化后仍能正常完成收录和回顾的路径。
- 原版本的迁移演练和学习后端诊断维持独立记录。本轮复验聚焦合并差异，#1431 自有的教材专项和正式发布 CI 由其既有负责人处理。

[复跑结果](scheduled-review.json) · [上传回执验签结果](upload-verification.json) · [实际操作录屏](477-wrong-question-review.mp4?raw=true)

左图为到期前的首页，右图为到期后同一入口。

![回顾提醒到期前后](comparison.png)
