# #504 与最新主线同步后的验收

当前候选 `0427c12ae7c57174fd711dcbfcbe2f456dc64a5b`。普通合并的两个父提交为旧候选 `63ad968719f493f0c5f288ccd9df1dd3607802c1` 与主线 `2b346add513054ded49ecd6f63279c6c622ffa0c`。

#1431 带入同版教材引用与学生教练流式回复修改。教师「我的班级」、管理员「班级管理」、路由、请求层、教学班 HTTP、LearningAccess、相关迁移和两份测试都与原候选一致。前端运行源码的唯一改动由学生教练入口直接消费。[合并差异记录](alignment.txt)

## 教师和管理员操作证据

保留旧候选实际录制的 Chromium 1440×900 和受控 HTTP 对照。新候选复用该图和录屏，当前版本的服务证据见下方定向回执。

- 教师从「我的班级」建班，搜索同一学生并连续加入两次。受控回执为新增 1、已存在 0，刷新仍只有一人。
- 管理员从「班级管理」可查旧行政班，教学班不进入目录，按教学班名搜索为空。

![原候选管理员目录对照](https://github.com/qshanx/xiangyang/blob/db6f0707badb51f205d20264c03dec2012c454cd/acceptance/504/comparison.png?raw=true)

[原候选完整验收](https://github.com/qshanx/xiangyang/blob/db6f0707badb51f205d20264c03dec2012c454cd/acceptance/504/README.md) · [原候选实操录屏](https://github.com/qshanx/xiangyang/blob/db6f0707badb51f205d20264c03dec2012c454cd/acceptance/504/recording.mp4?raw=true)

## 当前版本专项

当前 head 通过教学班两份定向文件，共 3/3、零跳过。在现有业务队列内使用项目隔离 PostgreSQL 脚本，测试了教师建班、重复加入同一学生、管理端目录隔离和 LearningAccess 回读。[定向原始结果选段](current-targeted-results.txt)

原候选的独立验收与两轮隔离记录继续作为同一教学班代码的证据。正式环境沿原验收流程。[原 Issue 实证](https://github.com/qshanx/xiangyang/issues/504#issuecomment-7313220442)
