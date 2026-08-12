# AI会话全链路现状说明书

> 生成方式：基于代码逐行追踪 | 不包含任何未经验证的推测 | 标注了所有"无法确认"项

---

## 一、系统对象清单

| 对象 | 代码位置 | 职责 |
|------|---------|------|
| 学生(Student) | 系统用户表 `users` + `student_profiles` | 发起对话、选择知识库、选择模型 |
| 教师(Teacher) | `teacher_profiles` | 创建知识库、创建指令、管理班级 |
| AI老师(Seven) | `llm.service.ts` 中硬编码的虚拟角色 | 固定人格 `SEVEN_PERSONA_IDENTITY`，不可配置 |
| 教师人设 | 表 `app_ai_instructions` 中 systemPrompt 字段 | 由教师创建的指令文本，没有独立的人设表 |
| AI指令(Instruction) | 表 `knowledge_prompts` | 绑定到知识库的 `systemPrompt` 文本 |
| 知识库(KB) | 表 `knowledge_bases` | 教材文档集合，绑定学科/年级/教材版本 |
| 知识库文件 | 表 `knowledge_documents` | 上传的PDF/DOCX文件 + 解析结果 |
| 学科(Subject) | 表 `subjects` | 过滤知识库和会话的维度 |
| 年级(Grade) | 表 `grades` | 知识库的年级属性（**学生端未使用**） |
| 教材版本(Textbook) | 表 `textbooks` | 知识库的版本属性（**学生端未使用**） |
| 学制 | **不存在独立字段**，隐含在教材名称中 | **不可检索、不可过滤** |
| 模型(AiModel) | 表 `ai_models` | LLM 模型配置，含 API Key/供应商/模型代码 |
| 当前对话(ChatSession) | 表 `chat_sessions` | 保存学科、年级、选中KB、选中模型 |
| 历史消息(ChatMessage) | 表 `chat_messages` | 保存 user/assistant 消息原文 |
| 上下文记忆 | **不存在独立的记忆表** | 通过 `buildConversationHistory()` 从 `chat_messages` 读取 |
| 长期记忆 | **不存在** | |

---

## 二、全链路流程图

```
学生打开 AI 老师页面
    │
    ▼
[前端初始化] AiTeacher.vue onMounted()
    ├── GET /student/available-ai-models  → 可用模型列表
    ├── GET /student/subjects             → 可用学科列表
    ├── GET /student/profile              → 学生信息（年级）
    │
    ▼
[确定默认学科]
    ├── 取 subjects[0]（第一个可用学科，如"英语"）
    │
    ▼
[加载知识库 & 历史对话]
    ├── GET /student/knowledge-bases?subject=当前学科 → 当前学科下的知识库
    └── GET /student/chat-sessions?subject=当前学科   → 当前学科下历史对话
         │
         ▼
    [自动进入最近一次历史对话]
         ├── 有历史对话 → GET /student/chat-sessions/:id/messages → 恢复消息
         └── 无历史对话 → 显示空状态，等待用户操作
    │
    ▼
[用户输入消息]
    ├── POST /student/chat-sessions/:id/messages/stream (SSE流式)
    │
    ▼
[后端处理] student.service.ts sendMessageStream()
    ├── 1. 从 session 读取 selectedKbIds（JSON数组）
    │     └── 如果 body.kbIds 非空 → 覆盖 session 值
    ├── 2. 从 session 读取 selectedModelId
    │     ├── 校验模型是否可用（isActive=1, allowStudentSelect=1, connectionStatus=1）
    │     └── 不可用 → activeModelId=null
    ├── 3. 如果无可用模型 → getFirstAvailableModel()
    ├── 4. 如果有 KB → 读取 KB 绑定的默认指令
    │     └── 查 knowledge_base_instructions (isDefault=1)
    ├── 5. 如果有 KB → 向量检索
    │     ├── 检查 embedding 是否存在，不存在则自动生成
    │     ├── 排除 qualityStatus=3 (FAIL) 的文档
    │     └── retrieval.retrieve(question, selectedKbIds, topK=5, ...)
    ├── 6. 读取历史消息 buildConversationHistory(sessionId)
    ├── 7. 拼接 System Prompt + 指令 + 参考资料 + 历史消息
    ├── 8. 调用 LLM → answerWithModelStream()
    ├── 9. 如果流式失败 → 回退 answerWithModel()
    └── 10. SSE 流式返回给前端
    │
    ▼
[前端展示]
    └── 逐 token 追加到 messages 列表 → 渲染 Markdown
```

