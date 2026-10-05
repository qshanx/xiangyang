# 家长学习报告日期与分页边界修复

关联 #1016；协作质量闭环前置验证见 #1012。范围依据：阿磊授权处理协作优化，项目规则要求闭环实际 CI 失败；本项修复复用已存在的上海日期规则，不增加产品能力或改变日期含义。

## Problem Statement

2026-10-03 上海午夜后，正式后端 CI 的学习报告纵向切片失败：报告已经发布到 v2，单报告与旧版本读取成功，家长今天列表却为空。失败断言是 `learning-report-e2e.postgres.spec.ts` 的 `list.items.length`，并非生成 worker 没有完成。

原最小命令 `bash backend/scripts/test-learning-report-postgres.sh test/learning-report-e2e.postgres.spec.ts` 在一次性 PostgreSQL 再次复现。既有报告源码相对成功基线 `c745ced1` 没有变化；系统跨午夜使原时区错误显现。

## Solution 与 User Stories

作为已授权家长，我按既有上海日期查看孩子的已发布报告，或继续翻页时，结果应由报告发布时间和授权关系决定，不随数据库会话时区改变。

## Acceptance Criteria

| ID | 用户功能与最低保证 | 受保护行为 / 复用 |
|---|---|---|
| AC-07 | UTC 与 Asia/Shanghai 数据库会话中，同一授权孩子、同一上海日期范围获得相同报告；跨午夜不遗漏、范围外不混入，分页不重不漏 | 复用现有日期入口、发布版本和游标协议；子女授权、历史读回、文件权限不变，不迁移全库时间类型 |

## Implementation Decisions

现有 `published_at` 为 UTC 值保存到 `TIMESTAMP(3)`。一次性空 PostgreSQL 配合真实 PrismaClient 实测：Date 参数是 timestamptz；上海会话中直接与该列比较会改变时间含义，既影响日期上下界，也影响游标。

仅将 `listPublished` 的日期参数与游标时间参数明确转换为 UTC 的无时区值，与列采用相同含义；不对列添加函数，保留既有索引使用形态，不重写控制器日期规则。不以修改 CI 系统时区、等待或重试掩盖产品读取错误。

## Testing Decisions / Verification Contract

| AC | 身份、环境、输入和操作 | 通过 / 失败 / 恢复 | 必需层级与证据 |
|---|---|---|---|
| AC-07 | 一次性 PostgreSQL、真实 Prisma store；固定上海 2026-10-03 日界四个前后时间点；分别在事务内强制 UTC 和 Asia/Shanghai；至少 21 条报告含相同时间不同 UUID，通过真实 nextCursor 逐页读回 | 两时区只纳入相同的范围内报告；边界外排除；所有分页顺序一致、无重复遗漏。旧查询应使固定回归失败，修复后变绿 | 固定边界的红/绿日志；原真实 HTTP→worker→DOCX→家长列表/历史/下载纵向切片通过；精确提交、实际部分 CI 及独立双轴审查 |

最小回归只使用专用临时数据库和合成身份，不读取生产或当前验收库，不调用外部模型。修复后先运行失败用例和边界回归，稳定提交再按默认自动规划运行受影响组件；不运行 full。

## Out of Scope

不增加学习报告功能，不修改生成模型、内容、发布/重试状态、授权、数据库 schema 或全库日期策略；不以本项通过代替报告线上人工验收。不合并、部署或自动关闭 Issue。
