{
  "head": "62ecbf44052e6af5234ad4e3aecfa3fc59980958",
  "tree": "5acc500f7c020a5319ff2048862d36cb3f795764",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "0815826d9f9db2790e3fceb364f3f2ef38c564cb7c5b9b1d95fb506aeb7fdede",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "标准 Markdown Setext 标题仍能冒充正文并覆盖旧完整内容。例如将 1-1 缩减为一个合法 explanation 块，text/sourceText 均为“反比例函数\\n===”，保留合法页码、块键及引用该块的 pending 知识点，其余29节不变。门禁将标题下划线“===”认作语义正文，随后生成 chunk，并允许替换未经教师修改或复核的旧完整正文。违反 AC-01 的完整正文保证及 AC-04 的标题拒绝、防降级要求。应按 Markdown 结构区分标题与正文，并补充导入拒绝和旧正文零写入回归。",
      "evidence": "静态调用链反例，未执行测试：backend/src/knowledge-admin/grade9-math-structured-manifest.ts:11–16 不处理 Setext 下划线；:24–29 逐行判断时“===”非空且不等于任何标题，因此 hasStructuredBody 返回 true；:49–56 接受该结构，:75–77 和 :83–84 的正文生成及绑定读取共用同一缺口。backend/src/blockify/blockify.types.ts:102–107 将 explanation 视为 BODY；blockify.service.ts:429–461 的清洗保留该文本。grade9-teacher-reviewable-course-sync.service.ts:128–131 接受旧版本生成正文作为可替换内容，:250–259 使用新非空正文更新知识点。frontend/src/utils/richMarkdown.ts:6、23–27 使用 MarkdownIt，页面呈现该文本时只有标题。backend/test/grade9-math-structured-manifest.spec.ts:45–90 未覆盖 Setext 标题。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:28、90–134、245–259 实现固定数学原书、KB70/课程78、5目录/30课时、唯一绑定及教师内容保护。docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md:2–4 记录真实 PostgreSQL 的30绑定回滚、重试和旧ready重放拒绝；同步器及数据库测试执行源码哈希匹配快照。r9-private-compile.json.md 的30节及实际贡献映射已核对，五宽结构截图可读取。但上述 Setext 标题仍可替换完整正文，最低保证不成立。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:29、61–83、90–134、139–205、245–259 锁定英语原书、KB73/课程81，核验目录、身份、受保护知识点及20个唯一绑定。docs/acceptance/issue984-grade9-structured-code-evidence/section-code-focused.tap.txt.md 保留固定profile、课程编辑权限、目录漂移和错误绑定的实际通过输出；postgres-sync.tap.txt.md:5–7 记录真实 PostgreSQL 英语20绑定的失败回滚、成功重试及过期重放状态不变。结论限代码合同；后续已确认20目录节点包含导读和附录，不代表活动级细化完成。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144 展示指定待复核、可调用、不自动评分文案；同步器:255–259 仅创建或更新知识点，backend/src/courses-admin/textbook-structured-content.ts:36 强制候选题 scoreable=false。docs/acceptance/issue984-grade9-structured-code-evidence/vue-structured-cwd-fixed.tap.txt.md 记录真实 Vue 专项1/1通过，vue-structured.json.md 包含五宽普通及结构详情检查。已读取两课程普通详情及数学结构详情的五宽截图；普通截图与 issue984-grade9-code-evidence/ui-checks-2091.json 的原执行记录匹配，结构截图与本轮报告匹配。合同允许安全API夹具，未据此认定生产题目计数已验收。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "backend/src/knowledge-admin/verified-textbook-import.service.ts:180–210 实现结构必填、同版本草稿存储及sourceOnly隔离；document-version-artifact-compiler.ts:172–180、263–336 实现语义贡献门禁与实际贡献映射。docs/acceptance/issue984-grade9-structured-code-evidence/section-code-focused.tap.txt.md 实际38/38、source-pages-focused.tap.txt.md 34/34、version-public-read-focused.tap.txt.md 2/2通过。r9-private-compile.json.md 的全部30节及70个chunk贡献记录已结构化核对，记录597规范块、82候选主题及零sourceOnly泄漏；七个执行源码哈希匹配快照。但 Setext 标题占位仍被接受并可覆盖旧完整正文，防降级要求未满足。"
    }
  ],
  "limitations": [
    "阿磊，本次仅只读固定快照；已完整读取PR、Spec、全部77条捕获Issue评论、项目标准及验收范围，并分段、结构化核对完整固定差异。requirements.json原始UTF-8字节SHA256匹配指定值。未修改文件、运行CI、访问快照外文件或调用业务接口。",
    "已核对历史失败及修复证据；归档通过记录不覆盖本次Setext反例，当前head的最终local-ci发布证明未独立验证。",
    "私有教材原文和原图不在快照内；脱敏编译证据不证明全册语义正确或人工核准。",
    "生产R-01～R-03仍为not_verified；其余验收范围和父Issue整体交付保持未完成，本结论不表示生产教材已可用。"
  ]
}