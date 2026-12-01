# #519 测试中心首次公布逐题事实

主线 `2b346add513054ded49ecd6f63279c6c622ffa0c`。候选 `4f2d450192a652da8c0ceea726bffd6d35e968c9`。测试使用 Node 22.22.3。候选与原验收补丁的稳定 patch ID 一致。合成输入、Chrome 1440×1000、真实 Nest HTTP 和隔离 PostgreSQL。识卷与初评由合成模型提供。

## 同一条回归

- 主线首次公布后逐题事实为空，15 项中此项红。[修前输出](main-red.txt)
- 候选 Test Center PostgreSQL 15/15、零跳过。覆盖按冻结身份回读、满分、重派、越权、事实不可变、旧卷兼容和失败回滚。[专项输出](candidate-green.txt)
- Chrome 教师公布前为零条，公布后记录 0、2.5、5 分三条。学生刷新仍显示 7.5 分，错题仅两条。两组并发均为 201／409，重试返回原分数且不增加事实。复用 #1431 发布用前端构建，#519 的前端输入无变动。[HTTP 与数据库回执](browser-results.json)
- 文档定向通过。[输出](docs.txt)

[教师公布前复核](teacher-review.png) · [学生刷新重进成绩](student-result.png) · [错题本](wrong-book.png) · [原候选报告](https://github.com/qshanx/xiangyang/issues/519#issuecomment-7067543566)

合批预验顺序为 #1426 再 #519，保留两条 SQL 在隔离测试夹具的各自入口。聚合投影、评分更正、其他题源与历史补录继续在 [#519](https://github.com/qshanx/xiangyang/issues/519) 跟踪。
