# #878 行政班学校归属

候选 `dee69b70c1a461ff07db6d3a4dd18156d73752ad`
源码树 `50d3bd6ea5f71867a4a29927dd74713a36d27f00`
对照前端 `a61257c0cfff69d6340746018aa4ae387dc50995`

录屏取自桌面 Chrome 158、真实 Nest/JWT 与隔离 PostgreSQL，只使用合成样本。迁移前写入的旧行政班仍可查看，初始显示「未归属」。管理员从管理工作区进入「班级管理」，查看行政班并设置归属。可以翻页和按名称或编码搜索，停用学校不会出现在可新选项目里。

1. 选择学校并保存，隔离数据库回读到同一个学校 ID。
2. 重复保存，班级更新时间保持首次保存值。
3. 刷新并重开同一行政班，仍显示已保存的学校。
4. 选择「设为未归属」并保存，界面和数据库恢复空归属。

[对照图](comparison.png) · [学校选择](choose-school.png) · [刷新后的学校](after-refresh.png) · [取消归属结果](cleared.png) · [可播放录屏](recording.mp4)

真实 HTTP/PG 定向回归 8/8，零跳过。同一账号以教师身份调用时，GET 和 PUT 均返回 403，教学班 ID 返回 404，绕开 API 向教学班写学校也被数据库约束拒绝。旧通用班级编辑仍可用，重复归属不改学生、任课或任职记录。候选与冻结 #505/#506 预合无冲突，现有迁移演练及三条迁移组合对照均通过。

[浏览器回执](browser-result.json) · [HTTP/PG 专项](postgres-targeted.txt) · [主迁移链](migration-rehearsal-final.txt) · [冻结候选预合](frozen-boundary.txt) · [冻结候选迁移组合](frozen-migration-order.txt)

本轮验收电脑端超级管理员的单班归属。存量批量归属、学校维度 LearningAccess、教师列表过滤、正式批次 CI 和线上专项由后续流程处理。
