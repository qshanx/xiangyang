# 七上数学知识点语义与原图续跑

关联 #984，续接本册教师私有结构候选。本轮阿磊明确要求实际配图保全，以及可讲解、可学习的明确知识点；独立任务分支 `codex/textbook-math-semantic-figures`，不写共享 lessonContent、学生正式 RAG 或题库。

## 原书纵向样例

“1-1 认识三角形”完整物理页9–22（印刷2–15），下一节从物理23页开始。逐页看原书后保留76正文块，17个明确知识点候选，39幅实际裁图（21正式图、无号分类表、17幅随堂/习题图），30道父练习及4对原书例题/原解。三角形中线定义在物理18页，引用图1-17在物理17页；按角分类的无号三列表完整保存。“三条高所在的直线”保留限定，不改成三条高线段共点。例4面积方法有原书例题来源，不冒称原书另列定理。

名称、学习目标和讲解显式为AI整理pending；完整原书依据引用正文块，定义片段须在这些块中实际出现。所有习题缺原书答案，保持不可评分。例1–4原解独立保存、明确配对。图形从同哈希原PDF按200dpi重新渲染并裁取已核区域，未放大旧PNG。区域与PNG SHA清单在批次中可复算。

## 可续跑入口

先复读固定数据库真实身份、运行代码入口和来源根；不能凭端口ready替代。当前登记运行源根为 `/private/tmp/xiangyang-main-integration-knowledge/.local-staging/private-assets/document-version-source`；数据库物理根仍为主仓 `.local-staging/postgres/data`、55433/xiangyang_staging。导入必须显式指定当前 `--source-root`，保留CAS预期hash与可撤回备份。服务切换仍仅通过canonical `scripts/local-staging.sh`，与当前环境所有者协调，不sync。

1. 原PDF物理9–22用pdftoppm以200dpi渲染为 page-prefix-009.png … 022.png；其他页预览可较低分辨率，清晰原PDF保留。
2. `node backend/scripts/enrich-grade7-math-structure.js <已核v3产物> <r8原清单> <新产物> <样例page-prefix> <图形目录> <其余页preview-prefix>`。清单hash/PDF身份必须与基线一致，输出内容hash生成稳定批次ID。
3. `backend/scripts/import-textbook-structure-candidates.ts`：先干跑；使用 `--project-root` 指定固定DB物理根所属项目，`--source-root` 指向当前已核私有存储；`--expected-current-backup` 指定逐文件hash。实际写只在明确 `--apply --backup` 后发生，数据库写入0。
4. `backend/scripts/verify-textbook-structure-local.ts --source-root <实际运行根> --semantic`：复读34绑定候选、1-1的17点39图30题及4对原解、1-4旧样例、同版原PDF、过期批次拒绝、共享正文零候选字段。其结果是实际数据/服务合同核查，不是实际浏览器验收。

## 整册与限制

基线38教学/回顾/复习节点中34已有绑定；1-6、2-5、3-4、5-4没有独立课时绑定，保持离线候选，不造占位知识点。APP-1后记不是教学节点。

1-1及1-4实际裁图与正文关系已来源校对，仍无指定人工审核通过。其余节点每物理页一次独立 `pagePreviews` 保存原图，标明whole_page_unlocated/needs_review；其余节点179唯一原页对应185节点页；样例另有1-1十四页、1-4三页原页预览，不能计作逐图已裁、已关联。旧全册自动正文和题目边界仍待核，存在同页小节续文风险（如物理88、121、184页），不得称整册全文正确或492题均完整抽取。全册84点均有AI讲解：1-1的17点、整册编辑目录66点、1-4保留的明确对应边相等1点（非匿名占位）。目录66点尚未全部原页校对。全册语义目录由原书已有正文依据继续整理，引用明确block，不以正则短句临时命名。

## 当前验证状态

结构合同11项与grade8 bootstrap fixture修复5项定点通过；CI规划8项通过；前端类型检查和build通过。旧main19f24296 CI记录在 `.runtime/local-ci/20261002-110121-32669`：backend2435项2364通过/1失败/70跳过；frontend767项604通过/2失败/161跳过，browser中止且没有成功证明。TS2339由既有测试fixture union字段不一致引起，仅在本任务分支增加相同sourceText空字段，最小测试通过。两个旧导航测试失败不由本轮教材修改引入，保留owner闭环范围。

本轮正式部分CI、实际候选写入/撤回回执、运行源码和浏览器专项验收将在稳定版本后追加。此记录不构成发布或人工验收。
