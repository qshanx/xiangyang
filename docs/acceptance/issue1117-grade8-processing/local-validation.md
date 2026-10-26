# 八上本地处理验证记录

关联 #1117。代码基线 e1af83302c5b918577e84867cae68a76f50bfa59；执行环境为本任务工作树，2026-10-26。原始日志、教材和图片仅在私有批次，不提交教材原件或密钥。

固定来源SHA256 aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7，188物理页。主项目私有批次 `grade8-env-rerun-20261026/compiled-final/` 是实际最终输出，旧 compiled/r2/r3 为过程快照。完整路径由 Issue1117 运行回执索引定位。

- AC-01：真实PDF哈希/188原页尺寸、连续编号及全部政策哈希通过。错误原件SHA在创建输出前被拒绝。原页由Poppler渲染，未OCR。目录原页1/2实看；章节审计实际阅21+35+32页，合计90页；其余98页本轮未重读，沿用已有政策，不冒称本轮全书视觉核准。
- AC-02：首次编译导出22.61秒；同输入且所有输出哈希相同续跑0.477秒。该时间不包括初次识别、渲染及抽查。私有复制输出被修改后实际报 `Output changed: candidate.json`，原输出不动。
- AC-03：`backend/test/textbook-grade8-wholebook.spec.ts` 旧版目标断言2失败，修复后2/2通过、0跳过；排除图片alt、重复回指及图号，保留首个行内(1)。物理136页活动题与中心对称结论分开。475份题目JSON逐个读回、键唯一、scoreable=false；79点、824正文块、511分问、325图，6处局部原解保持空缺。12题新增34分问来自p42、71、75、86、88、105、106、132、134、185、187，逐题原页审计已保存。题干、原解、支持图与文章直接图分别保留，不生成答案。
- AC-04：实际本册离线页面逐一在320/390/430/1024/1440宽操作选知识点、题目JSON、打开清晰原页、关闭返回及几何配图；33节点原文全部非空，5宽均无横向溢出或脚本错误。原始 `browser-result.json` 和20张截图存于同批次 `screenshots/`。`scripts/test/local-ci-modules.spec.mjs` 14/14通过0跳过，已登记工具/测试选教材专项，未知邻近脚本仍阻断。

检查命令：backend目录 `node --test --require ts-node/register test/textbook-grade8-wholebook.spec.ts`；根目录 `node --test scripts/test/local-ci-modules.spec.mjs`、`node --check backend/scripts/compile-grade8-math-wholebook.js`、`git diff --check`。原始结果位于本工作树.runtime的grade8-before.tap、grade8-after.tap、grade8-scope-check.tap及私有批次environment-verification.json。

这是实际本地内容实跑和离线浏览器证据，不是服务端集成、生产入库、向量、真实AI或人工核准。正式部分CI、审查、合并及生产读回在Issue追加，未执行的阶段不写成通过。

## 独立审查后的恢复与目录修正

首次审查实际指出：无回执旧目录、失败尝试覆盖，以及原页相对路径写死。修复后拒绝无回执非空目录及running/compile_failed尝试，保留原回执和日志，要求新目录；成功缓存仍逐文件验哈希。预览原页地址从本次实际pages相对路径生成，输出放在guarded-r2/compiled（与pages不同层级）再次真实编译和浏览器检查，旧compiled-final不覆盖。

本目录附原始before/after/scope TAP、实际浏览器执行代码、browser-result及guarded-execution机器记录。source-fingerprints绑定回归源码；guarded-execution绑定修正后runner、模板及编译器。before目标红绿记录最初文件名grade8-math-wholebook.spec.ts后来仅改名为textbook-grade8-wholebook.spec.ts以纳入教材分流，最终同断言再次运行2/2通过。私有原书/截图不复制进Git；JSON执行记录不含教材正文、令牌或学生数据。

本次入库准备的额外原页核对发现物理108旋转活动漏写中心O，已按原图补回，其他正文与既有已核批次一致；29处多页标注另有逐块文字实际页核对，属于生产包准备的私有证据。新输出30.584秒完成，五宽浏览器通过。guarded-output保留首次修正中变量名错误导致的原页打开失败；guarded-r2为修正后结果，无覆盖旧失败批次。

## Native-v3整册真实编译与大小边界

