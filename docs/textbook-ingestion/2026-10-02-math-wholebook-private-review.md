# 七上数学整册教师结构候选

关联 #984；本轮识别与本地教师复核，未发布生产、学生 RAG、正式知识点或题库。`source_checked` 是 AI 对照原 PDF，不是人工批准；86 个 AI 知识点、讲解和全部题目关系仍待人工确认。

## 来源与实际内容

同版原 PDF SHA256 `6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea`，210 物理页。已逐页整理196教学页：物理9–209，排除章首50/80/102/132/162。封面、版权、前言、目录、章首和后记由完整不可变 PDF 保存，不新建教学点。

38节点（34既有绑定课时、4没有数据库课时的回顾），865原文块、86知识点实体、515父题、417子问、413独立原图。父题是471练习、42原例、2有原推理的活动。42例和2活动均保留原解；3练习仅有原书部分思考，468练习没有原解；全部不可评分，AI答案未生成。原空表不回填答案，十步纸花操作仍是一道题；阅读编号不伪造习题。

每点核心原文由 `knowledge-point-core-blocks.json` 精确选择；完整上下文、例解仍留在 blockKeys，不将全部题解叫作定义。新增实数与数轴对应及三角形底高面积方法点；后者明示依据例4而不是原书新定理。概念原文、AI讲解和原解来源分开。

物理26、46、75、97、158、184、194等同页边界按实际原栏目和item归属保留。跨页题用 sourcePages；每题有稳定key、kind/type/stem/parts/options/figureKeys、多个知识点引用和答案状态。嵌套子问保留parentKey，程序步骤单列。表格支持headers/columns规范化及原空格；重复Markdown表不追加第二份。

413实际裁图来自同PDF200dpi原页，含无编号图、按键、表、七段数字等，保留图内字母/标记/题注。196教学原页另提供每节点去重预览，预览不计作裁图。独立二审：367新图与原页区域RGB像素一致、46既有样例图字节未变。物理56原式为七段数字2＋3＝8；205总复习第5题为2π。原书191例3甲丙/甲乙、第一宇宙速度单位等疑点保留sourceEditorialIssues，不静默改原文或造答案。

## 私有存储及回恢复边界

固定批次在主项目 `.local-staging/textbook-batches/<PDFhash>/wholebook-review-20261002/`；含candidate.json、figures/、source-policies/、独立审计、expected-current.json、rollback.json、service-readback.json。副本不是当前正式RAG版本。

实际运行私有根 `/private/tmp/xiangyang-main-integration-knowledge/.local-staging/private-assets/document-version-source`。教师候选保存其 `teacher-structure-candidates/62` 子目录：34数值lesson文件；4个 `offline-1-6.json`、`offline-2-5.json`、`offline-3-4.json`、`offline-5-4.json`。目录和文件限制、真实路径校验、payload hash、10MiB上限、原子替换、CAS冲突、独占导入锁、批量备份/中断恢复已有实现。撤回预检使用 `--rollback <backup> --rollback-dry-run`，实际撤回去掉dry-run；只恢复仍等于已应用hash的项，未写项保留，第三态拒绝。

独立回顾没有假造Chapter/KnowledgePoint；显式 `bindingScope=course_source_anchor`、envelope.anchorLessonId仅锁定同课程原件及版本。教师读取校验课程/KB权限、锚仍属同课程、唯一当前绑定和内容版本，左侧独立未绑定入口、无旧知识点审批按钮。绑定课时读取拒绝离线锚候选。4回顾原件路径同样受版本、来源及batch约束。

实际测试库 `127.0.0.1:55433/xiangyang_staging`，物理PG根主项目 `.local-staging/postgres/data`。本轮候选导入数据库写入0；没有改lessonContent/description/current pointer/approved。实际service读回34+4和所有PDF来源通过，旧正文及共享学生字段未改变。服务读取与运行入口加载/真实浏览器验收另留最终回执，不能用直接service读回冒充已加载。

## 可续跑入口

不重OCR：用固定 r8 manifest和此前semantic-review-20261002/artifact.json（SHA2760ecd…）作底；政策保存在仓库 `backend/scripts/policies/grade7-math-wholebook/`。编译：

`node backend/scripts/compile-grade7-math-wholebook.js <semantic-base> <r8-manifest> <output-json> <figure-dir> [rendered-page-root]`

第五参数为同PDF200dpi完整渲染目录，命名page-009.png等；可用 `pdftoppm -r 200 -f 9 -l 209 -png <same-pdf> <rendered-page-root>/page` 复算原页，重新验证来源哈希/裁图，不把不同渲染版本当原字节未变。未传第五参数时复用本轮 `/private/tmp` 既有原页目录。全书新识别正文来自已提交政策，不依赖临时事实摘要。

`backend/scripts/import-textbook-structure-candidates.ts` 先dry-run再带 `--apply --backup`，覆盖需expected-current-backup逐文件CAS。只允许本任务固定源根和测试库，源manifest SHA、原PDF SHA、实际KB原件登记、当前内容版本及绑定分别校验。

`backend/scripts/verify-textbook-structure-local.ts --source-root <actual-root> --semantic --wholebook` 逐课时及4离线节点校验来源；必须在数据库sync、源码/入口/配置切换后重新运行。只看端口ready不能证明用对库或来源根。

## 后续正式复用缺口

Question.content已有JSON，QuestionKnowledgePoint已有多对多，但本批key不是正式数据库ID；例题/练习和图文只在教师候选中。正式知识点映射/题型与答案审核、稳定媒体及版本promotion仍需独立接入与批准。现有教师预览只消费type/stem/options/correctAnswer，固定五题confirmed/published题组；不证明父子问、图、开放题完整消费或任意教材选题可布置。

错题本和AI教练须以正式knowledgePointRef和教材版本检索原文/图/关联题，不能用名字代替身份；教师作业须questionPreviewRef锁定已审核发布版本。详见Issue #984评论5945785110及本轮批次reuse-storage-contract.md。本轮没有调用学生发布或真实班级作业接口。

## 验证记录

定点schema/私有reader13项、整册政策3项、离线service权限/错课程/过期版本项通过；原复核service23项在允许回环网络下通过。沙箱运行该路由项曾EPERM，放行回环重测通过。前后端单组件build、CI模块规划8项通过。正式默认受影响部分CI、精确提交和真实5181专项证据待最终运行回执追加，不引用旧4268 CI当本次通过。
