# #1051 上传工具验证原始证据

本记录核对CLI与数据维护，不验收展示、原PDF网页打开、向量、真实AI或人工核准。环境为macOS本机和现有向阳生产服务器，目标数据库xiangyang_db。独立数据库故障仅使用临时loopback库textbook_upload_test与合成资料。

## 执行身份

基线提交：ac7fb0a27c873978695e4fbccc34303af73eeecb。以下为修复独立审查P1后实际执行源码SHA256，提交可按文件字节复算；证据在最终提交前采集，不冒称基线已包含修复。最终提交和正式部分CI由PR门禁绑定。

```json
{
  "scripts/textbook-upload.mjs": "791abe4c790862c529c764fd6b9fbac2c725b643ad3f8ec66da03b037625a9c4",
  "scripts/textbook-upload-contract.cjs": "aee40e9fe63efb26eac9574b9e3051525fa6559ed64b7108085834b386d72dff",
  "scripts/textbook-upload-server.cjs": "2b4c5cad556bd17b98ca47f3b384e4f883a1053f189a61d78e053402b498eba3",
  "scripts/textbook-upload-askpass.cjs": "fe1fe3d49b3ae941c34649be14a0d76b6b4dc9bcd9da09c57834c5965d8e4d4b",
  "scripts/test/textbook-upload.spec.mjs": "a261e1bd199c32b06a70f89c4aecb433d031669ae3172848b42821c9dc51bcde",
  "scripts/test/textbook-upload.postgres.spec.mjs": "55ee7b10f2f7a77d3a9b1ea59a7bbab1bf5cc905467beb63db1f56cf8eff2395",
  "backend/src/knowledge-admin/document-versioning.service.ts": "da71705f94c431a704f38a98009522f58ed746ccd3ae34e543d64ae8cf1de0e6",
  "backend/src/knowledge-admin/local-document-version-source-storage.ts": "0175e79392e70eb3225ef1dac8433d43be63b7dd557cd41866951649b5676dbf",
  "backend/prisma/schema.prisma": "871d2e3516f6f1d178695bb4ae6cba67a48f2fdf3fa157a3d9661c428d54dbe5"
}
```

来源SHA256 d1959d0e4dea7b6e865314061cf2d964204084d31a7dda28ed637f7c4c3dadeb；包SHA256 cb8e5b0c854848215415343d731265c38806b3d7ea989c315974671842035536；166物理页。包和凭据保留私有批次，不提交教材全文或秘密。

## 独立回归原始TAP

命令：`node --test scripts/test/textbook-upload.spec.mjs scripts/test/textbook-upload.postgres.spec.mjs`，实际exit0，22/22、0跳过。真实PG使用实际版本服务/来源存储；其他为契约故障检查，不冒称生产故障。修复中曾因outline字段比较与负样本夹具缺失失败，补齐后以下全部通过，旧失败不作为证明。前一1f7968的config CI通过，不用于证明本轮修复。