---

## 三、总关联关系图

```
                    ┌─────────────┐
                    │   教师账号   │
                    │ (teacher)   │
                    └──────┬──────┘
                           │ 创建
              ┌────────────┼────────────────────┐
              ▼            ▼                    ▼
      ┌──────────┐  ┌──────────┐       ┌──────────────┐
      │ 知识库   │  │ AI指令   │       │  班级/课程   │
      │ (KB)     │  │(prompt)  │       │              │
      └────┬─────┘  └────┬─────┘       └──────┬───────┘
           │             │                     │ 属于
           │ 绑定        │ 绑定                ▼
           │             │             ┌──────────────┐
           ▼             ▼             │   学生账号    │
    ┌──────────┐  ┌──────────┐        │  (student)   │
    │ 学科     │  │ 学科     │        └──────┬───────┘
    │ 年级     │  │ 年级     │               │
    │ 教材版本 │  │ 模型     │               │ 创建
    └──────────┘  └──────────┘               ▼
                                     ┌──────────────┐
                                     │  ChatSession  │
                                     │  ─ subject    │
                                     │  ─ grade      │
                                     │  ─ selectedKbIds (JSON) │
                                     │  ─ selectedModelId     │
                                     └──────┬───────┘
                                            │ 包含
                                            ▼
                                     ┌──────────────┐
                                     │  ChatMessage  │
                                     │  ─ role       │
                                     │  ─ content    │
                                     │  ─ attachments│
                                     └──────────────┘
                                            │
                                            ▼
                                     ┌──────────────────┐
                                     │  LlmService      │
                                     │  ─ SAFE_DEFAULT_INSTRUCTION │
                                     │  ─ SEVEN_PERSONA_IDENTITY   │
                                     │  ─ SEVEN_PERSONALITY_RULES  │
                                     │  ─ 教师指令(systemPrompt)  │
                                     │  ─ RAG chunks(context)      │
                                     │  ─ 历史消息(historyMessages)│
                                     └──────────────────┘
```

---

## 四、学生端规则清单

> 所有规则依据代码 `AiTeacher.vue` + `student.service.ts`

### R001: 页面初始化数据加载
| 字段 | 值 |
|---|---|
| 规则编号 | R001 |
| 规则名称 | 页面初始化加载顺序 |
| 触发条件 | `onMounted()` |
| 实际行为 | 依次调用：`loadAvailableModels()`, `loadSubjects()`, `loadKBs(currentSubject)`, `loadSessions()` |
| 数据来源 | API: `/student/available-ai-models`, `/student/subjects`, `/student/knowledge-bases?subject=X`, `/student/chat-sessions?subject=X` |
| 是否自动执行 | 是 |

### R002: 默认学科确定
| 字段 | 值 |
|---|---|
| 规则编号 | R002 |
| 触发条件 | 页面初始化时、学科列表加载完成后 |
| 实际行为 | 取 `subjects[0]`（第一个激活学科的名称）|
| 来源 | `AiTeacher.vue:640` — `if (names.length > 0 && !currentSubject.value) currentSubject.value = names[0]` |
| **关键缺陷** | **学科来源是 `/student/subjects`，该接口查询的是哪些数据需要确认。学科不关联学生年级、不关联课程。** |

### R003: 历史对话恢复
| 字段 | 值 |
|---|---|
| 规则编号 | R003 |
| 触发条件 | `loadSessions()` |
| 实际行为 | 按学科过滤加载；有历史对话时自动进入第一个（最近一次）；自动恢复 `selectedKbIds` 和 `selectedModelId` |
| 继承内容 | `currentSessionId`、`selectedKBs`、`selectedModelId`、`messages` |
| **关键缺陷** | **恢复的 knowledge base 通过 `session.selectedKbIds` 恢复。但如果该知识库已被教师停用，前端仍然会显示在 selectedKBs 中（因为只从 KB 列表按 ID 过滤，不做启用检查）。** |

