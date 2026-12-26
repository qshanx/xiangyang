---
name: xiangyang-engineering-retrospective
description: 向阳工程错题本复盘。追查合并、上线反馈、返修审核与真实验收，供手动回查和已有定时 Loop 调用。
---

# 复盘一轮

在授权分支读取 LESSONS.md 和 docs/agents/pr-review-lessons-evidence.md 的计数规则与最近检查点。只读收集，不另设调度，不自动关单、合并、部署或调用生产。全量回放和本轮增量分别输出。

## 取数

固定区间（起点不含，终点含，带时区）。使用 GitHub 连接或 gh 读取 qshanx/xiangyang。按更新时间查旧 Issue，另查已合并 PR 和新更新的返修 PR，分日分页，触顶缩小区间。无合并也要跑后两路。逐一回看上轮未验清单、评论中指向的后继单与返修；若目标是 PR，读取审核讨论及当前头。对比合并、部署与实际测试版本。包括首轮失败、后续编辑和被撤回的结论。

将以下四组组成一个私有临时 JSON 对象。空数组仅表示已查无结果；无权限、缺页或未查完须单列，不推进相应断点。

- prs 数组元素为 number、mergedAt、body，兼容 issue_number 和 merged_at。只收合并记录。
- feedback 数组元素为 issue、url、body、created_at、updated_at。url 用 GitHub 网页的 issuecomment 锚点。
- threads 数组每项含 pr、id、head（讨论提交完整 SHA）、resolved、outdated、comments。评论同上，url 为 PR 的 discussion_r 锚点。提供当前完整快照，未解决但已过期的逐条复核。
- watch 为尚待回读的 Issue 编号数组。对照旧清单逐项查证，不因最新一条评论写着通过就删除。

在仓库根目录运行 `node skills/xiangyang-engineering-retrospective/scan.mjs 起点ISO 终点ISO < 私有输入`。旧 PR 数组模式只供历史对账。按 URL 和更新时间对照上次记录，revisit 是回查范围，refs 只是线索。检查 unresolved 的对应版本与最新审核。临时输入不得提交。

## 核实与沉淀

1. 按原 Issue、失败行为和受影响版本串起首次结果、返修 PR、审核、发布与同路径复验。区分已证实、待核、有效做法；未读差异不得称为已审。合并、局部通过、生产复验、人工确认各自记录。
2. 同一事件沿用稳定编号；多份证据、补丁及重跑不加 Seen。按上海时间每条经验每天最多加一次，回补使用发现日。三日只提请评估。Done right 单列。重大事故在原单补影响、根因或未知、漏检原因、修复与预防。
3. 优先找可执行测试；真实模型、交互和恢复补到相关验收步骤。记录实际运行与未验范围。更新证据、短索引与待跟进编号，无变化不重写。只记录去敏摘要和定位链接。
4. 执行证据文档中的索引检查和 `node --test skills/xiangyang-engineering-retrospective/scan.test.mjs`，报告各来源覆盖、缺口和断点。缺少反馈或审查时即使 PR 扫描成功也不能宣称整轮完成。