同版325原裁图转无损WebP逐像素一致，实际书包约39MiB，旧解码器真实抛出STRUCTURED_TEXTBOOK_V3_FILE_SIZE。修复后10项v3单测全部通过，包含17MiB有效书包及书包64MiB/题卡16MiB超限拒绝。实际本册经VerifiedTextbookImportService.readCandidate及DocumentVersionArtifactCompiler编译：188来源页、33小节、132模块、79知识点、653内容卡、325图；1883contents、165可检索块、25待生成向量的chunks。所有题卡都不进入通用chunk，questionChunkLeaks=0。未调用OCR或PDF重解析。

653内容卡=475原父题（保留511分问）+178思考探究；另5处章导语保存在824原文块及188页规范正文中，未把章导语包装成题目。保留原来183条非题活动的完整文字，其中这5处只作为来源正文。旧candidate使用多页上下文的29块，已独立逐块读原图并分成实际文字跨度，保持文本与表格顺序，不把上下文页当文字页。

这是实际本册服务解码/产物编译验证；尚未生产写入、生成向量或新版本网页验收。原始兼容回归日志在本工作树.runtime/grade8-deploy/native-decoder-r3.tap，脱敏机器结果及源码/导入包指纹载于guarded-execution.json。

## 最终续跑、原始审计与真实JSON入口

最终guarded-r5/compiled把实际原页相对路径加入输入指纹；同188张图恢复到不同实际路径再用旧输出续跑，明确报Inputs changed且全部输出哈希未变。现有六类负例逐条原始错误在guarded-execution.json中；475份独立题卡逐条key、来源页、分问标签、知识点关系、未评分状态及字节哈希也逐条记录，12题的原页审计提取记录分别绑定三位审计者的原始报告与原图SHA；不提交教材正文或图。

浏览器现在实际点击“查看本题 JSON”，读取新页面真实JSON并校验题号/未评分，随后返回阅读页，五宽分别记录实际JSON字节/哈希。file://浏览器不保证download属性下载，因此按实际行为命名为“查看”，独立JSON仍可保存及后续调用；不再把检查href或文件系统读取当成点击通过。手机端实际进入3-3练习的15列宽表，记录容器clientWidth/scrollWidth，局部横向滚动且页面不溢出；再检查知识点与原页弹窗。

knowledge/practice五宽PNG为同一真实浏览器当场截图，仅临时用visibility:hidden遮蔽教材原文、原图和原表内容，保留布局占位；截图后立即移除遮蔽再继续实际交互。它们证明双端布局及操作位置，不证明被遮蔽的原文/图正确。未遮蔽原始截图及宽表保存在私有批次guarded-r5/screenshots，原图内容不进Git。browser-runner原始代码明确展示遮蔽发生在实际检查之后；JSON打开、来源清晰度和宽表测量均在未遮蔽状态执行。

此前r3的部分CI教材后端及构建通过，配置所有断言通过，但执行期继续修复使阶段输入发生变化，入口正确拒绝签证；该轮不得作为最终提交通过证明。最终稳定树再经统一入口核验，不删除失败日志。

## 八上复核明确入口接线

真实受控HTTP浏览器测试通过2/2（17.85秒），其中原七上完整五宽及错误/恢复/身份隔离保持；新增八上五宽通过KB56/Doc392读取、四栏目、无七上正文回退和无横向溢出。登记helper另外验证错误KB、未登记Doc391和Doc522就绪版本冒用均拒绝。完整原始输出追加after.tap.txt，五宽合成截图为grade8-entry-*.png，真实请求与源码指纹载于guarded-execution.json.websiteSourceCompatibility。它是合成来源，不冒充生产八上截图。

新增分流截图记录曾误插入两个历史测试回调导致root未定义，独立审查实际发现；已删除误插行，仅保留本票自有case。修复后41/41分流用例通过；旧配置失败日志保留，不称最终CI通过。所有新代码与证据稳定后再执行正式组合部分CI和独立审查。

## 正式服务入口的大小修复闭环

独立审查发现prepare与CLI仍有16MiB前置拒绝，不能仅凭解码器readCandidate通过称上传兼容。现统一书包入口64MiB、题卡16MiB，v2解码仍保持原16MiB约束。新增同一prepare测试在基线服务实际报“结构化教材包或题卡JSON不能超过16MB”，修复后通过；旧v3解码器同一新测试实际FILE_SIZE失败，原始红绿输出均追加before/after。旧实现由Git e1af8330读取，仅在独立进程中替换加载；测试正文未变，非类型/导入错误当目标失败。