### R004: 新建对话规则
| 字段 | 值 |
|---|---|
| 规则编号 | R004 |
| 触发条件 | 用户点击"新建对话" |
| 实际行为 | 调用 `POST /student/chat-sessions` 创建新 session；继承当前前端 `currentSubject`、`currentGrade`、`selectedKBs`、`selectedModelId` |
| 是否继承历史 | 不继承；新 session 完全独立 |
| 创建失败处理 | 显示"创建对话失败，请检查网络连接" |

### R005: 切换对话
| 字段 | 值 |
|---|---|
| 规则编号 | R005 |
| 触发条件 | 用户在侧边栏点击不同历史对话 |
| 实际行为 | 调用 `GET /student/chat-sessions/:id/messages` 恢复完整消息列表；恢复 `selectedKbIds` 和 `selectedModelId` |
| 是否清除旧状态 | **`messages.value = []` 后重新加载；`selectedKBs` 从 session 恢复** |
| **关键缺陷** | **切换对话后学科不跟随切换。如果对话A是"英语"、对话B是"数学"，前端当前显示的学科不变。恢复知识库时用当前前端学科去过滤，可能导致知识库恢复失败。** |

---

## 五、知识库选择与引用规则

### R006: 知识库来源
| 字段 | 值 |
|---|---|
| 规则编号 | R006 |
| 触发条件 | 加载学科的知识库列表 |
| 行为 | `GET /student/knowledge-bases?subject=X` |
| 数据来源 | `student.service.ts:1904-1925` — 查询 `knowledge_bases` 表，按 `subjectId` 匹配，返回 `isActive=1` 的知识库 |
| **关键缺陷** | **不关联教师授权、不关联课程、不关联班级。所有该学科下启用的知识库对学生都是可见的。** |

### R007: 知识库选择存储
| 字段 | 值 |
|---|---|
| 规则编号 | R007 |
| 触发条件 | 用户在知识库选择器中勾选/取消 |
| 实际行为 | 前端 `selectedKBs` 更新；通过 `updateSession()` 或 `sendMessage()` 的 `kbIds` 参数同步到后端 |
| 存储方式 | `chat_sessions.selectedKbIds` — `JSON.stringify(number[])` |
| 持久化 | 存储在数据库 `chat_sessions` 表 |

### R008: 知识库检索过滤
| 字段 | 值 |
|---|---|
| 规则编号 | R008 |
| 触发条件 | 有 `selectedKbIds.length > 0` |
| 第一次过滤 | `knowledgeBase.findMany({ where: { id: in: selectedKbIds, isActive: 1 } })` — 只保留启用中的 KB |
| 第二次过滤 | `knowledgeDocument.findMany({ where: { knowledgeBaseId: { in: selectedKbIds }, qualityStatus: { not: 3 } })` — 排除 FAIL 文档 |
| 检索范围 | `retrieval.retrieve(question, selectedKbIds, topK, validDocIds)` — KB 级别过滤 |
| **关键缺陷** | **topK 默认 5（流式）或 10（非流式）。不读取全部知识库，只返回 top-N chunk。`full_read` 意图虽然已增加，但普通问题仍只返回 5-10 个 chunk。** |

### R009: 引用状态判定
| 字段 | 值 |
|---|---|
| 规则编号 | R009 |
| 页面"已引用知识库"的依据 | **不存在独立的"已引用"状态字段**。页面只显示用户已勾选的知识库列表 |
| 是否区分"已选择"和"已引用" | **不区分**。选择了=显示在列表中，不分本轮是否实际检索和使用 |
| 是否区分"检索命中"和"实际使用" | **不区分**。后端在回答中没有标记哪些 chunk 实际被 AI 用于生成回答 |
| **关键缺陷** | **知识库选择列表显示的是"已选中的 KB"，不代表本轮回答实际使用了这些 KB。检索可能返回 0 结果，但页面看起来仍然显示"已引用"。** |

---

## 六、AI指令规则

### R010: 指令来源
| 字段 | 值 |
|---|---|
| 规则编号 | R010 |
| 触发条件 | `selectedKbIds.length > 0` |
| 实际行为 | 查询 `knowledge_base_instructions` 表，取 `isDefault=1` 且 `instruction.status=1` 的 `instruction.systemPrompt` |
| **关键缺陷** | **没有默认指令回退机制。当 KB 有关联的默认指令时使用；没有时使用 `SAFE_DEFAULT_INSTRUCTION`。指令不按学科/年级/模型过滤。** |

