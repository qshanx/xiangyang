# 修复后受控HTTP回归

命令：`node --test --require ts-node/register test/document-import.service.spec.ts test/grade8-scoped-embedding.spec.ts`

环境：本机回环临时假网关；无外网、无生产、无提供方凭据。document与query请求体由服务端实际接收后断言；第二轮返回错误query维度并确认脚本exit 1、未进入TTS成功。

```text
TAP version 13
# Subtest: release probe preserves raw route JSON and reaches document and query embeddings
ok 21 - release probe preserves raw route JSON and reaches document and query embeddings
# Subtest: release probe blocks deployment when query embedding dimension is incomplete
ok 22 - release probe blocks deployment when query embedding dimension is incomplete
1..22
# tests 22
# pass 22
# fail 0
# duration_ms 2226.115209
```