本册40,558,171字节书包已从真正prepare入口进入原件身份校验及产物编译，accept cutover边界使用确定接收器（只记录不写库）；实际188页原PDF按SHA匹配。结果仍为33小节/79点/653卡/325图/25待向量chunks，题卡泄漏0。该验证明确不替代生产数据库和真实模型。v2/v3合计28项通过0跳过。

九上浏览器旧用例在无课程参数时等待旧课程正文，但当前已批准默认七上新版、元数据失败不回退。将九上场景入口明确为reviewCourse=78，保留全部原断言，不修改业务默认；独立九上实际浏览器1/1通过0跳过。教材与配置分流合计56/56通过。

## 生效切换事务预算的真实 PostgreSQL 回归（AC-07）

生产1d482094发布成功后真实导入返回500，392:2产物完整但保持building，旧392:1仍生效；未取得生产堆栈，不冒称已确认生产异常码。源码发现普通promoteDocument仍用默认5秒，带promotionWork已有60秒且产物写入已60秒。

同一新增用例经项目隔离PostgreSQL入口实际执行：旧实现6/7通过，新用例在普通切换的目标阶段报P2028，明确timeout 5000ms / elapsed6013ms。修复仅给普通分支60秒预算；相同文件7/7通过、0跳过。用例先强制默认预算，在version/root/KB写后、pointer写前实际pg_sleep(6)触发P2028，用独立Prisma连接逐字段重读确认完整回滚；再以正式预算重复相同路径，旧ready保留、新ready生效、全部原始产物未改，过期attempt重放拒绝。仅合成未启用KB，无真实教材/学生或生产数据库。

旧/新原始日志追加before.tap.txt和after.tap.txt。执行：LOCAL_CI_TEST_FILES精确选择document-versioning-postgres.integration.spec.ts，经backend/scripts/test-with-isolated-postgres.sh --database-only初始化一次性本地回环集群；没有运行全量。此定向红绿结果不是当前提交正式CI证明，正式入口另行登记。

修复后服务SHA256 ff26beb94376959b916302f11082828818646295c80edc2bd7bbd59f79756363，相同回归文件SHA256 5697f55474a5e9a164ca5eb0a6d6a50c3277ba9b1db1decd57cdb9a686df2d0a。保留Serializable分支、质量/向量/租约和CAS规则，未操作生产pointer。生产恢复与最终读回仍待发布后执行。

版本化TAP副本仅移除行尾空白以满足whitespace检查；私有原始before/after日志保持原字节。

## 生产机器门禁误判的本地修复（AC-13）

发布`d2316fac`后读取生产失败候选392:4，实际质量判断为`UNAUTHORIZED_AI_CONTENT`：3个合规的“AI整理”知识点被按标签拒绝，同时4处规范知识点确有待补、责任规避或主体失真措辞。修复将门禁升级为`textbook-semantic-quality/v2`，AI整理样本必须解析同一候选版本内的受信原书块作为`groundingText`；缺依据在模型调用前失败关闭。模型请求仍有界，持久层只保存块引用与判断。

4处规范措辞修正后重新生成native-v3：书包40558344字节，SHA256为`5a25cb75d65db80838f03b90368b5f54874d6159e339f6fd785e506480cd0fa2`；题卡包和manifest哈希未变。实际服务编译/入口复读仍为188页、827原书块、33小节、132模块、79知识点、653题卡、325图、1883内容、165 RAG块、25 chunks、零题卡泄漏。该记录是发布前确定性证据；新的生产不可变版本、25个1024维向量、AI教练真实对话及来源页面仍须发布后另行验收，机器判断不构成人工核准。

同一新增质量测试的原始目标对照保存在[旧行为失败](quality-v2-before.md)与[修复后通过](quality-v2-after.md)：旧策略2/4通过、目标2项失败；当前策略4/4通过。[整册依据复读](quality-v2-wholebook-grounding.md)使用仓库内只读脚本对实际固定包重新走正式解码/编译，165个RAG块中的79个AI整理知识点均能解析到同一版本的受信原书块，79/79有依据、缺失0；脚本和原始脱敏输出均固定保存。这是本地结构与调用边界证据，不代替生产模型判断。