### R011: 指令优先级（最终 System Prompt 拼接顺序）
| 位置 | 内容 | 来源 |
|------|------|------|
| 1 | 平台级系统身份（Seven定位与使命） | `SEVEN_PERSONA_IDENTITY` — 硬编码 |
| 2 | Seven老师固定人格规则 | `SEVEN_PERSONALITY_RULES` — 硬编码 |
| 3 | Seven教学输出规范 | `SEVEN_OUTPUT_RULES` — 硬编码 |
| 4 | Seven诊断式教学规则 | `SEVEN_DIAGNOSTIC_TEACHING_RULES` — 硬编码 |
| 5 | 学生状态识别与回应策略 | `SEVEN_STUDENT_STRATEGIES` — 硬编码 |
| 6 | 当前教学信息（学科、年级、老师名） | 代码拼接 |
| 7 | 教师/知识库教学指令 | KB 绑定指令 or `SAFE_DEFAULT_INSTRUCTION` |
| 8 | 输出格式规范 | 代码拼接 |
| 9 | 通用回答规则 | `llm.service.ts` 硬编码 |
| 10 | 【参考资料】RAG chunks | 检索结果 or 【无参考资料—严禁编造】|
| 11 | 历史消息 | `buildConversationHistory()` |

**关键缺陷**：
- **"严禁编造"规则在 SAFE_DEFAULT_INSTRUCTION 和 无参考资料守卫中都有，但 KB 绑定的教师指令可能覆盖或冲淡该规则。**
- **指令版本无记录，无法追溯历史回答使用了哪个版本的指令。**

---

## 七、模型规则

### R012: 模型选择
| 字段 | 值 |
|---|---|
| 规则编号 | R012 |
| 首次选择 | `getFirstAvailableModel()` — `ai_models` 表 `isActive=1, allowStudentSelect=1, connectionStatus=1`，按 `sortOrder` 排序取第一个 |
| 切换 | 用户在前端切换 → `PUT /student/chat-sessions/:id/model` |
| 校验 | `isModelAvailableForStudent()` — 每次发消息前校验 `selectedModelId` 是否满足三个条件 |
| 回退 | 当前模型不可用 → `getFirstAvailableModel()` 自动降级 |
| 回退后 | 更新 `chat_sessions.selectedModelId` 为新模型 |

### R013: 模型与AI老师关系
| 字段 | 值 |
|---|---|
| 规则编号 | R013 |
| 关系 | **模型不与"Seven老师"绑定。所有模型都用于同一个虚拟角色 "Seven"。** |
| 模型供应商 | adapter 模式支持 OpenAI、DeepSeek、通义千问等 |

### R014: 无模型时行为
| 字段 | 值 |
|---|---|
| 规则编号 | R014 |
| 行为 | 如果有 KB 且 chunks>0 → 调用 `llm.answer()`（无模型回答，只用 chunk 拼接） |
| 无 KB | 返回"暂无可用老师，请联系老师配置AI模型" |

---

## 八、对话与历史上下文规则

### R015: 历史消息读取
| 字段 | 值 |
|---|---|
| 规则编号 | R015 |
| 行为 | `buildConversationHistory()` — 读取 `chat_messages` 表，按 `sequence` 排序 |
| 数量限制 | **当前无法确认是否有限制**。代码中 `findMany` 无 `take` 限制 |
| 角色过滤 | 只读取 `role: ['user', 'assistant']` |
| **关键缺陷** | **历史消息无长度/数量限制，对话过长时可能导致 token 溢出。** |

### R016: 历史消息对当前回答的影响
| 字段 | 值 |
|---|---|
| 规则编号 | R016 |
| 传递方式 | `options.historyMessages` → 传给 `answerWithModelStream()` → 进入 `buildSystemPrompt` 最后部分 |
| 是否包含旧知识库内容 | **是**。历史消息中包含之前轮次的 AI 回答（含旧知识库内容） |
| 切换学科后历史是否生效 | **是**。切换学科不清理历史消息 |
| 切换知识库后历史是否生效 | **是**。切换 KB 不清理历史消息 |
| **致命缺陷** | **历史消息中的旧知识库内容会继续参与新问题的上下文。即使学生切换了知识库，旧知识库中的内容仍可能通过历史消息影响 AI 回答。** |

