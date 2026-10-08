{
  "head": "f909f4090e01ce1ca3a974d0399daa1c1b6d4369",
  "tree": "f713442b64cf6c8d66597506f2aba81d992a03ff",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "3014296e2e022b24eb5975cb5cf71ff11ddf03d74099e5498872b61f3902ab2a",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "标题占位拒绝仍漏掉本册实际使用的非纯数字小节编码。例如将 1-review 小节缩减为一个 review 块，text/sourceText 均为“1-review 回顾与思考”，保留合法页码、块键及引用该块的 pending 知识点，其余小节不变，当前门禁仍会接受。后续会生成标题正文和 chunk，并允许它覆盖未经教师修改的旧完整正文。应按实际 sectionCode 识别标题占位，并补充回顾、复习和综合实践节点的拒绝及旧正文保护回归。",
      "evidence": "静态调用链反例，未运行测试：backend/src/knowledge-admin/grade9-math-structured-manifest.ts:11–16 只剥离纯数字编号，不处理“1-review”；:24–29 因规范化后“1-review回顾与思考”不等于小节标题、点名或栏目而认定存在正文；:49–56 接受该结构，:75–77 同样允许生成正文。backend/src/blockify/blockify.types.ts:102–107 将 review 角色作为 BODY；grade9-teacher-reviewable-course-sync.service.ts:128–131 允许替换旧生成正文，:250–259 接受新非空正文并更新。实际小节编码及标题见 docs/acceptance/issue984-grade9-structured-code-evidence/r8-private-compile.json.md:125。backend/test/grade9-math-structured-manifest.spec.ts:45–62 的格式化标题反例未覆盖这些编码。违反 Spec AC-01 的完整正文保证及 AC-04 的标题拒绝、防降级要求。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:28、90–136、241–259 实现固定数学原书、KB70/课程78、5目录/30课时、唯一绑定及教师保护。postgres-sync.tap.txt.md:2–4、8–9 记录真实隔离 PostgreSQL 的30绑定回滚、重试和过期重放拒绝；同步器与数据库测试源码哈希匹配快照。r8-private-compile.json.md逐节记录30小节正文及图像关系，五宽结构截图可读取。但上述标题占位仍可替换完整正文，最低保证不成立。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:29、61–83、90–136、139–205、241–259 锁定英语原书、KB73/课程81，核验目录、身份、教师保护及20个唯一绑定。semantic-roles-focused.tap.txt.md 保留固定profile、权限、目录漂移和错误绑定的实际通过记录；postgres-sync.tap.txt.md:5–9 记录真实 PostgreSQL 英语20绑定的失败回滚、成功重试及旧ready重放零写入拒绝。后续已确认20节点包含导读和附录，不视为20个教学单元或活动级细化完成。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144 展示指定状态；同步器:255–259 只创建或更新知识点，textbook-structured-content.ts:36 强制候选题 scoreable=false。vue-structured-cwd-fixed.tap.txt.md 记录真实 Vue 专项1/1通过，vue-structured.json.md记录五宽普通及结构详情检查；五张结构截图及既有两课程五宽普通详情截图均已读取，并与各自执行报告哈希核对。该代码合同明确允许安全API夹具，不据此认定生产评分计数已验收。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "verified-textbook-import.service.ts:180–210 实现结构必填、同版本草稿存储及sourceOnly隔离；document-version-artifact-compiler.ts:172–180、263–336 实现语义贡献门禁与实际贡献映射。title-body-focused.tap.txt.md实际37/37、source-pages-focused.tap.txt.md 34/34、version-public-read-focused.tap.txt.md 2/2通过。r8-private-compile.json.md的30节及70个chunk映射已结构化核对，记录597正文块、82候选主题、零sourceOnly泄漏和零来源页错配，七个执行源码哈希匹配快照。但非纯数字小节编码的标题占位仍被接受，防降级要求未满足，见P1。"
    }
  ],
  "limitations": [
    "阿磊，本次仅只读快照；已分段读取完整PR、Spec、全部76条捕获Issue评论及项目标准，并分段、结构化核对完整固定差异。requirements.json原始UTF-8字节SHA256匹配指定值。未修改文件、运行CI、调用业务接口或访问快照外材料。",
    "已核对历史失败与后续修复证据；历史执行记录按源码身份和覆盖范围引用，当前head的最终完整local-ci发布证明未独立验证。",
    "私有教材原文和原图不在快照内；脱敏编译记录不能证明全册语义正确或人工核准。",
    "生产R-01～R-03仍为not_verified；其他验收范围及父Issue整体交付保持未完成，本结论不表示生产教材已可用。"
  ]
}