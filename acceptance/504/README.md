# 向阳 #504 教学班与行政班目录

候选 `63ad968719f493f0c5f288ccd9df1dd3607802c1`

基线 `186533f5bdcf95edbf389532d8774221cf2fedff`

[播放完整操作录屏](recording.mp4?raw=true) · [查看浏览器回执](browser-receipt.json)

## 教师创建、加入和刷新

1. 在「我的班级」建立七年级「合成教学班504」。
2. 搜索小林，连续两次提交加入。受控 HTTP 返回一次新增、一次已存在，页面显示「已在班」，可见名册只有一人。
3. 刷新，再从班级名册回读同一个学生，人数仍为 1。

[新建班级](teacher-create.png) · [重复加入后的名册](teacher-existing-member.png) · [刷新读回](teacher-refreshed-roster.png)

## 管理员目录改前和改后

![班级管理同一样本的改前与改后](comparison.png)

两个独立的合成 HTTP 夹具分别提供基线和候选列表。两边加载产品构建的同一套 Vue 页面，本次前端源码与基线一致。基线管理员目录有教学班 5042 和旧行政班 5041。候选管理员目录只列旧行政班，搜索教学班返回空，旧行政班详情仍能打开。

[原图改前](before-admin.png) · [原图改后](after-admin.png) · [按名搜索为空](admin-search-no-match.png) · [旧行政班详情](old-administrative-details.png)

## 真实服务与数据库验证

- 本机部分 CI `20261201-205531-7178` 的后端用例 2622 实际使用隔离 PostgreSQL 和真实 HTTP 控制器，覆盖重复加入、教师与管理端边界、旧行政班及 LearningAccess 名册回读。该轮前端和组合浏览器检查通过，迁移脚本是唯一失败阶段。
- `20261201-212335-58370` 定向复验中，迁移、后端学习范围和构建均通过。生产验收由后续验收端完成。本次浏览器取证采用 1440 × 900 Chromium、合成账号和受控 HTTP。

[原 Issue 的实现记录](https://github.com/qshanx/xiangyang/issues/504#issuecomment-7311513134)