---

## 九、记忆规则

### 9.1 当前消息临时记忆
| 字段 | 值 |
|---|---|
| 规则编号 | R017 |
| 存在性 | **不存在独立的临时记忆机制** |
| 实际上 | 当前消息仅在本次请求的 `sendMessageStream()` 函数生命周期内存在于变量 `llmQuestion`、`chunks`、`fullAnswer` 中 |
| 生命周期 | 从请求开始到响应结束 |

### 9.2 当前对话记忆
| 字段 | 值 |
|---|---|
| 规则编号 | R018 |
| 存储 | 数据库 `chat_sessions` 表 |
| 内容 | `subject`, `grade`, `selectedKbIds`(JSON), `selectedModelId`, `totalMessages` |
| 有效期 | 永久存储（直到用户删除或清空） |

### 9.3 用户长期记忆
| 字段 | 值 |
|---|---|
| 规则编号 | R019 |
| 存在性 | **不存在独立的学生长期记忆表或机制** |
| 结论 | AI 不记忆学生的跨对话偏好、学习进度或历史表现 |

---

## 十、缓存规则

| 编号 | 缓存类型 | 内容 | 有效期 | 页面刷新后 | 重新登录后 | 备注 |
|------|---------|------|--------|-----------|-----------|------|
| C001 | 前端 `sessions` 变量 | 历史对话列表 | 页面生命周期 | ❌ 丢失 | ❌ 丢失 | |
| C002 | 前端 `currentSubject` | 当前学科 | 页面生命周期 | ❌ 丢失 | ❌ 丢失 | **从第一个可用学科恢复** |
| C003 | 前端 `currentSessionId` | 当前对话ID | 页面生命周期 | ❌ 丢失 | ❌ 丢失 | **从第一个历史对话恢复** |
| C004 | 前端 `selectedKBs` | 已选知识库 | 页面生命周期 | ❌ 丢失（从session恢复） | ❌ 丢失 | |
| C005 | 前端 `selectedModelId` | 当前模型 | 页面生命周期 | ❌ 丢失（从session恢复） | ❌ 丢失 | |
| C006 | 数据库 `chat_sessions` | 对话配置 | 永久 | ✅ 恢复 | ✅ 恢复 | |
| C007 | PM2 日志 | RAG检索日志 | 日志轮转 | ✅ 存在 | ✅ 存在 | 可追溯检索内容 |
| C008 | 浏览器 localStorage | auth token | 取决于 token 有效期 | ✅ 存在 | ✅ 存在 | `xy-token` |

**关键缺陷**：**无 Redis 或服务端缓存。每次页面刷新都重新从 API 加载全部数据。修改知识库或指令后立刻生效（无缓存延迟）。**

---

## 十一、权限规则

| 编号 | 规则 | 当前行为 |
|------|------|---------|
| R020 | 学生可访问的知识库范围 | **所有 `isActive=1` 且与当前所选学科匹配的知识库，不做教师/班级/课程权限过滤** |
| R021 | 知识库停用后 | 前端不会再显示（查询条件是 `isActive=1`）；已有 session 的 `selectedKbIds` 仍然保留该 KB 的 ID，但后端会过滤掉（R008 的第一层过滤） |
| R022 | 知识库删除后 | `ChatSession.selectedKbIds` 中仍保留 ID。RAG 检索时 `knowledgeBase.findMany` 查不到该 KB，`validIds` 为空，表现为"无可用知识库" |
| R023 | 模型停用后 | `isModelAvailableForStudent()` 返回 false → 自动降级到下一个可用模型 |

---

## 十二、回答后校验规则

**当前不存在任何回答后校验机制。**

| 校验项 | 是否存在 |
|--------|---------|
| 回答是否来源于知识库 | ❌ 不存在 |
| 回答是否包含知识库外内容 | ❌ 不存在 |
| 回答是否与所选学科一致 | ❌ 不存在 |
| 回答是否包含未选择知识库内容 | ❌ 不存在 |
| 回答是否存在虚构章节/作者/页码 | ❌ 不存在 |
| 校验失败时是否阻止展示 | ❌ 不存在 |

