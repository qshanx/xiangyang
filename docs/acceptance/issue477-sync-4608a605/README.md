# #477 同步主干后复验

[工单 #477](https://github.com/qshanx/xiangyang/issues/477) · [PR #1420](https://github.com/qshanx/xiangyang/pull/1420) · [原候选的验收记录](https://github.com/qshanx/xiangyang/blob/6206ee4d4c990cc7b567f48ddf1206f1bf0a925a/docs/acceptance/issue477/README.md)

本次复验提交为 `4608a605fb5dbc285304cb7a2d8f6abea26aa866`，已包含 `main` 的 `dca81fa4446b53c4c1286c94ae81856793e3785f`。与原候选相比，前端、后端业务源码、Prisma 结构和回归驱动的 Git 内容一致。

- 使用 `bash scripts/local-ci.sh --check photo-desktop-postgres`，在隔离 Chrome、真实 Nest HTTP 和一次性 PostgreSQL 中执行桌面拍题专项，20 项通过。用已登记的去标识样本 `WX-20261125-1888-Q23` 走选图和真实上传。经 `uploadRegisteredPhoto` 收到该业务上传页回执后签发，`verifyPhotoSource` 已验证登记哈希、完整提交和签名。模型在本机受控。
- 使用 `bash scripts/run-coach-card-wrongbook.sh scheduled-review`，在同一提交的前后端与新的隔离 PostgreSQL 上复跑三道合成题。三题均完成收录、重进和订正，并核对首页、今日学习、错题本的到期状态、提前答对、超期合并、重新订正和无有效判定场景。
- 同步前通过的学习后端定向验证、迁移 rehearsal 和独立验收保留在原记录。本轮为定向复验，发布 CI、生产验收继续按独立流程处理。

[回顾复跑结果](scheduled-review.json) · [原图验签结果](upload-verification.json) · [实际操作录屏](477-wrong-question-review.mp4?raw=true)

左图为到期前的首页，右图为到期后同一入口。

![回顾提醒到期前后](comparison.png)
