# 教材内容选项卡：本地代码与首节证据

关联 #984；Spec 的 AC-05。2026-10-09 按阿磊确认的首节范围实施。

教师页面按当前细粒度知识点的已声明角色展示知识讲解、活动、例题与原解、练习及原书顺序。原解仍是原文，活动解答仍归活动；未配对解答和未知角色保留。出处、OCR、题目关联和来源版本集中在统一原书对照中，正文与原解不再逐段重复入口。独立配图保留，整页对照不再重复成为知识点配图。手机章节可展开选择，知识点改用紧凑下拉，桌面保留目录。

## 实际执行

- `node --experimental-strip-types --test frontend/test/textbook-content-modules.spec.mjs`：9/9 通过，涵盖角色、解答配对、未知角色、缺引用、整页图与独立图。
- 前端目录运行 `CHROME_EXECUTABLE_PATH=... node --experimental-strip-types --test test/textbook-knowledge-review.spec.mjs`：13/13 通过，原始最终日志见legacy-browser.md；包括原书确认、保存与失效保护、独立回顾页、窄屏打开对照。最终控件和手机紧凑选择由下面五宽专项覆盖，正式部分 CI 核验最终树。
- 前端目录运行 `CHROME_EXECUTABLE_PATH=... TEXTBOOK_PREVIEW_MANIFEST=<私有修订清单> TEXTBOOK_PREVIEW_SCREENSHOT=<私有截图前缀> node --experimental-strip-types --test test/textbook-content-tabs-browser.spec.mjs`：真实首节专项 1/1 通过，零跳过；原始成功日志为 `real-first-section.md`。覆盖 320/390/430/1024/1440px、内容隔离、键盘切换、原解与图保留、原书顺序不重复解答、手机知识点及章节选择、原书对照可打开。
- `vue-tsc -b --pretty false`：通过。实际清单经当前 `readGrade9MathStructureDrafts` 校验，30节有效；这只是导入格式校验。

真实首节是九上数学1-1，按定义、自变量范围、确定表达式拆为3点；20个原文块、157个规范页原文及其余29节不改，原页9–12的图像保存为页对照。当前采用5fd1d010首节修正稿，三点各2个核心块，题目关系保留全部活动/练习；16题19子问保留。清单与截图哈希及本地源码哈希见 `local-receipt.md`。真实清单、原PDF及未遮蔽截图留在私有目录，不提交 Git。`visuals/` 保存30张可读取的首屏与滚动截图：`mock-*`为模拟内容真实Vue页面，`masked-*`为真实首节截屏前用不透明区域遮蔽原文和原图，保持内容框尺寸及导航位置。新增-source图为打开统一原书对照的布局。各宽度独立检查选项卡、正文列、章节切换、滚动与遮挡，原书对照打开时选项卡取消固定位置，避免覆盖原书。模拟 API 仅用于真实 Vue 页面承载数据，不代表生产API或真实AI问答。

## 边界

本证据不代表其余29节已按新粒度重整，不代表生产文档519的当前版本已改变，也不证明真实AI检索引用、向量或教师逐知识点人工确认。版本导入、目标环境读回与实际页面/AI验收仍单独记录到 Issue；不关闭该 Issue。

## 独立审查修复

b9a9cfc8的Standards/Spec未通过：截图只有哈希、手机控件/焦点令牌、跨块解答与共享配图重复、图片类型判断。已改用正式控件/焦点令牌；原解按原题最后一个来源块挂一次、共享图按模块阅读序只展示一次；显式crop/page_preview类型优先，旧无类型数据才回退图注。回归及原始输出在modules.md、mock-browser.md、real-first-section.md。补充的精确静态PNG范围注册31/31回归见evidence-scope.md；未知JSON/脚本/宽度仍阻断。另补本页KaTeX样式并检查公式只显示一次。旧树前端门禁已通过测试、构建和浏览器，但修改期间树变更，未签发证明；不将其当作最终树通过。失败报告与完整日志保留在私有.runtime/pr-agent-review/，最终正式审查和CI另行记录。

第二轮2310300e的Standards通过、Spec未通过：题目自身图引用未读、仅以部分题干关联时未补全同题其余正文。新增声明关系闭包，完整保留同题题干/分析/原解；图拥有者区分题目/正文块，题目专属图一次挂在完整题干后，并同步来源页和段落计数。8/8纯函数与五宽真实/模拟专项及13/13旧路径回归原始输出已刷新到本目录；两轮失败私有报告不删除。2310300e配置、前端、构建及浏览器门禁全部通过并签发其证明，但不能替代本轮新提交。

第三轮ed06f7e7的Standards通过、Spec未通过：知识点仅从原解或分析引用问题时，同题题干和题图未补齐。闭包现从题干、分析、原解的任一声明引用双向补齐整个原题；新增无知识点直连、无exampleSolutions的原解/分析入口回归，9/9通过，并在模拟浏览器以仅引用原解的知识点验证完整题干、专属题图及解答。真实首节五宽专项及13/13旧路径已刷新。ed06f7e7前端正式CI通过，但其证明不覆盖此修订；保留三轮失败审查报告。

