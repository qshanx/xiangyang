{
  "standards": {
    "head": "8c3c59a0f8a5fa54bafac5c95f03ba5460b0847e",
    "tree": "6775a74c97ad2355ce2100ca39de80f6507db3bc",
    "base": "eebd27ea98b67ba82f50b5e25ef46a7c90a9c8ff",
    "requirementsHash": "326f28662ee85427d8e9d27bcf29c65ec6eb8bdcb8865d694d422af2f20388fb",
    "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
    "verdict": "fail",
    "findings": [
      {
        "priority": "P1",
        "message": "版本内结构读取仍依赖未被导入保存的清单文件。新数学导入只持久化 PDF 和数据库结构草稿，并删除上传清单；教师详情随后要求清单哈希对应的磁盘不可变对象存在，否则清空 structure，结构原书接口也会拒绝。这违反架构文档约定的版本内教师读取合同，正常首次导入不能展示承诺的图文结构。需让读取校验与版本内存储合同一致，并补完整导入后调用教师公开读取方法的回归。",
        "evidence": "ARCHITECTURE.md:288；backend/src/knowledge-admin/verified-textbook-import.service.ts:85、89 仅交付 PDF 并删除 manifest；backend/src/courses-admin/textbook-knowledge-review.service.ts:388 将上传清单哈希填入 source，:455–461 强制读取其磁盘对象，:147 在缺失时置空结构。backend/test/grade9-math-structured-manifest.spec.ts:78 仅调用私有 readVersionStructure，绕过后续文件校验；浏览器专项以模拟 API 直接提供结构。"
      }
    ],
    "criteria": [],
    "limitations": [
      "阿磊，本次仅执行固定快照的只读 Standards 审查；已完整读取捕获材料及固定差异，未运行 CI 或业务接口。",
      "当前结构页面五宽截图仅有哈希，快照内没有 course-78-structured-*.png；对应视觉证据为 not_verified，不能用旧普通正文截图替代。",
      "材料记录最终提交部分 CI 仍在进行；历史失败及定向修复输出已核对，但最终成功证明未验证。",
      "生产正文、原 PDF 和实际 AI 同版本引用仍未验收；本审查不代表生产交付、父 Issue 完成或其他范围通过。"
    ]
  },
  "spec": {
    "head": "8c3c59a0f8a5fa54bafac5c95f03ba5460b0847e",
    "tree": "6775a74c97ad2355ce2100ca39de80f6507db3bc",
    "base": "eebd27ea98b67ba82f50b5e25ef46a7c90a9c8ff",
    "requirementsHash": "326f28662ee85427d8e9d27bcf29c65ec6eb8bdcb8865d694d422af2f20388fb",
    "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
    "verdict": "fail",
    "findings": [
      {
        "priority": "P1",
        "message": "跨页结构正文进入 RAG 时丢失来源页集合，无法满足知识点、正文块与精确 PDF 页的对应要求。应保留实际贡献块的 sourcePages，并用于 chunk 页范围及引用投影。",
        "evidence": "backend/src/knowledge-admin/grade9-math-structured-manifest.ts:30–31 接受范围内的多页 sourcePages；verified-textbook-import.service.ts:192–204 转换正文时只传 block.pageNumber，未传 sourcePages。document-version-artifact-compiler.ts:264–269 仅据单页字段计算引用范围，rag/source-citation.service.ts:141–150 同样只读取单页。例如合法块 pageNumber=10、sourcePages=[10,11] 的正文会被引用为仅第10页。Issue #984 评论6060652292要求页码映射来自实际贡献跨度；这是静态数据流核对结果。"
      },
      {
        "priority": "P1",
        "message": "当前结构详情的五宽截图未包含在固定快照中，必需的视觉证据无法核验，相关验收不能判通过。",
        "evidence": "docs/specs/2026-10-07-grade9-reviewable-textbook.md:24–26 要求真实 Vue 普通/结构详情五宽交互及截图。docs/acceptance/issue984-grade9-structured-code-evidence/README.md:9 明确截图仅保留私有目录；vue-structured.json.md:272 起只有截图文件名和哈希。快照没有 course-78-structured-320/390/430/1024/1440.png；既有 issue984-grade9-code-evidence/visuals 仅覆盖历史普通正文分支。"
      }
    ],
    "criteria": [
      {
        "id": "AC-01",
        "verdict": "not_verified",
        "evidence": "固定数学 profile、目录、教师编辑保护及唯一绑定检查位于 grade9-teacher-reviewable-course-sync.service.ts:74–136、241–260。targeted.tap.txt.md 实际48/48；postgres-sync.tap.txt.md:2–4 记录数学30绑定回滚、重试及旧ready重放拒绝，执行源码哈希与快照一致。完整私有包有逐节编译记录，但当前结构详情的必需截图缺失，不能完整核验结构视图。"
      },
      {
        "id": "AC-02",
        "verdict": "pass",
        "evidence": "grade9-teacher-reviewable-course-sync.service.ts:29、61–83 锁定英语哈希、KB73和课程81；90–136、241–260 校验目录、保护知识点并检查实际唯一绑定。targeted.tap.txt.md 包含固定profile、权限、目录漂移和绑定反例的通过输出；postgres-sync.tap.txt.md:5–7 实际记录英语旧20绑定保留、重试切换20绑定及stale-ready零写入拒绝。符合本次代码层合同。"
      },
      {
        "id": "AC-03",
        "verdict": "not_verified",
        "evidence": "TextbookKnowledgeReview.vue:72、144 保留指定状态文案；同步器只创建或更新知识点，结构读取器强制候选题 scoreable=false。vue-structured-cwd-fixed.tap.txt.md 记录真实Vue专项1/1通过，vue-structured.json.md记录五宽普通及结构详情检查；但新增结构分支的截图不可读取，尚未满足完整视觉证据要求。"
      },
      {
        "id": "AC-04",
        "verdict": "fail",
        "evidence": "结构必填、标题占位拒绝、JSONB哈希、教师编辑保护和切片贡献映射已有targeted.tap.txt.md实际通过记录；完整包逐节记录30节、589 RAG块、70 chunks，sourceOnly未进入RAG。仍存在 verified-textbook-import.service.ts:192–204 丢弃跨页sourcePages的问题，后续编译与引用只保留单页，违反精确来源页映射要求。"
      }
    ],
    "limitations": [
      "阿磊，本次仅只读核对快照；完整读取捕获的PR、Spec、72条Issue评论、项目标准和固定差异，未执行CI、业务接口或任何写操作。",
      "保留并核对历史JSONB、占位降级、贡献映射、浏览器cwd和图片路径失败；最终部分CI在捕获材料中仍为进行中，未视为通过证明。",
      "私有教材原文及图片不在快照内；编译记录不代表全册语义正确或人工核准。",
      "生产R-01～R-03及其他父Issue范围保持未完成，本审查不构成生产可用或整个Issue交付结论。"
    ]
  }
}
