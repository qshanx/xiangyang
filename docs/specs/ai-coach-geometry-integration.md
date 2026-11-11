# AI 教练对话 SVG 接入

状态：2026-09-11，本地代码与隔离浏览器验证完成，已补充真实 DeepSeek 单题验收，未提交、未部署；多题生成稳定性尚未验收。

## 用户路径与边界

学生在现有 AI 教练对话提问 → 原模型收到几何输出协议 → 回复中的 geometry 块经前端解析、受限计算、几何标记校验 → 对应段落显示 SVG 图片 → 历史消息重用相同渲染。
只在图示有助理解时配图；项目、新建、教学指令、模型选择、聊天保存路径不变。原 math-diagram JSON 图仍可显示。无需数据库迁移。

允许 point、along、line、circle、project、intersect、mark、text；text 必须赋给变量，只用于转义后的纯文字标注。不接受模型原始 SVG/HTML/JS、外部资源或完整 DSL 的区域/路径运算。源码最大 8000 字符、括号深度 12、语句 80、表达式节点 600、对象 100；采用 32 项有界渲染缓存。固定供应方版本及 MIT 许可见 backend/src/learning-core/coach-agent/diagram/geometry-dsl/README.md。

SVG 作为 data image 隔离，不插入可执行 SVG DOM；同时隔离多图的内部 ID。手机尺寸自适应。未结束的 geometry 块只显示等待，最终截断、无效标记或不支持的输入给出明确提示，文字保留。不会自动再调用模型或修改原回答。

## 验证

- frontend/test/geometry-diagram.spec.mjs：中点、垂足、交点、混排回放、错误标记、流式截断、可执行输入、复杂度与数值边界。
- frontend/test/geometry-chat.browser.integration.spec.mjs：真正 Vue 页面发送、SSE 处理、SVG 图片解码、公式混排、历史刷新和桌面/手机尺寸。所有 API 拦截，图片内容为测试样例，未操作真实学习数据。
- 原 math-diagram 与 rich-markdown 单测，以及后端 llm-stream-empty-response 提示词/流式回归。
- 前后端构建通过。

## 发布与后续验收

需要前后端配套发布：先支持前端格式再启用后端提示词，防止旧客户端收到新格式。尚未进行本轮发布。回滚时先恢复后端原图示协议，前端宜保留读取 geometry 的兼容能力以展示已经保存的消息。
上线前用授权测试账号与真实模型验证不同几何题能稳定生成合法图形。校验仅证明表达出的构造和标记自洽，不核验自然语言题干的全部约束，也不自动证明结论。不能将本地构造测试宣传为 AI 出图质量或生产端到端验收。
