# 八上本地处理验证记录

关联 #1117。代码基线 e1af83302c5b918577e84867cae68a76f50bfa59；执行环境为本任务工作树，2026-10-26。原始日志、教材和图片仅在私有批次，不提交教材原件或密钥。

固定来源SHA256 aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7，188物理页。主项目私有批次 `grade8-env-rerun-20261026/compiled-final/` 是实际最终输出，旧 compiled/r2/r3 为过程快照。完整路径由 Issue1117 运行回执索引定位。

- AC-01：真实PDF哈希/188原页尺寸、连续编号及全部政策哈希通过。错误原件SHA在创建输出前被拒绝。原页由Poppler渲染，未OCR。目录原页1/2实看；章节审计实际阅21+35+32页，合计90页；其余98页本轮未重读，沿用已有政策，不冒称本轮全书视觉核准。
- AC-02：首次编译导出22.61秒；同输入且所有输出哈希相同续跑0.477秒。该时间不包括初次识别、渲染及抽查。私有复制输出被修改后实际报 `Output changed: candidate.json`，原输出不动。
- AC-03：`backend/test/textbook-grade8-wholebook.spec.ts` 旧版目标断言2失败，修复后2/2通过、0跳过；排除图片alt、重复回指及图号，保留首个行内(1)。物理136页活动题与中心对称结论分开。475份题目JSON逐个读回、键唯一、scoreable=false；79点、824正文块、511分问、325图，6处局部原解保持空缺。12题新增34分问来自p42、71、75、86、88、105、106、132、134、185、187，逐题原页审计已保存。题干、原解、支持图与文章直接图分别保留，不生成答案。
- AC-04：实际本册离线页面逐一在320/390/430/1024/1440宽操作选知识点、题目JSON、打开清晰原页、关闭返回及几何配图；33节点原文全部非空，5宽均无横向溢出或脚本错误。原始 `browser-result.json` 和20张截图存于同批次 `screenshots/`。`scripts/test/local-ci-modules.spec.mjs` 14/14通过0跳过，已登记工具/测试选教材专项，未知邻近脚本仍阻断。

检查命令：backend目录 `node --test --require ts-node/register test/textbook-grade8-wholebook.spec.ts`；根目录 `node --test scripts/test/local-ci-modules.spec.mjs`、`node --check backend/scripts/compile-grade8-math-wholebook.js`、`git diff --check`。原始结果位于本工作树.runtime的grade8-before.tap、grade8-after.tap、grade8-scope-check.tap及私有批次environment-verification.json。

这是实际本地内容实跑和离线浏览器证据，不是服务端集成、生产入库、向量、真实AI或人工核准。正式部分CI、审查、合并及生产读回在Issue追加，未执行的阶段不写成通过。
