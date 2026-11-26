# #608 词汇恢复与普通教练草稿

隔离桌面 Chrome 使用合成学生和合成词条。运行构建为 `9897043c`，核验时已发布的 `21892456` 仅改变拍题文件，词汇、普通教练和相关路由未变。[当前发布](https://github.com/qshanx/xiangyang/actions/runs/45745435740)

1. 在普通教练欢迎页输入未发送草稿，点「词汇学习」。弹出放弃提示；点「继续编辑」保留原文。[放弃提示](01-coach-draft-must-be-discarded.png)
2. 在提示中选「放弃草稿并离开」后进入词汇。同一轮中输入词汇草稿，实际保存。[词汇输入已保存](02-vocabulary-draft-saved.png)
3. 从词汇点「返回 AI 教练」，普通教练输入为空。再次进入同一轮词汇，词汇输入从实际隔离 PostgreSQL 回读。[返回普通教练](03-coach-returned-with-empty-draft.png) · [再次进入同一轮](04-same-vocabulary-round-with-saved-draft.png)

此场景证明现行规则对两类草稿的处理。当前已确认的普通教练规则要求离开时明确放弃本页草稿，原 #608 要求回教练保留。已发送会话、整课时首学、真实英音和语义补判另待验收。[脱敏回执](receipt.json)
