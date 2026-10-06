# PR #1024 固定快照中的原始视觉证据

关联 #1013。35 张 PNG 均为已有受控合成页面截图的原字节副本，无编辑或重绘。采集提交 `2ff8f41e780afeb8d7638717f528f05e5f9bef62`，代码树 `f109fce2cf392817be0dc9ba48a84f5a3e76d54f`，官方隔离前端 5184。清单保存每张图片的 SHA、实际像素尺寸、视口宽度、原采集路径和角色/主题边界。

此次只补证据及确切的 CI 文件范围，不重标旧执行版本。新证据提交必须用完整 backend/frontend 子树相等证明衔接到 2ff8；部分 CI 独立核对配置。

[完整清单](manifest.json)；[实际 UI/HTTP/DB 原件索引](https://github.com/qshanx/xiangyang/issues/1013#issuecomment-6014796643)；[本次目标及门禁阻断](https://github.com/qshanx/xiangyang/issues/1013#issuecomment-6016525596)。图片已进入 Git 固定快照，独立审查可直接读取这些 PNG，不能仅依据 ROOT 旧查看记录判定外观。

## 图片索引

| 角色/状态 | 主题 | 视口宽度 | 原图 |
|---|---|---:|---|
| synthetic-student / baseline | garden | 320 | [student-baseline-320-garden.png](student-baseline-320-garden.png) |
| synthetic-student / baseline | smart-blue | 320 | [student-baseline-320-smart-blue.png](student-baseline-320-smart-blue.png) |
| synthetic-student / baseline | garden | 390 | [student-baseline-390-garden.png](student-baseline-390-garden.png) |
| synthetic-student / baseline | smart-blue | 390 | [student-baseline-390-smart-blue.png](student-baseline-390-smart-blue.png) |
| synthetic-student / baseline | garden | 430 | [student-baseline-430-garden.png](student-baseline-430-garden.png) |
| synthetic-student / baseline | smart-blue | 430 | [student-baseline-430-smart-blue.png](student-baseline-430-smart-blue.png) |
| synthetic-student / baseline | garden | 1024 | [student-baseline-1024-garden.png](student-baseline-1024-garden.png) |
| synthetic-student / baseline | smart-blue | 1024 | [student-baseline-1024-smart-blue.png](student-baseline-1024-smart-blue.png) |
| synthetic-student / baseline | garden | 1440 | [student-baseline-1440-garden.png](student-baseline-1440-garden.png) |
| synthetic-student / baseline | smart-blue | 1440 | [student-baseline-1440-smart-blue.png](student-baseline-1440-smart-blue.png) |
| synthetic-student / invalid | garden | 320 | [student-invalid-320-garden.png](student-invalid-320-garden.png) |
| synthetic-student / invalid | smart-blue | 320 | [student-invalid-320-smart-blue.png](student-invalid-320-smart-blue.png) |
| synthetic-student / invalid | garden | 390 | [student-invalid-390-garden.png](student-invalid-390-garden.png) |
| synthetic-student / invalid | smart-blue | 390 | [student-invalid-390-smart-blue.png](student-invalid-390-smart-blue.png) |
| synthetic-student / invalid | garden | 430 | [student-invalid-430-garden.png](student-invalid-430-garden.png) |
| synthetic-student / invalid | smart-blue | 430 | [student-invalid-430-smart-blue.png](student-invalid-430-smart-blue.png) |
| synthetic-student / invalid | garden | 1024 | [student-invalid-1024-garden.png](student-invalid-1024-garden.png) |
| synthetic-student / invalid | smart-blue | 1024 | [student-invalid-1024-smart-blue.png](student-invalid-1024-smart-blue.png) |
| synthetic-student / invalid | garden | 1440 | [student-invalid-1440-garden.png](student-invalid-1440-garden.png) |
| synthetic-student / invalid | smart-blue | 1440 | [student-invalid-1440-smart-blue.png](student-invalid-1440-smart-blue.png) |
| synthetic-student / continued | garden | 320 | [student-continued-320-garden.png](student-continued-320-garden.png) |
| synthetic-student / continued | smart-blue | 320 | [student-continued-320-smart-blue.png](student-continued-320-smart-blue.png) |
| synthetic-student / continued | garden | 390 | [student-continued-390-garden.png](student-continued-390-garden.png) |
| synthetic-student / continued | smart-blue | 390 | [student-continued-390-smart-blue.png](student-continued-390-smart-blue.png) |
| synthetic-student / continued | garden | 430 | [student-continued-430-garden.png](student-continued-430-garden.png) |
| synthetic-student / continued | smart-blue | 430 | [student-continued-430-smart-blue.png](student-continued-430-smart-blue.png) |
| synthetic-student / continued | garden | 1024 | [student-continued-1024-garden.png](student-continued-1024-garden.png) |
| synthetic-student / continued | smart-blue | 1024 | [student-continued-1024-smart-blue.png](student-continued-1024-smart-blue.png) |
| synthetic-student / continued | garden | 1440 | [student-continued-1440-garden.png](student-continued-1440-garden.png) |
| synthetic-student / continued | smart-blue | 1440 | [student-continued-1440-smart-blue.png](student-continued-1440-smart-blue.png) |
| synthetic-admin / searched-form | admin | 320 | [admin-search-320.png](admin-search-320.png) |
| synthetic-admin / searched-form | admin | 390 | [admin-search-390.png](admin-search-390.png) |
| synthetic-admin / searched-form | admin | 430 | [admin-search-430.png](admin-search-430.png) |
| synthetic-admin / searched-form | admin | 1024 | [admin-search-1024.png](admin-search-1024.png) |
| synthetic-admin / searched-form | admin | 1440 | [admin-search-1440.png](admin-search-1440.png) |

## 证据边界

学生图片是实际组件采集，裁切外的下方内容不宣称可见。管理员图片仅为真实查找表单；受控教师主题验证仍是受控 fixture 层级。历史失败保持失败，后续续接不冒称一次连续完整成功运行。旧五类原始历史不变；两个 derived hold 行的 +2ms 时间修正仍按原记录披露。AC-08/09、真实两册正文/活动/图片/答案、教师与英音人工核准、完整学生教材路径、RAG/向量/在线检索仍未完成，合并不能关闭 #1013。
