---
name: xiangyang-engineering-retrospective
description: 复盘向阳已合并 PR、返修和上线反馈，按独立事件更新研发工程经验。用于历史补查和既有 Loop，不处理学生错题数据。
---

# 一轮复盘

从仓库根目录运行。先读 LESSONS.md、docs/agents/pr-review-lessons-evidence.md 的计数规则及最近检查点。在授权的工作分支工作，不创建第二个定时任务、不触发业务 CI、部署或生产写入。

1. 固定北京时间的起止点。无参数时，从最后一次已核实的检查点续查，另回看近期上线但尚未验完的 Issue。历史遗漏独立补查。用 GitHub 查询 qshanx/xiangyang 已合并 PR，按周分段，触及页上限就缩小区间并翻页。收集 number、mergedAt、body、title。可用 gh pr list --repo qshanx/xiangyang --state merged --search 'merged:起日..止日' --limit 500 --json number,mergedAt,body,title。将各段组成一个 JSON 数组，保存在私有临时目录。按实际合入时间过滤。
2. 运行 node skills/xiangyang-engineering-retrospective/scan.mjs 起点ISO 终点ISO < 临时清单。输出仅含编号，范围左开右闭。按关联 Issue 聚类。单列漏关联、重复返修、真实与模拟差异、未验项、被撤回的结论。用原 Issue 查后续独立反馈、PR 评论、测试差异和发布版本。检索词只供排序，未读内容不得算已深审。
3. 区分已证实错误、测试遗漏、有效做法和待核线索。为每条记录补充稳定事件 ID、可核对的出处、原场景、错误后果、原因或未知、下一次可执行的检查、反例与适用边界。不保存原卷、账号、密钥或私有对话。以最终用户结果判断，首次失败与返修结果分开。
4. 先按相同事故与行为去重。沿用旧编号，同一事故的多份证据、后续修复和重复运行不增加 Seen。同一教训每天最多增加一次，历史回填按发现日，不用提交日期制造发现日。Done right 单列。达到三个独立发现日只提请评估，不自动转正。
5. 有新证据时更新证据表、对应条目、检查点和短索引。稳定的确定性问题优先建议测试，连续操作或真实模型偏差补到适用验收 Skill；无需新规则就不要加。无新增时不重复写。运行证据文档的索引一致性检查，核对链接、编号、状态与本次差异。报告实际扫描、深入核查、未读范围和待办。缺权限时保留旧断点，不假定任务完成。沿用原 Issue 与 PR 授权，禁止自行合并。
