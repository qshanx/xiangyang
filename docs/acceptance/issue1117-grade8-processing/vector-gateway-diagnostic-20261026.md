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
- `node --test --require ts-node/register test/document-import.service.spec.ts test/grade8-scoped-embedding.spec.ts`：20/20通过
- `npm run build`（backend）：通过

正式部分CI、独立审查、PR、发布后的真实embedding探针、下一候选入库、25/25向量读回和AI教练真实对话仍待后续追加。
