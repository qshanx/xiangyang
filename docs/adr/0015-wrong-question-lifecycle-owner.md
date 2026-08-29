# ADR-0015：WrongQuestion 生命周期由单一聚合 owner 管理

状态：accepted

`WrongQuestion` 是 canonical 错误次数、`pending|resolved` 订正状态、source fence 和 CAS 版本的唯一持久聚合；`WrongQuestionLifecycleReceipt` 与 learner-level `WrongQuestionBookRevision` 只保存 replay/revision，不形成第二状态机。新增字段仅以 additive migration 加入；`wrongCount/isMastered/masteredAt`、Review 与既有外键保留为兼容/审计事实，不能反向决定 canonical lifecycle。

本 PR 是 Stage A：lifecycle 字段对历史行全部保持 nullable，绝不以默认 `pending/count=1` 伪造 canonical 事实。没有证据支持的旧行在 canonical read/write 均稳定 `dependency_unavailable`；后续票必须先完成 dry-run 与 evidence-backed initializer，才能把行显式初始化为 canonical 状态。

既有兼容订正链在其 Review/Evidence 已提交后，如 private read 明确返回 `reason=lifecycle_uninitialized`，只跳过 Stage A lifecycle 接线并保持旧结果成功；任何其他 lifecycle 故障仍失败关闭。canonical 路由不享受该兼容豁免。

public Interface 仅提供 stable ref 的安全读投影。`PrismaCorrectionAttemptProcessor` 必须先提交其既有 grader/Review/Evidence 短事务，释放后才以稳定派生 business key 调 private writer；writer 的 receipt 先处理同键重放，再复核原 source/state fence。writer 不接收答案、题目或展示快照；变式、复测仍由 LearningUnit/Round/Intervention 推进。canonical HTTP `/corrections` 只委托 LearningUnit，不能直接调用 lifecycle writer。
