# #648 家长学习报告的默认首屏与按需展开

验收使用已发布提交 `9897043c68b6cb4ee043cfdc86987d46cae06245` 的桌面 Vue 构建、真实 Nest 家长入口、学习投影及 Prisma，数据来自临时隔离 PostgreSQL。登录角色与绑定孩子为合成。家长真实入口为 `/parent/dashboard`。[修复合入](https://github.com/qshanx/xiangyang/pull/649) · [当前验证所对应的发布](https://github.com/qshanx/xiangyang/actions/runs/45739211148)

- 默认状态可同屏看到今天、近 7 天、近 30 天、四项错题进展及本期练习结果。完整统计说明、自选日期、旧题和逐题练习依据初始收起。[默认首屏](01-default-first-screen.png)
- 展开统计说明后可见口径。旧题单列并注明不计入本期，逐题练习依据按原保存会话显示。展开这些说明没有发起额外报告请求。[统计口径](02-metric-scope.png) · [旧题详情](03-legacy-records.png) · [逐题实践依据](04-practice-evidence.png)
- 切换快捷日期及应用合法自选日期实际发出 4 次 HTTP 200，数据显示对应范围。学生角色访问家长投影为 403。[自选日期结果](05-custom-date-applied.png) · [HTTP 和投影回执](receipt.json)

后加的 AI 教练报告列表在该合成场景为空。验收覆盖报告进展页的原范围，完整 Word 报告由对应问题单独验收。
