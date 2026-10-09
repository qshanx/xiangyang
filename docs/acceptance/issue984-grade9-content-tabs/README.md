# 教材内容选项卡：本地代码与首节证据

关联 #984；Spec 的 AC-05。2026-10-09 按阿磊确认的首节范围实施。

教师页面按当前细粒度知识点的已声明角色展示知识讲解、活动、例题与原解、练习及原书顺序。原解仍是原文，活动解答仍归活动；未配对解答和未知角色保留。出处与 OCR 依据收起；原书对照通过独立入口打开。独立配图保留，整页对照不再重复成为知识点配图。手机章节可展开选择，知识点改用紧凑下拉，桌面保留目录。

## 实际执行

- `node --experimental-strip-types --test frontend/test/textbook-content-modules.spec.mjs`：4/4 通过，涵盖角色、解答配对、未知角色、缺引用、整页图与独立图。
- 前端目录运行 `CHROME_EXECUTABLE_PATH=... node --experimental-strip-types --test test/textbook-knowledge-review.spec.mjs`：13/13 通过，包括原书确认、保存与失效保护、独立回顾页、窄屏打开对照。后续手机紧凑选择由下面五宽专项覆盖，正式部分 CI 再核验最终树。
- 前端目录运行 `CHROME_EXECUTABLE_PATH=... TEXTBOOK_PREVIEW_MANIFEST=<私有修订清单> TEXTBOOK_PREVIEW_SCREENSHOT=<私有截图前缀> node --experimental-strip-types --test test/textbook-content-tabs-browser.spec.mjs`：真实首节专项 1/1 通过，零跳过；原始成功日志为 `real-first-section.txt`。覆盖 320/390/430/1024/1440px、内容隔离、键盘切换、原解与图保留、原书顺序不重复解答、手机知识点及章节选择、原书对照可打开。
- `vue-tsc -b --pretty false`：通过。实际清单经当前 `readGrade9MathStructureDrafts` 校验，30节有效；这只是导入格式校验。

真实首节是九上数学1-1，按定义、自变量范围、确定表达式拆为3点；20个原文块、157个规范页原文及其余29节不改，原页9–12的图像保存为页对照。清单与截图哈希及本地源码哈希见 `local-receipt.json`。真实清单、原PDF及截图留在私有目录，不提交 Git。模拟 API 仅用于真实 Vue 页面承载数据，不代表生产API或真实AI问答。

## 边界

本证据不代表其余29节已按新粒度重整，不代表生产文档519的当前版本已改变，也不证明真实AI检索引用、向量或教师逐知识点人工确认。版本导入、目标环境读回与实际页面/AI验收仍单独记录到 Issue；不关闭该 Issue。