```text
TAP version 13
# Subtest: real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits
ok 1 - real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits
  ---
  duration_ms: 4138.780959
  type: 'test'
  ...
# Subtest: package contract rejects missing pages, foreign relations, approval and escaped assets
ok 2 - package contract rejects missing pages, foreign relations, approval and escaped assets
  ---
  duration_ms: 1.969583
  type: 'test'
  ...
# Subtest: schema length constraints block before artifact writing
ok 3 - schema length constraints block before artifact writing
  ---
  duration_ms: 1.11475
  type: 'test'
  ...
# Subtest: bbox tolerance does not normalize text, other numbers or page identity
ok 4 - bbox tolerance does not normalize text, other numbers or page identity
  ---
  duration_ms: 0.373416
  type: 'test'
  ...
# Subtest: local source checksum and realpath checks reject modified files
ok 5 - local source checksum and realpath checks reject modified files
  ---
  duration_ms: 4.25125
  type: 'test'
  ...
# Subtest: file transfer publishes only verified files and resumes after interruption
ok 6 - file transfer publishes only verified files and resumes after interruption
  ---
  duration_ms: 15.004125
  type: 'test'
  ...
# Subtest: transfer hash mismatch and symlink paths never publish bad input
ok 7 - transfer hash mismatch and symlink paths never publish bad input
  ---
  duration_ms: 1.722916
  type: 'test'
  ...
# Subtest: request framing handles arbitrary boundaries and rejects trailing bytes
ok 8 - request framing handles arbitrary boundaries and rejects trailing bytes
  ---
  duration_ms: 0.279375
  type: 'test'
  ...
# Subtest: ready replay goes straight to verify with zero transfers or writes
ok 9 - ready replay goes straight to verify with zero transfers or writes
  ---
  duration_ms: 0.481375
  type: 'test'
  ...
# Subtest: retry transfers only missing assets and fences runtime and target snapshot
ok 10 - retry transfers only missing assets and fences runtime and target snapshot
  ---
  duration_ms: 0.426417
  type: 'test'
  ...
# Subtest: concurrent/busy and failed transfer stop without a database write
ok 11 - concurrent/busy and failed transfer stop without a database write
  ---
  duration_ms: 0.672416
  type: 'test'
  ...
# Subtest: diagnostics redact arbitrary ORM errors and credentials
ok 12 - diagnostics redact arbitrary ORM errors and credentials
  ---
  duration_ms: 0.171208
  type: 'test'
  ...
# Subtest: wrong DB and incompatible runtime are rejected before file inspection
ok 13 - wrong DB and incompatible runtime are rejected before file inspection
  ---
  duration_ms: 0.602083
  type: 'test'
  ...
# Subtest: existing manual edits in an unsealed candidate cannot be overwritten
ok 14 - existing manual edits in an unsealed candidate cannot be overwritten
  ---
  duration_ms: 0.750667
  type: 'test'
  ...
# Subtest: promotion failure rolls back pages; retry resumes same version and ready replay is read-only
ok 15 - promotion failure rolls back pages; retry resumes same version and ready replay is read-only
  ---
  duration_ms: 2.924583
  type: 'test'
  ...
# Subtest: changed teacher text, source or active target prevents successful readback/write
ok 16 - changed teacher text, source or active target prevents successful readback/write
  ---
  duration_ms: 2.254666
  type: 'test'
  ...
# Subtest: readback detects altered private body even if its stored content hash was not updated
ok 17 - readback detects altered private body even if its stored content hash was not updated
  ---
  duration_ms: 1.943541
  type: 'test'
  ...
# Subtest: version-level course binding is protected even when course default KB is unset
ok 18 - version-level course binding is protected even when course default KB is unset
  ---
  duration_ms: 0.485042
  type: 'test'
  ...
# Subtest: preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
ok 19 - preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
  ---
  duration_ms: 0.842333
  type: 'test'
  ...
# Subtest: readback rejects source, display and relationship drift with unchanged body hashes
ok 20 - readback rejects source, display and relationship drift with unchanged body hashes
  ---
  duration_ms: 2.9145
  type: 'test'
  ...
# Subtest: default course binding and stale expected ready pointer block before promotion
ok 21 - default course binding and stale expected ready pointer block before promotion
  ---
  duration_ms: 2.322542
  type: 'test'
  ...
# Subtest: metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
ok 22 - metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
  ---
  duration_ms: 0.665042
  type: 'test'
  ...
1..22
# tests 22
# suites 0
# pass 22
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4174.580125
```

## 生产原始脱敏回执

依次执行 `node scripts/textbook-upload.mjs preflight|upload|verify --config <私有批次>/upload-cli-config.json`，各exit0。重放原ready包保持KB154/Doc521/原versionRef，0教材文件传输。verify逐字段核对实际行、原页投影和immutable来源stream哈希，不把计数当语义人工核对。

### preflight

```json
{
  "checkedAt": "2026-10-08T14:12:17.411Z",
  "operation": "preflight",
  "phase": "ready",
  "database": "xiangyang_db",
  "databaseUser": "xiangyang_db",
  "runtimeFingerprint": "61695368a487e4a5e490f0623924ae36b81153676a587a2821fbf4df897e2dd7",
  "sourceSHA": "d1959d0e4dea7b6e865314061cf2d964204084d31a7dda28ed637f7c4c3dadeb",
  "packageSHA": "cb8e5b0c854848215415343d731265c38806b3d7ea989c315974671842035536",
  "missingFiles": [],
  "knowledgeBaseId": 154,
  "documentId": 521,
  "versionRef": "document-version:521:1",
  "targetSnapshot": "73af6769627562e67ff6f0fdfe3b32d79d0dfab8600d82b9b6e2b05f3ce1ae47"
}
```

