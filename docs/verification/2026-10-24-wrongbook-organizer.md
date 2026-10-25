# Issue #1066 列表整理与收录返回：固定源码真实验证

## 范围与版本

关联 #1066。本记录落实分类/归档增量 AC-03 的实际执行证据，不宣布总单其他事项完成。已测干净提交 `07d18bc915819e5a4482e3c17a279d3a66aa61d9`；下方原始结果同时记录四个受测源码文件 SHA256，后续证据文档提交不改变这些源码字节。最终 PR/合并提交仍须官方 CI 和独立审查，不以本记录代替证明。

两个先前失败审查均保留：617bdd97 存在回执恢复/缺行问题，4e2dd131 缺单题主按钮的标准组件及固定快照证据。另两轮旧 CI 因即将修改源代码而由实施者取消，不算通过。单独 Agent 的最终结论须绑定最终 PR head。

## 真实路径与观察

合成学生、真实 Vue/无头 Chrome、JWT/ActiveRoleGuard、Nest 控制器、Prisma 和新建临时 loopback PostgreSQL；仅 AI 供应商返回固定合成题，无真人账号、staging、生产数据或实际模型质量声明。

1440/390px 每端：建立一条待核对合成单题 → 实际页面确认裁框、识别、加入错题本 → 自动返回本人错题列表并带仅用于回读核对的成功 ID → 从下拉“整理错题”加入已有本 → 刷新并独立 GET/Prisma 回读 → 新建本后加入 → 再刷新，核对归属/学科及原作答、订正、辅导和掌握字段未变。原始记录中的请求计数每端严格为1次收录、2次归本、1次新建，刷新不重复写入。

[电脑截图](../acceptance/photo-two-entry/results/issue1066-organizer-20261024/organizer-1440.png) · [手机截图](../acceptance/photo-two-entry/results/issue1066-organizer-20261024/organizer-390.png)

限制：最小真实装配没有挂载错题缩略图控制器，截图中的原图不可用不作为图片显示验收；原图字节/真实模型质量、真人手机设备及上线后手工验收另记，不使用合成通过替代。未改变生产留白规则，保留1140px和手机两列；这里没有宣称检查了1920px真实账号或主题配置。

## 真实链路命令与原始输出

在项目根目录执行下列单例诊断，脚本只创建/回收临时测试数据库；exit 0，1/1、零跳过。正式检查须使用 `WRONGBOOK_ORGANIZER_BROWSER=1 bash scripts/local-ci.sh` 自动规划。

```bash
WRONGBOOK_ORGANIZER_BROWSER=1 LOCAL_CI_TEST_FILES='["test/wrongbook-organizer.browser.postgres.integration.spec.ts"]' bash backend/scripts/test-with-isolated-postgres.sh --ci
```

```text
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# REAL_ORGANIZER_RESULT {"commit":"07d18bc915819e5a4482e3c17a279d3a66aa61d9","fingerprints":{"frontend/src/views/student/WrongBook.vue":"a99e1283e9ddbdd532b89f6a433f17058df03a734e0f139123b11e26461deb76","frontend/src/views/student/PhotoStudy.vue":"fd35073cf3ca91f5f1be986ef86ae9801a251e4dd4e07de0b75f20fe25d6d25a","frontend/src/components/photo-study/PhotoBatchReview.vue":"54da918ae6219d5425702bb6a271d7cc924fa0d0b3bc122fbc7279c43b181f03","backend/test/wrongbook-organizer.browser.postgres.integration.spec.ts":"88be2bc64cf4fdf47bbcc4f256d5d8df7cfa53fe9ecf674cb66e2f16f96e674c"},"records":[{"width":1440,"wrongQuestionId":1,"existingNotebookId":4,"createdNotebookId":5,"returnedNotebookId":5,"subject":"数学","before":{"questionId":1,"userAnswer":"4","correctionStatus":"pending","coachingState":null,"isMastered":0,"errorOccurrenceCount":1},"after":{"questionId":1,"userAnswer":"4","correctionStatus":"pending","coachingState":null,"isMastered":0,"errorOccurrenceCount":1},"requests":{"collections":1,"assignments":2,"notebookCreates":1}},{"width":390,"wrongQuestionId":2,"existingNotebookId":6,"createdNotebookId":7,"returnedNotebookId":7,"subject":"数学","before":{"questionId":2,"userAnswer":"4","correctionStatus":"pending","coachingState":null,"isMastered":0,"errorOccurrenceCount":1},"after":{"questionId":2,"userAnswer":"4","correctionStatus":"pending","coachingState":null,"isMastered":0,"errorOccurrenceCount":1},"requests":{"collections":1,"assignments":2,"notebookCreates":1}}]}
# REAL_ORGANIZER_EVIDENCE /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/issue1066-real-organizer-4eRuN4
# Subtest: organizer: actual Vue/Nest/PostgreSQL collection return and existing/new notebook persistence on both viewports
ok 1 - organizer: actual Vue/Nest/PostgreSQL collection return and existing/new notebook persistence on both viewports
  ---
  duration_ms: 3578.341125
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6772.627792
```

## 最小缺陷对照及恢复/入口保护

旧617bdd97构建、相同新增输入下，两例分别因缺少 `.collection-retry-read` 与 `[data-testid=collection-read-incomplete]` 失败（2/2），不是语法或依赖失败；执行记录见 Issue 评论6380475000。本提交构建同例及原整理入口用例均通过，原始输出如下；业务API为受控HTTP，所以这部分不冒充真实数据库路径。

```bash
TEST_BASE_URL=http://127.0.0.1:4187 CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test --test-name-pattern='单题录入确认|收录返回列表按成功ID|列表选题在手机' frontend/test/wrongbook-subject-archive.browser.integration.spec.mjs
```

```text
TAP version 13
# Subtest: 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
ok 1 - 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
  ---
  duration_ms: 19858.426083
  type: 'test'
  ...
# Subtest: 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
ok 2 - 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
  ---
  duration_ms: 1499.898125
  type: 'test'
  ...
# Subtest: 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
ok 3 - 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
  ---
  duration_ms: 1035.324625
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 29374.152792
```

三例包括单题收据后GET失败只重读、列表成功ID缺行后重读及未分类兜底、双主题320/390/430/1024/1440的整理入口/键盘/44px/无横向溢出、已有/新建本、失败保留和取消不写入。最终完整模块 CI、正式独立双审与发布结果记录在 PR/Issue；人工验收由阿磊独立确认，Issue保持Open。
