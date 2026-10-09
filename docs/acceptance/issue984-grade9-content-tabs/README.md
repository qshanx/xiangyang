# 教材内容选项卡：本地代码与首节证据

关联 #984；Spec 的 AC-05。2026-10-09 按阿磊确认的首节范围实施。

教师页面按当前细粒度知识点的已声明角色展示知识讲解、活动、例题与原解、练习及原书顺序。原解仍是原文，活动解答仍归活动；未配对解答和未知角色保留。出处与 OCR 依据收起；原书对照通过独立入口打开。独立配图保留，整页对照不再重复成为知识点配图。手机章节可展开选择，知识点改用紧凑下拉，桌面保留目录。

## 实际执行

- `node --experimental-strip-types --test frontend/test/textbook-content-modules.spec.mjs`：6/6 通过，涵盖角色、解答配对、未知角色、缺引用、整页图与独立图。
- 前端目录运行 `CHROME_EXECUTABLE_PATH=... node --experimental-strip-types --test test/textbook-knowledge-review.spec.mjs`：13/13 通过，包括原书确认、保存与失效保护、独立回顾页、窄屏打开对照。最终控件和手机紧凑选择由下面五宽专项覆盖，正式部分 CI 核验最终树。
- 前端目录运行 `CHROME_EXECUTABLE_PATH=... TEXTBOOK_PREVIEW_MANIFEST=<私有修订清单> TEXTBOOK_PREVIEW_SCREENSHOT=<私有截图前缀> node --experimental-strip-types --test test/textbook-content-tabs-browser.spec.mjs`：真实首节专项 1/1 通过，零跳过；原始成功日志为 `real-first-section.md`。覆盖 320/390/430/1024/1440px、内容隔离、键盘切换、原解与图保留、原书顺序不重复解答、手机知识点及章节选择、原书对照可打开。
- `vue-tsc -b --pretty false`：通过。实际清单经当前 `readGrade9MathStructureDrafts` 校验，30节有效；这只是导入格式校验。

真实首节是九上数学1-1，按定义、自变量范围、确定表达式拆为3点；20个原文块、157个规范页原文及其余29节不改，原页9–12的图像保存为页对照。清单与截图哈希及本地源码哈希见 `local-receipt.md`。真实清单、原PDF及未遮蔽截图留在私有目录，不提交 Git。`visuals/` 保存20张可读取的首屏与滚动截图：`mock-*`为模拟内容真实Vue页面，`masked-*`为真实首节截屏前用不透明区域遮蔽原文和原图，保持内容框尺寸及导航位置。各宽度独立检查选项卡、正文列、章节切换、滚动与遮挡，原书对照打开时选项卡取消固定位置，避免覆盖原书。模拟 API 仅用于真实 Vue 页面承载数据，不代表生产API或真实AI问答。

## 边界

本证据不代表其余29节已按新粒度重整，不代表生产文档519的当前版本已改变，也不证明真实AI检索引用、向量或教师逐知识点人工确认。版本导入、目标环境读回与实际页面/AI验收仍单独记录到 Issue；不关闭该 Issue。

## 独立审查修复

b9a9cfc8的Standards/Spec未通过：截图只有哈希、手机控件/焦点令牌、跨块解答与共享配图重复、图片类型判断。已改用正式控件/焦点令牌；原解按原题最后一个来源块挂一次、共享图按模块阅读序只展示一次；显式crop/page_preview类型优先，旧无类型数据才回退图注。回归及原始输出在modules.md、mock-browser.md、real-first-section.md。补充的精确静态PNG范围注册31/31回归见evidence-scope.md；未知JSON/脚本/宽度仍阻断。另补本页KaTeX样式并检查公式只显示一次。旧树前端门禁已通过测试、构建和浏览器，但修改期间树变更，未签发证明；不将其当作最终树通过。失败报告与完整日志保留在私有.runtime/pr-agent-review/，最终正式审查和CI另行记录。
