# DeepTutor 后端核心抽取边界

日期：2026-09-05。范围：只判断官方源码中后端 Agent 的复用边界，不接入、不安装、不运行上游，也不修改向阳业务代码。

## 结论

可以只复用 DeepTutor 的后端核心，不需要使用它的 UI。之前把“整体产品较重”直接等同于“核心无法复用”是不准确的。不过要分清三种复用层级：

| 层级 | 得到什么 | 需要自己补什么 |
| --- | --- | --- |
| 只取通用循环 | 模型调用、工具调用、停止和暂停等调度骨架 | 教学流程、提示词、skills、题库和画像工具、权限、记录回传 |
| 连聊天教学装配层一起取 | 现成聊天循环、上下文组装、能力扩展、工具选择和资料搜索组织 | 改造配置、工具注册、模型连接、当前用户及资料/存储访问 |
| 不带 UI 启动整个后端 | 保留更多现成能力，改造量可能较少 | 仍背负上游后端服务、数据模型和依赖，不能称为“只抽核心” |

对向阳更有意义的是第二种的受限版本：复用 Agent 对话和教学组织能力，由向阳继续管理账号、题库、作答记录、画像和三端业务。若只取最底层循环，它与通用 Agent 框架更接近，不会自动得到完整教学产品。

## 1. 真正的通用循环入口

官方文件：[deeptutor/runtime/agentic/loop.py](https://github.com/HKUDS/DeepTutor/blob/main/deeptutor/runtime/agentic/loop.py)。

具体符号是 `run_agentic_loop`、`LabelProtocol` 和 `LoopHost`。入口可传入 `initial_messages`、`client`、`model`、`completion_kwargs`、`binding`、`tool_schemas`、`stream`、`max_iterations` 和 `host`。`LoopHost` 承接工具派发、上下文控制、暂停回复、终态检查及超限结束等行为。

该文件直接依赖同目录的 labeled_step、labels、messages、tool_dispatch、usage，以及 StreamBus；没有直接导入前端或 HTTP API。它是“标签驱动循环”，不是当前聊天流程的同名替代品。可注入 client 不等于任意模型客户端都兼容，仍须满足下层调用约定。未完成全部传递依赖验证，不能据此宣称零存储或零配置依赖。

## 2. 当前聊天实际使用另一条循环

官方文件：[deeptutor/agents/chat/agent_loop.py](https://github.com/HKUDS/DeepTutor/blob/main/deeptutor/agents/chat/agent_loop.py)。

`AgentLoop.__init__` 接收 `pipeline`、`context`、`stream`、`client`、`enabled_tools`、`tool_schemas`；`run()` 返回回答、是否完成、轮次数及工具步数等结果。

循环会把工具结果追加到同一会话，无工具调用时形成回答；有轮次上限和有限收尾，支持等待学生回复。但它大量回调 `AgenticChatPipeline` 的方法，例如组装消息、资料预检索、派发工具和教学能力检查，因此不是复制单个 AgentLoop 文件就能独立运行。

## 3. 更值得复用的装配入口及耦合

官方文件：[deeptutor/agents/chat/agentic_pipeline.py](https://github.com/HKUDS/DeepTutor/blob/main/deeptutor/agents/chat/agentic_pipeline.py)。

`AgenticChatPipeline.run(context, stream)` 准备工具、资料目录和执行权限后，创建上述 `AgentLoop` 并运行。这里可以传入 UnifiedContext，但构造函数并非完全依赖注入：会直接读取 `get_llm_config()`、`get_tool_registry()`、`get_chat_params()`、`get_prompt_manager()`，再构造客户端配置。

其工具和资料准备还调用 provider view、工具注册、用户资料访问、RAG provider 绑定及 sandbox 权限检查。即使不用 UI，直接原样复用仍会接触这些上游服务。应把这些边界改成向阳适配器或明确关闭不用的分支，不能只关前端就认为账号、存储与权限依赖已经消失。

## 4. 项目确实有分层基础，但 core 目录不等于整个引擎

官方文件：[.importlinter](https://github.com/HKUDS/DeepTutor/blob/main/.importlinter)。

其中约束 core 层只放值与协议，禁止依赖 app、api、runtime、services；同时约束 runtime/services 等层不反向依赖 API。这支持“后台运行不必启动 UI”的方向。这里是架构约束，不是本次实际执行 import 检查的结果，也不代表所有后台业务都已独立封装为小 SDK。

## 5. 给向阳的建议边界

以下是基于源码的方案建议，尚未实现或验证：

1. 保留向阳前端和 Nest 后端作为统一入口、身份授权和业务数据的管理方。
2. 如复用上游 Python 实现，先放入内部 Python 服务，只暴露一次教学回合所需接口，不同时运行第二套公开产品。
3. 向阳传入经过授权的当前章节、对话和必要画像摘要；Agent 通过受控工具查询教材和题库、提出教学动作。
4. 正式出题、评分、完成状态和画像写入继续由向阳现有业务模块执行，不能让两个系统各存一份权威学习状态。
5. 初期只启用教材检索、知识点查询、提示和思路追问等工具；网络搜索单独配置，shell/文件执行默认不纳入学生教学工具。
6. 模型网关的工具调用协议、流式结果和取消机制仍需适配；不能认为连接现有纯文本问答接口就已完成。

优先验证一个最小回合：学生使用英文别名提问 → Agent 澄清或补充检索 → 查向阳教材 → 有依据地解释或追问 → 由向阳保存本次记录。通过这个回合再评估是否复用更多教学能力。

## 证据限制

本报告读取官方 main 的网页和 raw 源码，网页缓存日期不完全一致；上游近期存在 core/runtime 路径调整，未获得统一 commit 锁定快照。上述入口和依赖是所读取源码的事实，不保证未来 main 不变。实施前必须固定 release/commit 并做导入、许可证与功能验证。本次没有安装、运行、性能测量或验证教学效果；不承诺具体工期、资源占用或开箱即用程度。
