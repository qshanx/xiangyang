# #984 九上数学结构正文代码验收证据

这是代码交付证据，不是生产上传或实际AI教练验收。原PDF、教材正文、图片及私有内容包不进Git。

- `complete-private-compile.json.md`：完整内容包早期编译的真实readCandidate→Blockify→Compiler逐节证据和70个actual contributor映射。30节、57,290字、597正文块、589 RAG块、82候选知识点主题、499原题/例题/活动候选、32原书解答、156图像；157页原书sourceOnly均未进入RAG。全册待人工复核，部分图形为整页对照；不生成原书缺失答案或可评分题。
- `private-compile-redacted.json.md`：历史137块结构候选，后续逐节正文验收发现摘要不足，已停用并补全，禁止上传或作为全文通过证据。
- `targeted.tap.txt.md`：48/48，含数学结构必填、占位降级拒绝、JSONB canonical哈希及真实切片贡献块反例。
- `postgres-sync.tap.txt.md`：真实隔离PostgreSQL1/1；独立连接读取数学30/英语20绑定，失败回滚、续跑晋升、旧ready重放拒绝。最终同步源码在r3部分CI亦通过；新证明仍须最后完整部分门禁通过。
- `vue-structured-cwd-fixed.tap.txt.md`、`vue-structured.json.md`：真实Vue与合成API数据，在320/390/430/1024/1440px检查结构正文可调用状态、手机菜单及溢出。五宽合成内容截图在 `visuals/course-78-structured-*.png`，与JSON记录哈希对应，不含真实教材原文，不是生产截图。错误cwd造成404的初始失败保存于`vue-structured.tap.txt.md`。
- `ci-r3-failure.md`、`photo-path-diagnosis.json.md`：r3部分CI被既有测试的中文URL路径错误阻断，保留真实失败与单例只读诊断；`photo-path-focused.tap.txt.md`为修正路径后实际10/10通过，不删除或跳过失败用例。首次单组件监听被sandbox阻断保留于`photo-path-sandbox-failure.txt.md`。
- `execution-identity.json.md`：执行入口、源码及产物哈希、各版本时间边界。
- `r4-review-findings.json.md`：8c3c59a 的正式审查失败原件；发现版本内结构误依赖已删除清单对象、跨页正文丢失来源页、合成截图缺失，发布因此停止。
- `source-pages-focused.tap.txt.md`：34/34，真实导入转换→Blockify→Compiler 保留 `[10,11]`，引用覆盖实际贡献页，排除附近无关页与 sourceOnly 原页。
- `version-public-read-focused.tap.txt.md`：公开教师详情及原书读取定向回归；仅持久化同版本 PDF 时返回结构，缺失、篡改、非 PDF 和旧版本拒绝；七/八侧车仍要求两个源对象。
- `r5-private-compile.json.md`：读取冻结完整教材包重新编译，清单哈希仍为 e4746dc，589 RAG块、70chunks、sourceOnly零泄漏；历史完整编译证据保留，最新源码状态以此复验和最终CI为准。

生产正文、同版PDF与实际AI引用须在部署和上传后另外验收，尚未通过。不能把可读内容包、CI或ready回执称为生产已可用。

- `r6-review-findings.json.md`：6470295部分CI全通过，Spec仍发现短语义正文误判图注；记录失败，不作为最终发布通过。
- `semantic-roles-focused.tap.txt.md`：70/70，明确角色优先于图注/噪声启发式；编译拒绝支撑块被过滤或未进入chunk的全局假成功。
- `r7-private-compile.json.md`：同一e4746dc完整包在修复后全部597规范正文进入RAG、70chunks，恢复原先漏掉的8块；0来源页错配、0sourceOnly泄漏、0可评分题。该记录替代历史589块计数，正文原件不变，最终CI和审查仍按精确提交签发。

- `r7-review-findings.json.md`：18a065d后端部分CI通过，Spec发现编号/Markdown标题仍能被误当正文，停止发布。
- `title-body-focused.tap.txt.md`：37/37，拒绝编号/Markdown/全角/章节标题、点名/栏目标题和来源占位；每点必须有实际语义支撑，短公式/定义仍可用。同步回归实际读取已哈希的标题草稿后拒绝写入，旧完整描述保持不变。
- `r8-private-compile.json.md`：正文清单e4746dc未变化，同一完整包在标题门禁修复后仍为597RAG块/70chunks，30节和82候选主题支撑有效、零sourceOnly泄漏、零来源页错配。最终精确提交门禁与独立审查另行签发，尚未生产上传。

