{
  "standards": {
    "head": "6470295761e08d1cd34bb3adcbf973884badabad",
    "tree": "958dbb65d0ae62848323e77fada00892f896661a",
    "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
    "requirementsHash": "4cc4b2698344496becceee7f0eb798bd1cbef9845a7fecf527426ec4bec7ab79",
    "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
    "verdict": "pass",
    "findings": [],
    "criteria": [],
    "limitations": [
      "阿磊，本结论仅适用于 Standards 轴及本次 AC-01～AC-04 范围。已分段读取完整 PR、Spec、74 条 Issue 评论、项目标准及固定差异，并结构化核对全部编译映射和历史失败材料。",
      "已核对公开读取、跨页来源及失败恢复的回归记录；r5-private-compile.json.md 中七个执行源码哈希与快照一致，五宽结构截图可读取且与记录哈希一致。未运行 CI，未独立核验当前 head 的最终 local-ci 签发。",
      "私有教材原文及原图不在快照内，全册语义正确性和人工核准为 not_verified；编译证据仅支持记录中的结构及映射行为。",
      "生产正文、同版 PDF 打开及实际 AI 引用的 R-01～R-03 仍为 not_verified；本结论不表示生产可用、父 Issue 完成或其他 AC 已交付。"
    ]
  },
  "spec": {
    "head": "6470295761e08d1cd34bb3adcbf973884badabad",
    "tree": "958dbb65d0ae62848323e77fada00892f896661a",
    "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
    "requirementsHash": "4cc4b2698344496becceee7f0eb798bd1cbef9845a7fecf527426ec4bec7ab79",
    "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
    "verdict": "fail",
    "findings": [
      {
        "priority": "P1",
        "message": "合法结构讲解块仍可能被 OCR 图注规则静默排除出 RAG。结构校验允许知识点仅引用一个 explanation 块，但以“图2-22中，仰角是视线在水平线上方时与水平线所成的角。”开头的定义会被分类为 FIGURE_CAPTION，随后过滤掉；其他小节有可用 chunks 时编译仍成功。教师正文保留该定义，对应知识点却没有实际 chunk，违反已确认的知识点、正文块与同版 RAG 对应要求。应保护已声明的语义正文，并检查知识点支撑块被过滤后的映射完整性。",
        "evidence": "静态数据流反例，未运行服务：backend/src/knowledge-admin/grade9-math-structured-manifest.ts:27–37 接受上述非标题、非空 explanation 块作为知识点唯一支撑；verified-textbook-import.service.ts:197–204 仅传递 contentRole，未指定分类类型；backend/src/blockify/blockify.service.ts:105–120 先按文本分类，:821–822、901–903 将不足120字符的“图数字-数字…”正文判为图注，:31–34、988–992 排除其 RAG 资格；document-version-artifact-compiler.ts:172–177 静默过滤且只检查全局存在 chunks。需求依据为捕获的 Issue #984 评论6059109039第3项及 Spec AC-04 的正文/RAG映射合同。现有48项定向和34项来源回归没有覆盖此反例。"
      }
    ],
    "criteria": [
      {
        "id": "AC-01",
        "verdict": "pass",
        "evidence": "grade9-teacher-reviewable-course-sync.service.ts:28、74–136 锁定数学原书、KB70、课程78及目录，:168–205、241–260 在事务内保护旧知识点并核验30个唯一绑定、写入完整结构正文；textbook-knowledge-review.service.ts:379–398、485–499 从绑定版本读取结构并校验同版PDF。postgres-sync.tap.txt.md:2–4 实际记录数学30绑定回滚、重试及旧ready重放拒绝，同步器和PG测试执行哈希与快照一致。r5-private-compile.json.md逐节记录30节正文及图文计数；vue-structured-cwd-fixed.tap.txt.md为真实Vue专项1/1通过，五宽结构截图均可读取且与对应报告哈希一致。结论限代码合同。"
      },
      {
        "id": "AC-02",
        "verdict": "pass",
        "evidence": "grade9-teacher-reviewable-course-sync.service.ts:29、61–83 锁定英语哈希、KB73和课程81；:90–136、241–260 核验目录、教师保护及每课时唯一绑定。targeted.tap.txt.md保留身份、权限、目录漂移和错误绑定反例的通过输出；postgres-sync.tap.txt.md:5–7 实际记录英语旧20绑定保留、重试切换20绑定及stale-ready零写入拒绝。捕获的后续决定明确20节点包含导读和附录；未将其认定为20个教学单元或活动级细化完成。"
      },
      {
        "id": "AC-03",
        "verdict": "pass",
        "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72及普通正文分支保留指定待复核、可调用、不自动评分文案；同步器:255–260仅创建或更新知识点，textbook-structured-content.ts:36强制候选题scoreable=false。vue-structured.json.md记录两课程普通详情及数学结构详情的五宽实际检查，对应TAP为1/1通过；新增五张结构截图哈希匹配，既有普通详情截图与其原执行报告哈希匹配。浏览器使用安全API夹具，未据此认定生产评分计数已验收。"
      },
      {
        "id": "AC-04",
        "verdict": "fail",
        "evidence": "结构必填、30节原书锁定、标题占位拒绝、JSONB哈希、教师保护及实际切片贡献映射已有targeted.tap.txt.md通过记录；source-pages-focused.tap.txt.md为34/34、version-public-read-focused.tap.txt.md为2/2。最新纯编译的源码哈希与快照一致，逐节及全部70个贡献映射已核对，sourceOnly未进入RAG。但合法语义正文仍会被图注启发式静默过滤，允许知识点支撑块没有任何chunk，见P1静态反例；现有通过记录未消除此需求缺口。"
      }
    ],
    "limitations": [
      "阿磊，本次只读审查完整捕获材料、74条Issue评论及完整固定差异；未运行CI、业务接口或执行写操作。",
      "已核对历史JSONB、正文降级、贡献映射、浏览器路径、清单依赖及跨页来源失败，没有将历史失败记录当成通过证据。",
      "私有教材原文和图片不在快照中；纯编译及脱敏映射不证明全册语义正确或人工核准。",
      "当前head的最终CI发布证明未在本快照中验证；已有执行记录按源码身份和实际覆盖范围引用。",
      "生产R-01～R-03保持未验证；本结论不代表生产教材可用、父Issue交付或其他AC完成。"
    ]
  }
}
