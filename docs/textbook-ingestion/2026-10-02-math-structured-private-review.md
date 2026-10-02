# 七上数学教师结构候选本地实施（关联 #984）

## 范围与来源

本分支增加教师复核页面的独立结构候选展示、受权限约束的原PDF读取，以及可续跑的生成/私有文件导入入口。候选均待人工复核，缺原书答案，不可评分；不更新课程绑定、RAG指针、正式题库或学生学习正文。本次没有生产发布或人工验收授权。

目标为固定本地Course62/KB51。课程当前binding为Doc398 ready版2；候选OCR来自Doc515 ready版8对应清单；原件为同KB的Doc397 PDF。磁盘解析产物目录编号459仅用于定位历史文件，不是文档身份。

- 原PDF SHA256：`6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea`，210物理页。
- OCR清单 SHA256：`f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f`。
- 最终v3产物 SHA256：`eb3da722d9a17ad5c0a75bc3cd410315589140118306f4bef39902491c58f6fb`。
- 每节batchId追加结构内容摘要，同输入幂等；结构修订会使旧原页请求失效。

## 私有边界及续跑

持久产物和备份根：

`/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-staging/textbook-batches/6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea/structured-review-20261002/`

其中`structure-candidates-v3.json`为最终产物，`private-candidate-v3-backup.json`为v3覆盖前逐文件备份，`v3-file-readback.json`为34文件与产物逐字内容比对回执。旧v2保留历史，不作为当前验收成果。

教师API私有候选物理根为：

`/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-staging/private-assets/document-version-source/teacher-structure-candidates/62`

目录700、文件600；数值course/lesson路径、realpath及symlink检查、文件内容hash、原子替换、独立导入锁、逐文件CAS和备份。读取须经过现有教师/课程/知识库权限、当前绑定及来源版本校验。原件接口另核可信PDF登记、当前OCR版本、可信清单内原PDFhash和真实immutable bytes。不开放公共上传URL。

导入默认干跑。按项目Skill入口传入原PDF/清单/产物，写入使用`--apply --backup <新文件>`；单项覆盖使用`--expected-candidate-hash`，已登记整批更新使用`--expected-current-backup <上批备份>`逐项核对appliedHash。`--rollback <备份>`预检查全部目标，撤回已应用项、保留仍等于previous的未写入项；第三态冲突阻断整批。候选导入数据库写入0。

早期样例曾写lessonContent，发现学生链路消费整个JSON后立即撤回。Chapter693恢复精确SQL NULL，旧description1126字符；最终所有候选改为上述私有目录。不能用教师UI标签代替数据隔离。固定库复读共享候选字段为0；不新增表或迁移。

## 实际覆盖与缺口

1-4按原PDF物理40–42页形成8个完整原文块、2个知识点候选、5道逐题候选、7幅实际区域PNG。保留故事、测量活动、尝试·思考、全等推理、随堂练习及习题1.4.1原顺序；原书未标例题，不伪造例题或答案。图1-42的A/B/C/D/E归图，正文线段、角与公式保留。来源校对不等于人工批准。

全册原outline39含非教学后记APP-1；v3保留38教学/回顾/复习节点、981块、491逐编号题目候选、9知识点候选（2为1-4校对样例、7为未命名自动讲解候选）。76块仍未分类；其他37节点未经全文/公式/图形/逐题完整性人工核准，逐编号数量不是真实完整题数。自动图形未做可证实对应时关系为空待核，不把同页所有图挂到每块，不凭大写短行删除数学内容。

34节点能匹配现有binding且落地文件与v3逐项一致，无空节点。1-6、2-5、3-4、5-4回顾无独立绑定，只存全册产物，当前树UI不可查；不造占位知识点。TOTAL-1映射原outline无sectionCode的总复习题。物理50/80/102/132/162为下一章导语，未混入上一章复习；原PDF可追溯。四处同页回顾/复习真实锚已修正，物理97页前置上节题目续文另归原节。

登录等待时的可独立审阅样例：

`/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-staging/teacher-structure-review/1-4-review.html`

该HTML不能替代真实教材页面验收。

## 本地运行与检查

运行组合副本为`/private/tmp/xiangyang-structured-review-runtime`，保留此前实际运行副本中的HomeCoachLoginDialog修复，仅覆盖本任务后端教材读取/合同和教材复核Vue。自己的Git分支不纳入该登录修复。完整启动始终使用canonical `bash scripts/local-staging.sh start`，固定55433/3011/5181/3091；未sync、未清库。

曾借用旧运行导出副本的非canonical钩子，后发现其从backend.env沿用5432默认库，导致真实列表缺表500。立即用canonical钩子停旧服务并恢复固定55433配置，未执行迁移或造表。固定库本已有rag.textbooks与正式迁移；显式service查55433不证明实际后端配置正确。修复后真实进程env只读核对为127.0.0.1:55433/xiangyang_staging，pg_stat_activity有应用连接。会话切换需用户正常登录，不探测凭据。

最小检查：新增合同/私有隔离/来源替换/跨版本/悬空引用/不可评分/部分批次恢复/空教学候选/回顾分界共8项通过；CI规划器8项通过。真实Prisma service读回34文件，1-4为8块/2点/5题/7图，权限来源原PDF156873941 bytes，过期batch拒绝；共享lessonContent候选字段0。此为真实service调用，不能冒称HTTP浏览器验收。

此前脏树默认部分CI各组通过但未签发提交证明，不能作发布证明。稳定提交后的正式默认部分CI结果与父侧真实浏览器验收证据须另补；截至此记录仍未据此宣布整册通过或关闭Issue。

## 本轮接入真实本地main

阿磊明确要求在当前main查看识别效果。集成前main为53a4fefa6de8f2634f8daaac1cb0354b2206d319，合入99a4fbb8后为225cb1e59ca8105ff422887f338c562d3a2ad255，保留拍题、导航、登录和上游全部修改。队列前置检查失败后shell仍继续merge，立即停止后续动作并核对：新锁归属xiangyang-release-987工作区，其被测树未改变；不将其证明用于本main。队列空闲后再接入来源和验证。

当前main运行来源根为`/private/tmp/xiangyang-main-integration-knowledge/.local-staging/private-assets/document-version-source`。该根此前为空；本轮仅原子复制数学34候选、原PDF与OCR清单共36文件，每项预检冲突和SHA256并保存备份计划。未替换其他任务根、未sync或改数据库。复制回执保留在原固定批次`main-integration-source-copy-2026-10-02T02-56-01-399Z.json`。

新版只读verify接受实际来源根，独立检查55433物理data_directory、课程当前绑定、可信清单与原PDF登记，再读34候选及原件；本轮actual-root读回通过，来源根为上述当前main路径，数据库仍为主项目固定物理数据根，1-4为8块/2点/5题/7图、PDF156873941bytes、原文1126字符和NULL保持、共享候选字段0。此仍是service调用，真实网页专项由父任务执行。main旧全树CI存在无关拍题/前端失败，须保留其边界，新的默认检查与实际加载证据另存精确HEAD后补，不冒称整树通过。