- `r8-review-findings.json.md`：f909f409后端部分CI及Standards通过，Spec发现实际非纯数字小节编码标题未被拒绝。
- `section-code-focused.tap.txt.md`：38/38；使用实际sectionCode+标题归一化精确匹配，覆盖回顾、综合实践和总复习的编码及Markdown/链接/列表形式；带编号的真实正文可导入，已哈希编码标题同步被拒绝且旧完整正文零写入。独立子Agent针对门禁只读复核亦无阻断问题。
- `r9-private-compile.json.md`：冻结清单e4746dc在本次门禁修复后再编译，仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏和页错配。精确发布门禁及生产验收仍待执行。

- `r9-review-findings.json.md`：62ecbf44后端部分CI及Standards通过，Spec发现Setext标题下划线会被当正文，发布停止。
- `markdown-body-focused.tap.txt.md`：38/38；使用与页面相同版本markdown-it解析标题与正文，标题/分隔线/纯图片不充当正文，保留短数学公式、标题后正文和数学代码块；Setext及多种编码标题的实际同步零写入、旧完整描述保持。
- `r10-private-compile.json.md`：新增锁定依赖并按Markdown结构门禁复验冻结e4746dc包，仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏和页错配；同时记录backend package/lock哈希。未上传生产。

- 子Agent发现纯小数可能被通用编号剥空，已只在有后续文本和分隔符时剥编号，同时保留实际code无空格形式的标题比较；`markdown-decimal-intermediate-failure.tap.txt.md`保留修复迭代中37/38的无空格编号回归失败，最终`markdown-body-focused.tap.txt.md`38/38同时覆盖0.5/1.2/0.5x有效及无空格标题拒绝。

- `r10-review-findings.json.md`：15dd77ac后端部分CI及Standards通过，Spec发现纯PDF页码说明可被误当正文，发布停止。
- `source-note-focused.tap.txt.md`：38/38，拒绝标题+纯来源页码（含空格/括号/范围）、版本、导航或状态字段；带页码的真实讲解和短数学式仍可读，实际同步读取已哈希页码/版本草稿后零写入并保留旧完整描述。
- `r11-private-compile.json.md`：同一e4746dc完整包在来源说明门禁后仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏与页错配，源码/依赖哈希匹配。未上传生产。

- `r11-review-findings.json.md`：c02395cf Standards通过，Spec发现重复第/页标签的纯页码列表可被误当正文；未重复执行后端CI，发布停止。
- `page-list-focused.tap.txt.md`：39/39；来源标签/数字/连接词/分隔符组合的纯页码列表均拒绝，包含真实数学内容的列表说明可用；实际哈希页码列表草稿同步零写入、旧完整描述保留。
- `r12-private-compile.json.md`：冻结清单e4746dc再次复验仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏和页错配，依赖/源码哈希留证。尚未生产上传。

- `r12-review-findings.json.md`：41fc9a08 Standards通过，Spec发现中文序号标题可被误当正文，未重复跑后端CI，发布停止。
- `chinese-title-focused.tap.txt.md`：39/39；中文大小写/括号/圈号/罗马序号及外层方括号标题拒绝，无冒号的纯来源范围亦拒绝，阿拉伯数值、小数、中文数值、罗马短式及实际讲解仍有效；已哈希中文序号标题的实际同步零写入、旧完整描述保持。
- `r13-private-compile.json.md`：冻结e4746dc包在此门禁下仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏和页错配，依赖/源码哈希留证。未上传生产。

- `r13-review-findings.json.md`：5dd2be5f Standards通过，Spec发现来源字段前缀误伤真实数学讲解，未重复跑后端CI，发布停止。
- `source-teaching-focused.tap.txt.md`：39/39；只拒绝完整的纯页码/状态/机器引用等来源值，保留字段标签加页码和真实讲解、直接字段后定义/公式；导入、版本正文与绑定读取均验证，纯占位仍拒绝；子Agent发现的普通/全角括号包标题亦已拒绝。
- `r14-private-compile.json.md`：冻结e4746dc包再编译仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏、页错配和可评分题，依赖及源码哈希留证。尚未生产上传或实际AI验收。

- `r14-review-findings.json.md`：1ff2b559 Standards通过，Spec发现页码清洗误删变量x和运算符，未重复跑后端CI，发布停止。
- `source-formula-focused.tap.txt.md`：39/39；按完整页码项/列表匹配，不删除变量或数学运算符。带来源的x≠0/x=1/x²/1/2/0.5均能在导入、版本正文、绑定读取使用，既有纯页码、范围、重复标签和Roman第IX页列表仍拒绝。子Agent窄审未发现阻断。
- `r15-private-compile.json.md`：冻结e4746dc完整包再编译仍30节/82候选主题/597RAG块/70chunks，零sourceOnly泄漏、页错配及可评分题；依赖/源码哈希留证。未生产上传或实际AI验收。
