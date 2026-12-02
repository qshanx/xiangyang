# #878 学校档案与教师任职

候选 `a5352669e27e80be5186326b20356ab77e72b86b`。同步之前已合的本批 PR 后，以隔离 Nest、Chrome 及 PostgreSQL 实跑。对照图上方为旧工作区，下方为当前同步头的操作结果。

用合成用户建校、修改学校名、同一合成教师双校任命、在一校离职、刷新回读两校状态和教师角色访问 403 通过。迁移只新增学校及任职结构，前后 classes 与 class_teachers 表结构一致。行政班归属与 LearningAccess 后续范围未验收。

[本次回读](report.json) · [录屏](recording.mp4?raw=true)
