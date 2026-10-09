# 服务器隔离对照脚本

部署服务保持运行。脚本通过只读事务装载唯一模型配置，凭据只在既有适配器运行时使用；业务 Prisma 被无写入测试依赖替代。脚本中硬编码的远端目录是本次部署入口，不是可移植的安装器。

## benchmark.cjs

```javascript
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = '/data/xiangyang/backend';
const load = name => require(path.join(root, name));
load('node_modules/reflect-metadata');
const sharp = load('node_modules/sharp');
const { PrismaClient } = load('node_modules/@prisma/client');
const { StudentWrongQuestionAiAnalysisService } = load('dist/student/student-wrong-question-ai-analysis.service');
const { AdapterRegistry } = load('dist/ai-models/adapters/adapter-registry');
const { proxyFetch } = load('dist/common/proxy-fetch');
const { Logger } = load('node_modules/@nestjs/common');
Logger.overrideLogger(false);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const emit = v => console.log(JSON.stringify(v));
async function main() {
 const db = new PrismaClient(); let model;
 try { model = await db.$transaction(async tx => { await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY'); return tx.aiModel.findUnique({where:{id:17}}); }); } finally {await db.$disconnect();}
 if (!model || model.provider !== 'deepseek' || model.modelCode !== 'deepseek-flash' || model.isActive !== 1 || model.apiEndpoint !== 'https://api.deepseek.com/v1/chat/completions') throw new Error('model_identity_mismatch');
 emit({kind:'identity',modelId:model.id,provider:model.provider,modelCode:model.modelCode,endpoint:model.apiEndpoint,sourceSha256:sha(fs.readFileSync(path.join(root,'dist/student/student-wrong-question-ai-analysis.service.js')))});
 const cases = JSON.parse(fs.readFileSync(path.join(__dirname,'cases.json'))).pages;
 let observation;
 const realFetch=global.fetch;
 global.fetch=async (...args)=> { const response=await realFetch(...args); if(observation) observation.headersMs=Math.round(performance.now()-observation.dispatch); return response; };
 const fetcher=async (url,options)=> {
  observation.dispatch=performance.now(); observation.requestBytes=Buffer.byteLength(options.body || '');
  const response=await proxyFetch(url,options);
  observation.networkMs=Math.round(performance.now()-observation.dispatch);
  if(response.ok) { const payload=await response.clone().json(); observation.reportedModel=payload.model; observation.usage=payload.usage; }
  return response;
 };
 const prisma={aiModel:{findMany:async query=>Object.entries(query.where||{}).every(([k,v])=>model[k]===v)?[model]:[]},$executeRaw:async()=>0};
 const ai=new StudentWrongQuestionAiAnalysisService(prisma,new AdapterRegistry(),{},{enabled:false,resolve:()=>undefined},fetcher);
 const rounds=Number(process.env.BENCH_ROUNDS||1);
 for(let round=0;round<rounds;round++) for(let i=0;i<cases.length;i++) {
  const item=cases[i]; const original=fs.readFileSync(path.join(__dirname,item.image));
  const order=(i+round)%2?['jpeg','original']:['original','jpeg'];
  for(const variant of order) {
   const started=performance.now();
   const data=variant==='jpeg'?await sharp(original).flatten({background:'#ffffff'}).jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer():original;
   const prepareMs=Math.round(performance.now()-started);
   observation={kind:'sample',id:item.id,round,variant,originalBytes:original.length,imageBytes:data.length,inputSha256:sha(data),prepareMs};
   try { observation.result=await ai.locatePhotoStudyQuestionSource({mimeType:variant==='jpeg'?'image/jpeg':'image/png',data}); observation.ok=true; }
   catch(error) {observation.ok=false;observation.errorType=error?.constructor?.name;observation.failure=error?.failure||'unclassified';}
   observation.elapsedMs=Math.round(performance.now()-started); delete observation.dispatch; emit(observation);
  }
 }
}
main().catch(error=>{emit({kind:'fatal',type:error?.constructor?.name,code:error?.code||'runtime_failure'});process.exitCode=1;});

```

