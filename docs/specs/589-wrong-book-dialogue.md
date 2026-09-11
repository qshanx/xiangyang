# #589 四步错题对话实现

关联 https://github.com/Seekers2001/xiangyang/issues/589 。页面依据已认可的第三版原型。

## 路径与验收约定

入口仍为错题本 → `/student/ai-teacher/wrong-question/:id`。同一错题的上下文与消息留在现有 coaching 服务。四步导航和上一/下一步仅改变 `viewPhase`；`phase`、掌握状态不随浏览改变。桌面左侧原题，手机折叠原题；统一底部输入、附件预览与发送。选择题显示单选/多选控件；开放题从统一输入框作答，并点击题卡提交。

调题、普通对话、作答提交使用不同 action。新版 `dialogue_chat` 不计作答；`dialogue_answer` 校验当前题 ID、版本及选项，客观题按已存答案核验。旧 `chat` 保持兼容。换题无作答记录，不算错误；失败保留原题和 pending 请求。两次独立正确、三错或五题停练规则沿用服务端既有逻辑。

## 代码归属

最新主分支已有 `WrongQuestionCoach.vue` 和 `StudentUploadedWrongQuestionService`，因此无需重建通用聊天会话或丢弃错题记录。复用 `StudentWrongQuestionAiAnalysisService` 与既有 Chat Completion/Gateway 调用。`CoachAnswerOptions.vue` 由通用 AI 教练和错题教练共同使用，单选/多选由数据驱动，不固定四项。

消息以 roundId 关联题卡，公共快照不含参考答案/rubric。历史文字题仅做读侧关联；缺结构化选项的旧题保留原文并提供换题入口，不猜选项。反思可提前保存，不能因此标记掌握。阶段内未发送草稿在本页面保留，刷新恢复的是已保存消息、作答、图片和浏览阶段。

## 存储与兼容

现有 coachingState JSON 增加可选 viewPhase、消息 roundId/imageId、题目 options/multiple，旧字段和旧接口保留。新增私有 `wrong_question_coaching_images` 表，以错题外键级联删除；图片与消息 CAS 更新在同一事务提交。图片 GET 先核对错题归属，再核对 imageId/错题关联，私有缓存、nosniff。原图不放进快照或 public uploads。单张上限 2MB，JPEG/PNG/WebP；先预览再发送。图片识别为待核对材料，不计独立正确，已有题得到帮助后标记 hinted。

部署顺序：备份 → 应用新增表迁移 → Prisma generate/后端 → 前端。此次不执行生产迁移。回退应用时保留新增表即可，不能删表丢附件。旧版本不能呈现新附件/题卡，但已有文本记录仍在。

## 验证与范围

相关后端单测涵盖上下文、幂等、停止规则、导航不通过、换题失败恢复、选项校验、客观题判定、图片所有权/恢复；前端相关模块测试和两端构建。新增表 SQL 在本地 PostgreSQL 独立 schema 事务内执行，验证插入和外键级联后整体回滚。

Computer Use：真实 Vue 组件 → 真实 coaching 处理器，存储和模型使用隔离测试替身。实际点击单选 B/提交/反馈/调题/刷新恢复；390px 内容宽度下题干选项提交可见；图片原生选择器/预览/multipart 发送/受保护读取；反思中文草稿跨步骤保留、保存后刷新恢复。

这不是生产或真实模型质量验收；未触碰真实学生记录，尚未部署。几何生成质量仍由 #588 单独跟踪。本票不关闭，等待真实环境验收。
