# 七上数学 V18 本地兼容验证

关联 #1074；对应 Spec AC-05、AC-06，AC-07 生产执行另留证。本记录覆盖未提交的同一批源码字节，指纹如下；正式发布仍需统一入口生成绑定提交的 CI 证明。

- 教材专项：20261024-204303-33207，475 项，441通过、34条件跳过、0失败，后端构建通过。该轮已明确收录并实际执行 `grade7-math-structured-rag-http.postgres.integration.spec.ts`，包括 native-v3 的 JSONB 双哈希精确定位断言；此前一次专项选择器未收录此文件，不能用其绿色汇总代替本轮数据库证据。
- 前端：20261024-201039-72668，1158项，727通过、431条件跳过、0失败；构建通过；受控通用浏览器404/404通过、无跳过。新增用例真实操作组件和既有知识库页面，用本机 HTTP 夹具读 PDF；导出执行实际处理器并捕获生成文件，避免临时 Chrome 留下系统下载。
- 最早的导出浏览器关闭挂起和 PDF 请求拦截夹具失败均已修正，原失败报告保留在本机，不把它们写作通过。
- 实际 V18 只读编译：210物理页、38阅读单元、86知识点、731题卡、423裁图、152栏目；2195 contents、184可检索块、39候选chunks，题卡未进入通用chunk。215个原页片段逐页合并后与全部210页canonical文本一致。423 PNG 到无损 WebP 的RGBA像素等价证据保留在私有批次；教材原文、图片和生产备份不入 Git。
- 本地实际 V18 浏览器抽查图形全等、第四章及总复习；另用完整前端合成路径检查原页弹窗可见、所选页和授权文件地址。截图含教材原文而私有保留，不作为生产登录页面证据。

以上数据库使用本机隔离 PostgreSQL、真实 Nest HTTP 和确定向量/质量夹具，不表示生产模型或向量完成。旧行为的整套对照 CI 未运行，不声称有红绿对照。生产写入、线上登录页面、真实 AI 教练调用及人工核准仍未完成；不关闭 Issue。

## 原始日志节选

下列块原样摘录指定运行中的具名用例，不是完整 TAP 报告或独立测试入口。

### 教材后端

```text
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 108 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 730.681209
  type: 'test'
  ...

# Subtest: native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans
ok 312 - native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans
  ---
  duration_ms: 7.033333
  type: 'test'
  ...

# Subtest: native v3 rejects forged source text and wrong point ownership
ok 313 - native v3 rejects forged source text and wrong point ownership
  ---
  duration_ms: 9.155792
  type: 'test'
  ...

# Subtest: native v3 rejects corrupted or external images and missing ownership
ok 314 - native v3 rejects corrupted or external images and missing ownership
  ---
  duration_ms: 4.541792
  type: 'test'
  ...

# Subtest: native v3 rejects circular context, scoring and fabricated approval
ok 315 - native v3 rejects circular context, scoring and fabricated approval
  ---
  duration_ms: 4.9645
  type: 'test'
  ...

# Subtest: native v3 rejects incomplete lesson inventories and a different source
ok 316 - native v3 rejects incomplete lesson inventories and a different source
  ---
  duration_ms: 3.462791
  type: 'test'
  ...

# Subtest: V18 release operation is pinned to one textbook and three exact input files
ok 434 - V18 release operation is pinned to one textbook and three exact input files
  ---
  duration_ms: 0.935708
  type: 'test'
  ...

# Subtest: V18 server readback compares full contents and graph metadata, allowing JSONB key order only
ok 435 - V18 server readback compares full contents and graph metadata, allowing JSONB key order only
  ---
  duration_ms: 0.847917
  type: 'test'
  ...
```

### 阅读组件与完整知识库页面

```text
# Subtest: V3 reader keeps knowledge, activities, nested parts, context and source solutions separate on desktop/mobile
ok 779 - V3 reader keeps knowledge, activities, nested parts, context and source solutions separate on desktop/mobile
  ---
  duration_ms: 1330.713917
  type: 'test'
  ...

# Subtest: knowledge-base V18 preview opens the authorized original PDF in a visible dialog
ok 780 - knowledge-base V18 preview opens the authorized original PDF in a visible dialog
  ---
  duration_ms: 1864.511583
  type: 'test'
  ...
```

## 受测源码 SHA256

- `backend/src/knowledge-admin/structured-textbook-package-v3.ts`：`96eb88299a49d1597b79c03d78d4bdd6cd6251de0d87eb4b66defd187fa7e12c`
- `backend/src/knowledge-admin/grade7-math-v18-release-import.cli.ts`：`4daecefc2b99c997e0feefc47215c3110320588cde6b10aa147f483f4f164e42`
- `backend/src/knowledge-admin/verified-textbook-import.service.ts`：`2d1fd3208ec23a4de5254a51fbd7f2a81c40c53602585fa25e7a0f2244e2bb60`
- `backend/src/knowledge-admin/knowledge-admin.service.ts`：`cf88a51a6c6748277bcabf40ad0a620b18115a06560706607c50a454a43f0796`
- `backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts`：`9b37a0c105a949e0245798bc441533ac00f059135ad45327178ad8eb91e46b87`
- `frontend/src/views/admin/KnowledgeBase.vue`：`a3f511f36f7afd7faeaedc2ed80c096f2f1894386b3d5c7e75cc61b27e740c81`
- `frontend/src/components/textbook/StructuredTextbookReader.vue`：`0b63b3a9e539915ea0f79c6cab5ae45ed9be3682568d9ae887425fbab574efce`
- `frontend/src/components/textbook/TextbookQuestion.vue`：`5e9b6953ce7c74e6b4fa6f9f6685cb8c7e5624b3758e2c53dac8467344073cfb`
- `frontend/src/components/textbook/TextbookParts.vue`：`96a87406e961278a7863a743e7e24aa435753574660fc8c44c7fb1058dbe4707`
- `frontend/src/utils/textbookOriginal.ts`：`812a53ec774b27bd0fa1df80b4e724b7d7651bd4c58164e175d70631beaa8648`
- `frontend/test/structured-textbook-v3-reader.spec.mjs`：`7b04667b2d8c9a3905f260a5156b4e4c05ccc57a8fb79378f2c09f5c2ff46801`
