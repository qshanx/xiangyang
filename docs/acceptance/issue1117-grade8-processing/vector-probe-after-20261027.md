# 修复后受控HTTP回归

命令：`node --test --require ts-node/register test/document-import.service.spec.ts test/grade8-scoped-embedding.spec.ts`

环境：本机回环临时假网关；无外网、无生产、无提供方凭据。第21项先在同一测试内运行历史shell投影并确认目标失败，再运行修复后脚本；document与query请求体由服务端实际接收后断言。第22项返回错误query维度并确认脚本exit 1、未进入TTS成功；第23项配置错误的768维并确认发送任何embedding前失败。

```text
TAP version 13
# Subtest: release probe preserves raw route JSON and reaches document and query embeddings
ok 21 - release probe preserves raw route JSON and reaches document and query embeddings
# Subtest: release probe blocks deployment when query embedding dimension is incomplete
ok 22 - release probe blocks deployment when query embedding dimension is incomplete
# Subtest: release probe rejects a non-1024 grade-eight route before any embedding request
ok 23 - release probe rejects a non-1024 grade-eight route before any embedding request
1..23
# tests 23
# pass 23
# fail 0
# duration_ms 5753.600792
```