### upload

```json
{
  "checkedAt": "2026-10-08T14:12:25.019Z",
  "operation": "upload",
  "phase": "verified",
  "status": "production_draft_data_verified",
  "knowledgeBaseId": 154,
  "documentId": 521,
  "versionRef": "document-version:521:1",
  "sourceSHA": "d1959d0e4dea7b6e865314061cf2d964204084d31a7dda28ed637f7c4c3dadeb",
  "packageSHA": "cb8e5b0c854848215415343d731265c38806b3d7ea989c315974671842035536",
  "runtimeFingerprint": "61695368a487e4a5e490f0623924ae36b81153676a587a2821fbf4df897e2dd7",
  "counts": {
    "contents": 2539,
    "blocks": 1914,
    "chunks": 259,
    "units": 6,
    "sections": 49,
    "entities": 625,
    "relations": 1259,
    "figures": 52,
    "pages": 166
  },
  "humanReview": "pending",
  "isActive": 0,
  "vectors": "not_generated",
  "browserAcceptance": "not_performed",
  "bboxPrecision": "0.000001 PDF point; original package bytes unchanged",
  "display": {
    "managerPage": "https://xiangyang.rippa.com/teacher/knowledge-base",
    "contentAPI": "/api/knowledge-admin/documents/521/content",
    "semanticUI": "not_verified",
    "sourcePDFHTTP": "not_verified"
  },
  "replayed": true,
  "transferredFiles": 0
}
```

### verify

```json
{
  "checkedAt": "2026-10-08T14:12:30.965Z",
  "operation": "verify",
  "phase": "verified",
  "status": "production_draft_data_verified",
  "knowledgeBaseId": 154,
  "documentId": 521,
  "versionRef": "document-version:521:1",
  "sourceSHA": "d1959d0e4dea7b6e865314061cf2d964204084d31a7dda28ed637f7c4c3dadeb",
  "packageSHA": "cb8e5b0c854848215415343d731265c38806b3d7ea989c315974671842035536",
  "runtimeFingerprint": "61695368a487e4a5e490f0623924ae36b81153676a587a2821fbf4df897e2dd7",
  "counts": {
    "contents": 2539,
    "blocks": 1914,
    "chunks": 259,
    "units": 6,
    "sections": 49,
    "entities": 625,
    "relations": 1259,
    "figures": 52,
    "pages": 166
  },
  "humanReview": "pending",
  "isActive": 0,
  "vectors": "not_generated",
  "browserAcceptance": "not_performed",
  "bboxPrecision": "0.000001 PDF point; original package bytes unchanged",
  "display": {
    "managerPage": "https://xiangyang.rippa.com/teacher/knowledge-base",
    "contentAPI": "/api/knowledge-admin/documents/521/content",
    "semanticUI": "not_verified",
    "sourcePDFHTTP": "not_verified"
  }
}
```

### live-mutex

```json
{
  "sameSourceConcurrentOperation": "BOOK_UPLOAD_BUSY",
  "releasedAutomatically": true,
  "dataWrites": 0
}
```

同来源内核锁实际持有20秒时status得到BOOK_UPLOAD_BUSY；锁进程结束后status恢复ready，无业务写入。该原始结果来自前轮相同flock实现和同来源包，不是生产数据库故障。

## 独立审查和剩余项

首轮1f7968 Standards/Spec发现目录重复键/排序预检与来源字段读回遗漏，均修复并新增负样本；失败结果保留.runtime/pr-agent-review和Issue。修复提交重新执行审查与默认config门禁，不复用旧失败或旧成功。

候选保持inactive、pending、lexical。625实体不等于625知识点；页面、原PDF HTTP、向量、真实AI、人工语义核准未通过。Issue保持Open、不代写验收、不部署应用。

第二轮ac7fb0a2：Standards通过，Spec因正文图引用、检索页码和unit Int范围预检遗漏失败，其他5项AC通过。已递归校验所有元数据持有者的合同引用/来源页码，并校验unit Int上限；实体来源允许本册合法跨页范围，拒绝反向/越界。新增负样本且22/22通过，实际包仍合法，原版本生产重放/verify再次通过。ac7fb的config CI成功为历史记录，不证明此次修复；继续绑定新提交重审和CI。
