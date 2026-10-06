# PR #1024 固定快照中的原始视觉证据

关联 #1013。35 张 PNG 均为已有受控合成页面截图的原字节副本，无编辑或重绘。采集提交 `2ff8f41e780afeb8d7638717f528f05e5f9bef62`，代码树 `f109fce2cf392817be0dc9ba48a84f5a3e76d54f`，官方隔离前端 5184。清单保存每张图片的 SHA、实际像素尺寸、视口宽度、原采集路径和角色/主题边界。

原 35 张图和清单保持 2ff8 的历史身份。后续独立 Standards 在原图发现恢复按钮只有 32px，该次 fail 保留；下面新增修复后原图，不将旧 32px 图当作当前已修复截图。866f 补修时后端完整子树与 2ff8 相同，前端源码仅恢复按钮 CSS 一行变化。后续同步已合入 main 的 #1036 后，不能继续声称整棵 backend/frontend 与 2ff8/3c 相同；下面新增整合版本的实际原图、限定原值和兼容边界。

[完整清单](manifest.json)；[实际 UI/HTTP/DB 原件索引](https://github.com/qshanx/xiangyang/issues/1013#issuecomment-6014796643)；[本次目标及门禁阻断](https://github.com/qshanx/xiangyang/issues/1013#issuecomment-6016525596)。图片已进入 Git 固定快照，独立审查可直接读取这些 PNG，不能仅依据 ROOT 旧查看记录判定外观。

## 同步 #1036 后的当前正常只读原图

采集 head `a0c8e8e8533b77dc0c4bcec166776e964eca0a14` / tree `3daf34b47e437448c495d14d3654256957681d7a`，包含最新 main `3613e7a511d185630c38624a05ecd1ec1baedbeb`。官方 5184 staging start 原生 0，原隔离数据保留；合成学生 472 正常登录、正式 AI 教练入口的真实失效状态。两主题五宽十张可见区域原始 PNG，按钮均 172×44px、可见且无横向溢出，ROOT 已逐张查看；裁切外区域不认定可见。

[当前清单](recovery-merged-manifest.json)、[完整安全 UI/HTTP/几何记录](recovery-merged-result.json)、[前完整限定学习事实](recovery-merged-before-learning-facts.json)、[后完整限定学习事实](recovery-merged-after-learning-facts.json)。完整 data 原值完全相等，零学习命令；正常登录与自动访问统计 POST 单独保留，不宣称全数据库只读。首次整合版本正常入口等待超时原生 1，失败原件保留；后续运行先确认完整限定 data 与失败前相等，再按相同正常路径复查原生 0，不重置或重放。未改生产代码、超时或验收断言来换取通过。

相比 866f，词汇后端模块及词汇页面/地图/API 源码原值相同，公共 request 的默认 Axios 原字节前缀保留；#1036 新增拍题专用导出、拍题指标与迁移。完整 backend/frontend 树仅与本批采集版本及其后仅文档/CI 范围提交相等，不能用旧整棵源树相等衔接。当前正常只读证据不证明重新跑完整 58 词，也不冒称 #1036 生产指标、索引或真实照片验收；新的拍题迁移由正式隔离 CI 核对。受影响 config/backend/frontend 默认部分 CI 和最终独立评审按实际状态记录，尚未预先称通过。

| 主题 | 视口宽度 | 整合后原图 |
|---|---:|---|
| garden | 320 | [student-recovery-merged-320-garden.png](student-recovery-merged-320-garden.png) |
| garden | 390 | [student-recovery-merged-390-garden.png](student-recovery-merged-390-garden.png) |
| garden | 430 | [student-recovery-merged-430-garden.png](student-recovery-merged-430-garden.png) |
| garden | 1024 | [student-recovery-merged-1024-garden.png](student-recovery-merged-1024-garden.png) |
| garden | 1440 | [student-recovery-merged-1440-garden.png](student-recovery-merged-1440-garden.png) |
| smart-blue | 320 | [student-recovery-merged-320-smart-blue.png](student-recovery-merged-320-smart-blue.png) |
| smart-blue | 390 | [student-recovery-merged-390-smart-blue.png](student-recovery-merged-390-smart-blue.png) |
| smart-blue | 430 | [student-recovery-merged-430-smart-blue.png](student-recovery-merged-430-smart-blue.png) |
| smart-blue | 1024 | [student-recovery-merged-1024-smart-blue.png](student-recovery-merged-1024-smart-blue.png) |
| smart-blue | 1440 | [student-recovery-merged-1440-smart-blue.png](student-recovery-merged-1440-smart-blue.png) |

## 3c 版本恢复按钮 44px 修复原图（历史）

采集提交 `3c19244a3e53938e703759b301ef0c15ae567ca2`、tree `eb52d1b034eb82537c665278f53099009fe6567b`，官方 5184 隔离环境、正常登录合成学生 472，从正常 AI 教练入口读取已有失效轮次。两主题、五宽的主按钮实测均 172×44px，可见且无横向溢出。十张是浏览器直接采集可见区域原字节，未编辑；下方裁切外区域不认定可见。ROOT 已逐张实际查看。

[原图清单](recovery-fixed-manifest.json)、[完整正常只读 UI/HTTP/几何记录](recovery-fixed-result.json)、[前完整限定学习事实](recovery-fixed-before-learning-facts.json)、[后完整限定学习事实](recovery-fixed-after-learning-facts.json)。两份完整 data 原值相等（含轮次/冻结/任务/会话/作答及声明的派生状态/词条），限定查询未读取 User/凭据/其他学生；正常登录及页面自动访问统计 POST 单独保留，不宣称全数据库只读。新图对应采集 head 的 backend/frontend 子树，在后续仅文档/CI 范围提交中保持相同。

初次正常采集退出 1，已正常登录并获得真实 pending，旧观察 helper 等待未重发的重复 GET；保留失败身份。v2 执行前核对完整限定 data 与失败前相等，不重置或重放；v2 正常采集原生 0，但完整组件截图有裁切留白。v3 再次核对与 v2 后 data 完全一致，以浏览器重新采集可见区域原图，原生 0，并保留 v2 原件；不对图像做裁剪编辑。当前材料只证明只读显示、点击区域和数据保持，不冒称重新完成整轮学习或人工教材验收。

已有恢复 fixture 用例加入两主题、五宽：修复前 0 pass/2 fail，均实测 172×32；修复后 2/2 pass、零跳过，覆盖原明确恢复、暂停刷新和继续路径。该 fixture 不代替真实正常读取。正式部分 CI 和最终独立评审按对应最新状态记录，尚未预先称通过。

| 主题 | 视口宽度 | 修复后原图 |
|---|---:|---|
| garden | 320 | [student-recovery-fixed-320-garden.png](student-recovery-fixed-320-garden.png) |
| garden | 390 | [student-recovery-fixed-390-garden.png](student-recovery-fixed-390-garden.png) |
| garden | 430 | [student-recovery-fixed-430-garden.png](student-recovery-fixed-430-garden.png) |
| garden | 1024 | [student-recovery-fixed-1024-garden.png](student-recovery-fixed-1024-garden.png) |
| garden | 1440 | [student-recovery-fixed-1440-garden.png](student-recovery-fixed-1440-garden.png) |
| smart-blue | 320 | [student-recovery-fixed-320-smart-blue.png](student-recovery-fixed-320-smart-blue.png) |
| smart-blue | 390 | [student-recovery-fixed-390-smart-blue.png](student-recovery-fixed-390-smart-blue.png) |
| smart-blue | 430 | [student-recovery-fixed-430-smart-blue.png](student-recovery-fixed-430-smart-blue.png) |
| smart-blue | 1024 | [student-recovery-fixed-1024-smart-blue.png](student-recovery-fixed-1024-smart-blue.png) |
| smart-blue | 1440 | [student-recovery-fixed-1440-smart-blue.png](student-recovery-fixed-1440-smart-blue.png) |

## 原 2ff8 图片索引（历史）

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
