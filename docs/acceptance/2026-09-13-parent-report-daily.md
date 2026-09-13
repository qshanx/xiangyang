# 家长错题日报验收（#602 后续）

工作区：`/private/tmp/xiangyang-parent-report-daily`，分支 `codex/parent-report-daily-progress`。

## 实现与边界

- `/parent/dashboard` 与 `/parent/report` 共用事实报告页面，默认今天，支持 7/30 天及最长 90 天的日期选择。
- 新接口 `/api/parent/children/:childId/progress-report` 沿用 LearningProjection 与家长错题摘要授权；原 practice-report 接口保留兼容。
- 上传、处理、流程完成分别统计；处理按题目去重，完成按首次完整流程完成日归属；此前待继续单列。
- 上传错题写入边界在原有 CAS 中追加无正文步骤快照；失败 CAS 不产生额外记录。整体完成依据练习已通过和已保存反思，不因浏览到反思页面而完成；不修改学生端推进或判分规则。
- 没有连续历史依据时，不能确定的总数返回 null，页面显示“—”；旧题不冒充确定的历史待办。
- 此次不迁移数据库表，不回填旧数据，不生成 AI 家长建议。

## 已完成验证

- 前后端完整构建通过。
- 第一轮相关后端测试 51 项通过：日报口径、旧报告兼容、原错题辅导和对话练习保存/重试。
- 前端日期与响应校验测试 2 项通过。
- 隔离 PostgreSQL 实测通过：真实持久化、跨天还原、去重、历史待继续、学习者数据隔离。
- 完整 Nest HTTP 实测通过：虚构共用账号家长登录、shared_self、报告 200/no-store、未登录 401、学生身份及其他孩子 403、无效日期按既有约定 416。
- Computer Use 实际登录后核对：今天上传 2/处理 2/完成 1/本期未完成 2，此前待继续 1；切到昨天处理 1/完成 0，步骤仍为讲解中。
- Computer Use 检查 390、320 像素视口：文档宽度分别为 390、320，无横向溢出；超 90 天提示正确；待继续列表展开正常。验收后已恢复视口。

## 本地复现与线上状态

本地 `http://127.0.0.1:55307/parent/dashboard` 为完整应用，连接临时隔离库 `parent_report_acceptance`，数据为虚构测试数据。它不是正式孩子报告。测试库仅监听 127.0.0.1:55432。

数据库测试需要 `PARENT_REPORT_ACCEPTANCE_DATABASE_URL`，HTTP 测试需要 `PARENT_REPORT_ACCEPTANCE_HTTP_URL=http://127.0.0.1:55307`。测试服务器入口为 `backend/test/support/parent-report-local-server.cjs`，仅接受固定名称的回环测试库，在没有 .env 的独立工作区启动。

原有 55303 正式 API 代理预览未更改；本次后续版本尚未发布、未完成正式数据线上验收。
