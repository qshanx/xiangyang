# 八上向量网关生产诊断

关联 #1117；Spec AC-15。本记录只描述已发生的生产失败和本次补救合同，不把代码、机器质量或部署成功写成向量完成。

## 生产基线

- 生产代码版本：`490c1eef9bdfbf2b74e5036839264cff2715141b`
- 发布工作流：<https://github.com/qshanx/xiangyang/actions/runs/40350148875>
- 发布前备份：`/data/xiangyang-backups/20261026T153219Z-pre-490c1eef9bdfbf2b74e5036839264cff2715141b`
- 新候选：`document-version:392:5`
- 机器质量：`approved`，策略`textbook-semantic-quality/v2`
- 向量目标：`grade8-math-embedding-v1`，1024维，25 chunks
- 实际结果：候选失败，旧`392:3` lexical ready继续生效；没有切换当前版本

## 已排除项与仍待确认项

25个实际chunk字符数范围196–1186、合计17948，不超过当前提供方公开的单条输入上限；因此没有通过截断教材或减少chunk来掩盖失败。现有失败码`VERSIONED_PIPELINE_FAILED`无法区分上游拒绝、路由、模型或响应错误，且旧发布只探测chat/TTS，没有实际调用embedding。

本次只补两项：发布时经生产同路径执行document/query embedding探针；版本化导入仅公开有界`VECTOR_GATEWAY_*`类别。没有手工改数据库、向量表、质量结论或ready pointer。

## 合并前验证

- `bash -n deploy/scripts/verify-ai-gateway-model.sh`：通过
- 独立审查首次发现实际env清单经shell source后JSON引号丢失；[旧目标对照](./vector-probe-before-20261027.md)实际exit 1。
- 修复改为按Docker env文件原始字节读取固定`grade8-math-embedding-v1`和1024维；[受控HTTP回归](./vector-probe-after-20261027.md)23/23通过，同一测试先复现旧投影失败再验证新路径，实际到达document/query，并验证坏query响应或错误路由维度都exit 1。
- 失败码由泛化前缀匹配收成明确内部白名单；[同一回归文件在旧版目标失败、修复版通过](./failure-code-red-green-20261027.md)，同时核对受控网关类别、伪装私有文本和已知内部类别。
- `npm run build`（backend）：通过

第一次正式部分CI绑定`83685ee0`通过，但独立审查未通过并阻止PR，不能沿用为修复后证明。精确新提交的正式部分CI、独立重审、PR、发布后的真实embedding探针、下一候选入库、25/25向量读回和AI教练真实对话仍待后续追加。
