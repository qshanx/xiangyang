# 向阳学力

向阳学力是面向国内学生、教师和管理员的课程学习平台。业务服务与外部 AI 能力分层运行，以保证常规教学功能不依赖跨境线路。

## Language

**业务服务**:
保存并处理用户、教材、课程、知识库和聊天记录的权威系统，面向产品客户端提供业务接口。
_Avoid_: 主站、国内端

**AI 网关**:
位于境外、持有模型提供商凭据并负责鉴权和转发模型请求的无状态边界，不保存用户、教材、聊天记录或业务数据库。
_Avoid_: AI 后端、国外业务服务器、模型数据库

**模型提供商**:
接收 AI 网关转发请求并生成回答的外部模型服务，例如 DeepSeek 或 OpenAI。
_Avoid_: 网关、老师

## 教师任务 V2（#23，后端已实现、默认关闭）

**scope resolution**：ContentCatalog 签发的一次性、按全局幂等 key 重放的内容范围收据；它固定稳定引用、显示快照和 content hash。claim 只线性化 binding 有效性，不替代 Intervention 的发布授权。

**教师任务 target**：一个 publication 对一个学习者的固定执行目标；`StudyTasksDaily` 仍是它的 pending/completed/skipped 权威状态。target 不是可独立修改的任务状态副本。

**follow-up cycle**：LearningUnit 拥有的每 target × knowledge point × attempt 验证链，包含初测、teachback、复测及其窗口。Intervention 只消费白名单 lifecycle event 形成读投影，不拥有题目、评分或答案。

**共享反馈与私有备注**：共享反馈可在授权范围内投影；私有备注只属于教师任务 owner，绝不进入 Evidence、Insight、角色事件或学生/家长 payload。`feedbackRef` 是不可变公开引用；更正必须产生新引用。
