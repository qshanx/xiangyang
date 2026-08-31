# ADR-0018：学习教练反思与行动使用持久化事实

**状态：accepted**

## 决策

课时完成后的反思与行动由 `LearningCoachAction` 独占，不写入聊天记录，也不把 `LearningPlanItem` 或 `StudyTasksDaily` 误作行动事实。

- 学生只能对自己的、已完成且带课时绑定的 `LearningRound` 提交反思；服务端一次性写入 `ReflectionCard/ReflectionRecord` 与一个绑定该轮次的 `ActionCard`。
- 行动的计划起始本地日期、时区、完成时间与 `ActionCardRecord` 都是持久化事实；`GET /student/today-learning` 只投影当前未完成行动。
- 连续未执行数由行动计划日起至当前本地日的完整已错过日数确定性计算；达到 3 时提醒固定文案“需要执行行动计划”。完成行动后不再投影或提醒。
- `LearningPlan` 仅组合此安全读模型到今日学习，不拥有行动状态；`Intervention` 的正式任务状态也不被改变。

## 后果与回滚

迁移 `20260831000000_add_learning_coach_action_round_bindings` 仅为既有卡片增加可空的轮次绑定与行动日历字段。先迁移、再部署兼容二进制；回滚先回退代码，新增列、索引和已写事实保留，不影响旧行动卡。

本阶段行动模板是确定性的“费曼复述本节核心方法”，不声称模型已根据山东考情生成个性化计划；后续如接入生成式建议，仍只能生成候选文本，状态写入规则不变。
