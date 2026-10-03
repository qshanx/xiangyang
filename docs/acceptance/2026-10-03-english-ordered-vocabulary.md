# 七上、八上英语原书词序学习

关联 #1013。阿磊于2026-10-03确认复用AI教练现有词汇学习页，首次学习按原书逐词推进并保存续学位置，复习独立进入。该确认不包含生产教材发布、合并或部署。

## 用户路径与完成标准

学生从AI教练进入词汇学习，选择年级、版别、册别和单元。“按教材顺序学新词”按原书Vocabulary in Each Unit顺序逐词显示讲解与练习，查看反馈后显式进入下一词；退出、刷新、暂停与恢复继续同一轮次。复习独立安排，不抢占新词序列，也不追加新词。

首次引导进度和掌握度分开：真实新词任务推进记录及合法旧学习记录可复用，不能伪写双向掌握状态。答错或看答案后推进仍可安排后续复习；顺序模式禁用跳词。已有旧混合轮次要明确继续原轮次，不能创建另一种模式绕过它。

明确的教材/单元目标无法匹配时显示原目标错误，不能落到另一本书。单元有缺失、未发布、音频/讲解待核或精确词头映射缺口时显示等待内容处理，不能跳过并误报单元完成；后续单元保持前序约束。

## 独立原序数据

| 册别 | 主词表（含专名） | PDF SHA256 | 序列内容SHA256 |
|---|---:|---|---|
| 七上 | 368 | a628409a0bccc66f03f99cc0020392215f721c4f295da248674a7a8ca699472e | 19af6fe9189e859eca13be1c57ffa427f1dbc5ac51995e366a492524c45c6513 |
| 八上 | 471 | c95e259fb5a335f655707e3a115012910ab2d6839da4ad3ff709c38168abcbe0 | cb405eb65ec7a8defed7a90a62e26dcbb44552422c3b06fdf2affc4d91a096db |

运行时窄资源在`backend/src/vocabulary/source-data/grade7-upper.ordered.ts`及`grade8-upper.ordered.ts`，按完整scope、单元、精确原词头对应词库身份，保留原序号、原始物理/印刷页和sourceEntryKey，不带本机UUID。源词表哈希分别为`baea5e8ac08a8e0c6cc2b5cc21cb54f00db41db902dbc144fc69060b561c806c`和`ef3e9bab639a91b58a81274c2f819ea48b00d6d18b62c6efb13b19a3d56a2573`。

生成时独立核对词表文件哈希、368/471条、每单元连续序号，以及逐条scope/unit/headword/entryKey/unitOrder/bookOrder与已有交付manifest一致。资源的发布状态由实际数据库判断，不永久沿用识别批次的draft标记。六条待复核别名不做模糊匹配。

原PDF、正文、题目、脚本、图候选和完整词表仍在固定主checkout `.local-staging/textbook-batches/<PDF SHA>/english-ordered-vocabulary-20261002/`，本轮不重新OCR、不搬迁数据。RAG解析456块，向量0，尚未验证学生在线检索。

## 版本与数据边界

新增轮次默认模式为mixed以兼容旧记录，ordered/review为显式新模式。新ordered轮次冻结本单元的已发布内容版本与原书位置，并保存序列内容哈希；追加任务从冻结位置排序。active ordered和新review不执行会替换内容版本的legacy choice升级。旧内容引用、旧作答历史与旧轮次不回填调序。跨单元复习的轮次单元和题面所属单元分别保存，暂停及刷新请求保持轮次范围。

70个缺项已通过既有本地教师词库入口导入草稿（七上24，八上46），均未新增发布；原769当前身份/引用及1113旧内容版本保留。当前七上UNIT-1至少7个草稿缺口，八上UNIT-1至少7个草稿加1个精确词头差异，两册尚不能声称全序学生可用。

教师私有候选57份已装入固定主目录，保持pending_human_review。八上Course146主要栏目候选与旧Course65绑定分开；候选文件安装验证不替代真实教师页面或人工结论。

2026-10-03经唯一钩子启动固定环境，未执行sync。数据库身份为`xiangyang_staging / xiangyang_staging / 127.0.0.1:55433`；PostgreSQL data_directory及document-version-source的realpath均在主checkout固定`.local-staging`。备份后仅应用`20261003010000_vocabulary_original_order`兼容迁移；旧9轮均为mixed，1122条冻结内容position/source_entry_key均仍空。真实教师页面重定向登录，等待用户在页面登录；没有绕过认证。

已有目录服务的真实数据库只读核对：七上原序368，精确已发布且教学就绪342；八上原序471，精确已发布421，教学就绪0、讲解待核421。七上UNIT-1为58/51/51（应有/已发布/就绪），八上UNIT-1为59/51/0，两册均contentPending且后续单元locked。此检查未使用学生身份，不能称学生完整页面验收。证据为固定交付目录`feature-acceptance/fixed-catalog.verification.json`。

## 本轮验证记录

公开学生词汇服务与页面边界采用实际red/green小片验证，覆盖原序追加、复习隔离、版本冻结及续学冲突。前端7个新增页面/API fixture与2个既有混合模式fixture实际运行，无跳过；最后跨单元和locked提示失败用例复跑通过，Vue类型检查通过。fixture不连接真实学生词库，不构成两册实际学习验收。

五宽320/390/430/1024/1440px、花园和smart-blue双主题的入口/学习/待发布/旧轮次四状态共40张截图在固定交付目录`feature-acceptance/frontend-fixture`。检查横向溢出、首屏主操作、暂停/返回、看答案入口及旧轮次继续按钮；root亲看390/1440入口、320学习和390待发布。保留既有score表现，首次推进进度单独标示。

统一部分CI的自动计划为backend、config、frontend，基线`39b565dce6011b8fbd44350f019ffb1cb4d64366`。实际执行结果和精确提交将追加关联Issue；未执行全量CI。教师登录、两册真实学生完整路径、教材发布、线上验收和人工结论仍未完成。

专项检查：错误旧sortOrder与乱序关系读取下连续六词（跨5词追加）、冻结版本保持、刷新/暂停续学、跨单元/跨书隔离、未发布缺口、独立复习、旧mixed共存及旧首次学习事实保留。页面分别检查320/390/430px与1024/1440px的主操作、返回、滚动、遮挡和溢出。

本地完整环境仅通过`bash scripts/local-staging.sh`，不自动sync；数据库及教材文件实际目录保持主checkout的固定`.local-staging`，工作区只通过链接引用。未实施生产写入或部署，Issue保持Open，未代写人工验收。
