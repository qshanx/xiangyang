# 八年级上册数学整册教师候选

关联 #993。用户授权延续完成八上数学识别并接入固定本地教师复核；不发布生产、学生RAG、正式知识点或题库，不布置真实班级作业。

## 来源和完成内容

同册PDF SHA256 `aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7`，188物理页、38,017,922字节。目录/正文页眉和同哈希登记一致，但原件未含封面/版权，出版社与版别登记不冒称版权页核准。复用现有ready版本6的规范页文本和原PDF，未重新OCR。

逐页政策覆盖物理3–188共186正文页，包含第一至第五章、两项综合实践、总复习。33节点、824原文块、79核心知识点、475父题及477子问、325原图；有55原例和3原书活动，6题保留原书局部解答。所有AI讲解标“AI整理、待人工”，所有题scoreable=false，不生成原书缺失答案。表格空白、※父/子问选做、阅读例题、跨页原解和原分析均保存。

原图从200dpi原PDF页按已核区域裁切；独立对全部325图逐像素比对原区域通过，原尺寸/像素保持。320px整页预览用于快速定位，清晰原PDF访问单独核验。3-2练习复用图3-1时保留物理57来源，未伪造当前页图。

源政策在 `backend/scripts/policies/grade8-math-wholebook/`。编译产物SHA256 `22e83fe22d48343d70143e25750c6da2959dbd0c3ae1609f0d8eea261c301338`。本次独立政策/编译/图像检查是AI核查，不是人工批准。

## 实际本地身份与私有隔离

固定DB `127.0.0.1:55433/xiangyang_staging`，数据目录主项目 `.local-staging/postgres/data`。同册course58/KB56、原PDF document391、当前内容document392 ready version6/ref `document-version:392:1`，18绑定逐项复读。15未建课时节点（回顾、复习、两策略、两实践、总复习）只保存私有文件及同册原件身份锚，不创建DB绑定或占位知识点。

实际来源根 `/private/tmp/xiangyang-main-integration-knowledge/.local-staging/private-assets/document-version-source`，33文件存于其 `teacher-structure-candidates/58/`。七上62目录及既有其他任务私有素材不动。原书和规范清单分别按各自SHA256存于不可变sha256目录。导入以同KB可信登记、当前ready PDF sourceFileHash/实际版本/字节hash核验；保留七上JSON清单来源模式，不开放跨书hash代换。

候选、原图、完整政策、备份、独立审计及当前验收状态位于主项目 `.local-staging/textbook-batches/<PDF完整哈希>/grade8-wholebook-review-20261002/`。本地导入DB写0；18课时lessonContent仍NULL，原description和人工记录保留。CAS覆盖、原子替换、完整备份、批量恢复第三态冲突拒绝。具体运行HEAD、CI证明、浏览器状态以该批次带时间戳回执及implementation-state.json为准，不拿源码存在或健康200证明页面已加载。

## 验证和复用边界

导入干跑八上18+15、七上默认34+4均通过。聚焦reader/service覆盖来源代换、过期版本、教师权限、独立节点锚、※子问、分析块、原表和跨节图；默认受影响部分CI在稳定树执行。真实浏览器须在固定5181正常管理员登录后核对选书、定义/AI讲解、配图、原分析/解答、※、独立节点和刷新。登录待完成时明确未验，不造token或重置账号。

本轮是可审阅教师候选；没有学生正式发布/RAG索引替换，也没有把这些父题写入Question表。现有questions.content JSON、QuestionKnowledgePoint多对多具备结构承载，但现有教师预览与固定5题任务导入不直接支持整册任意题。后续promotion需独立确认结构映射、正式知识点/题版本、人审与答案可评分、错题本/AI教练及布置任务真实消费路径；识别完成不等于这些接入已完成。

## 2026-10-26 固定原件的本地复跑

关联 #1117。阿磊要求先修复教材处理环境，再实际跑八上数学。原件仍为同SHA256的188页PDF；本轮复用历史已核政策，当前原页抽查与历史逐页结果分别记录，不把重新渲染188页称为188页重新读完。

已有临时工作树路径可能已不存在；从主项目固定私有根的 `sha256/aa/<本册完整哈希>` 核对真实原件，不恢复旧临时目录、不复制旧数据库指针。本轮统一新输出目录 `grade8-env-rerun-20261026/`，不覆盖 `grade8-wholebook-review-20261002/`。

准备原页只需要现有 Poppler 的 `pdftoppm -r 200 -png <同版PDF> <新批次>/pages/page`，不需要安装 PyMuPDF 或启动OCR。编译/导出入口使用Python标准库、Node及backend现有sharp；阅读页数学公式复用frontend已安装的KaTeX，不联网下载。

```bash
python3 skills/xiangyang-textbook-rag-ingestion/scripts/run_grade8_review.py \
  --source <已核同版PDF绝对路径> \
  --manifest <历史同版manifest.json绝对路径> \
  --pages <本轮188张200dpi原页目录> \
  --output <本轮独立输出目录>
```

入口先核对PDF哈希、188连续页、原页尺寸与哈希、政策/编译器/依赖/预览模板指纹，再调用已有整册编译器。输出包括完整candidate、79点对应关系、逐题独立JSON、question-bank索引、规范正文块、未向量化RAG候选、离线reader-preview及紧凑run-receipt；每个实际文件的哈希留在回执，完整原文/图/原始日志保留本地，不向工程日志重复粘贴。

同输入及全部已记录输出哈希一致时直接复用；输入变化须新开输出目录，输出被改写则拒绝静默复用。编译失败保留失败阶段；没有渲染清晰原页或来源不匹配时在编译前失败，不自动重OCR。

知识点 `articleFigureKeys` 只取定义依据块直接图，`supportingFigureKeys` 保留其他相关图，原 `figureKeys` 仍是完整关系集合；题图不混作文章直接图。题卡保留完整stem、子问、原分析/原解、图和来源；阅读显示可以隐藏已有实际裁图承接的生成图片token，原始文本和题图不能删除。

这些JSON是**本地内容复核/调用候选格式**，不是服务器native-v3导入包，不可直接冒充上传就绪。当前不写数据库、生成向量、发布网站、授权评分或代写人工确认。网页交互证明阅读产物可打开，不代表线上AI教练、真实后端或整册人工内容验收已完成。
