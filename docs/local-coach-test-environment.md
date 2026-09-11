# AI 教练本地测试环境

此环境只监听本机，不使用生产数据库或生产凭证。创建于 2026-09-11。

- 页面：http://127.0.0.1:5189/student/ai-teacher
- 后端：127.0.0.1:3019
- PostgreSQL：127.0.0.1:55479，库名 xiangyang_demo_1900
- 独立数据与配置目录：/private/tmp/xiangyang-coach-db.sZycf0
- 学生测试账号：demo-1900，密码 Demo1900!（仅此隔离演示环境）
- 登录页选择学生，不要使用 admin。

已通过 Computer Use 实际登录进入教练页面。测试模型为 DeepSeek V4.1 Flash（官方 model code：`deepseek-flash`），使用用户配置的 API Key；密钥仅留在本地运行配置与数据库加密字段，不写入仓库。不要重新运行演示种子覆盖模型配置。

2026-09-11 配图回归：未选教材时 `rawConversation` 原先跳过所有系统提示，导致模型不知道图形协议。修复为只跳过教学流程，保留 Markdown、KaTeX、geometry/math-diagram 协议；流式、非流式与默认提供商路径统一使用该规则。

- 后端 18 项上下文与流式回归测试通过，新增用例修复前因系统提示为空失败。
- 本地 session=3：真实 DeepSeek 返回 geometry 代码块，数据库已保存完整图形数据；浏览器可访问性树出现几何图片，刷新后仍存在，AC=5 公式正常。
- 本次浏览器粘贴延迟使原题重复了一次（条件相同），未通过手工插入回答代替模型生成。
- Computer Use 屏幕采集出现白屏，随后返回 noWindowsAvailable；不能把可访问性树验收等同于完成像素级视觉审查。
- 此修复仅用于当前本地测试环境，未部署生产。

## 重启

2026-09-11 第二轮 Computer Use 中屏幕采集已恢复。真实发现并修复本地反馈约束与反馈创建/回放问题：Schema 初始化不能替代 SQL 迁移中的延迟约束，隔离库 `tutor_response_feedbacks_id_current_revision_version_fkey` 已对齐为 `DEFERRABLE INITIALLY DEFERRED`。重建测试库时须核对该属性，不能只依赖 `prisma db push`。当前库未执行全套生产迁移审计。详细实测记录见 `docs/specs/ai-coach-ux-audit-fixes.md`。

数据库停机后：

```sh
/opt/homebrew/opt/postgresql@16/bin/pg_ctl -D /private/tmp/xiangyang-coach-db.sZycf0/data -l /private/tmp/xiangyang-coach-db.sZycf0/postgres.log -o '-h 127.0.0.1 -p 55479 -k /private/tmp/xiangyang-coach-db.sZycf0' start
```

在本工作区 backend 目录运行：

```sh
node --env-file=/private/tmp/xiangyang-coach-db.sZycf0/backend.env dist/main.js
```

在本工作区 frontend 目录运行：

```sh
VITE_LOCAL_API_TARGET=http://127.0.0.1:3019 npm run dev -- --host 127.0.0.1 --port 5189 --strictPort
```

数据位于临时目录，可能被系统清理，不用于保存正式教学记录。未配置开机自启动。数据库本机 trust 认证仅供临时开发；不能开放监听到局域网或公网。