## formal-benchmark.cjs

```javascript
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = '/data/xiangyang/backend';
const load = name => require(path.join(root, name));
load('node_modules/reflect-metadata');
const sharp = load('node_modules/sharp');
const { PrismaClient } = load('node_modules/@prisma/client');
const { StudentWrongQuestionAiAnalysisService } = load('dist/student/student-wrong-question-ai-analysis.service');
const { AdapterRegistry } = load('dist/ai-models/adapters/adapter-registry');
const { proxyFetch } = load('dist/common/proxy-fetch');
const { Logger } = load('node_modules/@nestjs/common');
Logger.overrideLogger(false);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const emit = v => console.log(JSON.stringify(v));
async function main() {
 const db = new PrismaClient(); let model;
 try { model = await db.$transaction(async tx => { await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY'); return tx.aiModel.findUnique({where:{id:17}}); }); } finally {await db.$disconnect();}
 if (!model || model.provider !== 'deepseek' || model.modelCode !== 'deepseek-flash' || model.isActive !== 1 || model.apiEndpoint !== 'https://api.deepseek.com/v1/chat/completions') throw new Error('model_identity_mismatch');
 emit({kind:'identity',modelId:model.id,provider:model.provider,modelCode:model.modelCode,endpoint:model.apiEndpoint,sourceSha256:sha(fs.readFileSync(path.join(root,'dist/student/student-wrong-question-ai-analysis.service.js')))});
 const Module = require('node:module'); const candidateFile=path.join(root,'dist/student/student-wrong-question-ai-analysis.service.js'); const candidateModule=new Module(candidateFile,module); candidateModule.filename=candidateFile; candidateModule.paths=Module._nodeModulePaths(path.dirname(candidateFile)); candidateModule._compile(fs.readFileSync(path.join(__dirname,'candidate-service.cjs'),'utf8'),candidateFile);
 const CandidateService=candidateModule.exports.StudentWrongQuestionAiAnalysisService; emit({kind:'candidate',sha256:sha(fs.readFileSync(path.join(__dirname,'candidate-service.cjs')))});
 const cases = JSON.parse(fs.readFileSync(path.join(__dirname,'cases.json'))).pages;
 let observation;
 const realFetch=global.fetch;
 global.fetch=async (...args)=> { const response=await realFetch(...args); if(observation) observation.headersMs=Math.round(performance.now()-observation.dispatch); return response; };
 const fetcher=async (url,options)=> {
  observation.dispatch=performance.now(); observation.requestBytes=Buffer.byteLength(options.body || ''); const requestBody=JSON.parse(options.body); const urlImage=requestBody.messages[1].content[1].image_url.url; const sentImage=Buffer.from(urlImage.split(',')[1],'base64'); observation.imageBytes=sentImage.length; observation.inputSha256=sha(sentImage); observation.prepareMs=Math.round(performance.now()-observation.started); 
  const response=await proxyFetch(url,options);
  observation.networkMs=Math.round(performance.now()-observation.dispatch);
  if(response.ok) { const payload=await response.clone().json(); observation.reportedModel=payload.model; observation.usage=payload.usage; }
  return response;
 };
 const prisma={aiModel:{findMany:async query=>Object.entries(query.where||{}).every(([k,v])=>model[k]===v)?[model]:[]},$executeRaw:async()=>0};
 const ai=new StudentWrongQuestionAiAnalysisService(prisma,new AdapterRegistry(),{},{enabled:false,resolve:()=>undefined},fetcher);
 const candidateAi=new CandidateService(prisma,new AdapterRegistry(),{},{enabled:false,resolve:()=>undefined},fetcher);
 const rounds=Number(process.env.BENCH_ROUNDS||2);
 for(let round=0;round<rounds;round++) for(let i=0;i<cases.length;i++) {
  const item=cases[i]; const original=fs.readFileSync(path.join(__dirname,item.image));
  const order=(i+round)%2?['jpeg','original']:['original','jpeg'];
  for(const variant of order) {
   const started=performance.now();
   const data=original;
   const prepareMs=Math.round(performance.now()-started);
   observation={kind:'sample',id:item.id,round,variant,originalBytes:original.length,imageBytes:data.length,inputSha256:sha(data),prepareMs,started};
   try { observation.result=await (variant==='jpeg'?candidateAi:ai).locatePhotoStudyQuestionSource({mimeType:'image/png',data}); observation.ok=true; }
   catch(error) {observation.ok=false;observation.errorType=error?.constructor?.name;observation.failure=error?.failure||'unclassified';}
   observation.elapsedMs=Math.round(performance.now()-started); delete observation.dispatch; delete observation.started; emit(observation);
  }
 }
}
main().catch(error=>{emit({kind:'fatal',type:error?.constructor?.name,code:error?.code||'runtime_failure'});process.exitCode=1;});

```

