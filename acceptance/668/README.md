# #668 生产网关源码目录迁移验收

对应候选 `34c6e32890b0bc8fc17a9abf4cdecdc8ea35806c`，主线和成功生产发布基线 `56f32c90bdf64bdbe13860f156ee0a85a9d0ebbc`。此次用本地临时目录、实际 Git 发布归档和合成回环上游完成验收。[Issue 验收范围](https://github.com/qshanx/xiangyang/issues/668#issuecomment-7179429912) · [基线生产发布](https://github.com/qshanx/xiangyang/actions/runs/45679862586)

| 验收项 | 结果 |
| --- | --- |
| 正式路径 | 国内和德国发版入口从目标提交的 `ai-gateway/` 归档。网关子树的 17 个文件内容和模式一致；连同发布模板及探针，新旧解包各 21 个文件，逐字节和根布局一致。 |
| 独立验证和回滚 | 抽出候选实际验证步骤，在旧版、新版和与 #1323 合并的树分别运行，各通过 16 项回环契约。独立验证模拟候选启动失败，回读旧归档的 Compose、清单和探针并恢复旧版本，保留失败码 1。 |
| 与 #1323 的合并 | 用 `abad721bcfc7088f542cd0a69173ef149f4bcda8` 按两种顺序模拟合并，均生成同一树 `ee34f0f304c012f55ab27860d0ced96e6cdc5288`。两个朗读计数及断言完整，合并树回归绿色。 |
| 定向回归 | 候选网关协议 16/16、Node 回归 6/6、打包路径与发布配置 8/8、后端回环夹具 19/19、规划器 57/57。独立复核修改 Dockerfile 或新增未知脚本均保留原本的全量规划，纯迁移按 backend/config/gateway 规划。 |

[验收终端图](terminal-proof.png) · [独立复核终端图](independent-transcript.png) · [独立回执](independent-transcript.txt) · [归档和合并回执](archive-and-merge.txt) · [新旧验证入口回执](workflow-both-shas.txt)

本轮保留的历史规划器用例由实施者从只读 Git 对象复跑，基线及候选均 57/57。独立验收确认的是紧邻的线上基线、候选及合并树。实际 Docker 构建、生产发布和批次正式 CI 留待后续。
