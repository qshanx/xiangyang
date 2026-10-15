# 实际描述符与Owner保护补证

运行代码提交 `9789ead1d7134821e4c1d7499c2b8a2021944716`，服务实现与1afa606f相同。命令 `node --require ts-node/register /private/tmp/grade9-source-file-protection.cjs`，cwd为backend；仅独立临时合成文件。目录读取、哈希、类型、范围及首字节保护使用真实实现和真实文件描述符；元数据/授权使用Owner内部Seam的合成提供器注入撤权/版本变化，未使用数据库或模型，不代表生产或浏览器。

- backend/src/learning-core/content/adapters/private-source-file-reader.ts SHA256 `705e59b570c9a03fed80f9a8d3cc7951cea5851722968049f60d2819840610bd`
- backend/src/learning-core/content/adapters/prisma-content-catalog.ts SHA256 `3249c07dba023cb5a8772bac958fb5e9541bb0b6a265a70cf50eecaec79e4738`

精确验证程序 SHA256 `5488c1e7fcc7057856589fe50c9579cfb3f412b868b8daef6db3f215dbb25cc6`

```javascript
const assert=require('node:assert/strict');const {createHash}=require('node:crypto');const fs=require('node:fs/promises');const {tmpdir}=require('node:os');const {join}=require('node:path');
const rootPath='/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/grade9-content-tabs-20261009/backend';
const {PrivateSourceFileReader,SourceFileReaderError}=require(rootPath+'/src/learning-core/content/adapters/private-source-file-reader');
const {PrismaContentCatalog}=require(rootPath+'/src/learning-core/content/adapters/prisma-content-catalog');const {LearningCoreError}=require(rootPath+'/src/learning-core/public/v1/errors');
(async()=>{const root=await fs.mkdtemp(join(tmpdir(),'source-protection-'));const bytes=Buffer.from('%PDF-1.7\nsynthetic source descriptor proof\n');const hash=createHash('sha256').update(bytes).digest('hex');try{
await fs.mkdir(join(root,'sha256'));await fs.writeFile(join(root,'sha256/source'),bytes);const reader=new PrivateSourceFileReader(root);
const input={locator:'sha256/source',expectedHash:hash,expectedSize:bytes.length,expectedFileType:'pdf',range:{kind:'full'},beforeFirstByte:async()=>{}};
async function consume(file){const chunks=[];for await(const chunk of file.bytes)chunks.push(Buffer.from(chunk));return Buffer.concat(chunks)}
for(const [range,expected]of [[{kind:'absolute',start:5,endInclusive:12},bytes.subarray(5,13)],[{kind:'suffix',length:6},bytes.subarray(-6)]]){const f=await reader.open({...input,range});assert.equal(f.partial,true);assert.equal(f.contentLength,expected.length);assert.deepEqual(await consume(f),expected);console.log('PASS actual descriptor '+range.kind+' range');}
await assert.rejects(reader.open({...input,range:{kind:'absolute',start:bytes.length}}),e=>e instanceof SourceFileReaderError&&e.kind==='invalid_range');console.log('PASS actual descriptor unsatisfiable range');
await assert.rejects(reader.open({...input,expectedFileType:'docx'}),e=>e instanceof SourceFileReaderError&&e.kind==='unavailable');console.log('PASS actual file type signature rejection');
await assert.rejects(reader.open({...input,expectedHash:'b'.repeat(64)}),e=>e instanceof SourceFileReaderError&&e.kind==='version_changed');console.log('PASS actual descriptor wrong hash rejection');
for(const kind of ['revoked','version_changed']){let allowed=true;const v={id:1901,documentId:1902,sourceFileNameSnapshot:'synthetic.pdf',sourceFileType:'pdf',sourceFileSizeBytes:bytes.length,sourceFileHash:hash,source:{storageObjectRef:'sha256/source'},document:{qualityStatus:1,chunkStatus:2,knowledgeBase:{id:1903,isActive:1,parseStatus:2,embeddingStatus:2,totalChunks:1}}};
const catalog=new PrismaContentCatalog({knowledgeDocumentVersion:{findFirst:async()=>v}},{canAccess:async()=>allowed},undefined,undefined,undefined,{},undefined,reader);
const file=await catalog.openSourceFile({requesterRef:'student:1904',documentRef:'document:1902',documentVersionId:1901,revisionRef:'sha256:'+hash,range:{kind:'full'}});
if(kind==='revoked')allowed=false;else v.sourceFileHash='c'.repeat(64);
const iterator=file.bytes[Symbol.asyncIterator]();await assert.rejects(iterator.next(),e=>e instanceof LearningCoreError&&e.code===(kind==='revoked'?'not_found':'source_version_changed'));console.log('PASS actual catalog + descriptor rejects '+kind+' before first byte');}
console.log('RESULT 7/7 passed; zero bytes emitted by both revoked/changed cases; no database/model/production writes');
}finally{await fs.rm(root,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
```

实际原始输出

```text
PASS actual descriptor absolute range
PASS actual descriptor suffix range
PASS actual descriptor unsatisfiable range
PASS actual file type signature rejection
PASS actual descriptor wrong hash rejection
{"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
PASS actual catalog + descriptor rejects revoked before first byte
{"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
PASS actual catalog + descriptor rejects version_changed before first byte
RESULT 7/7 passed; zero bytes emitted by both revoked/changed cases; no database/model/production writes
```