c1891330 默认部分 CI 为 frontend（20261009-120553-68110）：构建通过，前端测试遇到原生 PDF 加载改变焦点造成的键盘检查竞态，后续浏览器阶段已停止，不签发通过证明。保留弹窗初始聚焦断言，PDF 加载完成后明确从关闭按钮开始 Tab 导航检查；13/13 最小回归零跳过通过，刷新 legacy-browser.md。正式 CI 尚需在稳定最终提交重跑。

独立复审被自动审批拒绝：私有代码、Spec、Issue 材料发送给已确认的 OpenAI Codex 服务需要可信用户明确授权。已向阿磊提出具体数据范围的授权问题；没有绕过审查创建 PR、合并或发布。当前只有本地首节预览和修订，不作为生产或全书验收。

已核实阿磊在工作流对话确认的新范围，统一原书对照、消除重复复核提示并采用5fd1d010首节修正稿；9/9内容关系、31/31静态证据范围、13/13旧路径、真实首节及模拟五宽专项各1/1零跳过通过，vue-tsc通过。三十张布局图涵盖对照关闭、滚动、对照打开；真实内容与来源记录均遮蔽，原图像素隐藏。私有未遮蔽预览不提交Git。157规范页、其他29节和首节20个原文/OCR正文分别独立比较保持不变。922d6829旧需求审查被停止，不能当通过；阿磊已明确授权OpenAI Codex独立复审相关代码/Spec/Issue，不含教材原文/原图、生产数据或凭据。最终正式复审与CI另行记录。完整本地后端服务未启动，本证据是API拦截Vue组件预览，不能替代真实后端HTTP、生产页面/数据导入或AI验收。

8b968a30的Standards/Spec未通过：模块对照误收其他模块原解、对照区未挂载时缺图PDF关闭缺少焦点目标。模块现只暴露自身正文附属的原解，AI-only讲解只用已声明核心引用作原书依据；关闭PDF在对照按钮未挂载时返回始终存在的统一入口。新增同一点第13页讲解/第10–12页例解隔离及未挂载对照区的缺图PDF回归，9/9纯函数、模拟与真实修正稿五宽各1/1、旧路径13/13零跳过、vue-tsc均通过；原始日志和30图及回执已刷新。失败报告保留，最终正式复审与CI尚未完成。

Final db09299e Standards passed; Spec required the real backend evidence. This is now supplied by real-backend.md: isolated snapshot, actual authenticated version import, detail and fixed PDF HTTP, real five-width browser login/reader without API interception. masked-* images and receipt hashes now reflect that session. Review remains pending; production and actual AI acceptance remain open. Earlier component-only evidence retains its historical boundary.

94527a74 independent review required stable320px screenshots: the first actual backend captures overlapped navigation during its close transition. Final real browser replay explicitly waits for sidebar right<=1 and select popup dismissal, and hit-tests visible controls within actual clipping bounds. All five widths pass, with stable masked screenshots and hashes refreshed. No app/data changes; failed reports retained. Its partial CI was cancelled exit143 and is not a passing proof.

b9e22e03 Spec passed; Standards found the new mobile chapter control inherited legacy focus color. New chapter/source/PDF/page actions now explicitly consume --color-focus-ring, with actual keyboard/outline/color regression and final real-backend five-width replay passing. Current source and masked screenshot hashes are updated. Intermediate specificity failure and cancelled partialCI exit143 remain recorded privately, not passing proofs.

a7ee0b49 Spec passed; Standards found conditional absent-figure actions still inherited old focus color. The final correction uses the theme token for native controls and one page-local Element Plus override, instead of enumerating actions. All absent point/block/question/solution figure and native PDF-close branches are covered by keyboard computed-style checks. Minimal1/1 zero skips and real-backend five-width replay passed; current hashes refreshed. No longCI started before final review.

8fc65e2b Spec passed; Standards required record-summary and tabpanel theme focus. A page-local deep focus-visible fallback now covers all descendants, component internals and rich-text anchors while retaining Element/button priority and inset tabs. Summary/tabpanel/internal-combobox keyboard checks supplement all earlier branches. Minimal1/1 zero skips and final actual-backend five-width replay passed; current source and masked screenshots refreshed. No longCI ran during this final correction.

b87f2e89 independent reviews passed, but formal partialCI frontend failed a legacy cross-time geometry comparison. The original standalone case and actual simultaneous geometry showed full width and zero horizontal insets. The test now waits for real layout transitions, captures the ancestor chain atomically, and proves a deliberate half-width blank column is detected. No app/layout/data change. Minimal1/1 and complete legacy13/13 zero skips passed; seegeometry.md and refreshed legacy-browser.md. The failed/cancelled whole CI is not a proof; final tree still requires review and default partialCI.

990a941a Standards/Spec passed, but main drift invalidated the final receipt. Latestmain eb87cd44 was merged cleanly; only unrelated photo image transfer changed. Owned staging rebuilt via the hook with data preserved, and real auth/detail/PDF readback passed on the rebuilt backend. No reimport or new metadata version. Final review and CI still required for the integrated tree.