## crop-check.cjs

```javascript
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = '/data/xiangyang/backend';
const load = name => require(path.join(root, name));
load('node_modules/reflect-metadata');
const sharp = load('node_modules/sharp');
const { PrismaClient } = load('node_modules/@prisma/client');
const { StudentWrongQuestionAiAnalysisService } = load('dist/student/student-wrong-question-ai-analysis.service');
const { AdapterRegistry } = load('dist/ai-models/adapters/adapter-registry');
const { proxyFetch } = load('dist/common/proxy-fetch');
const { Logger } = load('node_modules/@nestjs/common');
Logger.overrideLogger(false);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const emit = v => console.log(JSON.stringify(v));
async function main() {
 const db = new PrismaClient(); let model;
 try { model = await db.$transaction(async tx => { await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY'); return tx.aiModel.findUnique({where:{id:17}}); }); } finally {await db.$disconnect();}
 if (!model || model.provider !== 'deepseek' || model.modelCode !== 'deepseek-flash' || model.isActive !== 1 || model.apiEndpoint !== 'https://api.deepseek.com/v1/chat/completions') throw new Error('model_identity_mismatch');
 emit({kind:'identity',modelId:model.id,provider:model.provider,modelCode:model.modelCode,endpoint:model.apiEndpoint,sourceSha256:sha(fs.readFileSync(path.join(root,'dist/student/student-wrong-question-ai-analysis.service.js')))});
 const ai=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async query=>Object.entries(query.where||{}).every(([k,v])=>model[k]===v)?[model]:[]},$executeRaw:async()=>0},new AdapterRegistry(),{},{enabled:false,resolve:()=>undefined},proxyFetch);
 const {cropRegions}=load('dist/student/photo-study/photo-regions');
 const data=fs.readFileSync(path.join(__dirname,'images/03-three-questions.png'));
 const metadata=await sharp(data).metadata();
 for(const sample of JSON.parse(fs.readFileSync(path.join(__dirname,'multi-crops.json')))) {
  for(let index=0;index<sample.result.length;index++) {
   const region=sample.result[index];
   const image=await cropRegions([{pageId:'synthetic',rect:region.rect}],[{id:'synthetic',width:metadata.width,height:metadata.height,data}]);
   try { const source=await ai.recognizePhotoStudyQuestionSource(image); emit({kind:'crop',round:sample.round,variant:sample.variant,index,rect:region.rect,card:source.rawCard}); }
   catch(error){emit({kind:'crop',round:sample.round,variant:sample.variant,index,ok:false,failure:error?.failure||'unclassified'});}
  }
 }

}
main().catch(error=>{emit({kind:'fatal',type:error?.constructor?.name,code:error?.code||'runtime_failure'});process.exitCode=1;});

```
