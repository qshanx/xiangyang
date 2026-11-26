# #1326 本地界面验收

候选提交 `60968f416e6fa5366c023d3b60eda07d576817bf`，基线 `9897043c68b6cb4ee043cfdc86987d46cae06245`。环境为 Chrome 1440 × 900。

后端使用与复现一致的错误上游回包，分别调用修复前后的真实判分服务，生成实际回执。Chrome 打开真实的电脑版拍题教练界面，提交同一选项并回放各自的服务回执。测试使用合成会话数据。

| 场景 | 修复前 | 修复后 |
| --- | --- | --- |
| 集合元素个数，提交 A | 判错 | 判对，可以完成 |
| 逆时针旋转 90°，提交 B | 判错 | 判对，可以完成 |

该录屏验证判分回执及其呈现，隔离 PostgreSQL 端到端测试另记。三角板题另核。

![关键状态对照](comparison.png)

- A. Set cardinality · [修复前](1326-sets-before.png) · [修复后](1326-sets-after.png)
- B. Coordinate rotation · [修复前](1326-rotation-before.png) · [修复后](1326-rotation-after.png)

[实际判分回执](test-receipts.json)

[打开实录](verification.mp4)
