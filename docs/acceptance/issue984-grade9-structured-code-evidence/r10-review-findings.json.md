{
  "head": "15dd77acc054c1bcce3b47f5b5e20528b59ff7d5",
  "tree": "41c87f62d16cc3a0fda3b07842b19d7c15e9afdc",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "362e1604ec6e107e598043dd76e4b950de7a765c5e25979ce7faa6a42b7790b7",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "仅有标题和来源页码的结构仍可冒充正文并覆盖旧完整内容。例如第一节只保留一个合法 explanation 块，text/sourceText 为“## 1-1 反比例函数\\n\\nPDF 第 9 页”，知识点引用该块，其余29节保持有效。标题被排除后，页码说明仍被认作语义支撑，导入、正文生成和绑定读取均接受，随后可替换未经教师修改的旧完整正文。应拒绝此类纯来源说明，并补导入拒绝及旧正文零写入回归。",
      "evidence": "静态调用链反例，未执行业务代码。backend/src/knowledge-admin/grade9-math-structured-manifest.ts:13–19 排除 Markdown 标题；:37–41 的来源过滤仅匹配“原书PDF页：”“原书物理页：”“来源版本：”“对应栏目：”，不匹配“PDF 第 9 页”或“原书 PDF 页：9”；:61–68、:83–96 因而接受该草稿。backend/src/blockify/blockify.types.ts:102–107 将 explanation 作为 BODY；grade9-teacher-reviewable-course-sync.service.ts:128–131、250–259 允许新非空正文覆盖旧生成正文。违反 Spec AC-01/AC-04，以及捕获的 Issue #984 评论6059109039明确禁止将页码、版本说明当知识点正文的规则。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:28、90–136、139–205、241–259 实现数学固定身份、5目录/30课时、唯一绑定及教师保护。docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md:2–4 记录真实 PostgreSQL 的30绑定回滚、重试及旧ready重放拒绝；同步器和数据库测试执行哈希匹配快照。r10-private-compile.json.md逐节记录实际教材正文编译，但上述纯来源说明反例仍可覆盖完整正文，最低保证不成立。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:29、61–83、90–136、139–205、241–259 锁定英语原书、KB73/课程81，核验目录、教师保护及20个唯一绑定。markdown-body-focused.tap.txt.md记录固定profile、课程编辑权限、目录漂移与错误绑定回归通过；postgres-sync.tap.txt.md:5–7记录真实 PostgreSQL 英语20绑定的失败回滚、成功重试和过期重放状态不变。按后续确认，20目录节点包含导读和附录，不代表20个教学单元或活动级细化完成。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144 展示指定状态；同步器:255–259仅创建或更新知识点，backend/src/courses-admin/textbook-structured-content.ts:36强制候选题scoreable=false。vue-structured-cwd-fixed.tap.txt.md记录真实Vue专项1/1通过，vue-structured.json.md记录五宽普通/结构详情、菜单和溢出检查。已读取两课程普通详情及数学结构详情的320/390/430/1024/1440截图，并核对对应执行报告哈希；合同明确允许安全API夹具。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "verified-textbook-import.service.ts:180–210实现结构必填、同版本保存及sourceOnly隔离；document-version-artifact-compiler.ts:172–180、263–336实现语义贡献门禁和实际映射。markdown-body-focused.tap.txt.md为38/38，source-pages-focused.tap.txt.md为34/34，version-public-read-focused.tap.txt.md为2/2。r10-private-compile.json.md全部30节及70个chunk贡献记录已结构化核对，记录597规范块、82候选主题、零sourceOnly泄漏；九个执行源码/依赖哈希匹配快照。但纯来源说明仍被接受，正文防降级要求未满足，见P1。"
    }
  ],
  "limitations": [
    "阿磊，本次仅只读固定快照；已分段读取完整PR、Spec、全部80条捕获Issue评论、项目标准和固定差异，并结构化核对长编译记录。requirements.json原始UTF-8字节SHA256匹配指定值。未修改文件、运行CI、启动Agent、访问快照外文件或调用业务接口。",
    "已核对历史失败及后续修复记录；归档通过回归未覆盖本次来源说明反例。当前head的最终local-ci发布证明未独立验证。",
    "私有教材原文和原图不在快照内；脱敏编译记录不证明全册语义正确或人工核准。",
    "生产上传、真实教师页/同版PDF及实际AI引用的R-01～R-03仍为not_verified；其余验收范围及父Issue整体交付保持未完成。"
  ]
}