{
  "head": "c02395cfe0bda24da1bf96bec9684ab4b4834f64",
  "tree": "2d44bcf2380ddc01676f4c2f99876de1e5d0f373",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "948ac967c23a783f6e370b6b6f6d9064e1b96227f41f0d23518c869c9a63a101",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "纯页码列表仍能冒充数学正文，并覆盖旧完整正文。合法清单中的 explanation 块若仅包含“## 1-1 反比例函数\\n\\nPDF 第9页、第10页”，且 sourceText 同样非空，正文检查仍会通过：来源正则不接受列表中重复的“第”和“页”，所以该纯来源说明被计作实际正文。随后同步器可将未经教师修改的旧完整描述替换为这段页码占位，违反 AC-01、AC-04 及已确认的禁止来源说明充当正文规则。",
      "evidence": "静态反例：backend/src/knowledge-admin/grade9-math-structured-manifest.ts:31-49，重复页码标签不能匹配 isSourceNote，却满足 hasStructuredBody；同文件:69-76、91-104 的导入、正文读取和绑定均复用此检查。backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:128-131 允许替换旧生成正文，:250-259 随后写入新占位描述。backend/test/grade9-math-structured-manifest.spec.ts:45-61 未覆盖此格式。需求依据：requirements.json 捕获的 #984 评论 6059109039 明确禁止小节名、页码、版本说明充当正文。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "真实 PostgreSQL 记录 docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md:2-4 证明数学30绑定的失败回滚、重试替换和旧ready重放拒绝；但 grade9-math-structured-manifest.ts:31-49 的纯页码列表反例可通过正文门禁，course-sync.service.ts:250-259 可据此替换旧正文，因此不能保证每课时展示完整小节正文。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:29、61-96 锁定英语原书哈希、KB73、Course81及20目录节点/20课时；:119-132、244-259 核验绑定并保护教师内容。source-note-focused.tap.txt.md:86-188 记录原书、权限、目录、身份和受保护知识点等定向回归通过；postgres-sync.tap.txt.md:5-9 记录真实数据库20绑定回滚、重试晋升及旧ready重放拒绝，测试通过独立连接观察状态。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144 在结构和普通正文显示规定状态。vue-structured-cwd-fixed.tap.txt.md:6-18 记录真实Vue浏览器通过；vue-structured.json.md 保存五宽25项检查与截图记录，普通课程78/81及结构课程78的五宽截图均可见状态提示。同步器仅写课程、章节绑定和知识点，没有题库或评分写入；结构候选拒绝 scoreable=true。安全API数据符合 Spec 的代码验收合同，不作为生产验收。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "r11-private-compile.json.md 保存冻结实际教材30小节、597 RAG块、70chunks的逐节及贡献块映射，记录零sourceOnly泄漏、零来源页错配、零可评分题；相关源码/依赖哈希与快照一致。source-note-focused.tap.txt.md:231-234 为38/38通过，但未覆盖重复页码标签。grade9-math-structured-manifest.ts:31-49、91-104 仍接受纯页码列表，同步器可覆盖旧完整正文，违反缺正文拒绝及禁止降级要求。"
    }
  ],
  "limitations": [
    "阿磊，本次只读审查完整捕获材料、82条Issue评论及固定差异；未运行CI或业务接口，未修改文件。上述新增反例依据源码静态路径分析。",
    "历史失败及后续修复记录已核对；既往CI通过不代表本次固定提交的最终CI通过。",
    "私有教材原文和图片不在快照内，无法独立复验原文准确性；脱敏纯编译证据不构成人工教材审核。",
    "本轮生产 R-01、R-02、R-03 为 not_verified；旧版本生产记录不能验收本次提交。其余父Issue范围仍未完成，不能宣称整个Issue已交付。"
  ]
}