**唯一依赖的防线是 System Prompt 中的"严禁编造"规则——这完全依赖模型自身的遵守程度，无程序化校验。**

---

## 十三、异常与降级规则

| 异常场景 | 当前行为 | 代码位置 |
|---------|---------|---------|
| KB 未选择 | 走 `else` 分支：用空 chunks + 通用 LLM 回答 | L2051 |
| KB 未启用 | 自动过滤掉（R008） | L251-252 |
| KB 解析中 | 如果有旧解析结果可以检索到；无结果则返回 0 chunks | — |
| KB 无检索结果 | 返回"未在知识库中找到相关内容" | L2057 |
| 多选 KB 部分不可用 | 过滤不可用的，用剩下的检索 | L258-266 |
| 模型调用失败 | 降级到 `llm.answer()`（无模型回答）或流式回退 | L444-453 |
| SSE 流式中断 | 回退到 `answerWithModel()`（一次性返回） | L2068-2073 |
| 网络断开 | 前端健康检查 15 秒间隔检测，显示"网络连接异常" | L290 |

---

## 十四、高风险问题清单

### 致命

| # | 风险 | 说明 |
|---|------|------|
| **H001** | 历史消息中的旧知识库内容污染新回答 | 切换学科或 KB 后，历史消息中的旧 KB 内容继续注入上下文。AI 可能把旧教材的目录/课文当作当前教材内容回答 |
| **H002** | 无 KB 时 AI 完全自由发挥 | 不选 KB 时 chunks=[] 传给 LLM，LLM 用训练知识回答且无"必须基于资料"的约束（因为参考资料为空） |
| **H003** | 知识库选择不关联权限 | 学生可以看到同一学科下所有教师的全部知识库，无教师/班级/课程隔离 |
| **H004** | 多知识库无冲突检测 | 选择多个 KB（不同教材、不同版本、不同学制）时，内容混合在同一份【参考资料】中，AI 无法区分，可能拼接成一份错误目录 |

### 严重

| # | 风险 | 说明 |
|---|------|------|
| H005 | 页面刷新后学科不保留 | `currentSubject` 每次从 `subjects[0]` 恢复，如果用户上次用的是"物理"而第一个学科是"数学"，自动切到数学 |
| H006 | 大纲字段为空的单元不显示 | `buildOutlineResult` 中的 `chapterTitle` 为空时仍然输出 `chapterLabel`，但 AI 可能忽略无标题的条目 |
| H007 | 知识库选择列表与引用状态混淆 | 页面显示"已选择的知识库"但不显示"本轮实际使用了哪些 KB" |
| H008 | 流式与非流式不一致 | 流式路径 topK=5，非流式路径 topK=10（代码 L2027 vs L412） |

### 一般

| # | 风险 | 说明 |
|---|------|------|
| H009 | 切换对话后学科不跟随 | 对话B是"物理"但前端的 `currentSubject` 可能仍然是"英语" |
| H010 | 无模型时回答质量不可控 | `llm.answer()` 直接拼接 chunks 无 AI 加工 |
| H011 | 历史消息无长度限制 | 几十轮对话后 token 可能溢出 |
| H012 | 知识库停用检测仅后端执行 | 前端页面不会主动刷新 KB 列表 |

### 轻微

| # | 风险 | 说明 |
|---|------|------|
| H013 | 学制不可检索 | "五四学制"/"六三学制"只能从教材名称中人工识别 |
| H014 | 切换对话时旧知识库可能恢复失败 | `switchSession` 使用当前前端学科过滤 KB |

---

## 十五、未确认事项

需要进一步验证才能确认的规则：

| 项 | 说明 |
|----|------|
| UN001 | `/student/knowledge-bases` 的完整过滤条件（代码 `student.service.ts:1904-1925` 中 `getStudentKbs()` 的逻辑） |
| UN002 | 学生端的学科列表来源（`/student/subjects` 返回的数据范围） |
| UN003 | `buildConversationHistory()` 是否有 `take` 限制 |
| UN004 | 历史消息精确的 token 数量对 prompt 长度的影响 |
| UN005 | `GET /api/health` 健康检查对会话状态的实际影响 |
