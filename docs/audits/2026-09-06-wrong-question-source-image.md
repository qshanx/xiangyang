# 错题辅导原图保留：验收合同与验证

## 问题与范围

线上截图显示辅导页只有题干文字，几何图缺失，学生要求看图时模型误转向“无法生成图片”。基线 `bcd79a8b` 中识别接口 finally 删除临时文件，识别草稿仅保存 JSON；辅导读取没有原图字段或鉴权图片接口。不能据此断言所有历史图片备份都已丢失。

本次工作区：`codex/fix-wrong-question-original-image`，从主分支隔离建立，未覆盖原工作区未提交改动。

## 本轮验收合同

1. 错题本上传 → 识别核对：沿用已有模型识别；原图跟随私有草稿保存，30 分钟确认有效。额外图形说明可核对、修改，不凭图形外观推断已知条件。
2. 确认 → AI 教练：原图和错题绑定在同一事务中；公开题库只存结构化题目，不公开学生原图或手写作答。
3. 辅导页“当前错题”内显示原图，点击放大；关闭后保持输入和对话。手机展开当前错题后可查看。
4. 刷新/重新进入：后端按登录学生和错题归属重新鉴权，读取持久原图；普通 JSON 只返回 hasSourceImage。
5. 旧题无原图：明确提示补传同一道题，预览后确认；不能覆盖已有原图，不能清空/改写辅导、费曼复述、训练与反思状态。
6. 图片大小不超过 10 MB，JPEG/PNG/WebP MIME 与文件头一致；鉴权失败、缺图、并发重复上传均有明确错误。图片响应 private/no-store，不能走公开静态目录。

## 存储及上线约束

- 增量迁移 `20260905233000_wrong_question_source_images` 新增私有 BYTEA 表，不改变旧题内容；数据库随业务备份保留图片，避免发布目录清理导致丢图。每次元数据读取只取图片 id，不取二进制。
- 待确认图片与草稿同一过期时间；过期无法确认，下一次成功识别清理过期 recognized 草稿并级联清理图片。不承诺第30分钟立刻物理擦除。清理与确认锁同一草稿行，已认领确认的原图不会在临界过期时被删；已确认图片不随草稿清理，删除所属错题时外键级联删除。
- 临时接收目录移出 `/uploads` 公开路径，成功/失败请求均清理临时文件。
- 上线必须先执行增量迁移并重新生成 Prisma Client，再部署后端和前端。未执行生产迁移或部署。
- 历史无图不能凭空恢复；补传只保留与显示，不重新调用识别或重置学习状态。

## 明确未完成的范围

辅导时再次把原图发送给外部视觉模型，被自动安全审核拦截（要求明确图片外发目的地授权）。当前未启用新增外发路径；已有识别调用保持不变。辅导仍使用已确认文字及图形说明，不声称看到了原图。不使用 AI 重新绘图替代证据原图。

## 已执行验证（本地，非线上验收）

- 后端相关测试 23/23：普通/流式识别→删除临时文件→确认→新服务恢复原图，所属学生隔离；原有费曼复述和练习门槛回归。
- Chrome 浏览器 4/4（真实页面、合成 API）：确认跳转、Enter/Shift+Enter、查看放大关闭、补图前预览确认、未发送输入不丢、刷新重新读取、390px 手机布局。
- 专用本地 PostgreSQL：从基线 schema 初始化后实际执行本次迁移；跨数据库连接恢复原图、二次确认并发仅一次成功、旧题补图保持状态、越权拒绝、伪造图片拒绝、过期草稿拒绝、孤立图片数据库约束拒绝。使用合成数据、模拟模型响应，没有调用生产或模型。
- 前端与后端生产构建通过；最终相关后端23/23，前端单元230通过、19项环境型跳过，Chrome专项单独执行4/4。
- 扩大后端错题回归：69通过、1个数据库环境型跳过、1失败。失败在未改动的 `wrong-question-book-http-adapter.spec.ts`：旧预期少了现有 `coachingStarted:false` 字段；该适配器实现及测试均与基线一致，不在本次修改范围。不宣称全量后端测试通过。
- 收尾 Standards/Spec 双审查发现并修复：补图默认 JSON 头导致文件序列化丢失；过期清理与确认竞争导致丢图；空图形说明无补充入口。前两项都先观察失败，再修复重测。真实 Nest HTTP + multipart + PostgreSQL 验证通过，不只依赖模拟浏览器 API。
- 用户提供的几何题照片额外验证2/2（仅本地显示，无模型外发），已目视检查桌面原图卡与手机放大图。截图保留在 `/private/tmp/xiangyang-source-image-screenshots/`，不入公共仓库。

## 复跑入口

```sh
# backend：直接相关回归
TS_NODE_TRANSPILE_ONLY=1 node --test --require ts-node/register test/wrong-question-source-image.spec.ts test/student-uploaded-wrong-question.spec.ts test/wrong-question-coaching.spec.ts test/wrong-question-feynman.spec.ts
# frontend：需先启动本地页面，CHROME_EXECUTABLE_PATH 指向本机 Chrome
TEST_BASE_URL=http://127.0.0.1:5344 node --test test/wrong-question-coach-entry.browser.integration.spec.mjs
# backend：只允许名为 xiangyang_source_image_test 的本地隔离库，先执行本次迁移并生成客户端
SOURCE_IMAGE_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55583/xiangyang_source_image_test TS_NODE_TRANSPILE_ONLY=1 node --test --require ts-node/register test/wrong-question-source-image-postgres.integration.spec.ts
```

`SOURCE_IMAGE_TEST_CLIENT` 可指向隔离生成的客户端目录，避免修改其他工作区共享依赖；该数据库测试不加载生产配置。
