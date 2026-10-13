# AC07 人工核对后真实长几何分步阅读续验

- 真实执行结果：通过。29 个显式检查与其余 assert 通过，1440 / 390 两个视口；Chrome 已正常关闭。
- 精确版本：HEAD `fdf09d40894cbeb1c78614e96289f928611b10b3`；执行时 dirty 仅根任务验收文档。LearningMapSteps blob `c5e0257a8c7e9660a9e57fb401bfceb07c0204c5`，SHA256 `68b291102f57961aada9ffa8d9a3c7d76e4947feb0b9f5af37e97155a585b916`。未改产品源码、模型配置或 CI。
- 使用合成学生470与原候选题 `98995016-b9b9-44cc-8acc-ef669461cd8c`，新会话 `ade2fb41-8499-4400-a80c-dfea9f41dae7`。
- `manualReviewCorrected=true`。通过正式学生 PATCH card 接口人工核对准备样本，只提交 title/type/subject/options/userAnswer 五个现有可编辑字段。没有数据库 seed，没有修改 rawCard、正确答案或验证字段；原 userAnswer、原模型 rawCard、原图字节均精确保持。
- 原始自动识别仅识别标题且错误标记 complete 的质量失败仍保留在 `/private/tmp/issue1066-real-long-geometry-evidence/evidence.json`。不能把该续验称为自动识别通过。
- 前端编辑器 driver 失败独立保留：首次误等 crop；attempt2 不支持组合键语法；attempt3 键盘全选未生效，精确题面断言发现残留旧标题。attempt3 有一次正常 PATCH，后续正式 PATCH 精确修正；这些失败不能冒称 UI 编辑验收通过。

## 人工逐项语义复核真实模型输出

原图条件：∠ABC=90°、AB=6、BC=8、D为AC中点、连接BD。原图合成错误答案14/7/7/28/48单独保留，不被当作参考。

真实 solve 返回：`（1）AC=10 cm；（2）AD=DC=5 cm；（3）BD=5 cm；（4）周长为24 cm；（5）面积为24 cm²`。

其 explanation 独立给出：AC=√(6²+8²)=10；AD=DC=10/2=5；直角三角形斜边中线BD=AC/2=5；周长6+8+10=24；面积(1/2)×6×8=24。六个待核对量10/5/5/5/24/24全部正确。

真实地图与9步输出保留图形条件、全部五问、平方/开方/分数/面积公式、原作答差异核对与检查提醒。步骤顺序为：条件→AC→AD/DC→BD→周长→面积→结论→原答差异→检查。

两视口均实际点击一步步作答、前后翻阅至末步，第2步刷新保持、边界禁用、返回全文内容精确一致、全文模式刷新保持。原图弹窗1200×1600可见且回读 SHA 不变；公式累计67个KaTeX节点；无横向页面溢出；读取前后 coaching API 全字段一致，无作答、phase或completion变更。真实浏览器仅1个正常lazy map POST。

## 证据

- `evidence.json`：真实API请求状态、模型完整输出、版本、字段比对、浏览器写入记录。
- `source-diagram-1440.png` / `source-diagram-390.png`：原图弹窗。
- `last-step-1440.png` / `last-step-390.png`：第9步、上一/下一/返回按钮。
- `full-map-restored-1440.png` / `full-map-restored-390.png`：全文恢复。

这是隔离本地合成样本真实联调，不是生产或独立人工最终验收。整页自动定位和长题识别的独立质量缺陷仍未解决。
